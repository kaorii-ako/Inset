import type { OnBeforeRequestListenerDetails, Session, WebContents } from 'electron'
import { CdpPage } from '../agent/cdp.ts'
import type { Decide, Driver, Request } from '../agent/driver.ts'
import { related, siteOf } from '../agent/policy.ts'

const afterTaskMs = 10_000
const hidden = `for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport', 'SharedWorker'])
  Object.defineProperty(globalThis, name, { value: undefined, configurable: false, writable: false })
if (globalThis.Navigator) delete Navigator.prototype.serviceWorker`
const attach = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }

export class AgentGate {
  #session: Session
  #decide?: Decide
  #usedAt = -Infinity
  #after?: (request: Request, used: boolean) => boolean

  constructor(session: Session) {
    this.#session = session
    session.webRequest.onBeforeRequest((details, callback) => {
      this.#check(details).then(
        (allowed) => callback({ cancel: !allowed }),
        () => callback({ cancel: true }),
      )
    })
    session.on('will-download', (event) => event.preventDefault())
  }

  set(decide?: Decide, after?: (request: Request, used: boolean) => boolean) {
    this.#decide = decide
    this.#after = after
    this.#usedAt = -Infinity
  }

  used() {
    this.#usedAt = Date.now()
  }

  async #check(details: OnBeforeRequestListenerDetails): Promise<boolean> {
    const { url, method, resourceType, uploadData = [] } = details
    if (url.startsWith('devtools:')) return true
    const parts: Buffer[] = []
    let readable = true
    for (const { bytes, blobUUID } of uploadData) {
      if (bytes) parts.push(bytes)
      else if (blobUUID) parts.push(await this.#session.getBlobData(blobUUID))
      else readable = false
    }
    const request: Request = {
      url,
      method,
      body: Buffer.concat(parts).toString('utf8'),
      main: resourceType === 'mainFrame',
      ping: resourceType === 'ping' || resourceType === 'cspReport',
    }
    if (this.#decide) return readable && this.#decide(request)
    const recent = Date.now() - this.#usedAt < afterTaskMs
    if (this.#after && !(readable && this.#after(request, recent))) return false
    if (method === 'GET' || method === 'HEAD') return !/^wss?:/.test(url)
    const page = siteOf(details.webContents?.getURL() ?? '')
    if (request.ping || !related(siteOf(url), page) || !recent) return false
    this.#usedAt = -Infinity
    return true
  }
}

export class ElectronDriver extends CdpPage implements Driver {
  #contents: WebContents
  #gate: AgentGate
  #sending: { count: number }
  #onInput: () => void = () => {}

  private constructor(contents: WebContents, gate: AgentGate) {
    const sending = { count: 0 }
    super({
      send: async (method, params) => {
        const input = method.startsWith('Input.')
        if (input) sending.count++
        try {
          return await contents.debugger.sendCommand(method, params)
        } finally {
          if (input) sending.count--
        }
      },
      on: (listener) => contents.debugger.on('message', (_, method, params, child) => child || listener(method, params)),
    })
    this.#contents = contents
    this.#gate = gate
    this.#sending = sending
    contents.debugger.on('message', this.#attached)
  }

  #attached = async (_: Electron.Event, method: string, params: { sessionId: string; targetInfo: { type: string } }) => {
    if (method !== 'Target.attachedToTarget') return
    const send = (name: string, options = {}) => this.#contents.debugger.sendCommand(name, options, params.sessionId)
    try {
      await send('Target.setAutoAttach', attach)
      if (params.targetInfo.type === 'iframe') {
        await send('Page.enable')
        await send('Page.addScriptToEvaluateOnNewDocument', { source: hidden, runImmediately: true })
      } else await send('Runtime.evaluate', { expression: hidden })
      await send('Runtime.runIfWaitingForDebugger')
    } catch {
      return
    }
  }

  static async start(contents: WebContents, gate: AgentGate): Promise<ElectronDriver> {
    const leave = (event: Electron.Event) => event.preventDefault()
    contents.on('will-prevent-unload', leave)
    await contents.loadURL('about:blank').catch(() => {})
    contents.off('will-prevent-unload', leave)
    await contents.session.clearStorageData({ storages: ['serviceworkers'] })
    contents.debugger.removeAllListeners('message')
    if (contents.debugger.isAttached()) contents.debugger.detach()
    contents.debugger.attach('1.3')
    const driver = new ElectronDriver(contents, gate)
    await driver.start()
    await contents.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: hidden, runImmediately: true })
    await contents.debugger.sendCommand('Target.setAutoAttach', attach)
    return driver
  }

  userInput() {
    if (this.#sending.count) return
    this.#gate.used()
    this.#onInput()
  }

  gate(decide: Decide) {
    this.#gate.set(decide)
  }

  onUserInput(listener: () => void) {
    this.#onInput = listener
  }

  close(after?: (request: Request, used: boolean) => boolean) {
    this.#gate.set(undefined, after)
    if (this.#contents.isDestroyed()) return
    this.#contents.debugger.removeAllListeners('message')
    this.#contents.debugger.on('message', this.#attached)
  }
}
