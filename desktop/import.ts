import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Bookmarks } from './bookmarks.ts'
import type { History } from './history.ts'
import type { Source, Visit } from './shared.ts'

type Entry = { url: string; title: string; folder: string }
type ChromeNode = { type?: string; name?: string; url?: string; children?: ChromeNode[] }
type FirefoxNode = { id: number; parent: number; title: string | null; guid: string; url: string | null }

const roots: [folder: string, name: string][] = [
  ['.config/google-chrome', 'Chrome'],
  ['.config/chromium', 'Chromium'],
  ['.var/app/com.google.Chrome/config/google-chrome', 'Chrome (Flatpak)'],
  ['.mozilla/firefox', 'Firefox'],
  ['.config/mozilla/firefox', 'Firefox'],
  ['.var/app/org.mozilla.firefox/.mozilla/firefox', 'Firefox (Flatpak)'],
  ['snap/firefox/common/.mozilla/firefox', 'Firefox (Snap)'],
  ['.zen', 'Zen'],
  ['.config/zen', 'Zen'],
  ['.var/app/app.zen_browser.zen/.zen', 'Zen (Flatpak)'],
]
const rest = 'Other bookmarks'
const chromeStart = 11_644_473_600_000
const newest = 5000
const nested = (folder: string, name: string) => (folder ? `${folder} / ${name}` : name)

function chromeBookmarks(text: string): Entry[] {
  const { bookmark_bar, other, synced } = (JSON.parse(text) as { roots: Record<string, ChromeNode | undefined> }).roots
  const walk = (node: ChromeNode, folder: string): Entry[] =>
    (node.children ?? []).flatMap((child) =>
      child.type === 'folder' ? walk(child, nested(folder, child.name ?? '')) : child.url ? [{ url: child.url, title: child.name ?? '', folder }] : [],
    )
  return [...walk(bookmark_bar ?? {}, ''), ...walk(other ?? {}, rest), ...walk(synced ?? {}, rest)]
}

function firefoxBookmarks(nodes: FirefoxNode[]): Entry[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const special = /^(root|menu|toolbar|unfiled|mobile|tags)_+$/
  const place = (id: number, depth = 0): string | undefined => {
    const node = byId.get(id)
    if (!node || depth > 50 || /^(root|tags)_+$/.test(node.guid)) return undefined
    if (special.test(node.guid)) return node.guid.startsWith('toolbar') ? '' : rest
    const above = place(node.parent, depth + 1)
    return above === undefined ? undefined : nested(above, node.title ?? '')
  }
  return nodes.flatMap(({ url, title, parent }) => {
    const folder = url ? place(parent) : undefined
    return folder === undefined ? [] : [{ url: url!, title: title ?? '', folder }]
  })
}

const count = (amount: number, what: string) => `${amount} ${what}${amount === 1 ? '' : 's'}`

export class Importer {
  #bookmarks: Bookmarks
  #history: History
  #home: string

  constructor(bookmarks: Bookmarks, history: History, home = homedir()) {
    this.#bookmarks = bookmarks
    this.#history = history
    this.#home = home
  }

  sources(): Source[] {
    return roots.flatMap(([folder, name]) => {
      const root = join(this.#home, folder)
      if (!existsSync(root)) return []
      const profiles = readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(root, entry.name))
        .filter((path) => existsSync(join(path, 'places.sqlite')) || (/^(Default|Profile \d+)$/.test(basename(path)) && ['Bookmarks', 'History'].some((file) => existsSync(join(path, file)))))
      return profiles.map((id) => ({ id, name: profiles.length > 1 ? `${name}, ${basename(id)}` : name }))
    })
  }

  run(id: string): string {
    const source = this.sources().find((other) => other.id === id)
    if (!source) return 'That browser was not found.'
    const copies = mkdtempSync(join(tmpdir(), 'inset-import-'))
    try {
      const copy = (name: string) => {
        for (const file of [name, `${name}-wal`]) if (existsSync(join(id, file))) copyFileSync(join(id, file), join(copies, file))
        return existsSync(join(copies, name)) ? join(copies, name) : undefined
      }
      const query = <Row>(path: string | undefined, ...queries: string[]): Row[][] => {
        if (!path) return queries.map(() => [])
        const database = new DatabaseSync(path)
        try {
          return queries.map((text) => database.prepare(text).all() as Row[])
        } finally {
          database.close()
        }
      }
      const places = copy('places.sqlite')
      let entries: Entry[]
      let visits: Visit[]
      if (places) {
        const [nodes, seen] = query<FirefoxNode & Visit>(
          places,
          'SELECT b.id, b.parent, COALESCE(b.title, p.title) AS title, b.guid, p.url FROM moz_bookmarks b LEFT JOIN moz_places p ON p.id = b.fk ORDER BY b.parent, b.position',
          `SELECT p.url, p.title, CAST(v.visit_date / 1000 AS INTEGER) AS at FROM moz_historyvisits v JOIN moz_places p ON p.id = v.place_id ORDER BY v.visit_date DESC LIMIT ${newest}`,
        )
        entries = firefoxBookmarks(nodes!)
        visits = seen!
      } else {
        const bookmarks = copy('Bookmarks')
        entries = bookmarks ? chromeBookmarks(readFileSync(bookmarks, 'utf8')) : []
        const [seen] = query<Visit>(
          copy('History'),
          `SELECT u.url, u.title, CAST(v.visit_time / 1000 AS INTEGER) - ${chromeStart} AS at FROM visits v JOIN urls u ON u.id = v.url ORDER BY v.visit_time DESC LIMIT ${newest}`,
        )
        visits = seen!
      }
      const added = this.#bookmarks.add(entries)
      const remembered = this.#history.add(visits.map(({ url, title, at }) => ({ url, title: title ?? '', at })))
      return `Added ${count(added, 'bookmark')} and ${count(remembered, 'visit')} from ${source.name}.`
    } catch (error) {
      console.error('Import failed', error)
      return `${source.name} could not be read. Close it and try again.`
    } finally {
      rmSync(copies, { recursive: true, force: true })
    }
  }
}
