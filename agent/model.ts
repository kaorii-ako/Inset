import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import type { Think } from './agent.ts'

export type ModelOptions = { server: string; file: string; context?: number; parallel?: number; onPort?: (port: number) => Promise<void> }

const guard = '/usr/bin/setpriv'
const diesWithParent = (server: string) => (existsSync(guard) ? [guard, '--pdeathsig', 'KILL', server] : [server])

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number }
      probe.close(() => resolve(port))
    })
  })

export class LocalModel {
  #process: ChildProcess
  #url: string
  #key: string
  #log: string
  #listening = false
  onExit?: () => void

  private constructor(process: ChildProcess, url: string, key: string) {
    this.#process = process
    this.#url = url
    this.#key = key
    this.#log = ''
    const keep = (chunk: Buffer) => {
      this.#log = (this.#log + chunk).slice(-4000)
      this.#listening ||= new RegExp(`listening on http://(localhost|127\\.0\\.0\\.1):${new URL(url).port}\\b`).test(this.#log)
    }
    process.stdout?.on('data', keep)
    process.stderr?.on('data', keep)
    process.once('exit', () => this.onExit?.())
  }

  static async start({ server, file, context = 16384, parallel = 1, onPort }: ModelOptions): Promise<LocalModel> {
    const port = await freePort()
    await onPort?.(port)
    const key = randomBytes(32).toString('hex')
    const [command, ...before] = diesWithParent(server)
    const child = spawn(
      command!,
      [
        before,
        ['--model', file],
        ['--host', '127.0.0.1'],
        ['--port', String(port)],
        ['--ctx-size', String(context * parallel)],
        ['--parallel', String(parallel)],
        ['--jinja'],
        ['--offline'],
        ['--no-webui'],
      ].flat(),
      { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LLAMA_API_KEY: key } },
    )
    const model = new LocalModel(child, `http://127.0.0.1:${port}`, key)
    let failed = ''
    child.once('error', (error) => (failed = error.message))
    for (let waited = 0; waited < 120_000; waited += 250) {
      if (failed || child.exitCode !== null) break
      const ready = model.#listening && await fetch(`${model.#url}/health`).then((x) => x.ok, () => false)
      if (ready) return model
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
    child.kill('SIGKILL')
    throw new Error(`The model did not start. ${failed || model.#log.trim().split('\n').slice(-3).join(' ')}`)
  }

  get pid() {
    return this.#process.pid
  }

  get running() {
    return this.#process.exitCode === null && this.#process.signalCode === null
  }

  think: Think = async (messages, schema, signal) => {
    const response = await fetch(`${this.#url}/v1/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.#key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messages,
        temperature: 0.2,
        max_tokens: 2000,
        chat_template_kwargs: { enable_thinking: false },
        response_format: { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema } },
      }),
      signal,
    })
    if (!response.ok) throw new Error(`The model answered with an error (${response.status}): ${await response.text()}`)
    const body = (await response.json()) as { choices: { message: { content: string } }[] }
    return JSON.parse(body.choices[0]!.message.content)
  }

  async stop() {
    if (!this.running) return
    const gone = new Promise((resolve) => this.#process.once('exit', resolve))
    this.#process.kill('SIGTERM')
    const force = setTimeout(() => this.#process.kill('SIGKILL'), 3000)
    await gone
    clearTimeout(force)
  }
}
