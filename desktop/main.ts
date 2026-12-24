import { app, ipcMain, Menu, net, protocol, session, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { existsSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { pathToFileURL } from 'node:url'
import { toUrl } from '../src/shell/url.ts'
import { Browser } from './browser.ts'
import { parseCommand } from './shared.ts'

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ')

const folder = import.meta.dirname
const packed = app.isPackaged
const test = packed ? undefined : process.env.INSET_TEST
const agentRate = __AGENT_RATE__

declare const __AGENT_RATE__: string

process.on('uncaughtException', (error) => console.error(error))
if (packed && process.argv.slice(1).some((arg) => /^-.*sandbox/i.test(arg))) {
  console.error('Inset does not run without its sandbox.')
  app.exit(1)
}
app.enableSandbox()
app.setName('Inset')
if (test) app.setPath('userData', test)
if (process.platform === 'linux') app.setDesktopName('inset-browser.desktop')
if (process.env.INSET_LAUNCHER) {
  if (process.env.INSET_CACHE_HOME === undefined) delete process.env.XDG_CACHE_HOME
  else process.env.XDG_CACHE_HOME = process.env.INSET_CACHE_HOME
  delete process.env.INSET_LAUNCHER
  delete process.env.INSET_CACHE_HOME
}
app.on('session-created', (created) => {
  created.setSpellCheckerLanguages([])
  created.setSpellCheckerEnabled(false)
})
protocol.registerSchemesAsPrivileged([{ scheme: 'inset-ui', privileges: { standard: true, secure: true } }])
app.userAgentFallback = app.userAgentFallback.replace(/ (Electron|Inset|inset-browser)\/\S+/gi, '')

const urlsIn = (args: string[]) => args.filter((arg) => /^https?:\/\//i.test(arg)).flatMap((arg) => toUrl(arg) ?? [])

function serveInterface() {
  const ui = session.fromPartition('inset-ui')
  const root = join(folder, 'ui')
  ui.protocol.handle('inset-ui', async (request) => {
    const { host, pathname } = new URL(request.url)
    const path = normalize(join(root, decodeURIComponent(pathname)))
    if (host !== 'app' || !path.startsWith(root + '/') || !existsSync(path)) return new Response('', { status: 404 })
    const file = await net.fetch(pathToFileURL(path).href)
    const headers = new Headers(file.headers)
    headers.set('content-security-policy', policy)
    headers.set('x-content-type-options', 'nosniff')
    return new Response(file.body, { headers })
  })
  ui.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !/^(inset-ui|devtools|data):/.test(details.url) }))
  ui.setPermissionRequestHandler((_, _permission, callback) => callback(false))
  ui.setPermissionCheckHandler(() => false)
}

function listen(browser: Browser) {
  const from = ({ sender, senderFrame }: IpcMainEvent | IpcMainInvokeEvent) =>
    senderFrame && !senderFrame.parent ? browser.windows.find((window) => window.isUi(sender, senderFrame.url)) : undefined
  ipcMain.on('command', (event, input: unknown) => {
    const command = parseCommand(input)
    const window = from(event)
    if (command && window) window.handle(command)
  })
  ipcMain.handle('history', (event, query: unknown) =>
    from(event) && typeof query === 'string' ? browser.history.search(query.slice(0, 200)) : [],
  )
  ipcMain.handle('bookmarks', (event, query: unknown) =>
    from(event) && typeof query === 'string' ? browser.bookmarks.search(query.slice(0, 200)) : [],
  )
  ipcMain.handle('sources', (event) => (from(event) ? browser.importer.sources() : []))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  let browser: Browser | undefined
  let closing = false
  const waiting = urlsIn(process.argv.slice(1))
  app.on('second-instance', (_, args) => {
    const urls = urlsIn(args.slice(1))
    if (urls.length) urls.forEach((url) => browser?.openUrl(url))
    else browser?.openWindow()
  })
  app.on('open-url', (event, url) => {
    event.preventDefault()
    for (const safe of urlsIn([url])) browser ? browser.openUrl(safe) : waiting.push(safe)
  })
  app.on('web-contents-created', (_, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
  app.on('certificate-error', (event, _contents, _url, _error, _certificate, callback) => {
    event.preventDefault()
    callback(false)
  })
  app.on('login', (event, contents, { url }, auth, callback) => {
    event.preventDefault()
    if (!contents || !browser?.signIn(contents, url, auth, callback)) callback()
  })
  app.on('activate', () => {
    if (browser && !browser.windows.length) browser.openWindow()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('before-quit', (event) => {
    if (closing || !browser) return
    event.preventDefault()
    closing = true
    void browser.quit().finally(() => app.quit())
  })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => app.quit())

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(
      process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null,
    )
    serveInterface()
    browser = new Browser({
      data: join(app.getPath('userData'), 'inset'),
      server: test && process.env.INSET_TEST_SERVER
        ? process.env.INSET_TEST_SERVER
        : packed
          ? join(process.resourcesPath, 'llama', 'llama-server')
          : join(folder, '../../vendor/llama/llama-server'),
      rate: agentRate,
      lists: join(folder, 'blocker.bin'),
      icon: packed ? join(process.resourcesPath, 'icon.png') : join(folder, '../../desktop/package/icon.png'),
      modelFile: test && process.env.INSET_TEST_MODEL,
      model: test && process.env.INSET_TEST_DOWNLOAD ? JSON.parse(process.env.INSET_TEST_DOWNLOAD) : undefined,
    })
    listen(browser)
    browser.start(waiting)
  })
}
