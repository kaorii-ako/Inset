import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import type { State } from '../../desktop/shared.ts'
import { signRelease } from '../../scripts/sign.mjs'
import { display, until } from './lib.ts'

const home = mkdtempSync(join(tmpdir(), 'inset-update-'))
const program = join(home, 'Uptest.AppImage')
const built = (version: string) => `out/update/${version}/Inset-${version}-x64.AppImage`
copyFileSync(built('0.1.9'), program)
chmodSync(program, 0o755)
const before = readFileSync(program)
const after = readFileSync(built('0.2.0'))
const signed = (file: string, version: string, key: string) => {
  signRelease({ file, version, notes: 'What changed', keyPath: `out/update/${key}.pem` })
  const folder = join(file, '..')
  return { text: readFileSync(join(folder, 'latest.json'), 'utf8'), signature: readFileSync(join(folder, 'latest.json.sig'), 'utf8') }
}
const good = signed(built('0.2.0'), '0.2.0', 'ours')
const other = signed(built('0.2.0'), '0.2.0', 'theirs')
const older = signed(built('0.1.9'), '0.1.8', 'ours')
const damaged = Buffer.from(after)
damaged[5_000_000]! ^= 1
type Mode = { text: string; signature: string; send?: Buffer; cut?: boolean }
let mode: Mode = good
let downloads = 0
const server = createServer((request, response) => {
  if (request.url === '/latest.json') return response.end(mode.text)
  if (request.url === '/latest.json.sig') return response.end(mode.signature)
  if (request.url === '/slow') return void response.writeHead(200, { 'content-disposition': 'attachment; filename=slow.bin', 'content-type': 'application/octet-stream', 'content-length': '900000' }).write(Buffer.alloc(200_000))
  if (request.url === '/page') return response.writeHead(200, { 'content-type': 'text/html' }).end('<title>Kept page</title>')
  if (!/^\/v0\.2\.0\/Inset-0\.2\.0-x64\.AppImage$/.test(request.url ?? '')) return response.writeHead(404).end()
  downloads++
  const bytes = mode.send ?? after
  response.writeHead(200, { 'content-length': bytes.length })
  if (!mode.cut) return response.end(bytes)
  response.write(bytes.subarray(0, 20_000_000), () => setTimeout(() => response.destroy(), 200))
}).listen(8399, '127.0.0.1')

const number = await display()
const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, 'config'), XDG_CACHE_HOME: join(home, 'cache'), XDG_DOWNLOAD_DIR: home, DISPLAY: `:${number}`, XDG_SESSION_TYPE: 'x11' } as Record<string, string>
delete env.WAYLAND_DISPLAY
mkdirSync(env.XDG_CONFIG_HOME!)
type Seen = typeof globalThis & { seen?: State }

async function open(port: number) {
  spawn(program, ['--ozone-platform=x11', `--remote-debugging-port=${port}`], { env, stdio: 'ignore', detached: true }).unref()
  const browser = await until('the packaged app', () => chromium.connectOverCDP(`http://127.0.0.1:${port}`), 30_000)
  const ui = await until('the interface', () => browser.contexts().flatMap((x) => x.pages()).find((page) => page.url().startsWith('inset-ui://')))
  await ui.evaluate(() => window.inset.onState((state) => ((globalThis as Seen).seen = state)))
  await ui.evaluate(() => window.inset.send({ type: 'openPage', page: 'settings' }))
  await until('state', () => state(ui))
  return ui
}
const state = (ui: Page) => ui.evaluate(() => (globalThis as Seen).seen)
const send = (ui: Page, type: 'checkNow' | 'restartToUpdate' | 'quit') => ui.evaluate((type) => window.inset.send({ type }), type)
const update = async (ui: Page) => (await state(ui))!.update
const parts = () => readdirSync(home).filter((name) => name.endsWith('.part'))
const running = () => readdirSync('/proc').filter((pid) => {
  try {
    return /^\d+$/.test(pid) && /\.mount_Uptest\w*\/inset-browser\.bin$/.test(readlinkSync(`/proc/${pid}/exe`)) && !readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=')
  } catch {
    return false
  }
})
let failed = 0
const test = async (name: string, run: () => Promise<void>) => {
  try {
    await run()
    console.log('PASS', name)
  } catch (error) {
    failed++
    console.log('FAIL', name, '|', String((error as Error).message).slice(0, 300))
  }
}
const settled = (ui: Page) => until('the check to end', async () => {
  const info = await update(ui)
  return /current|ready|failed/.test(info.state) ? info : undefined
}, 40_000)

