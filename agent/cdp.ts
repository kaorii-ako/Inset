import { ActionError, type Control, type Snapshot } from './driver.ts'
import { installPageReader } from './page.ts'

export type Cdp = {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>
  on(listener: (method: string, params: Record<string, unknown>) => void): void
}

type Evaluated = {
  result: { value?: unknown }
  exceptionDetails?: { exception?: { description?: string }; text: string }
}

const quietMs = 300
const longestMs = 7000
const silentMs = 30_000
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export class CdpPage {
  #cdp: Cdp
  #world?: Promise<number>
  #loading = false
  #inflight = new Set<string>()
  #busyAt = 0
  #accept = false

  constructor(cdp: Cdp) {
    this.#cdp = cdp
    cdp.on((method, params) => this.#event(method, params))
  }

  async start() {
    await this.#cdp.send('Page.enable')
    await this.#cdp.send('Network.enable')
  }

  #event(method: string, params: Record<string, unknown>) {
    const id = String(params.requestId ?? '')
    switch (method) {
      case 'Page.frameNavigated':
        if (!(params.frame as { parentId?: string }).parentId) this.#world = undefined
        break
      case 'Page.frameStartedLoading':
        this.#loading = true
        break
      case 'Page.loadEventFired':
      case 'Page.frameStoppedLoading':
        this.#loading = false
        break
      case 'Network.requestWillBeSent':
        if (params.type !== 'WebSocket' && params.type !== 'EventSource' && params.type !== 'Media') {
          this.#inflight.add(id)
        }
        break
      case 'Network.loadingFinished':
      case 'Network.loadingFailed':
        this.#inflight.delete(id)
        break
      case 'Page.javascriptDialogOpening':
        void this.#cdp
          .send('Page.handleJavaScriptDialog', { accept: params.type === 'beforeunload' || this.#accept })
          .catch(() => {})
        break
      default:
        return
    }
    this.#busyAt = Date.now()
  }

  acceptDialogs(accept: boolean) {
    this.#accept = accept
  }

  async #context(): Promise<number> {
    this.#world ??= (async () => {
      const { frameTree } = (await this.#cdp.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
      const { executionContextId } = (await this.#cdp.send('Page.createIsolatedWorld', {
        frameId: frameTree.frame.id,
        worldName: 'inset',
      })) as { executionContextId: number }
      await this.#cdp.send('Runtime.evaluate', {
        expression: `(${installPageReader.toString()})()`,
        contextId: executionContextId,
      })
      return executionContextId
    })()
    return this.#world
  }

  async call<Value>(method: string, ...args: unknown[]): Promise<Value> {
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ActionError('The page stopped responding')), silentMs)
    })
    try {
      return await Promise.race([this.#read<Value>(method, args), late])
    } finally {
      clearTimeout(timer)
    }
  }

  async #read<Value>(method: string, args: unknown[]): Promise<Value> {
    for (let attempt = 0; ; attempt++) {
      try {
        const { result, exceptionDetails } = (await this.#cdp.send('Runtime.evaluate', {
          expression: `insetReader.${method}(${args.map((arg) => JSON.stringify(arg)).join(',')})`,
          contextId: await this.#context(),
          returnByValue: true,
        })) as Evaluated
        if (!exceptionDetails) return result.value as Value
        const text = exceptionDetails.exception?.description ?? exceptionDetails.text
        throw new ActionError(text.split('\n')[0]!.replace(/^Error: /, ''))
      } catch (error) {
        if (error instanceof ActionError && !/insetReader is not defined/.test(error.message)) throw error
        if (attempt === 4) throw error
        this.#world = undefined
        await wait(150)
      }
    }
  }

  snapshot = () => this.call<Snapshot>('read')
  describe = (ref: number) => this.call<Control>('describe', ref)

  async open(url: string, held: () => boolean) {
    let waiting = true
    const late = async () => {
      for (let spent = 0; waiting && spent < silentMs; await wait(100)) if (!held()) spent += 100
      if (!waiting) return {}
      this.#cdp.send('Page.stopLoading').catch(() => {})
      throw new ActionError('The site did not answer')
    }
    const go = () => {
      const opened = this.#cdp.send('Page.navigate', { url }) as Promise<{ errorText?: string; isDownload?: boolean }>
      opened.catch(() => {})
      return Promise.race([opened, late()])
    }
    try {
      await this.#open(go)
    } finally {
      waiting = false
    }
  }

  async #open(go: () => Promise<{ errorText?: string; isDownload?: boolean }>) {
    let { errorText, isDownload } = await go()
    if (errorText === 'net::ERR_ABORTED' && !isDownload) ({ errorText, isDownload } = await go())
    if (isDownload) throw new ActionError('That address is a file to download, not a page')
    if (errorText) throw new ActionError(`The page did not load (${errorText})`)
  }

  async click(ref: number) {
    const point = await this.call<{ x: number; y: number }>('locate', ref)
    const mouse = { ...point, button: 'left', clickCount: 1 }
    await this.#cdp.send('Input.dispatchMouseEvent', { ...point, type: 'mouseMoved' })
    await this.#cdp.send('Input.dispatchMouseEvent', { ...mouse, type: 'mousePressed', buttons: 1 })
    await this.#cdp.send('Input.dispatchMouseEvent', { ...mouse, type: 'mouseReleased' })
  }

  async type(ref: number, text: string) {
    if (await this.call<boolean>('focus', ref, text)) return
    if (text) await this.#cdp.send('Input.insertText', { text })
    else await this.#key('Backspace', 8)
  }

  async enter(ref: number) {
    await this.call('focus', ref, null)
    await this.#key('Enter', 13, '\r')
  }

  async #key(key: string, code: number, text?: string) {
    const event = { key, code: key, windowsVirtualKeyCode: code, text }
    await this.#cdp.send('Input.dispatchKeyEvent', { ...event, type: text ? 'keyDown' : 'rawKeyDown' })
    await this.#cdp.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp', text: undefined })
  }

  select = (ref: number, option: string) => this.call<void>('choose', ref, option)

  async scroll(direction: 'up' | 'down') {
    await this.#cdp.send('Runtime.evaluate', {
      expression: `scrollBy({ top: ${direction === 'down' ? 1 : -1} * innerHeight * 0.85, behavior: 'instant' })`,
      contextId: await this.#context(),
    })
  }

  async back() {
    const { currentIndex, entries } = (await this.#cdp.send('Page.getNavigationHistory')) as {
      currentIndex: number
      entries: { id: number; url: string }[]
    }
    const entry = entries[currentIndex - 1]
    if (!entry || entry.url === 'about:blank') throw new ActionError('There is no earlier page')
    await this.#cdp.send('Page.navigateToHistoryEntry', { entryId: entry.id })
  }

  async settle(held: () => boolean) {
    this.#busyAt = Date.now()
    let spent = 0
    while (spent < longestMs) {
      await wait(50)
      if (held()) {
        this.#busyAt = Date.now()
        continue
      }
      spent += 50
      const quiet = Date.now() - this.#busyAt >= quietMs
      if (quiet && !this.#loading && !this.#inflight.size) return
      if (quiet && spent > 3000 && !this.#loading) break
    }
    this.#inflight.clear()
    this.#loading = false
  }
}
