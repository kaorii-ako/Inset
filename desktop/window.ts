import { app, BaseWindow, clipboard, dialog, Menu, shell, WebContentsView, type AuthInfo, type Input, type NavigationEntry, type Session, type WebContents } from 'electron'
import { join } from 'node:path'
import { hostOf, isInternal, newTabUrl, toUrl } from '../src/shell/url.ts'
import type { Browser } from './browser.ts'
import { askKinds } from './answer.ts'
import { keyCommand, type KeyCommand } from './keys.ts'
import { siteName } from './blocker.ts'
import { loginSite } from './passwords.ts'
import { Downloads, pagePreferences, webPreferences, webSession } from './session.ts'
import type { Asking, SignIn, Command, PageError, Signal, State, TabInfo } from './shared.ts'

const mac = process.platform === 'darwin'
const uiUrl = 'inset-ui://app/index.html'
const fullScreenNoteMs = 4000
const gestureMs = 1500

export type SavedTab = { url: string; title: string; image?: string; pinned?: boolean; group?: string; entries?: NavigationEntry[]; at?: number }
export type SavedWindow = {
  width: number
  height: number
  maximized: boolean
  sidebarCollapsed: boolean
  agentWidth: number
  active: number
  tabs: SavedTab[]
}

export type Tab = Omit<TabInfo, 'canGoBack' | 'canGoForward'> & {
  view?: WebContentsView
  saved?: { entries: NavigationEntry[]; index: number }
  usedAt: number
  going?: string
  agent: boolean
}

let nextTab = 1
let nextPrivate = 1

const errorKinds: [PageError['kind'], RegExp][] = [
  ['blocked', /BLOCKED_BY_CLIENT/],
  ['certificate', /CERT|SSL/],
  ['offline', /INTERNET_DISCONNECTED|NETWORK_CHANGED/],
  ['address', /NAME_NOT_RESOLVED|ADDRESS_INVALID|INVALID_URL/],
  ['refused', /REFUSED|UNREACHABLE|RESET|CLOSED|EMPTY_RESPONSE/],
  ['slow', /TIMED_OUT/],
]

export class Window {
  readonly base: BaseWindow
  readonly ui: WebContentsView
  tabs: Tab[] = []
  activeId?: string
  #browser: Browser
  #hole = { x: 0, y: 0, width: 0, height: 0 }
  #overlay = false
  #pageFullScreen = false
  #closed: SavedTab[] = []
  #found?: { at: number; of: number }
  #asking: (Asking & { tabId: string; answer: (yes: boolean) => void })[] = []
  #signIns: (SignIn & { tabId: string; answer: (name?: string, password?: string) => void })[] = []
  #popup?: { url: string; tabId: string }
  #push?: NodeJS.Immediate
  #sidebarCollapsed: boolean
  agentOpen = false
  askOpen = false
  #agentWidth: number

  readonly private: boolean
  readonly downloads: Downloads
  #shields = new Map<string, boolean>()
  readonly web: Session
  #grants = new Set<string>()

  constructor(browser: Browser, saved?: Partial<SavedWindow>, isPrivate = false) {
    this.#browser = browser
    this.private = isPrivate
    this.downloads = isPrivate ? new Downloads(() => this.changed()) : browser.downloads
    this.web = isPrivate ? this.#privateSession() : browser.web
    this.#sidebarCollapsed = saved?.sidebarCollapsed ?? false
    this.#agentWidth = saved?.agentWidth ?? 380
    this.base = new BaseWindow({
      width: saved?.width ?? 1440,
      height: saved?.height ?? 900,
      minWidth: 800,
      minHeight: 500,
      title: app.getName(),
      show: false,
      ...(mac ? { titleBarStyle: 'hiddenInset' as const } : { frame: false }),
    })
    this.ui = new WebContentsView({
      webPreferences: { ...webPreferences, partition: 'inset-ui', preload: join(import.meta.dirname, 'preload.cjs') },
    })
    this.ui.setBackgroundColor('#00000000')
    this.base.contentView.addChildView(this.ui)
    this.#guardUi()
    if (saved?.maximized) this.base.maximize()
    for (const event of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const) {
      this.base.on(event as 'resize', () => {
        this.layout()
        this.changed()
      })
    }
    this.base.on('focus', () => browser.focused(this))
    this.base.once('closed', () => {
      const { tabs } = this
      this.tabs = []
      browser.windowClosed(this, tabs)
      for (const tab of tabs) if (tab.view && !tab.view.webContents.isDestroyed()) tab.view.webContents.close()
      if (!this.ui.webContents.isDestroyed()) this.ui.webContents.close()
      if (this.private) void Promise.all([this.web.clearStorageData(), this.web.clearCache(), this.web.clearAuthCache()]).catch(() => {})
    })
    for (const tab of saved?.tabs ?? []) this.#restore(tab)
    this.activeId = this.tabs[saved?.active ?? 0]?.id
    this.layout()
    void this.ui.webContents.loadURL(uiUrl)
  }

