import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export class Recovery {
  #path: string

  constructor(folder: string) {
    this.#path = join(folder, 'running')
  }

  start(): number {
    let crashes = 0
    try {
      crashes = Math.max(1, Number(readFileSync(this.#path, 'utf8')) || 1)
    } catch {
      crashes = 0
    }
    mkdirSync(join(this.#path, '..'), { recursive: true, mode: 0o700 })
    writeFileSync(this.#path, String(crashes + 1), { mode: 0o600 })
    return crashes
  }

  steady() {
    writeFileSync(this.#path, '1', { mode: 0o600 })
  }

  end() {
    rmSync(this.#path, { force: true })
  }
}
