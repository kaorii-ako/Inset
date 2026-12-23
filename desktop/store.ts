import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export class Store<Value> {
  #path: string
  #timer?: NodeJS.Timeout
  value: Value

  constructor(folder: string, name: string, fallback: Value, valid: (value: unknown) => boolean) {
    this.#path = join(folder, `${name}.json`)
    this.value = fallback
    try {
      const saved: unknown = JSON.parse(readFileSync(this.#path, 'utf8'))
      if (valid(saved)) this.value = Array.isArray(fallback) ? (saved as Value) : { ...fallback, ...(saved as Value) }
    } catch {
      this.value = fallback
    }
  }

  set(value: Value) {
    this.value = value
    this.#timer ??= setTimeout(() => this.flush(), 400)
  }

  flush() {
    clearTimeout(this.#timer)
    this.#timer = undefined
    mkdirSync(join(this.#path, '..'), { recursive: true, mode: 0o700 })
    writeFileSync(`${this.#path}.new`, JSON.stringify(this.value), { mode: 0o600 })
    renameSync(`${this.#path}.new`, this.#path)
  }
}

export const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value)
