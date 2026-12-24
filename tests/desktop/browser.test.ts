import type { State } from '../../desktop/shared.ts'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { descendants } from '../../agent/tests/processes.ts'
import { display, forget, freshData, launch, until, wait, type App } from './lib.ts'
import { startPages, startUntrusted } from './pages.ts'

const site = await startPages()
const number = await display()
const data = freshData()
const part = process.argv[2]
let group = 'tabs'
let failed = 0
let inset: App

const check = async (name: string, run: () => Promise<unknown>) => {
  if (part && part !== group) return
  try {
    await run()
    console.log('PASS', name)
  } catch (error) {
    failed++
    console.log('FAIL', name, '|', String((error as Error).message).split('\n').slice(0, 16).join(' '))
    try {
      inset.shot(`fail-${name.replace(/\W+/g, '-').slice(0, 40)}`)
    } catch {
      return
    }
  }
}
const key = (combo: string) => inset.tool('key', '--clearmodifiers', combo)
const click = (x: number, y: number, button = 1) => inset.tool('mousemove', x, y, 'click', button)
const page = (part: string) => until(part, () => inset.app.windows().find((other) => other.url().includes(part)))
const title = (text: string) => until(`title ${text}`, async () => (await rows()).some((row) => row.includes(text)))
const rows = () => inset.ui.locator('nav [aria-label="Tabs"] li, nav ul li').allInnerTexts()
const current = () => inset.ui.locator('nav [aria-current="page"]').first().innerText()
const address = () => inset.ui.getByRole('combobox', { name: 'Address' })
const go = async (text: string) => {
  key('ctrl+l')
  await until('address focus', () => address().evaluate((node) => node === document.activeElement))
  inset.tool('type', '--delay', '4', text)
  await until('typed text', async () => (await address().inputValue()) === text)
  key('Return')
}
const hole = async () => (await inset.ui.locator('main').boundingBox())!
const inPage = async (x: number, y: number, button = 1) => {
  const box = await hole()
  click(Math.round(box.x + x), Math.round(box.y + y), button)
}

inset = await launch(number, { data, args: ['--use-fake-device-for-media-stream'] })
await inset.ui.getByRole('button', { name: 'Skip' }).click()
await until('new tab focus', () => inset.ui.getByRole('main').getByRole('combobox').evaluate((node) => node === document.activeElement))

