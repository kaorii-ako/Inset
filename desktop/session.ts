import { app, session, type DownloadItem, type Session, type WebContents } from 'electron'
import { existsSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { Download } from './shared.ts'

const askable = new Set(['media', 'notifications', 'clipboard-read', 'openExternal'])
const always = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock'])

export type PermissionHost = {
  granted(site: string, permission: string): boolean
  ask(contents: WebContents, site: string, permission: string): Promise<boolean>
}

const siteOf = (url: string) => {
  try {
    const { protocol, host } = new URL(url)
    return /^https?:$/.test(protocol) ? host : ''
  } catch {
    return ''
  }
}

export const webPreferences = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  webviewTag: false,
  safeDialogs: true,
  navigateOnDragDrop: false,
  spellcheck: false,
}
export const pagePreferences = { ...webPreferences, plugins: true }

export function webSession(name: string, permissions: PermissionHost): Session {
  const web = session.fromPartition(name)
  web.setPermissionCheckHandler((_, permission, origin) => {
    return always.has(permission) || permissions.granted(siteOf(origin), permission)
  })
  web.setPermissionRequestHandler(async (contents, permission, callback, details) => {
    if (always.has(permission)) return callback(true)
    const site = siteOf('securityOrigin' in details && details.securityOrigin ? details.securityOrigin : details.requestingUrl)
    if (!site || !askable.has(permission)) return callback(false)
    if (permission !== 'openExternal' && permissions.granted(site, permission)) return callback(true)
    callback(await permissions.ask(contents, site, permission))
  })
  web.setDevicePermissionHandler(() => false)
  web.setDisplayMediaRequestHandler((_, callback) => callback({}))
  return web
}

export class Downloads {
  list: Download[] = []
  #items = new Map<number, DownloadItem>()
  #paths = new Map<number, string>()
  #next = 1
  #changed: () => void

  constructor(changed: () => void) {
    this.#changed = changed
  }

  get busy() {
    return this.list.some(({ state }) => state === 'going')
  }

  watch(web: Session) {
    web.on('will-download', (_, item) => this.#start(item))
  }

  #start(item: DownloadItem) {
    const folder = app.getPath('downloads')
    const name = basename(item.getFilename()).replace(/^\.+/, '') || 'download'
    const ending = extname(name)
    const stem = name.slice(0, name.length - ending.length)
    let path = join(folder, name)
    for (let copy = 1; existsSync(path); copy++) path = join(folder, `${stem} (${copy})${ending}`)
    item.setSavePath(path)
    const id = this.#next++
    this.#items.set(id, item)
    this.#paths.set(id, path)
    const update = (state: Download['state']) => {
      const entry = { id, name: basename(path), site: siteOf(item.getURL()), received: item.getReceivedBytes(), total: item.getTotalBytes(), state }
      this.list = [entry, ...this.list.filter((other) => other.id !== id)].sort((a, b) => b.id - a.id).slice(0, 50)
      this.#changed()
    }
    update('going')
    item.on('updated', () => update('going'))
    item.once('done', (_, state) => {
      this.#items.delete(id)
      update(state === 'completed' ? 'done' : state === 'cancelled' ? 'cancelled' : 'failed')
    })
  }

  cancel(id: number) {
    this.#items.get(id)?.cancel()
  }

  path(id: number) {
    return this.#paths.get(id)
  }

  clear() {
    this.list = this.list.filter((entry) => entry.state === 'going')
    this.#changed()
  }
}
