import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { chromium, type Page } from 'playwright-core'
import type { Command, State } from '../../desktop/shared.ts'
import { display, until } from './lib.ts'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const name = `Inset-${version}-x64.AppImage`
const file = `release/draft-${version}/${name}`
const home = mkdtempSync(join(tmpdir(), 'inset-journey-'))
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
const site = createServer((request, response) => {
  const path = request.url!.split('?')[0]!
  if (path.endsWith('.AppImage')) return void createReadStream(file).pipe(response.writeHead(200, { 'content-length': statSync(file).size }))
  const asset = join('dist', path)
  const found = extname(path) && existsSync(asset) ? asset : 'dist/index.html'
  response.writeHead(200, { 'content-type': types[extname(found)] ?? 'application/octet-stream' }).end(readFileSync(found))
}).listen(0, '127.0.0.1')
await new Promise((done) => site.once('listening', done))
const origin = `http://127.0.0.1:${(site.address() as { port: number }).port}`

const number = await display()
const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share'), XDG_CACHE_HOME: join(home, '.cache'), XDG_DOWNLOAD_DIR: home, XDG_CURRENT_DESKTOP: process.env.DESKTOP ?? 'GNOME', DISPLAY: `:${number}`, XDG_SESSION_TYPE: 'x11' } as Record<string, string>
for (const key of ['WAYLAND_DISPLAY', 'KDE_FULL_SESSION', 'GNOME_DESKTOP_SESSION_ID', 'DESKTOP_SESSION', 'BROWSER']) delete env[key]
const chrome = join(home, '.config/google-chrome/Default')
mkdirSync(chrome, { recursive: true })
writeFileSync(join(chrome, 'Bookmarks'), JSON.stringify({ roots: { bookmark_bar: { type: 'folder', children: [{ type: 'url', name: 'Example', url: 'https://example.com/' }] } } }))
const history = new DatabaseSync(join(chrome, 'History'))
history.exec(`CREATE TABLE urls(id INTEGER, url TEXT, title TEXT); CREATE TABLE visits(url INTEGER, visit_time INTEGER);
  INSERT INTO urls VALUES (1, 'https://www.iana.org/', 'IANA'); INSERT INTO visits VALUES (1, ${BigInt(Date.now() + 11_644_473_600_000) * 1000n});`)
history.close()

type Seen = typeof globalThis & { seen?: State }
let port = 9500 + (process.pid % 400)
const place = join(home, process.env.PLACE ?? 'My Apps')
const program = join(place, name)
mkdirSync(place)
async function open() {
  spawn(program, ['--ozone-platform=x11', `--remote-debugging-port=${++port}`], { env, stdio: 'ignore', detached: true }).unref()
  const browser = await until('the packaged app', () => chromium.connectOverCDP(`http://127.0.0.1:${port}`), 30_000)
  const ui = await until('the interface', () => browser.contexts().flatMap((x) => x.pages()).find((page) => page.url().startsWith('inset-ui://')))
  await ui.evaluate(() => window.inset.onState((state) => ((globalThis as Seen).seen = state)))
  await send(ui, { type: 'getModel' })
  return ui
}
const state = async (ui: Page) => (await ui.evaluate(() => (globalThis as Seen).seen))!
const send = (ui: Page, command: Command) => ui.evaluate((value) => window.inset.send(value), command)
const active = async (ui: Page) => {
  const { tabs, activeId } = await state(ui)
  return tabs.find((tab) => tab.id === activeId)!
}
const shot = (label: string) => {
  mkdirSync('out/shots', { recursive: true })
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'x11grab', '-video_size', '1440x900', '-i', `:${number}`, '-frames:v', '1', `out/shots/journey-${label}.png`])
}
const step = async (label: string, run: () => Promise<unknown>) => {
  try {
    const note = await run()
    console.log('PASS', label, typeof note === 'string' ? `(${note})` : '')
  } catch (error) {
    console.log('FAIL', label, '|', String((error as Error).message).slice(0, 400))
    shot('failure')
    await stop()
    process.exit(1)
  }
}
let ui: Page
const stop = async () => {
  if (ui) await send(ui, { type: 'quit' }).catch(() => {})
  await new Promise((done) => setTimeout(done, 2500))
}

