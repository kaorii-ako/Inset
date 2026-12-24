import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import type { Command, State } from '../../desktop/shared.ts'
import { display, forget, freshData, launch, until, wait, type App } from './lib.ts'

const marker = 'zebraquartz'
const pdf = () => {
  const text = 'BT /F1 48 Tf 60 700 Td (Inset PDF) Tj ET'
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  let file = '%PDF-1.4\n'
  const at = parts.map((part, index) => {
    const start = file.length
    file += `${index + 1} 0 obj${part}endobj\n`
    return start
  })
  const table = file.length
  return `${file}xref\n0 6\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`
}
const hits: string[] = []
const login = '<form onsubmit="return false"><input id=u name=user><input id=p type=password><button>Go</button></form>'
const pages: Record<string, string> = {
  '/': '<title>Plain page</title><h1>Plain</h1>',
  '/two': '<title>Second page</title><h1>Two</h1>',
  '/ads': '<title>Ad page</title><script src="http://ads.doubleclick.net:PORT/ad.js"></script><img src="http://friend.localhost:PORT/ok.png">',
  '/login': `<title>Login page</title>${login}`,
  '/outer': '<title>Outer page</title><img src="http://other.localhost:PORT/locked"><h1>Outer</h1>',
  [`/${marker}`]: `<title>${marker} title</title><script>document.cookie='${marker}=1;max-age=9999';localStorage.setItem('${marker}','1');const o=indexedDB.open('${marker}',1);o.onupgradeneeded=()=>o.result.createObjectStore('${marker}');caches.open('${marker}').then(c=>c.put('/x',new Response('${marker}')))</script>`,
}
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url!, 'http://x')
  hits.push(`${request.headers.host?.split(':')[0]}${pathname}`)
  if (pathname === '/locked') {
    const right = request.headers.authorization === `Basic ${Buffer.from('ann:pass word').toString('base64')}`
    if (!right) return response.writeHead(401, { 'www-authenticate': 'Basic realm="Staff only"' }).end('no')
    return response.writeHead(200, { 'content-type': 'text/html' }).end('<title>Unlocked page</title>')
  }
  if (pathname === '/file.pdf') return response.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf())
  const body = pages[pathname]
  response.writeHead(body ? 200 : 404, { 'content-type': 'text/html', 'cache-control': 'max-age=9999' }).end(body?.replaceAll('PORT', String(port)))
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address() as { port: number }
const site = `http://site.localhost:${port}`

const number = await display()
const data = freshData()
const options = { data, args: ['--host-resolver-rules=MAP ads.doubleclick.net 127.0.0.1'] }
type Seen = typeof globalThis & { seen?: State }
let inset: App
const watch = (ui: Page) => ui.evaluate(() => {
  window.inset.onState((state) => ((globalThis as Seen).seen = state))
  window.inset.send({ type: 'ready' })
})
const send = (command: Command, ui = inset.ui) => ui.evaluate((value) => window.inset.send(value), command)
const state = async (ui = inset.ui) => (await ui.evaluate(() => (globalThis as Seen).seen))!
const start = async (more: string[] = []) => {
  inset = await launch(number, { ...options, args: [...options.args, ...more] })
  await inset.app.evaluate(({ app }, folder) => app.setPath('downloads', folder), data)
  await watch(inset.ui)
  await send({ type: 'finishWelcome' })
}
const active = async (ui = inset.ui) => {
  const { tabs, activeId } = await state(ui)
  return tabs.find((tab) => tab.id === activeId)
}
const visit = async (url: string, title: string, ui = inset.ui) => {
  await send({ type: 'go', url }, ui)
  await until(title, async () => (await active(ui))?.title === title && !(await active(ui))?.loading)
  return until('the page', () => inset.app.windows().filter((page) => page.url() === url).at(-1))
}
let failed = 0
const check = async (name: string, run: () => Promise<unknown>) => {
  try {
    await run()
    console.log('PASS', name)
  } catch (error) {
    failed++
    console.log('FAIL', name, '|', String((error as Error).message).slice(0, 400))
    inset.shot(`everyday-fail-${failed}`)
  }
}
const button = (name: string | RegExp) => inset.ui.getByRole('button', { name })
const choose = async (opener: string | RegExp, downs: number) => {
  await button(opener).click()
  await wait(400)
  for (let i = 0; i < downs; i++) inset.tool('key', 'Down')
  inset.tool('key', 'Return')
}

