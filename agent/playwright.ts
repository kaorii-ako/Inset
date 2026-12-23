import { request as httpRequest, createServer, type IncomingMessage, type Server } from 'node:http'
import { chromium } from 'playwright-core'
import { CdpPage } from './cdp.ts'
import type { Decide, Driver } from './driver.ts'

const readBody = async (message: IncomingMessage) => {
  const chunks: Buffer[] = []
  for await (const chunk of message) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

export class PlaywrightDriver extends CdpPage implements Driver {
  #decide: Decide = async () => false
  #close: () => Promise<void> = async () => {}

  static async start(executablePath?: string): Promise<PlaywrightDriver> {
    let decide: Decide = async () => false
    const proxy: Server = createServer(async (incoming, outgoing) => {
      const body = await readBody(incoming)
      const url = incoming.url ?? ''
      const { method = 'GET', headers } = incoming
      const allowed = await decide({
        url,
        method,
        body: body.toString('utf8'),
        main: headers['sec-fetch-dest'] === 'document',
        ping: headers['sec-fetch-mode'] === 'no-cors' && method === 'POST',
      }).catch(() => false)
      if (!allowed) return void outgoing.destroy()
      const target = new URL(url)
      const forward = httpRequest(
        { host: '127.0.0.1', port: target.port || 80, path: target.pathname + target.search, method, headers },
        (response) => {
          outgoing.writeHead(response.statusCode ?? 502, response.headers)
          response.pipe(outgoing)
        },
      )
      forward.on('error', () => outgoing.destroy())
      forward.end(body)
    })
    proxy.on('connect', (_, socket) => socket.destroy())
    proxy.on('upgrade', (_, socket) => socket.destroy())
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
    const { port } = proxy.address() as { port: number }
    const browser = await chromium.launch({
      executablePath,
      proxy: { server: `http://127.0.0.1:${port}`, bypass: '<-loopback>' },
      args: ['--block-new-web-contents', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    })
    const context = await browser.newContext({ viewport: { width: 1100, height: 800 } })
    const page = await context.newPage()
    const session = await context.newCDPSession(page)
    const names = [
      'Page.frameNavigated', 'Page.frameStartedLoading', 'Page.frameStoppedLoading', 'Page.loadEventFired',
      'Page.javascriptDialogOpening', 'Network.requestWillBeSent', 'Network.loadingFinished', 'Network.loadingFailed',
    ] as const
    page.on('dialog', () => {})
    const driver = new PlaywrightDriver({
      send: (method, params) => session.send(method as 'Page.enable', params as never),
      on: (listener) => {
        for (const name of names) session.on(name, (params: unknown) => listener(name, params as Record<string, unknown>))
      },
    })
    decide = (request) => driver.#decide(request)
    driver.#close = async () => {
      await browser.close()
      proxy.closeAllConnections()
      proxy.close()
    }
    await driver.start()
    return driver
  }

  gate(decide: Decide) {
    this.#decide = decide
  }

  onUserInput() {}

  close() {
    return this.#close()
  }
}
