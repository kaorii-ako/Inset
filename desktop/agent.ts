import { WebContentsView, dialog, type Session } from 'electron'
import { execFile } from 'node:child_process'
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { promisify } from 'node:util'
import { Agent, truth, type Step } from '../agent/agent.ts'
import { LocalModel } from '../agent/model.ts'
import type { Approval, Detail } from '../agent/policy.ts'
import { AgentGate, ElectronDriver } from './driver.ts'
import { webPreferences } from './session.ts'
import type { AgentInfo, Card, Command, ModelInfo } from './shared.ts'
import { sitesIn } from './sites.ts'
import type { Tab, Window } from './window.ts'

const guardMs = 600
const run = promisify(execFile)

export type AgentSettings = { modelFile?: string; agentOn: boolean }
export type AgentHooks = {
  settings(): AgentSettings
  chooseFile(file: string): void
  details(): Detail[]
  changed(): void
  server: string
  rate: string
}

const isModel = (file: string) => {
  const start = Buffer.alloc(4)
  const handle = openSync(file, 'r')
  try {
    readSync(handle, start, 0, 4, 0)
  } finally {
    closeSync(handle)
  }
  return start.toString('latin1') === 'GGUF'
}

type Task = Omit<AgentInfo, 'available' | 'on' | 'rate'>

export class AgentRunner {
  readonly gate: AgentGate
  #session: Session
  #hooks: AgentHooks
  #model?: LocalModel
  #modelInfo: ModelInfo = { state: 'none' }
  #sampling?: NodeJS.Timeout
  #agent?: Agent
  #driver?: ElectronDriver
  #stop?: AbortController
  #tab?: Tab
  #window?: Window
  #decide?: (yes: boolean) => void
  #answer?: (text: string) => void
  #shownAt = 0
  #lastAmount?: string
  #info: Task = { status: 'idle', task: '', steps: [], said: [], viewed: false }
  #nextCard = 1

  constructor(session: Session, hooks: AgentHooks) {
    this.#session = session
    this.#hooks = hooks
    this.gate = new AgentGate(session)
    this.#readFile()
  }

  get active() {
    return this.#info.status === 'working' || this.#info.status === 'waiting'
  }

  get info(): AgentInfo {
    return { ...this.#info, available: true, on: this.#hooks.settings().agentOn, rate: this.#hooks.rate, tabId: this.#tab?.id }
  }

  get think() {
    return this.active ? undefined : this.#model?.think
  }

  get model() {
    return this.#modelInfo
  }

  #set(change: Partial<Task>) {
    this.#info = { ...this.#info, ...change }
    this.#hooks.changed()
  }