await start()
await check('bookmark a page, name it, file it and find it again', async () => {
  await visit(`${site}/`, 'Plain page')
  inset.tool('key', 'ctrl+d')
  await until('the star', async () => (await state()).bookmarked)
  inset.tool('key', 'ctrl+shift+b')
  await inset.ui.getByRole('navigation', { name: 'Bookmarks' }).getByRole('button', { name: 'Plain page' }).waitFor()
  await send({ type: 'openPage', page: 'bookmarks' })
  await button('Edit Plain page').click()
  await inset.ui.getByLabel('Name').fill('My page')
  await inset.ui.getByLabel('Folder').fill('Work')
  await button('Save').click()
  await inset.ui.getByRole('heading', { name: 'Work' }).waitFor()
  await inset.ui.getByLabel('Search bookmarks').fill('my work')
  await button(/^My page/).waitFor()
  inset.shot('bookmarks')
  inset.tool('key', 'ctrl+shift+b')
  await until('the bar to hide', async () => !(await state()).settings.bookmarkBar)
})
await check('ads are blocked, and one site can be let through', async () => {
  await visit(`${site}/ads`, 'Ad page')
  await until('the count', async () => (await active())!.blocked === 1)
  assert.ok(!hits.includes('ads.doubleclick.net/ad.js') && hits.includes('friend.localhost/ok.png'))
  await button(/^Blocked 1/).click()
  await until('the ad', () => hits.includes('ads.doubleclick.net/ad.js'))
  await button('Block ads and trackers on this site').click()
  await until('blocking again', async () => (await active())!.blocked === 1)
})
await check('a site can ask for a name and password, other sites on the page cannot', async () => {
  await visit(`${site}/outer`, 'Outer page')
  await until('the hidden request', () => hits.includes('other.localhost/locked'))
  await wait(300)
  assert.equal((await state()).signIn, undefined)
  await send({ type: 'go', url: `${site}/locked` })
  const dialog = inset.ui.getByRole('dialog')
  await dialog.getByText('Staff only').waitFor()
  await dialog.getByLabel('Name').fill('ann')
  await dialog.getByLabel('Password').fill('pass word')
  inset.shot('sign-in')
  await dialog.getByRole('button', { name: 'Sign in' }).click()
  await until('the page', async () => (await active())?.title === 'Unlocked page')
})
await check('a PDF opens in the tab', async () => {
  await send({ type: 'go', url: `${site}/file.pdf` })
  await until('the viewer', () => inset.app.evaluate(({ webContents }) => webContents.getAllWebContents().some((x) => x.mainFrame.framesInSubtree.some((frame) => frame.url.startsWith('chrome-extension://')))))
  assert.equal((await state()).downloads.length, 0)
  await wait(1200)
  inset.shot('pdf')
})
await check('a page can be printed to a file', async () => {
  const page = await visit(`${site}/two`, 'Second page')
  const size = await inset.app.evaluate(async ({ webContents }, url) => (await webContents.getAllWebContents().find((x) => x.getURL() === url)!.printToPDF({})).length, page.url())
  assert.ok(size > 1000)
})
await check('passwords are saved with the keyring and filled only on the exact site', async () => {
  const { passwordsSafe } = await state()
  if (!passwordsSafe) return console.log('NOT RUN saved passwords: no keyring here')
  let page = await visit(`${site}/login`, 'Login page')
  assert.equal(await button(/assword/).count(), 0)
  await send({ type: 'savePasswords', on: true })
  await page.fill('#u', 'ann')
  await page.fill('#p', 'hunter-zq')
  await choose('Passwords', 1)
  await until('the login', async () => (await state()).passwords.length === 1)
  assert.ok(!JSON.stringify(await state()).includes('hunter-zq'))
  await until('the file', () => existsSync(join(data, 'inset/passwords.json')))
  assert.ok(!readFileSync(join(data, 'inset/passwords.json'), 'utf8').includes('hunter-zq'))
  await page.reload()
  await choose('Fill in a saved password', 1)
  await until('the fill', async () => (await page.inputValue('#p')) === 'hunter-zq' && (await page.inputValue('#u')) === 'ann')
  page = await visit(`http://evil.localhost:${port}/login`, 'Login page')
  await button('Passwords').waitFor()
  assert.equal((await state()).logins, 0)
  await wait(300)
  assert.equal(await page.inputValue('#p'), '')
})
await check('a private window leaves nothing on disk', async () => {
  inset.tool('key', 'ctrl+shift+n')
  const ui = await until('the private window', () => inset.app.windows().filter((page) => page.url().startsWith('inset-ui://')).find((page) => page !== inset.ui))
  await watch(ui)
  await until('private', async () => (await state(ui))?.private)
  assert.equal((await state(ui)).agent.available, false)
  const page = await visit(`${site}/${marker}`, `${marker} title`, ui)
  await until('storage', () => page.evaluate((name) => document.cookie.includes(name) && !!localStorage.getItem(name), marker))
  await wait(1200)
  inset.shot('private')
  assert.ok(!JSON.stringify((await state()).recent).includes(marker))
  await send({ type: 'blockHere', on: false }, ui)
  await until('the shield', async () => !(await state(ui)).blocksHere)
  await visit(`${site}/${marker}`, `${marker} title`, ui)
  await page.evaluate(() => Object.assign(document.createElement('a'), { href: 'data:text/plain,hi', download: 'inset-private-test.txt' }).click())
  await until('the download', async () => (await state(ui)).downloads.length === 1)
  assert.equal((await state()).downloads.length, 0)
  assert.deepEqual((await state()).settings.unblocked, [])
  await send({ type: 'closeWindow' }, ui)
  await until('it to close', () => ui.isClosed())
  await wait(800)
  const found = execFileSync('sh', ['-c', 'grep -rlai -- "$1" "$2" || true', 'sh', marker, data], { encoding: 'utf8' }).trim()
  assert.equal(found, '')
})
await check('tabs come back after a crash', async () => {
  await visit(`${site}/two`, 'Second page')
  await wait(700)
  const { pid } = inset.app.process()
  inset.app.process().kill('SIGKILL')
  await until('it to die', () => !existsSync(`/proc/${pid}`))
  await wait(500)
  await start()
  await until('the tab', async () => (await state()).tabs.some((tab) => tab.title === 'Second page'))
  assert.equal((await state()).crashed, false)
})
await check('with reopening off, a crash offers the tabs instead', async () => {
  await send({ type: 'restoreTabs', on: false })
  await wait(700)
  const { pid } = inset.app.process()
  inset.app.process().kill('SIGKILL')
  await until('it to die', () => !existsSync(`/proc/${pid}`))
  await wait(500)
  await start()
  assert.ok(!(await state()).tabs.some((tab) => tab.title === 'Second page'))
  await button('Reopen my tabs').click()
  await until('the second window', () => inset.app.windows().filter((page) => page.url().startsWith('inset-ui://')).length === 2)
  await inset.close()
})
await check('without a keyring it refuses to save passwords', async () => {
  await start(['--password-store=basic'])
  assert.equal((await state()).passwordsSafe, false)
  await send({ type: 'openPage', page: 'settings' })
  assert.ok(await inset.ui.getByRole('checkbox', { name: /Save passwords/ }).isDisabled())
  await inset.ui.getByText('no system keyring').waitFor()
  await inset.close()
})
forget(data)
server.close()
console.log(failed ? `everyday: ${failed} FAILED` : 'everyday: all passed')
process.exit(failed ? 1 : 0)
