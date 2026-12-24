import { app, nativeTheme, safeStorage, shell, type Session, type WebContents } from 'electron'
import { AgentRunner } from './agent.ts'
import { History } from './history.ts'
import { Downloads, webSession, type PermissionHost } from './session.ts'
import type { AgentInfo, Command, Detail, Engine, ModelInfo, Settings, Visit } from './shared.ts'
import { isObject, Store } from './store.ts'
import { Updater } from './updates.ts'
import { Window, type SavedWindow, type Tab } from './window.ts'
import { newTabUrl } from '../src/shell/url.ts'

const searches: Record<Engine, string> = {
  duckduckgo: 'https://duckduckgo.com/?q=',
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  brave: 'https://search.brave.com/search?q=',
}
const blankDetails: Detail[] = [
  { key: 'name', label: 'Full name', value: '' },
  { key: 'email', label: 'Email', value: '' },
  { key: 'phone', label: 'Phone', value: '' },
  { key: 'address', label: 'Address', value: '' },
  { key: 'passport', label: 'Passport', value: '' },
]
const iconLimit = 100_000

export type Paths = { data: string; server: string; rate: string; modelFile?: string }

export class Browser implements PermissionHost {
  readonly web: Session
  readonly settings: Store<Settings>
  readonly history: History
  readonly downloads: Downloads
  readonly agent: AgentRunner
  readonly updater: Updater
  notice = true
  readonly windows: Window[] = []
  #sessionStore: Store<SavedWindow[]>
  #detailStore: Store<{ sealed?: string; plain?: Detail[] }>
  #details: Detail[]
  #agentSession: Session
  #icons = new Map<string, string>()
  #quitting = false

