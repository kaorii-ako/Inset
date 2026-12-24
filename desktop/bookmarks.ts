import type { Bookmark } from './shared.ts'
import type { Store } from './store.ts'

const most = 20_000
const clean = (text: string, length: number) => text.replace(/\s+/g, ' ').trim().slice(0, length)

export class Bookmarks {
  #store: Store<Bookmark[]>

  constructor(store: Store<Bookmark[]>) {
    this.#store = store
  }

  get all() {
    return this.#store.value
  }

  get folders() {
    return [...new Set(this.all.flatMap(({ folder }) => folder || []))].sort((a, b) => a.localeCompare(b))
  }

  has(url: string) {
    return this.all.some((bookmark) => bookmark.url === url)
  }

  add(entries: { url: string; title: string; folder?: string }[]): number {
    const known = new Set(this.all.map(({ url, folder }) => `${folder} ${url}`))
    let next = this.all.reduce((highest, { id }) => Math.max(highest, id), 0) + 1
    const added: Bookmark[] = []
    for (const entry of entries) {
      const folder = clean(entry.folder ?? '', 80)
      if (!/^https?:\/\//i.test(entry.url) || !URL.canParse(entry.url) || entry.url.length > 8000 || known.has(`${folder} ${entry.url}`)) continue
      known.add(`${folder} ${entry.url}`)
      added.push({ id: next++, url: entry.url, title: clean(entry.title, 300) || entry.url, folder })
    }
    const room = added.slice(0, Math.max(0, most - this.all.length))
    if (room.length) this.#store.set([...this.all, ...room])
    return room.length
  }

  toggle(url: string, title: string) {
    if (this.has(url)) this.#store.set(this.all.filter((bookmark) => bookmark.url !== url))
    else this.add([{ url, title }])
  }

  edit(id: number, title: string, folder: string) {
    this.#store.set(this.all.map((x) => (x.id === id ? { ...x, title: clean(title, 300) || x.url, folder: clean(folder, 80) } : x)))
  }

  remove(id: number) {
    this.#store.set(this.all.filter((bookmark) => bookmark.id !== id))
  }

  search(query: string): Bookmark[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return this.all
      .filter(({ url, title, folder }) => words.every((word) => `${title} ${url} ${folder}`.toLowerCase().includes(word)))
      .sort((a, b) => a.folder.localeCompare(b.folder))
      .slice(0, 500)
  }

  flush() {
    this.#store.flush()
  }
}
