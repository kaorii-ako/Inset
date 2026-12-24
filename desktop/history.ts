import type { Visit } from './shared.ts'
import type { Store } from './store.ts'

const most = 5000

export class History {
  #store: Store<Visit[]>
  keep: boolean

  constructor(store: Store<Visit[]>, keep: boolean) {
    this.#store = store
    this.keep = keep
  }

  visit(url: string, title: string) {
    if (!this.keep || !/^https?:/.test(url)) return
    const [last, ...rest] = this.#store.value
    const entry = { url, title, at: Date.now() }
    this.#store.set((last?.url === url ? [entry, ...rest] : [entry, ...this.#store.value]).slice(0, most))
  }

  add(visits: Visit[]): number {
    if (!this.keep) return 0
    const known = new Set(this.#store.value.map(({ url, at }) => `${at} ${url}`))
    const fresh = visits.filter(({ url, at }) => /^https?:/.test(url) && !known.has(`${at} ${url}`))
    this.#store.set([...this.#store.value, ...fresh].sort((a, b) => b.at - a.at).slice(0, most))
    return fresh.length
  }

  rename(url: string, title: string) {
    const index = this.#store.value.findIndex((visit) => visit.url === url)
    if (index < 0 || !this.keep) return
    this.#store.set(this.#store.value.with(index, { ...this.#store.value[index]!, title }))
  }

  recent(count = 100): Visit[] {
    const seen = new Map<string, Visit>()
    for (const visit of this.#store.value) {
      if (!seen.has(visit.url)) seen.set(visit.url, visit)
      if (seen.size === count) break
    }
    return [...seen.values()]
  }

  search(query: string): Visit[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return this.#store.value
      .filter(({ url, title }) => words.every((word) => `${title} ${url}`.toLowerCase().includes(word)))
      .slice(0, 300)
  }

  forget(url: string) {
    this.#store.set(this.#store.value.filter((visit) => visit.url !== url))
  }

  clear() {
    this.#store.set([])
    this.flush()
  }

  flush() {
    this.#store.flush()
  }
}
