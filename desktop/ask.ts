import type { WebContents } from 'electron'
import type { Message } from '../agent/prompt.ts'
import type { Think } from '../agent/agent.ts'
import { mostTokens, prompt, readParts, take, translateBatches, type AskKind, type Passage } from './answer.ts'
import { readPage, showPassage } from './reader.ts'
import type { AskInfo } from './shared.ts'

const world = 997
const idle: AskInfo = { status: 'idle', title: '', asked: '', parts: [], cut: false }

export class PageAsker {
  info: AskInfo = idle
  #changed: () => void
  #contents?: WebContents
  #stop?: AbortController
  #passages: Passage[] = []

  constructor(changed: () => void) {
    this.#changed = changed
  }

  get active() {
    return this.info.status === 'reading'
  }

  #set(change: Partial<AskInfo>) {
    this.info = { ...this.info, ...change }
    this.#changed()
  }

  async ask(kind: AskKind, asked: string, contents: WebContents, think: Think) {
    this.#stop?.abort()
    const stop = new AbortController()
    this.#stop = stop
    this.#contents = contents
    this.info = { ...idle, status: 'reading', asked, title: contents.getTitle() }
    this.#changed()
    const run = async (messages: Message[], schema: object) => {
      const parts = readParts(await think(messages, schema, stop.signal), this.#passages)
      if (!stop.signal.aborted) this.#set({ parts: [...this.info.parts, ...parts] })
    }
    try {
      const all = (await contents.executeJavaScriptInIsolatedWorld(world, [{ code: `(${readPage.toString()})()` }])) as string[]
      this.#passages = take(all.map((text, id) => ({ id: id + 1, text })), mostTokens)
      if (stop.signal.aborted) return
      if (!this.#passages.length) return this.#set({ status: 'failed', problem: 'Inset found no text to read on this page.' })
      this.#set({ cut: this.#passages.length < all.length })
      if (kind === 'thai' || kind === 'english') {
        for (const batch of translateBatches(this.#passages)) await run(...prompt(kind, batch, this.info.title, asked))
      } else await run(...prompt(kind, this.#passages, this.info.title, asked))
      if (!stop.signal.aborted) this.#set(this.info.parts.length ? { status: 'done' } : { status: 'failed', problem: 'The model gave no answer. Try again.' })
    } catch (error) {
      if (stop.signal.aborted) return
      this.#set({ status: 'failed', problem: error instanceof SyntaxError ? 'The answer was too long to finish. Ask about a smaller part.' : 'The model could not answer. Try again.' })
    }
  }

  async show(id: number) {
    const passage = this.#passages.find((other) => other.id === id)
    if (!passage || !this.#contents || this.#contents.isDestroyed()) return false
    const code = `(${showPassage.toString()})(${id - 1}, ${JSON.stringify(passage.text)})`
    return !!(await this.#contents.executeJavaScriptInIsolatedWorld(world, [{ code }]).catch(() => false))
  }

  stop() {
    if (!this.active) return
    this.#stop?.abort()
    this.#set({ status: this.info.parts.length ? 'done' : 'idle' })
  }

  closed(contents?: WebContents) {
    if (contents && contents !== this.#contents) return
    this.#stop?.abort()
    this.#passages = []
    this.#contents = undefined
    this.info = idle
  }
}