  constructor({ data, server, rate, modelFile }: Paths) {
    this.settings = new Store<Settings>(
      data,
      'settings',
      { theme: 'system', engine: 'duckduckgo', keepHistory: true, restoreTabs: true, checkUpdates: true, permissions: [], agentOn: false, welcomed: false },
      isObject,
    )
    if (modelFile) this.settings.set({ ...this.settings.value, modelFile })
    const { keepHistory, theme } = this.settings.value
    nativeTheme.themeSource = theme
    this.history = new History(new Store<Visit[]>(data, 'history', [], Array.isArray), keepHistory)
    this.#sessionStore = new Store<SavedWindow[]>(data, 'session', [], Array.isArray)
    this.#detailStore = new Store(data, 'details', {}, isObject)
    this.#details = this.#openDetails()
    this.web = webSession('persist:web', this)
    this.#agentSession = webSession('persist:agent', { granted: () => false, ask: async () => false })
    this.downloads = new Downloads(() => this.changed())
    this.downloads.watch(this.web)
    this.updater = new Updater(() => this.changed())
    this.agent = new AgentRunner(this.#agentSession, {
      server,
      rate,
      settings: () => this.settings.value,
      chooseFile: (modelFile) => this.#save({ modelFile }),
      details: () => this.#details.filter(({ value }) => value).map((x) => ({ ...x, private: x.key === 'passport' })),
      changed: () => this.changed(),
    })
  }

  get details() {
    return this.#details
  }

  #openDetails(): Detail[] {
    const { sealed, plain } = this.#detailStore.value
    try {
      const saved = sealed ? (JSON.parse(safeStorage.decryptString(Buffer.from(sealed, 'base64'))) as Detail[]) : (plain ?? [])
      return blankDetails.map((blank) => ({ ...blank, value: saved.find((x) => x.key === blank.key)?.value ?? '' }))
    } catch {
      return blankDetails
    }
  }

  #setDetail(key: string, value: string) {
    this.#details = this.#details.map((detail) => (detail.key === key ? { ...detail, value: value.trim().slice(0, 300) } : detail))
    const sealed = safeStorage.isEncryptionAvailable()
    this.#detailStore.set(sealed ? { sealed: safeStorage.encryptString(JSON.stringify(this.#details)).toString('base64') } : { plain: this.#details })
    this.changed()
  }

  #save(change: Partial<Settings>) {
    this.settings.set({ ...this.settings.value, ...change })
    this.changed()
  }

  changed() {
    for (const window of this.windows) window.changed()
  }

  start(urls: string[]) {
    this.updater.schedule(this.settings.value.checkUpdates)
    const saved = this.settings.value.restoreTabs ? this.#sessionStore.value.filter((x) => isObject(x) && Array.isArray(x.tabs)) : []
    const pinned = this.#sessionStore.value.flatMap((x) => (Array.isArray(x?.tabs) ? x.tabs.filter((tab) => tab.pinned) : []))
    if (saved.some((x) => x.tabs.length)) for (const window of saved) this.openWindow(window)
    else this.openWindow({ ...this.#sessionStore.value[0], tabs: pinned })
    for (const url of urls) this.openUrl(url)
  }

  openWindow(saved?: Partial<SavedWindow>): Window {
    const window = new Window(this, saved)
    this.windows.unshift(window)
    if (!window.tabs.some((tab) => !tab.pinned)) window.openTab(newTabUrl)
    return window
  }

  openUrl(url: string) {
    const [window = this.openWindow()] = this.windows
    window.openTab(url)
    window.base.show()
  }

  focused(window: Window) {
    this.windows.sort((a, b) => Number(b === window) - Number(a === window))
  }

  windowClosed(window: Window, tabs: Tab[]) {
    this.windows.splice(this.windows.indexOf(window), 1)
    for (const tab of tabs) this.agent.tabClosed(tab)
    if (!this.windows.length && process.platform !== 'darwin') app.quit()
  }

  async #restartToUpdate() {
    const { status } = this.agent.info
    const busy =
      status === 'working' || status === 'waiting'
        ? 'The agent is working. Finish or stop its task first.'
        : this.downloads.list.some(({ state }) => state === 'going')
          ? 'A download is still going. Let it finish or cancel it first.'
          : undefined
    if (busy) return this.updater.hold(busy)
    if (await this.updater.install()) app.quit()
  }

  saveSession() {
    if (this.#quitting || !this.windows.length) return
    this.#sessionStore.set(this.windows.map((window) => window.save()))
  }

  async quit() {
    if (this.windows.length) this.saveSession()
    this.#quitting = true
    for (const store of [this.settings, this.#sessionStore, this.#detailStore]) store.flush()
    this.history.flush()
    this.updater.stop()
    await this.agent.stopModel()
  }

  tabViewed(tab: Tab) {
    this.agent.tabViewed(tab)
  }

  tabClosed(tab: Tab) {
    this.agent.tabClosed(tab)
  }

  agentState(): { agent: AgentInfo; model: ModelInfo } {
    return { agent: this.agent.info, model: this.agent.model }
  }

  searchUrl(text: string) {
    return searches[this.settings.value.engine] + encodeURIComponent(text.trim())
  }

  granted(site: string, permission: string) {
    return this.settings.value.permissions.includes(`${site} ${permission}`)
  }

  grant(site: string, permission: string) {
    if (!this.granted(site, permission)) this.#save({ permissions: [...this.settings.value.permissions, `${site} ${permission}`] })
  }

  ask(contents: WebContents, site: string, permission: string) {
    const window = this.windows.find((other) => other.tabs.some((tab) => tab.view?.webContents === contents))
    return window ? window.ask(contents, site, permission) : Promise.resolve(false)
  }

  async favicon(from: Session, url: string): Promise<string | undefined> {
    if (url.startsWith('data:image/')) return url.length < iconLimit ? url : undefined
    if (!/^https?:/.test(url)) return undefined
    const known = this.#icons.get(url)
    if (known) return known
    try {
      const response = await from.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(8000) })
      const type = response.headers.get('content-type')?.split(';')[0] ?? ''
      const bytes = Buffer.from(await response.arrayBuffer())
      if (!response.ok || !/^image\/[\w.+-]+$/.test(type) || bytes.length > iconLimit) return undefined
      const icon = `data:${type};base64,${bytes.toString('base64')}`
      if (this.#icons.size > 200) this.#icons.clear()
      this.#icons.set(url, icon)
      return icon
    } catch {
      return undefined
    }
  }

  async clearData() {
    for (const each of [this.web, this.#agentSession]) {
      await Promise.all([each.clearStorageData(), each.clearCache(), each.clearAuthCache(), each.clearHostResolverCache()])
    }
    this.history.clear()
    this.#icons.clear()
    for (const window of this.windows) window.forgetHistory()
    this.changed()
  }

  handle(command: Command, window: Window) {
    switch (command.type) {
      case 'cancelDownload':
        return this.downloads.cancel(command.id)
      case 'showDownload': {
        const path = this.downloads.path(command.id)
        return path ? shell.showItemInFolder(path) : undefined
      }
      case 'forgetVisit':
        this.history.forget(command.url)
        return this.changed()
      case 'clearData':
        return void this.clearData()
      case 'forgetPermission':
        return this.#save({ permissions: this.settings.value.permissions.filter((key) => key !== command.key) })
      case 'theme':
        if (!/^(system|light|dark)$/.test(command.value)) return
        nativeTheme.themeSource = command.value as Settings['theme']
        return this.#save({ theme: nativeTheme.themeSource })
      case 'searchEngine':
        return Object.hasOwn(searches, command.value) ? this.#save({ engine: command.value as Engine }) : undefined
      case 'keepHistory':
        this.history.keep = command.on
        return this.#save({ keepHistory: command.on })
      case 'restoreTabs':
        return this.#save({ restoreTabs: command.on })
      case 'checkUpdates':
        this.updater.schedule(command.on)
        return this.#save({ checkUpdates: command.on })
      case 'checkNow':
        return void this.updater.check()
      case 'restartToUpdate':
        return void this.#restartToUpdate()
      case 'hideNotice':
        this.notice = false
        return this.changed()
      case 'finishWelcome':
        return this.#save({ welcomed: true })
      case 'useAgent':
        if (!command.on) void this.agent.stopModel()
        return this.#save({ agentOn: command.on })
      case 'detail':
        return this.#setDetail(command.key, command.value)
      default:
        return this.agent.handle(command, window)
    }
  }
}
