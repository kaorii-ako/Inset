import { net } from 'electron'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { mkdir, rename, rm, statfs } from 'node:fs/promises'
import { totalmem } from 'node:os'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { suits, tested, type SetupInfo, type TestedModel } from './shared.ts'

const run = promisify(execFile)
const spare = 1024 ** 3
const early = 'The download stopped early. Check your connection and press the button to go on.'

export async function graphics(): Promise<SetupInfo['gpu']> {
  const { stdout } = await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { timeout: 4000 }).catch(() => ({ stdout: '' }))
  const cards = stdout.split('\n').flatMap((line) => {
    const [name, size] = line.split(', ')
    return name && Number(size) ? [{ name, memory: Number(size) * 1024 * 1024 }] : []
  })
  try {
    for (const card of readdirSync('/sys/class/drm').filter((name) => /^card\d+$/.test(name))) {
      try {
        const memory = Number(readFileSync(`/sys/class/drm/${card}/device/mem_info_vram_total`, 'utf8'))
        if (memory) cards.push({ name: 'AMD graphics', memory })
      } catch {
        continue
      }
    }
  } catch {
    return cards[0]
  }
  return cards.sort((a, b) => b.memory - a.memory)[0]
}

export class ModelSetup {
  info: SetupInfo
  #folder: string
  #model: TestedModel
  #changed: () => void
  #done: (file: string) => void
  #stop?: AbortController

  constructor(folder: string, changed: () => void, done: (file: string) => void, model: TestedModel = tested) {
    this.#folder = folder
    this.#changed = changed
    this.#done = done
    this.#model = model
    const received = this.#have()
    this.info = { memory: totalmem(), advice: 'weak', state: received ? 'paused' : 'idle', received, size: model.size }
    this.info.advice = suits(this.info)
    void graphics().then((gpu) => {
      const info = { ...this.info, gpu }
      this.#set({ gpu, advice: suits(info) })
    })
  }

  get #file() {
    return join(this.#folder, this.#model.file)
  }

  get #part() {
    return `${this.#file}.part`
  }

  #have() {
    return statSync(this.#part, { throwIfNoEntry: false })?.size ?? 0
  }

  #set(change: Partial<SetupInfo>) {
    this.info = { ...this.info, problem: undefined, ...change }
    this.#changed()
  }

  async download() {
    if (this.info.state === 'downloading' || this.info.state === 'checking') return
    const stop = new AbortController()
    this.#stop = stop
    const { size, sha256 } = this.#model
    let received = this.#have()
    this.#set({ state: 'downloading', received })
    try {
      await mkdir(this.#folder, { recursive: true, mode: 0o700 })
      if (statSync(this.#file, { throwIfNoEntry: false })?.size !== size) {
        if (received > size) {
          await rm(this.#part)
          received = 0
        }
        const { bavail, bsize } = await statfs(this.#folder)
        if (bavail * bsize < size - received + spare) throw new Error('There is not enough free space on the disk.')
        if (received < size) await this.#get(received, stop.signal)
        this.#set({ state: 'checking', received: size })
        const hash = createHash('sha256')
        await pipeline(createReadStream(this.#part), hash, { signal: stop.signal })
        if (hash.digest('hex') !== sha256) {
          await rm(this.#part, { force: true })
          throw new Error('The file did not match its checksum, so it was deleted.')
        }
        await rename(this.#part, this.#file)
      }
      this.#set({ state: 'idle', received: 0 })
      this.#done(this.#file)
    } catch (error) {
      const have = this.#have()
      const said = error instanceof Error ? error.message : ''
      const problem = stop.signal.aborted ? undefined : !said || /^net::/.test(said) ? early : said
      this.#set({ state: have ? 'paused' : 'idle', received: have, problem })
    }
  }

  async #get(from: number, signal: AbortSignal) {
    const { url, size } = this.#model
    const response = await net.fetch(url, { signal, credentials: 'omit', cache: 'no-store', headers: from ? { range: `bytes=${from}-` } : {} })
    if (!response.ok || !response.body) throw new Error(`The download server answered ${response.status}.`)
    const resumed = response.status === 206 && response.headers.get('content-range')?.startsWith(`bytes ${from}-`)
    if (response.status === 206 && !resumed) throw new Error('The download server sent the wrong part of the file.')
    let received = resumed ? from : 0
    let shown = 0
    const count = new Transform({
      transform: (chunk: Buffer, _, done) => {
        received += chunk.length
        if (received > size) return done(new Error('The download is larger than expected.'))
        if (Date.now() - shown > 500) {
          shown = Date.now()
          this.#set({ received })
        }
        done(null, chunk)
      },
    })
    await pipeline(Readable.fromWeb(response.body as never), count, createWriteStream(this.#part, { flags: resumed ? 'a' : 'w', mode: 0o600 }))
    if (received !== size) throw new Error(early)
  }

  stop() {
    this.#stop?.abort()
  }
}