await check('typing an address opens the site and gives it keyboard focus', async () => {
  await go(`127.0.0.1:${site.port}/`)
  await title('Home page')
  assert.equal(await address().inputValue(), '127.0.0.1')
  await inPage(100, 340)
  inset.tool('type', 'hello')
  await until('typed into page', async () => (await (await page(`${site.port}/`)).inputValue('#box')) === 'hello')
})
await check('the site icon is shown', () =>
  until('icon', () => inset.ui.locator('nav img[src^="data:image/png"]').count()),
)
await check('the page fills its pane and shrinks when the agent pane opens', async () => {
  const tab = await page(`${site.port}/`)
  const before = await tab.evaluate(() => innerWidth)
  assert.ok(Math.abs(before - (await hole()).width) <= 2, `${before} is not the pane width`)
  key('alt+j')
  await until('narrower page', async () => (await tab.evaluate(() => innerWidth)) < before - 300)
  inset.shot('browsing-agent-pane')
  key('alt+j')
  await until('full page', async () => (await tab.evaluate(() => innerWidth)) === before)
})
await check('links, back, forward and reload work', async () => {
  await inPage(80, 155)
  await title('Second page')
  key('alt+Left')
  await title('Home page')
  key('alt+Right')
  await title('Second page')
  const seen = site.log.filter((x) => x.path === '/two').length
  key('ctrl+r')
  await until('reload', () => site.log.filter((x) => x.path === '/two').length > seen)
  await inset.ui.getByRole('button', { name: 'Back' }).click()
  await title('Home page')
})
await check('a link to a new tab opens beside it', async () => {
  await inPage(80, 215)
  await until('new tab', async () => (await rows()).filter((row) => row.includes('Second page')).length === 1)
  assert.match(await current(), /Second page/)
})
await check('closing and reopening a tab keeps its history', async () => {
  key('ctrl+w')
  await until('closed', async () => !(await rows()).some((row) => row.includes('Second page')))
  key('ctrl+shift+t')
  await title('Second page')
})
await check('switching tabs by keyboard', async () => {
  key('ctrl+1')
  await until('first tab', async () => /Home page/.test(await current()))
  key('ctrl+Tab')
  await until('next tab', async () => /Second page/.test(await current()))
  key('ctrl+1')
})
await check('find in page counts matches', async () => {
  key('ctrl+f')
  const find = inset.ui.getByRole('textbox', { name: 'Find in page' })
  await find.waitFor()
  await until('find focus', () => find.evaluate((node) => node === document.activeElement))
  inset.tool('type', 'apple')
  await until('count', async () => /1 of 3/.test(await inset.ui.locator('form[role=search]').innerText()))
  key('Return')
  await until('next match', async () => /2 of 3/.test(await inset.ui.locator('form[role=search]').innerText()))
  inset.shot('find')
  key('Escape')
  await until('find closed', async () => !(await find.count()))
})
await check('zoom in, out and reset', async () => {
  const tab = await page(`${site.port}/`)
  const width = await tab.evaluate(() => innerWidth)
  key('ctrl+equal')
  await until('zoomed', async () => (await tab.evaluate(() => innerWidth)) < width)
  key('ctrl+0')
  await until('reset', async () => (await tab.evaluate(() => innerWidth)) === width)
})
await check('a download is saved and listed', async () => {
  const target = join(homedir(), 'Downloads')
  const folder = await inset.app.evaluate(({ app }, data) => {
    app.setPath('downloads', data)
    return app.getPath('downloads')
  }, data)
  assert.notEqual(folder, target)
  await inPage(60, 275)
  await until('file', () => existsSync(join(data, 'report.bin')) && statSync(join(data, 'report.bin')).size === 300_000)
  key('ctrl+j')
  await until('listed', async () => /report\.bin[\s\S]*300 KB|report\.bin[\s\S]*0\.3 MB/.test(await inset.ui.locator('main').innerText()))
  inset.shot('downloads')
  key('ctrl+w')
})
await check('group and name a tab', async () => {
  const ids = await inset.ui.evaluate(
    () => new Promise<string[]>((resolve) => {
      window.inset.onState((state) => resolve(state.tabs.map((tab) => tab.id)))
      window.inset.send({ type: 'ready' })
    }),
  )
  await inset.ui.evaluate((id) => window.inset.send({ type: 'setGroup', id, group: 'Work' }), ids[1]!)
  await until('group', async () => /Work/.test(await inset.ui.locator('nav').innerText()))
})
await check('tabs come back after a restart, and nothing is left running', async () => {
  const before = await rows()
  const pid = inset.app.process().pid!
  const children = descendants(pid).map((child) => child.pid)
  assert.ok(children.length > 3)
  await inset.close()
  await until('no processes', () => children.every((child) => !existsSync(`/proc/${child}`)), 5000)
  inset = await launch(number, { data })
  await until('same tabs', async () => (await rows()).join() === before.join())
  assert.match(await inset.ui.locator('nav').innerText(), /Work/)
  key('ctrl+1')
  await until('restored page', () => inset.app.windows().some((other) => other.url().includes(String(site.port))))
  assert.ok(existsSync(join(data, 'inset', 'history.json')))
  assert.equal(statSync(join(data, 'inset', 'history.json')).mode & 0o77, 0)
})
await check('clearing data empties history and cookies', async () => {
  await inset.ui.getByRole('button', { name: 'Settings' }).click()
  await inset.ui.getByRole('button', { name: 'Clear data' }).click()
  await inset.ui.locator('dialog').getByRole('button', { name: 'Clear data' }).click()
  await until('cleared', () => JSON.parse(readFileSync(join(data, 'inset', 'history.json'), 'utf8')).length === 0)
})