  #setModel(change: Partial<ModelInfo>) {
    this.#modelInfo = { ...this.#modelInfo, ...change }
    this.#hooks.changed()
  }

  #readFile() {
    const file = this.#hooks.settings().modelFile
    if (!file) return
    try {
      const { size } = statSync(file)
      this.#modelInfo = { state: 'stopped', file, name: basename(file).replace(/\.gguf$/i, ''), size }
    } catch {
      this.#modelInfo = { state: 'none', problem: "The model file isn't there any more. Choose it again." }
    }
  }

  async chooseModel(window: Window) {
    const { filePaths } = await dialog.showOpenDialog(window.base, {
      title: 'Choose a model file',
      buttonLabel: 'Use this model',
      filters: [{ name: 'Model files', extensions: ['gguf'] }],
      properties: ['openFile'],
    })
    const [file] = filePaths
    if (file) await this.useFile(file)
  }

  async useFile(file: string) {
    try {
      if (!isModel(file)) throw new Error()
    } catch {
      return this.#setModel({ problem: "That file isn't a GGUF model." })
    }
    await this.stopModel()
    this.#hooks.chooseFile(file)
    this.#modelInfo = { state: 'none' }
    this.#readFile()
    this.#hooks.changed()
  }

  async startModel() {
    const { file, state } = this.#modelInfo
    if (!file || state === 'starting' || state === 'running') return
    this.#setModel({ state: 'starting', problem: undefined })
    try {
      const model = await LocalModel.start({ server: this.#hooks.server, file })
      if (this.#modelInfo.state !== 'starting') return void (await model.stop())
      this.#model = model
      model.onExit = () => {
        if (this.#model !== model) return
        this.#model = undefined
        clearInterval(this.#sampling)
        this.#setModel({ state: 'failed', problem: 'The model stopped unexpectedly.', memory: undefined, gpuMemory: undefined })
        if (this.active) this.#finish('failed', "The local model isn't running.")
      }
      this.#setModel({ state: 'running' })
      this.#sampling = setInterval(() => void this.#sample(), 3000)
      await this.#sample()
    } catch (error) {
      this.#setModel({ state: 'failed', problem: error instanceof Error ? error.message : String(error) })
    }
  }

  async #sample() {
    const pid = this.#model?.pid
    if (!pid || process.platform !== 'linux') return
    try {
      const status = readFileSync(`/proc/${pid}/status`, 'utf8')
      const memory = Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1] ?? 0) * 1024
      const { stdout } = await run('nvidia-smi', ['--query-compute-apps=pid,used_memory', '--format=csv,noheader,nounits'], { timeout: 2000 }).catch(() => ({ stdout: '' }))
      const mine = stdout.split('\n').find((line) => line.startsWith(`${pid},`))
      const gpuMemory = mine ? Number(mine.split(',')[1]) * 1024 * 1024 : drmMemory(pid)
      if (this.#model?.pid === pid) this.#setModel({ memory, gpuMemory: gpuMemory || undefined })
    } catch {
      return
    }
  }

  async stopModel() {
    const model = this.#model
    this.#model = undefined
    clearInterval(this.#sampling)
    if (this.active) this.#finish('stopped', '')
    if (this.#modelInfo.file) this.#setModel({ state: 'stopped', memory: undefined, gpuMemory: undefined, problem: undefined })
    await model?.stop()
  }

  async start(task: string, window: Window) {
    const text = task.trim()
    const model = this.#model
    if (!text || this.active || !this.#hooks.settings().agentOn) return
    window.agentOpen = true
    this.#lastAmount = undefined
    this.#info = { status: 'working', task: text, steps: [], said: [], viewed: false }
    if (!model) return this.#finish('failed', "The local model isn't running.")
    const stop = new AbortController()
    this.#stop = stop
    this.#window = window
    try {
      const tab = this.#openTab(window)
      this.#hooks.changed()
      const driver = await ElectronDriver.start(tab.view!.webContents, this.gate)
      if (stop.signal.aborted) return driver.close()
      this.#driver = driver
      this.#agent = new Agent({
        task: text,
        driver,
        think: model.think,
        sites: sitesIn(text),
        details: this.#hooks.details(),
        signal: stop.signal,
        host: {
          approve: (approval, signal) => this.#approve(approval, signal),
          ask: (question, signal) => this.#ask(question, signal),
          step: (step, index) => this.#step(step, index),
        },
      })
      const { status, answer, reason, approved } = await this.#agent.run()
      if (stop.signal.aborted) return
      const facts = truth(approved)
      this.#finish(status, [reason && `${reason}.`, answer, facts].filter(Boolean).join(' '))
    } catch (error) {
      if (!stop.signal.aborted) this.#finish('failed', error instanceof Error ? error.message : String(error))
    }
  }

  #openTab(window: Window): Tab {
    if (this.#tab?.view && !this.#tab.view.webContents.isDestroyed()) {
      this.#window = window.tabs.includes(this.#tab) ? window : this.#window
      this.#window?.activate(this.#tab.id)
      return this.#tab
    }
    const view = new WebContentsView({
      webPreferences: { ...webPreferences, session: this.#session, backgroundThrottling: false },
    })
    this.#tab = window.addAgentTab(view, window.active?.group)
    return this.#tab
  }

  #finish(status: AgentInfo['status'], result: string) {
    this.#stop?.abort()
    const agent = this.#agent
    this.#driver?.close(agent && ((request, used) => agent.allowsAfter(request, used)))
    this.#driver = undefined
    this.#agent = undefined
    this.#decide = undefined
    this.#answer = undefined
    this.#set({ status, result, card: undefined, question: undefined })
  }

  stopTask() {
    if (!this.active) return
    const done = this.#info.steps.length
    const facts = this.#agent ? truth(this.#agent.approved) : 'Nothing was bought or sent.'
    this.#finish('stopped', `Stopped ${done ? `after step ${done}` : 'before step 1'}. ${facts}`)
  }

  #step({ text, site, log, outcome }: Step, index: number) {
    if (!this.active) return
    this.#set({ steps: this.#info.steps.toSpliced(index, 1, { text, site, log: [...log], outcome }) })
  }

  #approve(approval: Approval, signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      const id = this.#nextCard++
      const last = this.#lastAmount
      const card: Card = {
        id,
        kind: approval.kind,
        question: approval.question,
        approve: approval.approve,
        decline: approval.decline,
        site: approval.site,
        amount: approval.amount,
        changedFrom: approval.amount && last && last !== approval.amount ? last : undefined,
        rows: approval.rows,
      }
      const end = (yes: boolean) => {
        if (this.#info.card?.id !== id) return
        this.#decide = undefined
        this.#lastAmount = card.amount ?? last
        this.#set({ status: 'working', card: undefined })
        resolve(yes)
      }
      signal.addEventListener('abort', () => end(false))
      this.#decide = end
      this.#shownAt = Date.now()
      this.#set({ status: 'waiting', card, viewed: this.#isViewed() })
      this.#window?.needsAttention()
    })
  }

  #ask(question: string, signal: AbortSignal): Promise<string> {
    return new Promise((resolve) => {
      const end = (text: string) => {
        if (this.#answer !== end) return
        this.#answer = undefined
        this.#set({ status: 'working', question: undefined, said: text ? [...this.#info.said, text] : this.#info.said })
        resolve(text || 'Continue')
      }
      signal.addEventListener('abort', () => end(''))
      this.#answer = end
      this.#set({ status: 'waiting', question })
      this.#window?.needsAttention()
    })
  }

  #isViewed() {
    return !!this.#tab && this.#window?.activeId === this.#tab.id
  }

  tabViewed(tab: Tab) {
    if (tab !== this.#tab || this.#info.viewed) return
    this.#shownAt = Date.now()
    this.#set({ viewed: true })
  }

  tabClosed(tab: Tab) {
    if (tab !== this.#tab) return
    this.stopTask()
    this.#tab = undefined
  }

  pageUsed(tab: Tab) {
    if (tab === this.#tab) this.#driver ? this.#driver.userInput() : this.gate.used()
  }

  openInAgentTab(url: string) {
    this.#tab?.view?.webContents.loadURL(url).catch(() => {})
  }

  handle(command: Command, window: Window) {
    switch (command.type) {
      case 'chooseModel':
        return void this.chooseModel(window)
      case 'startModel':
        return void this.startModel()
      case 'stopModel':
        return void this.stopModel()
      case 'startTask':
        return void this.start(command.task, window)
      case 'stopTask':
        return this.stopTask()
      case 'tell': {
        const text = command.text.trim()
        if (!text || !this.active) return
        if (this.#answer) return this.#answer(text)
        this.#agent?.tell(text)
        return this.#set({ said: [...this.#info.said, text] })
      }
      case 'showAgentTab':
        return this.#tab && this.#window?.reveal(this.#tab.id)
      case 'answer':
        return this.#answer?.(command.text)
      case 'decide':
        if (command.id !== this.#info.card?.id) return
        if (command.yes && (!this.#info.viewed || Date.now() - this.#shownAt < guardMs)) return
        return this.#decide?.(command.yes)
    }
  }
}

function drmMemory(pid: number): number {
  const total = new Map<string, number>()
  for (const handle of readdirSync(`/proc/${pid}/fdinfo`)) {
    const text = readFileSync(`/proc/${pid}/fdinfo/${handle}`, 'utf8')
    const client = /^drm-client-id:\s+(\d+)/m.exec(text)?.[1]
    if (!client) continue
    const used = [...text.matchAll(/^drm-memory-(?:vram|gtt)\d*:\s+(\d+) KiB/gm)]
    total.set(client, used.reduce((sum, match) => sum + Number(match[1]) * 1024, 0))
  }
  return [...total.values()].reduce((sum, value) => sum + value, 0)
}
