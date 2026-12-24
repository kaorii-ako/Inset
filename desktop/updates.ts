import { app, net } from 'electron'
import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { access, chmod, constants, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { matches, readRelease, type Release } from './release.ts'
import type { UpdateInfo } from './shared.ts'

declare const __UPDATE_URL__: string
declare const __UPDATE_FILES__: string
declare const __UPDATE_KEY__: string
declare const __BUILT_AT__: number

const day = 86_400_000
const oldAfter = 30
const longestText = 100_000

export class Updater {
  info: UpdateInfo
  #changed: () => void
  #image = process.env.APPIMAGE
  #ready?: { path: string; release: Release }
  #timer?: NodeJS.Timeout
  #stop?: AbortController

  constructor(changed: () => void) {
    this.#changed = changed
    this.info = { state: 'idle', version: app.getVersion(), days: this.#days(), old: false, possible: app.isPackaged && !!this.#image && !!__UPDATE_URL__ }
    this.info.old = this.info.days > oldAfter
  }

  #days() {
    return Math.max(0, Math.floor((Date.now() - __BUILT_AT__) / day))
  }

  #set(change: Partial<UpdateInfo>) {
    const days = this.#days()
    this.info = { ...this.info, problem: undefined, ...change, days, old: days > oldAfter }
    this.#changed()
  }

  schedule(on: boolean) {
    clearInterval(this.#timer)
    this.#timer = undefined
    if (!on || !this.info.possible) return
    setTimeout(() => this.#timer && void this.check(), 15_000)
    this.#timer = setInterval(() => void this.check(), day)
  }

  async #get(url: string, signal: AbortSignal) {
    const response = await net.fetch(url, { signal, credentials: 'omit', cache: 'no-store' })
    if (!response.ok || !response.body) throw new Error(`The update server answered ${response.status}.`)
    return response
  }

  async #text(name: string) {
    const text = await (await this.#get(__UPDATE_URL__ + name, AbortSignal.timeout(30_000))).text()
    if (text.length > longestText) throw new Error('The update file is too long.')
    return text
  }

  async check() {
    if (!this.info.possible || ['checking', 'downloading', 'ready'].includes(this.info.state)) return
    this.#set({ state: 'checking' })
    try {
      const [text, signature] = await Promise.all([this.#text('latest.json'), this.#text('latest.json.sig')])
      const release = readRelease(text, signature, __UPDATE_KEY__, app.getVersion())
      if (!release) return this.#set({ state: 'current', checkedAt: Date.now() })
      await this.#download(release)
    } catch (error) {
      this.#set({ state: 'failed', problem: error instanceof Error ? error.message : 'The update failed.' })
    }
  }

  async #download(release: Release) {
    const folder = dirname(this.#image!)
    const path = join(folder, `.${release.file}.part`)
    await access(folder, constants.W_OK).catch(() => {
      throw new Error(`Inset cannot write to ${folder}. Move Inset to a folder you own, or download version ${release.version} yourself.`)
    })
    if (await matches(path, release).catch(() => false)) {
      this.#ready = { path, release }
      return this.#set({ state: 'ready', next: release.version, notes: release.notes, checkedAt: Date.now() })
    }
    this.#stop = new AbortController()
    this.#set({ state: 'downloading', next: release.version, notes: release.notes, received: 0, size: release.size })
    let received = 0
    let shown = 0
    const count = new Transform({
      transform: (chunk: Buffer, _, done) => {
        received += chunk.length
        if (received > release.size) return done(new Error('The download is larger than the signed size.'))
        if (Date.now() - shown > 500) {
          shown = Date.now()
          this.#set({ received })
        }
        done(null, chunk)
      },
    })
    try {
      const { body } = await this.#get(__UPDATE_FILES__.replace('{version}', release.version) + release.file, this.#stop.signal)
      await pipeline(Readable.fromWeb(body as never), count, createWriteStream(path, { mode: 0o600 }))
      if (!(await matches(path, release))) throw new Error('The download is damaged or incomplete, so it was deleted.')
    } catch (error) {
      await rm(path, { force: true })
      throw error
    }
    this.#ready = { path, release }
    this.#set({ state: 'ready', checkedAt: Date.now() })
  }

  async install(): Promise<boolean> {
    const ready = this.#ready
    if (!ready || !this.#image) return false
    try {
      if (!(await matches(ready.path, ready.release))) throw new Error('The downloaded update changed on disk, so it was deleted.')
      await chmod(ready.path, 0o755)
      await rename(ready.path, this.#image)
    } catch (error) {
      this.#ready = undefined
      await rm(ready.path, { force: true })
      this.#set({ state: 'failed', problem: error instanceof Error ? error.message : 'The update failed.' })
      return false
    }
    const { APPIMAGE, APPDIR, ARGV0, OWD, ...env } = process.env
    const afterExit = 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec "$2"'
    spawn('/bin/sh', ['-c', afterExit, 'inset-update', String(process.pid), this.#image], { env, cwd: homedir(), detached: true, stdio: 'ignore' }).unref()
    return true
  }

  hold(problem: string) {
    this.#set({ problem })
  }

  stop() {
    clearInterval(this.#timer)
    this.#timer = undefined
    this.#stop?.abort()
  }
}