group = 'pages'
if (part === group) {
  await go(`127.0.0.1:${site.port}/`)
  await title('Home page')
}
await check('full screen covers the window and Escape leaves it', async () => {
  await inPage(80, 400)
  const tab = await page(`${site.port}/`)
  await until('full screen', async () => (await tab.evaluate(() => innerWidth)) >= 1430)
  await wait(400)
  inset.shot('full-screen')
  key('Escape')
  await until('left full screen', async () => (await tab.evaluate(() => innerWidth)) < 1300)
})
await check('the camera is denied until allowed', async () => {
  await inPage(80, 460)
  const bar = inset.ui.getByRole('alert')
  await until('question', async () => /127\.0\.0\.1:\d+ wants to use your camera/.test(await bar.innerText()))
  inset.shot('permission')
  await bar.getByRole('button', { name: "Don't allow" }).click()
  await title('camera NotAllowedError')
})
await check('a popup you asked for opens and stays linked', async () => {
  await inPage(80, 520)
  await title('Child page')
  await title('popup linked')
  key('ctrl+w')
})
await check('a page that never loads does not lend its address to another page', async () => {
  const seen = () => inset.ui.evaluate(() => (window as unknown as { seen: State }).seen)
  await inset.ui.evaluate(() => {
    window.inset.onState((state) => ((window as unknown as { seen: State }).seen = state))
    window.inset.send({ type: 'ready' })
  })
  await go(`127.0.0.1:${site.port}/spoof`)
  await title('Spoof page')
  await go(`127.0.0.1:${site.port}/nothing`)
  await wait(500)
  const typed = await seen()
  assert.match(typed.tabs.find((tab) => tab.id === typed.activeId)!.url, /\/spoof$/)
  await inPage(100, 100)
  await title('spoof written')
  const { tabs, activeId } = await seen()
  assert.equal(tabs.find((tab) => tab.id === activeId)!.url, 'about:blank')
  assert.ok(!tabs.some((tab) => tab.url.includes('/nothing')))
  key('ctrl+w')
})
await check('a popup you did not ask for is stopped', async () => {
  await go(`127.0.0.1:${site.port}/autopop`)
  await title('Auto popup')
  await until('blocked note', async () => /stopped this page from opening/.test(await inset.ui.locator('body').innerText()), 6000)
  assert.ok(!(await rows()).some((row) => row.includes('Child page')))
  await inset.ui.getByRole('button', { name: 'Dismiss' }).click()
})
await check('a mail link asks before opening another app', async () => {
  await go(`127.0.0.1:${site.port}/two`)
  await until('second page', async () => /Second page/.test(await current()))
  await (await page('/two')).evaluate(() => (document.querySelector('#mail') as HTMLElement).click())
  await until('question', async () => /wants to open another app/.test(await inset.ui.getByRole('alert').innerText()), 4000)
  await inset.ui.getByRole('button', { name: "Don't allow" }).click()
})
await check('a site that does not exist gets a clear page', async () => {
  await go('no-such-site.invalid')
  await until('error page', async () => /no-such-site\.invalid couldn't be found/.test(await inset.ui.locator('main').innerText()))
  inset.shot('error')
  key('ctrl+l')
  await until('address focus', () => address().evaluate((node) => node === document.activeElement))
})
await check('suggestions appear above the page', async () => {
  await go(`127.0.0.1:${site.port}/`)
  await title('Home page')
  key('ctrl+l')
  await until('address focus', () => address().evaluate((node) => node === document.activeElement))
  inset.tool('type', 'secon')
  await inset.ui.getByRole('listbox').waitFor()
  await wait(400)
  inset.shot('suggestions')
  await until('known site', async () => /\/two/.test(await inset.ui.getByRole('option').first().innerText()))
  key('Escape')
  key('Escape')
})
await check('the right-click menu opens', async () => {
  await inPage(500, 600, 3)
  await wait(500)
  inset.shot('page-menu')
  key('Escape')
  await wait(400)
})
await check('history lists and searches visits', async () => {
  key('ctrl+h')
  await until('history', async () => /Home page/.test(await inset.ui.locator('main').innerText()))
  await inset.ui.getByRole('searchbox', { name: 'Search history' }).fill('second')
  await until('filtered', async () => {
    const text = await inset.ui.locator('main').innerText()
    return /Second page/.test(text) && !/Home page/.test(text)
  })
  inset.shot('history')
  key('ctrl+w')
})
await check('a second window opens and closes on its own', async () => {
  key('ctrl+n')
  await until('window', () => inset.app.windows().filter((other) => other.url().startsWith('inset-ui:')).length === 2)
  await inset.app.windows().filter((other) => other.url().startsWith('inset-ui:')).at(-1)!.evaluate(() => window.inset.send({ type: 'closeWindow' }))
  await until('window closed', () => inset.app.windows().filter((other) => other.url().startsWith('inset-ui:')).length === 1)
})
await check('settings change the theme', async () => {
  await inset.ui.getByRole('button', { name: 'Settings' }).click()
  await inset.ui.getByRole('radio', { name: 'Dark' }).click()
  await until('dark', async () => (await inset.ui.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)))
  await wait(300)
  inset.shot('settings-dark')
  assert.equal(await inset.ui.getByRole('checkbox', { name: /Save passwords/ }).isChecked(), false)
  assert.equal(await inset.ui.getByRole('button', { name: /password for/ }).count(), 0)
  await inset.ui.getByRole('radio', { name: 'Light' }).click()
})