const ui = await open(9471)
await test('an old build says so', async () => {
  const info = await update(ui)
  assert.equal(info.version, '0.1.9')
  assert.ok(info.old && info.possible)
  await ui.getByText('40 days old').waitFor({ timeout: 3000 })
})
const refused = (name: string, change: Partial<Mode>, expected: RegExp, state = 'failed') =>
  test(name, async () => {
    mode = { ...good, ...change }
    await send(ui, 'checkNow')
    await until('the check to start', async () => (await update(ui)).state === 'checking' || downloads, 1500).catch(() => {})
    await new Promise((done) => setTimeout(done, 300))
    const info = await settled(ui)
    assert.equal(info.state, state)
    assert.match(info.problem ?? '', expected)
    assert.deepEqual(parts(), [])
    assert.ok(readFileSync(program).equals(before), 'the installed file changed')
  })
await refused('a missing signature is refused', { signature: '' }, /not signed/)
await refused('a signature from another key is refused', other, /not signed/)
await refused('an altered update file is refused', { text: good.text.replace('0.2.0', '0.3.0') }, /not signed/)
await refused('an older signed version is refused', older, /^$/, 'current')
assert.equal(downloads, 0, 'something was downloaded before the signature was checked')
await refused('a cut-off download is refused and deleted', { cut: true }, /./)
await refused('a damaged download is refused and deleted', { send: damaged }, /damaged/)
await refused('a longer download is refused and deleted', { send: Buffer.concat([after, Buffer.from('more')]) }, /./)

mode = good
await test('a good update downloads and waits', async () => {
  await send(ui, 'checkNow')
  await until('ready', async () => (await update(ui)).state === 'ready', 40_000)
  assert.ok(readFileSync(program).equals(before))
  await ui.getByRole('button', { name: 'Restart to update' }).first().waitFor()
})
await test('a file changed after the download is refused', async () => {
  appendFileSync(join(home, parts()[0]!), 'x')
  await send(ui, 'restartToUpdate')
  const info = await until('refusal', async () => ((await update(ui)).state === 'failed' ? update(ui) : undefined))
  assert.match(info.problem!, /changed on disk/)
  assert.ok(readFileSync(program).equals(before))
  await send(ui, 'checkNow')
  await until('ready again', async () => (await update(ui)).state === 'ready', 40_000)
})
await test('it does not restart during a download', async () => {
  await ui.evaluate(() => window.inset.send({ type: 'go', url: 'http://127.0.0.1:8399/slow' }))
  await until('a download', async () => (await state(ui))!.downloads.some((x) => x.state === 'going'))
  await send(ui, 'restartToUpdate')
  const info = await until('the reason', async () => (await update(ui)).problem)
  assert.match(info, /download is still going/)
  assert.ok(readFileSync(program).equals(before))
  const id = (await state(ui))!.downloads[0]!.id
  await ui.evaluate((id) => window.inset.send({ type: 'cancelDownload', id }), id)
  await until('it to stop', async () => (await state(ui))!.downloads.every((x) => x.state !== 'going'))
})
await test('restart installs 0.2.0 and starts it again', async () => {
  await ui.evaluate(() => window.inset.send({ type: 'go', url: 'http://127.0.0.1:8399/page' }))
  await until('the page', async () => (await state(ui))!.tabs.some((tab) => tab.title === 'Kept page'))
  const old = running()
  assert.ok(old.length > 0)
  await send(ui, 'restartToUpdate')
  await until('the new process', () => running().length > 0 && running().every((pid) => !old.includes(pid)), 30_000)
  assert.ok(readFileSync(program).equals(after))
  assert.deepEqual(parts(), [])
})
await test('the new version runs and keeps the open tabs', async () => {
  await new Promise((done) => setTimeout(done, 2500))
  for (const pid of running()) try { process.kill(Number(pid), 'SIGTERM') } catch { continue }
  await until('it to close', () => running().length === 0)
  const next = await open(9472)
  const now = (await state(next))!
  assert.equal(now.update.version, '0.2.0')
  assert.ok(now.tabs.some((tab) => tab.title === 'Kept page'))
  await send(next, 'checkNow')
  assert.equal((await settled(next)).state, 'current')
  await send(next, 'quit')
  await until('it to quit', () => running().length === 0)
})
for (const pid of running()) process.kill(Number(pid), 'SIGKILL')
server.close()
if (existsSync(home) && home.startsWith(join(tmpdir(), 'inset-update-'))) rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
console.log(failed ? `update: ${failed} FAILED` : 'update: all passed')
process.exit(failed ? 1 : 0)
