import type { OnBeforeRequestListenerDetails, Session, WebContents } from 'electron'
import { CdpPage } from '../agent/cdp.ts'
import type { Decide, Driver, Request } from '../agent/driver.ts'

const afterTaskMs = 10_000
const hidden = `for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport', 'SharedWorker']) delete globalThis[name]`

export class AgentGate {
  #session: Session
  #decide?: Decide
  #usedAt = -Infinity
  onBlockedDownload?: () => void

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

  set(decide?: Decide) {
    this.#decide = decide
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
    if (method === 'GET' || method === 'HEAD') return !/^wss?:/.test(url)
    return Date.now() - this.#usedAt < afterTaskMs
  }
}

export class ElectronDriver extends CdpPage implements Driver {
  #contents: WebContents
  #gate: AgentGate
  #sending: { count: number }
  #onInput: () => void = () => {}
  #input: (event: Electron.Event, input: Electron.InputEvent) => void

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
      on: (listener) => contents.debugger.on('message', (_, method, params) => listener(method, params)),
    })
    this.#contents = contents
    this.#gate = gate
    this.#sending = sending
    this.#input = (_, { type }) => {
      if (/^(mouseDown|rawKeyDown|keyDown|char|gestureTap|touchStart)$/.test(type)) this.userInput()
    }
    contents.on('input-event', this.#input)
  }

  static async start(contents: WebContents, gate: AgentGate): Promise<ElectronDriver> {
    const leave = (event: Electron.Event) => event.preventDefault()
    contents.on('will-prevent-unload', leave)
    await contents.loadURL('about:blank').catch(() => {})
    contents.off('will-prevent-unload', leave)
    if (contents.debugger.isAttached()) contents.debugger.detach()
    contents.debugger.attach('1.3')
    const driver = new ElectronDriver(contents, gate)
    await driver.start()
    await contents.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: hidden, runImmediately: true })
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

  close() {
    this.#gate.set()
    if (this.#contents.isDestroyed()) return
    this.#contents.off('input-event', this.#input)
    if (this.#contents.debugger.isAttached()) this.#contents.debugger.detach()
  }
}