group = 'guards'
await check('a certificate that cannot be trusted stops the page', async () => {
  const untrusted = await startUntrusted(data)
  await go(`https://127.0.0.1:${untrusted.port}/`)
  const main = inset.ui.locator('main')
  await until('warning', async () => /isn't private/.test(await main.innerText()))
  assert.equal(await main.getByRole('button', { name: 'Reload' }).count(), 0)
  assert.equal(untrusted.asked(), 0)
  inset.shot('certificate')
  untrusted.close()
})
await check('a page with unsaved work asks before it is left', async () => {
  await go(`127.0.0.1:${site.port}/unsaved`)
  await title('Unsaved page')
  await inPage(100, 160)
  inset.tool('type', 'draft')
  await until('typed', async () => (await (await page('/unsaved')).inputValue('#box')) === 'draft')
  await go(`127.0.0.1:${site.port}/two`)
  await wait(900)
  inset.shot('unsaved')
  key('Escape')
  await wait(500)
  assert.match(await current(), /Unsaved page/)
  assert.equal(await (await page('/unsaved')).inputValue('#box'), 'draft')
  await go(`127.0.0.1:${site.port}/two`)
  await wait(900)
  key('Tab')
  key('Return')
  await title('Second page')
})
await check('a page can ask yes or no', async () => {
  await go(`127.0.0.1:${site.port}/alert`)
  await title('Alert page')
  ;(await page('/alert')).on('dialog', () => {})
  await inPage(80, 160)
  await wait(900)
  inset.shot('confirm')
  key('Return')
  await title('answer true')
})
await check('a pinned site stays pinned after a restart', async () => {
  const id = await inset.ui.evaluate(
    () => new Promise<string>((resolve) => {
      window.inset.onState((state) => resolve(state.activeId!))
      window.inset.send({ type: 'ready' })
    }),
  )
  await inset.app.evaluate(({ Menu }) => {
    const build = Menu.buildFromTemplate
    Menu.buildFromTemplate = (items) => {
      items.find((item) => item.label === 'Pin tab')?.click?.(undefined as never, undefined, undefined as never)
      Menu.buildFromTemplate = build
      return { popup() {} } as never
    }
  })
  await inset.ui.evaluate((id) => window.inset.send({ type: 'tabMenu', id }), id)
  const pinned = () => inset.ui.evaluate(
    () => new Promise<string[]>((resolve) => {
      window.inset.onState((state) => resolve(state.tabs.filter((tab) => tab.pinned).map((tab) => tab.url)))
      window.inset.send({ type: 'ready' })
    }),
  )
  await until('pinned', async () => (await pinned()).some((url) => url.endsWith('/alert')))
  inset.shot('pinned')
  await inset.close()
  inset = await launch(number, { data })
  await until('still pinned', async () => (await pinned()).some((url) => url.endsWith('/alert')))
})
await check('the interface is separate from web pages', async () => {
  key('ctrl+1')
  const web = await page(String(site.port))
  assert.deepEqual(await web.evaluate(() => [typeof (window as never as { inset?: unknown }).inset, typeof (globalThis as { require?: unknown }).require, typeof (globalThis as { process?: unknown }).process]), ['undefined', 'undefined', 'undefined'])
  const kinds = await inset.app.evaluate(({ webContents }) => webContents.getAllWebContents().map((contents) => {
    const { sandbox, contextIsolation, nodeIntegration } = (contents as never as { getLastWebPreferences(): Electron.WebPreferences }).getLastWebPreferences()
    return { web: /^https?:/.test(contents.getURL()), sandbox, contextIsolation, nodeIntegration, preloads: contents.session.getPreloadScripts().length }
  }))
  assert.ok(kinds.some((kind) => kind.web))
  for (const kind of kinds) assert.deepEqual([kind.sandbox, kind.contextIsolation, !!kind.nodeIntegration, kind.preloads], [true, true, false, 0])
  assert.equal(await inset.ui.evaluate(() => typeof (window as never as { inset?: unknown }).inset), 'object')
})
await inset.close().catch((error) => {
  failed++
  console.log('FAIL quit |', error.message)
})
site.close()
forget(data)
rmSync('out/shots/.tmp', { force: true, recursive: true })
console.log(failed ? `browser ${part ?? ''}: ${failed} FAILED` : `browser ${part ?? ''}: all passed`)
process.exitCode = failed ? 1 : 0
process.exit()