  get active() {
    return this.tabs.find((tab) => tab.id === this.activeId)
  }

  #blocksOn(site: string) {
    const { blockAds, unblocked } = this.#browser.settings.value
    return blockAds && (this.#shields.get(site) ?? !unblocked.includes(site))
  }

  #privateSession(): Session {
    const web = webSession(`private-${nextPrivate++}`, {
      granted: (site, permission) => this.#grants.has(`${site} ${permission}`),
      ask: (contents, site, permission) => this.ask(contents, site, permission),
    })
    this.downloads.watch(web)
    this.#browser.blocker.watch(web, (site) => !this.#blocksOn(site))
    return web
  }

  askSignIn(contents: WebContents, url: string, { host, port, realm, isProxy }: AuthInfo, answer: (name?: string, password?: string) => void) {
    const tab = this.tabs.find((other) => other.view?.webContents === contents)
    const origin = (address = '') => (URL.canParse(address) ? new URL(address).origin : '')
    if (!tab || tab.agent || (!isProxy && origin(url) !== origin(tab.going ?? tab.url))) return false
    const id = Math.floor(Math.random() * 1e9)
    this.#signIns.push({
      id,
      site: isProxy ? `${host}:${port}` : new URL(url).host,
      realm: realm.slice(0, 100),
      secure: url.startsWith('https:') && !isProxy,
      proxy: isProxy,
      tabId: tab.id,
      answer: (name, password) => {
        this.#signIns = this.#signIns.filter((other) => other.id !== id)
        answer(name, password)
        this.changed()
      },
    })
    this.changed()
    return true
  }

  #guardUi() {
    const { webContents: contents } = this.ui
    contents.on('will-navigate', (event) => event.preventDefault())
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('before-input-event', (event, input) => this.#onKey(event, input))
    contents.on('context-menu', (_, { isEditable, selectionText }) => {
      if (!isEditable && !selectionText) return
      Menu.buildFromTemplate([{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }]).popup()
    })
  }

  isUi(contents: WebContents, frameUrl: string) {
    return contents === this.ui.webContents && frameUrl.startsWith('inset-ui://app/')
  }

  signal(signal: Signal, detail?: string) {
    this.ui.webContents.focus()
    this.ui.webContents.send('signal', signal, detail)
  }

  layout() {
    if (this.base.isDestroyed()) return
    const { width, height } = this.base.getContentBounds()
    this.ui.setBounds({ x: 0, y: 0, width, height })
    const active = this.active
    for (const { id, view, error } of this.tabs) view?.setVisible(id === active?.id && !error)
    if (active?.view && !active.error) {
      active.view.setBounds(this.#pageFullScreen ? { x: 0, y: 0, width, height } : this.#hole)
      active.view.setBorderRadius(this.#pageFullScreen ? 0 : 9)
      this.base.contentView.addChildView(this.#overlay && !this.#pageFullScreen ? this.ui : active.view)
    }
  }

  changed() {
    this.#browser.saveSession()
    this.#push ??= setImmediate(() => {
      this.#push = undefined
      if (!this.base.isDestroyed()) this.ui.webContents.send('state', this.state())
    })
  }

  state(): State {
    const active = this.active
    const { settings, history } = this.#browser
    const { downloads } = this
    return {
      ...this.#browser.agentState(this.private),
      tabs: this.tabs.map(({ view, saved, usedAt, going, agent, ...tab }) => {
        const contents = view?.webContents
        return {
          ...tab,
          canGoBack: contents ? contents.navigationHistory.canGoBack() : !!saved && saved.index > 0,
          canGoForward: contents ? contents.navigationHistory.canGoForward() : !!saved && saved.index < saved.entries.length - 1,
        }
      }),
      activeId: this.activeId,
      recent: history.recent(),
      downloads: downloads.list,
      asking: this.#asking.map(({ id, site, permission }) => ({ id, site, permission }))[0],
      popup: this.#popup?.url,
      found: this.#found,
      zoom: active?.view ? Math.round(active.view.webContents.getZoomFactor() * 100) : 100,
      fullScreen: this.base.isFullScreen(),
      maximized: this.base.isMaximized(),
      sidebarCollapsed: this.#sidebarCollapsed,
      agentOpen: this.agentOpen,
      askOpen: this.askOpen,
      ask: this.private ? { status: 'idle', title: '', asked: '', parts: [], cut: false } : this.#browser.asker.info,
      setup: this.#browser.setup.info,
      agentWidth: this.#agentWidth,
      settings: settings.value,
      details: this.#browser.details,
      update: this.#browser.updater.info,
      notice: this.#browser.notice,
      private: this.private,
      ...this.#extras(),
    }
  }

  #extras() {
    const { active } = this
    const { bookmarks, passwords, settings, crashed, canBeDefault, isDefault, imported } = this.#browser
    const [signIn] = this.#signIns.filter((other) => other.tabId === active?.id)
    const page = active && !active.agent ? active.url : ''
    return {
      bookmarked: bookmarks.has(page),
      bookmarks: bookmarks.all.length,
      bar: settings.value.bookmarkBar ? bookmarks.all.filter(({ folder }) => !folder).slice(0, 30) : [],
      folders: bookmarks.folders,
      blocksHere: this.#blocksOn(siteName(page)),
      logins: settings.value.savePasswords ? passwords.for(page).length : 0,
      passwords: passwords.list,
      passwordsSafe: passwords.safe && !passwords.locked,
      signIn: signIn && { id: signIn.id, site: signIn.site, realm: signIn.realm, secure: signIn.secure, proxy: signIn.proxy },
      crashed,
      canBeDefault,
      isDefault,
      imported,
    }
  }

  save(): SavedWindow {
    const { width, height } = this.base.getNormalBounds()
    return {
      width,
      height,
      maximized: this.base.isMaximized(),
      sidebarCollapsed: this.#sidebarCollapsed,
      agentWidth: this.#agentWidth,
      active: Math.max(0, this.tabs.findIndex((tab) => tab.id === this.activeId)),
      tabs: this.tabs.filter((tab) => !tab.agent).map((tab) => this.#savedTab(tab)),
    }
  }

  #savedTab({ url, title, image, pinned, group, view, saved }: Tab): SavedTab {
    const history = view?.webContents.navigationHistory
    const entries = (history?.getAllEntries() ?? saved?.entries ?? []).slice(-50)
    const at = history ? history.getActiveIndex() - (history.length() - entries.length) : saved?.index
    return { url, title, image, pinned, group, entries, at }
  }

  #restore({ url, title, image, pinned = false, group, entries, at }: SavedTab, position = this.tabs.length): Tab {
    const saved = entries?.length ? { entries, index: Math.min(Math.max(at ?? 0, 0), entries.length - 1) } : undefined
    const tab: Tab = { id: `tab-${nextTab++}`, url, title, image, pinned, group, saved, loading: false, blocked: 0, usedAt: 0, agent: false }
    this.tabs.splice(position, 0, tab)
    return tab
  }

  openTab(url: string, { group, background = false, after }: { group?: string; background?: boolean; after?: string } = {}): Tab {
    const at = after ? this.tabs.findIndex((tab) => tab.id === after) + 1 : this.tabs.length
    const tab = this.#restore({ url, title: isInternal(url) ? '' : url, group }, at)
    if (!background) this.activate(tab.id)
    else if (!isInternal(url)) this.#load(tab)
    this.changed()
    return tab
  }

  reveal(id: string) {
    this.activate(id, false)
    if (!this.base.isFocused()) this.base.focus()
  }

  activate(id: string, focus = true) {
    const tab = this.tabs.find((other) => other.id === id)
    if (!tab) return
    if (id !== this.activeId) this.endFind()
    this.activeId = id
    if (!tab.view && !isInternal(tab.url)) this.#load(tab)
    this.layout()
    this.#browser.tabViewed(tab)
    this.changed()
    if (focus) this.#focusActive()
  }

  #focusActive() {
    if (this.base.isDestroyed()) return
    const { view, error } = this.active ?? {}
    ;(view && !error ? view : this.ui).webContents.focus()
  }

  #load(tab: Tab) {
    const view = this.#attach(tab, new WebContentsView({ webPreferences: { ...pagePreferences, session: this.web } }))
    const { saved } = tab
    tab.saved = undefined
    if (saved) void view.webContents.navigationHistory.restore(saved).catch(() => view.webContents.loadURL(tab.url).catch(() => {}))
    else void view.webContents.loadURL(tab.url).catch(() => {})
  }

  #attach(tab: Tab, view: WebContentsView): WebContentsView {
    const contents = view.webContents
    tab.view = view
    view.setVisible(false)
    view.setBackgroundColor('#FFFFFFFF')
    this.base.contentView.addChildView(view, 0)
    const update = (change: Partial<Tab>) => {
      Object.assign(tab, change)
      this.changed()
    }
    contents.on('page-title-updated', (_, title) => {
      update({ title })
      if (!tab.agent && !this.private) this.#browser.history.rename(tab.url, title)
    })
    contents.on('page-favicon-updated', async (_, [icon]) => {
      update({ image: icon && (await this.#browser.favicon(contents.session, icon)) })
    })
    contents.on('did-start-loading', () => update({ loading: true }))
    const showCommitted = () => {
      const history = contents.navigationHistory
      const url = history.getEntryAtIndex(history.getActiveIndex())?.url
      update({ loading: false, ...(url && !tab.error ? { url } : {}) })
    }
    contents.on('did-stop-loading', showCommitted)
    contents.on('did-start-navigation', ({ isMainFrame, isSameDocument, url }) => {
      if (!isMainFrame || isSameDocument) return
      tab.going = url
      tab.blocked = 0
      this.#signIns.filter((ask) => ask.tabId === tab.id).forEach((ask) => ask.answer())
      if (tab.error) {
        update({ error: undefined })
        this.layout()
      }
      this.#asking.filter((ask) => ask.tabId === tab.id).forEach((ask) => ask.answer(false))
    })
    contents.on('did-navigate', (_, url) => {
      update({ url, title: contents.getTitle() || url, image: undefined })
      if (!tab.agent && !this.private) this.#browser.history.visit(url, contents.getTitle())
    })
    contents.on('did-navigate-in-page', (_, url, isMainFrame) => {
      if (isMainFrame) update({ url })
    })
    contents.on('did-fail-load', (_, code, description, url, isMainFrame) => {
      if (!isMainFrame || code === -3) return
      const kind = errorKinds.find(([, pattern]) => pattern.test(description))?.[0] ?? 'other'
      update({ url, title: new URL(url).host || url, error: { kind, code: description }, loading: false })
      this.layout()
      if (tab.id === this.activeId) this.#focusActive()
    })
    contents.on('render-process-gone', (_, { reason }) => {
      if (reason === 'clean-exit') return
      update({ error: { kind: 'crashed', code: reason }, loading: false })
      this.layout()
      if (tab.id === this.activeId) this.#focusActive()
    })
    contents.on('before-input-event', (event, input) => this.#onKey(event, input))
    contents.on('will-navigate', (event) => {
      if (/^(file|inset-ui|devtools|chrome[\w-]*):/i.test(event.url)) event.preventDefault()
    })
    contents.on('found-in-page', (_, { activeMatchOrdinal, matches }) => {
      this.#found = { at: activeMatchOrdinal, of: matches }
      this.changed()
    })
    contents.on('context-menu', (_, params) => this.#pageMenu(tab, contents, params))
    contents.once('destroyed', () => {
      if (this.tabs.includes(tab)) this.#remove(tab)
    })
    if (tab.agent) {
      contents.on('input-event', (_, { type }) => {
        if (/^(mouseDown|rawKeyDown|keyDown|char|gestureTap|touchStart)$/.test(type)) this.#browser.agent.pageUsed(tab)
      })
      contents.setWindowOpenHandler(({ url, postBody }) => {
        if (/^https?:/.test(url) && !postBody) this.#browser.agent.openInAgentTab(url)
        return { action: 'deny' }
      })
      return view
    }
    contents.on('input-event', (_, { type }) => {
      if (['mouseDown', 'mouseUp', 'rawKeyDown', 'keyDown', 'gestureTap', 'touchEnd'].includes(type)) tab.usedAt = Date.now()
    })
    contents.on('will-prevent-unload', (event) => {
      const choice = dialog.showMessageBoxSync(this.base, {
        type: 'question',
        message: 'Leave this page?',
        detail: 'Changes you made may not be saved.',
        buttons: ['Leave', 'Stay'],
        defaultId: 1,
        cancelId: 1,
      })
      if (choice === 0) event.preventDefault()
      else showCommitted()
    })
    contents.on('enter-html-full-screen', () => {
      this.#pageFullScreen = true
      this.base.setFullScreen(true)
      this.layout()
      this.#sayFullScreen(hostOf(tab.url))
    })
    contents.on('leave-html-full-screen', () => {
      this.#pageFullScreen = false
      this.base.setFullScreen(false)
      this.layout()
    })
    contents.setWindowOpenHandler(({ url, disposition }) => {
      if (!/^https?:/.test(url) && url !== 'about:blank' && url !== '') return { action: 'deny' }
      if (Date.now() - tab.usedAt > gestureMs) {
        this.#popup = { url, tabId: tab.id }
        this.changed()
        return { action: 'deny' }
      }
      return {
        action: 'allow',
        createWindow: (options) => {
          const opened = this.#restore({ url: 'about:blank', title: url, group: tab.group }, this.tabs.indexOf(tab) + 1)
          const child = this.#attach(opened, new WebContentsView({ webContents: (options as { webContents?: WebContents }).webContents }))
          if (disposition !== 'background-tab') this.activate(opened.id)
          return child.webContents
        },
      }
    })
    return view
  }

  #sayFullScreen(site: string) {
    const note = new WebContentsView({ webPreferences: { ...webPreferences, focusOnNavigation: false } })
    const width = Math.min(560, this.base.getContentBounds().width)
    note.setBounds({ x: Math.round((this.base.getContentBounds().width - width) / 2), y: 24, width, height: 48 })
    note.setBorderRadius(9)
    const text = `${site || 'This page'} is full screen. Press Esc to leave.`.replace(/[&<>]/g, '')
    void note.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<title>Full screen</title><body style="margin:0;display:grid;place-items:center;height:100vh;background:#141517;color:#ecedee;font:15px system-ui">${text}`)}`)
    this.base.contentView.addChildView(note)
    setTimeout(() => {
      if (!this.base.isDestroyed()) this.base.contentView.removeChildView(note)
      note.webContents.close()
    }, fullScreenNoteMs)
  }

  needsAttention() {
    if (this.base.isDestroyed()) return
    if (this.#pageFullScreen) {
      this.#pageFullScreen = false
      this.base.setFullScreen(false)
      this.layout()
      this.active?.view?.webContents.executeJavaScriptInIsolatedWorld(999, [{ code: 'document.exitFullscreen()' }]).catch(() => {})
    }
    const opened = !this.agentOpen
    this.agentOpen = true
    this.askOpen = false
    this.changed()
    if (opened) this.signal('focusCard')
    if (!this.base.isFocused()) this.base.flashFrame(true)
  }

  addAgentTab(view: WebContentsView, group?: string): Tab {
    const tab = this.#restore({ url: 'about:blank', title: 'Agent tab', group })
    tab.agent = true
    this.#attach(tab, view)
    this.activate(tab.id)
    return tab
  }

  #remove(tab: Tab) {
    const index = this.tabs.indexOf(tab)
    if (index < 0) return
    this.tabs.splice(index, 1)
    if (tab.view) {
      if (!this.base.isDestroyed()) this.base.contentView.removeChildView(tab.view)
      if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close()
    }
    this.#asking.filter((ask) => ask.tabId === tab.id).forEach((ask) => ask.answer(false))
    this.#signIns.filter((ask) => ask.tabId === tab.id).forEach((ask) => ask.answer())
    this.#browser.tabClosed(tab)
    if (this.activeId === tab.id) {
      this.activeId = undefined
      const next = this.tabs[index] ?? this.tabs[index - 1]
      if (next) this.activate(next.id)
      else this.#focusActive()
    }
    this.layout()
    this.changed()
  }

  closeTab(id: string) {
    const tab = this.tabs.find((other) => other.id === id)
    if (!tab) return
    if (!isInternal(tab.url) && !tab.agent) this.#closed = [...this.#closed, this.#savedTab(tab)].slice(-25)
    this.#remove(tab)
  }

  go(url: string) {
    const tab = this.active
    if (!tab || tab.agent) return void this.openTab(url)
    if (isInternal(url)) return
    tab.url = url
    tab.error = undefined
    if (tab.view) void tab.view.webContents.loadURL(url).catch(() => {})
    else this.#load(tab)
    this.layout()
    tab.view?.webContents.focus()
    this.changed()
  }

  openPage(page: string) {
    const url = `inset:${page}`
    const open = this.tabs.find((tab) => tab.url === url)
    if (open && url !== newTabUrl) this.activate(open.id)
    else this.openTab(url)
  }

  endFind() {
    this.#found = undefined
    this.active?.view?.webContents.stopFindInPage('keepSelection')
  }

  ask(contents: WebContents, site: string, permission: string): Promise<boolean> {
    const tab = this.tabs.find((other) => other.view?.webContents === contents)
    if (!tab || tab.agent) return Promise.resolve(false)
    return new Promise((resolve) => {
      const id = Math.floor(Math.random() * 1e9)
      const answer = (yes: boolean) => {
        this.#asking = this.#asking.filter((ask) => ask.id !== id)
        resolve(yes)
        this.changed()
      }
      this.#asking.push({ id, site, permission, tabId: tab.id, answer })
      this.changed()
    })
  }

  #reload() {
    const tab = this.active
    if (!tab?.view) return
    this.#browser.agent.pageUsed(tab)
    tab.error = undefined
    this.layout()
    if (tab.view.webContents.getURL() === tab.url || tab.agent) tab.view.webContents.reload()
    else void tab.view.webContents.loadURL(tab.url).catch(() => {})
  }

  #step(by: 1 | -1) {
    const tab = this.active
    const history = tab?.view?.webContents.navigationHistory
    if (!history) return
    this.#browser.agent.pageUsed(tab)
    if (by < 0 && history.canGoBack()) history.goBack()
    if (by > 0 && history.canGoForward()) history.goForward()
  }

  #zoom(by: number) {
    const contents = this.active?.view?.webContents
    if (!contents) return
    contents.setZoomLevel(by ? Math.min(6, Math.max(-5, contents.getZoomLevel() + Math.sign(by) * 0.5)) : 0)
    this.changed()
  }

  forgetHistory() {
    this.#closed = []
    for (const tab of this.tabs) {
      tab.view?.webContents.navigationHistory.clear()
      tab.saved = undefined
    }
  }

  reopenTab() {
    const last = this.#closed.pop()
    if (last) this.activate(this.#restore(last).id)
  }

  #cycle(by: number) {
    const index = this.tabs.findIndex((tab) => tab.id === this.activeId)
    const next = this.tabs[(index + by + this.tabs.length) % this.tabs.length]
    if (next) this.activate(next.id)
  }

  #onKey(event: Electron.Event, { type, isAutoRepeat, ...input }: Input) {
    if (type !== 'keyDown') return
    const command = keyCommand(input, mac)
    if (!command) return
    event.preventDefault()
    if (!isAutoRepeat || /zoom|Tab$/.test(command)) this.key(command)
  }

  key(command: KeyCommand) {
    const digit = /^tab(\d)$/.exec(command)?.[1]
    if (digit) {
      const tab = digit === '9' ? this.tabs.at(-1) : this.tabs[Number(digit) - 1]
      return tab && this.activate(tab.id)
    }
    switch (command) {
      case 'newTab':
        return void this.openTab(newTabUrl)
      case 'closeTab':
        return this.activeId ? this.closeTab(this.activeId) : this.base.close()
      case 'focusAddress':
        return this.signal('focusAddress')
      case 'find':
        return this.active?.view && this.signal('find')
      case 'reload':
        return this.#reload()
      case 'reopenTab':
        return this.reopenTab()
      case 'newWindow':
        return void this.#browser.openWindow()
      case 'newPrivateWindow':
        return this.#browser.openPrivateWindow()
      case 'bookmark':
        return this.#toggleBookmark()
      case 'bookmarkBar':
        return this.#browser.handle({ type: 'bookmarkBar', on: !this.#browser.settings.value.bookmarkBar }, this)
      case 'nextTab':
        return this.#cycle(1)
      case 'previousTab':
        return this.#cycle(-1)
      case 'back':
        return this.#step(-1)
      case 'forward':
        return this.#step(1)
      case 'zoomIn':
        return this.#zoom(1)
      case 'zoomOut':
        return this.#zoom(-1)
      case 'zoomReset':
        return this.#zoom(0)
      case 'fullScreen':
        return this.base.setFullScreen(!this.base.isFullScreen())
      case 'toggleAgent':
        this.agentOpen = !this.agentOpen
        if (this.agentOpen) this.askOpen = false
        return this.changed()
      case 'toggleSidebar':
        this.#sidebarCollapsed = !this.#sidebarCollapsed
        return this.changed()
      case 'history':
      case 'bookmarks':
      case 'downloads':
        return this.openPage(command)
      case 'devTools':
        return this.active?.view?.webContents.openDevTools({ mode: 'detach' })
      case 'quit':
        return app.quit()
    }
  }

  handle(command: Command) {
    const browser = this.#browser
    const active = this.active
    switch (command.type) {
      case 'ready':
        this.changed()
        if (!this.base.isVisible()) this.base.show()
        if (active) this.activate(active.id)
        return
      case 'newTab':
      case 'back':
      case 'forward':
      case 'reload':
      case 'reopenTab':
      case 'newWindow':
      case 'newPrivateWindow':
      case 'quit':
        return this.key(command.type)
      case 'closeTab':
        return this.closeTab(command.id)
      case 'activate':
        return this.activate(command.id)
      case 'openPage':
        return /^(new-tab|settings|history|bookmarks|downloads)$/.test(command.page) ? this.openPage(command.page) : undefined
      case 'go': {
        const url = toUrl(command.url)
        return url ? this.go(url) : undefined
      }
      case 'toggleBookmark':
        return this.#toggleBookmark()
      case 'folderMenu':
        return this.#folderMenu(command.folder)
      case 'passwordMenu':
        return this.#passwordMenu()
      case 'cancelDownload':
        return this.downloads.cancel(command.id)
      case 'showDownload': {
        const path = this.downloads.path(command.id)
        return path ? shell.showItemInFolder(path) : undefined
      }
      case 'blockHere':
        if (!active || isInternal(active.url)) return
        if (this.private) this.#shields.set(siteName(active.url), command.on)
        else browser.allowSite(active.url, command.on)
        return this.#reload()
      case 'signIn':
        return this.#signIns.find((ask) => ask.id === command.id)?.answer(command.name, command.password)
      case 'refuseSignIn':
        return this.#signIns.find((ask) => ask.id === command.id)?.answer()
      case 'startTask':
        return this.private ? undefined : browser.handle(command, this)
      case 'search':
        return this.go(browser.searchUrl(command.text))
      case 'stopLoading':
        return active?.view?.webContents.stop()
      case 'hole':
        this.#hole = {
          x: Math.round(command.x),
          y: Math.round(command.y),
          width: Math.max(0, Math.round(command.width)),
          height: Math.max(0, Math.round(command.height)),
        }
        return this.layout()
      case 'overlay':
        this.#overlay = command.on
        return this.layout()
      case 'focusPage':
        return active?.view?.webContents.focus()
      case 'appMenu':
        return this.#appMenu()
      case 'minimize':
        return this.base.minimize()
      case 'maximize':
        return this.base.isMaximized() ? this.base.unmaximize() : this.base.maximize()
      case 'closeWindow':
        return this.base.close()
      case 'tabMenu':
        return this.#tabMenu(command.id)
      case 'setGroup':
        return this.#setGroup(command.id, command.group.trim().slice(0, 40))
      case 'find':
        if (!command.text) return this.endFind()
        active?.view?.webContents.findInPage(command.text, { forward: command.forward, findNext: !command.next })
        return
      case 'endFind':
        this.endFind()
        return this.changed()
      case 'zoom':
        return this.#zoom(command.by)
      case 'permission': {
        const ask = this.#asking.find((other) => other.id === command.id)
        if (ask && command.allow && ask.permission !== 'openExternal') {
          if (this.private) this.#grants.add(`${ask.site} ${ask.permission}`)
          else browser.grant(ask.site, ask.permission)
        }
        return ask?.answer(command.allow)
      }
      case 'dismissPopup': {
        const popup = this.#popup
        this.#popup = undefined
        if (popup && command.open && /^https?:/.test(popup.url)) this.openTab(popup.url, { after: popup.tabId })
        return this.changed()
      }
      case 'sidebar':
        this.#sidebarCollapsed = command.collapsed
        return this.changed()
      case 'askPane':
        this.askOpen = command.open && !this.private
        if (this.askOpen) this.agentOpen = false
        return this.changed()
      case 'ask': {
        const tab = this.active
        const contents = tab?.view?.webContents
        const { think } = browser.agent
        const kind = askKinds.find((name) => name === command.kind)
        if (!kind || !contents || !think || this.private || browser.asker.active || !/^https?:/.test(tab.url)) return
        return void browser.asker.ask(kind, command.text.trim().slice(0, 1000), contents, think)
      }
      case 'showSource':
        return void browser.asker.show(command.id).then((shown) => shown || this.signal('told', 'That text is no longer on the page.'))
      case 'agentPane':
        this.agentOpen = command.open
        if (command.open) this.askOpen = false
        this.#agentWidth = Math.min(520, Math.max(320, command.width))
        return this.changed()
      default:
        return browser.handle(command, this)
    }
  }

  #toggleBookmark() {
    const { active } = this
    if (!active || active.agent || isInternal(active.url)) return
    this.#browser.bookmarks.toggle(active.url, active.title)
    this.#browser.changed()
  }

  #folderMenu(folder: string) {
    const entries = this.#browser.bookmarks.all.filter((bookmark) => bookmark.folder === folder).slice(0, 100)
    if (!entries.length) return
    Menu.buildFromTemplate(
      entries.map(({ title, url }) => ({ label: (title.length > 60 ? `${title.slice(0, 59)}…` : title).replaceAll('&', '&&'), click: () => this.go(url) })),
    ).popup()
  }

  #passwordMenu() {
    const { active } = this
    const { passwords } = this.#browser
    const contents = active?.view?.webContents
    if (!active || active.agent || active.error || !contents || !this.#browser.settings.value.savePasswords) return
    const site = loginSite(contents.getURL())
    const report = (done: Promise<boolean>, good: string, bad: string) =>
      void done.catch(() => false).then((yes) => {
        this.#browser.changed()
        this.signal('told', yes ? good : bad)
      })
    Menu.buildFromTemplate([
      ...passwords.for(contents.getURL()).map(({ id, name }) => ({
        label: `Fill in ${name || 'the saved password'}`.replaceAll('&', '&&'),
        click: () => report(passwords.fill(contents, id), 'Filled in.', 'There is nothing to fill in on this page.'),
      })),
      {
        label: 'Save what is typed on this page',
        enabled: !!site && passwords.safe && !this.private,
        click: () => report(passwords.save(contents), 'Password saved.', 'Type your password on the page first, then save it before you sign in.'),
      },
      { type: 'separator' },
      { label: 'Saved passwords', click: () => this.openPage('settings') },
    ]).popup()
  }

  #setGroup(id: string, group: string) {
    const tab = this.tabs.find((other) => other.id === id)
    if (!tab) return
    tab.group = group || undefined
    tab.pinned = false
    this.changed()
  }

  #tabMenu(id: string) {
    const tab = this.tabs.find((other) => other.id === id)
    if (!tab) return
    const groups = [...new Set(this.tabs.flatMap((other) => other.group ?? []))]
    const others = this.tabs.filter((other) => other !== tab && !other.pinned)
    Menu.buildFromTemplate([
      {
        label: tab.pinned ? 'Unpin tab' : 'Pin tab',
        enabled: !isInternal(tab.url) && !tab.agent,
        click: () => {
          tab.pinned = !tab.pinned
          tab.group = undefined
          this.changed()
        },
      },
      {
        label: 'Move to group',
        submenu: [
          ...groups.map((group) => ({ label: group, enabled: group !== tab.group, click: () => this.#setGroup(id, group) })),
          ...(groups.length ? [{ type: 'separator' as const }] : []),
          { label: 'New group…', click: () => this.signal('newGroup', id) },
        ],
      },
      { label: 'Remove from group', enabled: !!tab.group, click: () => this.#setGroup(id, '') },
      { type: 'separator' },
      { label: 'Duplicate', enabled: !isInternal(tab.url) && !tab.agent, click: () => void this.openTab(tab.url, { group: tab.group, after: id }) },
      { type: 'separator' },
      { label: 'Close', click: () => this.closeTab(id) },
      { label: 'Close other tabs', enabled: others.length > 0, click: () => others.forEach((other) => this.closeTab(other.id)) },
    ]).popup()
  }

  #pageMenu(tab: Tab, contents: WebContents, params: Electron.ContextMenuParams) {
    const { linkURL, srcURL, mediaType, selectionText, isEditable, editFlags, x, y } = params
    const items: Electron.MenuItemConstructorOptions[] = []
    const section = (...more: Electron.MenuItemConstructorOptions[]) => {
      if (items.length) items.push({ type: 'separator' })
      items.push(...more)
    }
    const open = (url: string) => this.openTab(url, { group: tab.group, background: true, after: tab.id })
    if (/^https?:/.test(linkURL) && !tab.agent) {
      section(
        { label: 'Open link in new tab', click: () => void open(linkURL) },
        { label: 'Copy link', click: () => clipboard.writeText(linkURL) },
        { label: 'Save link', click: () => contents.downloadURL(linkURL) },
      )
    }
    if (mediaType === 'image' && /^https?:/.test(srcURL) && !tab.agent) {
      section(
        { label: 'Open image in new tab', click: () => void open(srcURL) },
        { label: 'Copy image', click: () => contents.copyImageAt(x, y) },
        { label: 'Save image', click: () => contents.downloadURL(srcURL) },
      )
    }
    const text = selectionText.trim()
    if (isEditable) {
      section(
        { role: 'cut', enabled: editFlags.canCut },
        { role: 'copy', enabled: editFlags.canCopy },
        { role: 'paste', enabled: editFlags.canPaste },
        { role: 'selectAll' },
      )
    } else if (text) {
      const short = text.length > 30 ? `${text.slice(0, 29)}…` : text
      section(
        { role: 'copy' },
        { label: `Search for "${short}"`, click: () => void this.openTab(this.#browser.searchUrl(text), { after: tab.id, group: tab.group }) },
      )
    }
    if (!items.length) {
      section(
        { label: 'Back', enabled: contents.navigationHistory.canGoBack(), click: () => this.#step(-1) },
        { label: 'Forward', enabled: contents.navigationHistory.canGoForward(), click: () => this.#step(1) },
        { label: 'Reload', click: () => this.#reload() },
      )
      section({ label: 'Print…', click: () => contents.print() })
    }
    section({ label: 'Inspect', click: () => contents.inspectElement(x, y) })
    Menu.buildFromTemplate(items).popup()
  }

  #appMenu() {
    const page = !!this.active?.view
    const item = (label: string, accelerator: string, command: KeyCommand, enabled = true) => ({
      label,
      accelerator: accelerator && `CommandOrControl+${accelerator}`,
      registerAccelerator: false,
      enabled,
      click: () => void this.key(command),
    })
    const zoom = page ? Math.round(this.active!.view!.webContents.getZoomFactor() * 100) : 100
    Menu.buildFromTemplate([
      item('New tab', 'T', 'newTab'),
      item('New window', 'N', 'newWindow'),
      item('New private window', 'Shift+N', 'newPrivateWindow'),
      item('Reopen closed tab', 'Shift+T', 'reopenTab', this.#closed.length > 0),
      { type: 'separator' },
      item('History', 'H', 'history'),
      item('Bookmarks', 'Shift+O', 'bookmarks'),
      item('Downloads', 'J', 'downloads'),
      { ...item('Show bookmarks bar', 'Shift+B', 'bookmarkBar'), type: 'checkbox', checked: this.#browser.settings.value.bookmarkBar },
      { type: 'separator' },
      item('Find in page', 'F', 'find', page),
      { label: 'Print…', enabled: page, click: () => this.active?.view?.webContents.print() },
      item('Zoom in', 'Plus', 'zoomIn', page),
      item('Zoom out', '-', 'zoomOut', page),
      item(`Reset zoom (${zoom}%)`, '0', 'zoomReset', zoom !== 100),
      { ...item('Full screen', '', 'fullScreen'), accelerator: 'F11' },
      { type: 'separator' },
      { label: 'Settings', click: () => this.openPage('settings') },
      item('Quit', 'Q', 'quit'),
    ]).popup()
  }
}