await step('visit the site, download the file and check it as the page says', async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(origin)
  const link = page.getByRole('link', { name: 'Download for Linux' })
  assert.match((await link.getAttribute('href'))!, new RegExp(`/v${version}/${name}$`))
  const text = await page.locator('main').innerText()
  assert.ok(text.includes(`${Math.round(statSync(file).size / 1e6)} MB`))
  const bytes = Buffer.from(await (await fetch(`${origin}/${name}`)).arrayBuffer())
  writeFileSync(program, bytes)
  const sum = execFileSync('sha256sum', [name], { cwd: place, encoding: 'utf8' }).split(' ')[0]!
  assert.ok(text.includes(sum), 'the checksum on the page is wrong')
  chmodSync(program, 0o755)
  await browser.close()
})
await step('open it with a new profile', async () => {
  const started = Date.now()
  ui = await open()
  shot('welcome')
  assert.equal((await state(ui)).update.version, version)
  await send(ui, { type: 'finishWelcome' })
  return `${((Date.now() - started) / 1000).toFixed(1)} s`
})
await step('import from Chrome', async () => {
  await send(ui, { type: 'openPage', page: 'settings' })
  await ui.getByRole('button', { name: /Chrome/ }).first().click()
  await ui.getByText('Added 1 bookmark and 1 visit from Chrome.').waitFor({ timeout: 8000 })
  shot('import')
})
await step('make it the default browser', async () => {
  await send(ui, { type: 'makeDefault' })
  await until('the system to agree', () => execFileSync('xdg-settings', ['get', 'default-web-browser'], { env, encoding: 'utf8' }).trim() === 'inset-browser.desktop')
  await until('the button to say so', async () => (await state(ui)).isDefault)
  const entry = readFileSync(join(home, '.local/share/applications/inset-browser.desktop'), 'utf8')
  assert.ok(existsSync(/^Icon=(.*)$/m.exec(entry)![1]!) && !entry.includes('.mount_'))
  assert.match(readFileSync(join(home, '.config/mimeapps.list'), 'utf8'), /x-scheme-handler\/https=inset-browser\.desktop/)
})
await step('a link from another program opens in the running app', async () => {
  const [link] = /^Exec=(\S+) %U$/m.exec(readFileSync(join(home, '.local/share/applications/inset-browser.desktop'), 'utf8'))!.slice(1)
  spawn(link!, ['--ozone-platform=x11', 'https://example.com/'], { env, stdio: 'ignore', detached: true }).unref()
  await until('the page', async () => (await active(ui)).title === 'Example Domain', 30_000)
})
await step('check for an update that is not there yet', async () => {
  await send(ui, { type: 'checkNow' })
  const { update } = await until('an answer', async () => {
    const now = await state(ui)
    return /current|failed/.test(now.update.state) ? now : undefined
  }, 40_000)
  return `${update.state}: ${update.problem ?? ''}`
})
await step('quit and open it again with a model chosen', async () => {
  await stop()
  const settings = readdirSync(join(home, '.config'), { recursive: true, encoding: 'utf8' }).find((path) => path.endsWith('settings.json'))!
  const path = join(home, '.config', settings)
  writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, 'utf8')), modelFile: process.env.MODEL }))
  ui = await open()
  assert.ok((await state(ui)).model.file)
})
await step('ask about a page', async () => {
  await send(ui, { type: 'startModel' })
  await until('the model', async () => (await state(ui)).model.state === 'running', 120_000)
  await send(ui, { type: 'go', url: 'https://example.com/' })
  await until('the page', async () => (await active(ui)).title === 'Example Domain', 30_000)
  const started = Date.now()
  await send(ui, { type: 'askPane', open: true })
  await send(ui, { type: 'ask', kind: 'question', text: 'Can I use this domain in documents without permission?' })
  const answer = await until('the answer', async () => {
    const { ask } = await state(ui)
    return ask.status === 'done' ? ask : undefined
  }, 200_000)
  shot('ask')
  assert.ok(answer.parts.some((part) => part.sources.length), JSON.stringify(answer))
  return `${Math.round((Date.now() - started) / 1000)} s: ${answer.parts.map((part) => part.text).join(' ').slice(0, 200)}`
})
await stop()
rmSync(home, { recursive: true, force: true })
console.log('journey: all passed')
process.exit()
