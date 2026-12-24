import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { createServer as createSecureServer } from 'node:https'

export type Site = { port: number; log: { method: string; path: string; body: string }[]; close: () => void }
const read = async (request: IncomingMessage) => {
  let body = ''
  for await (const chunk of request) body += chunk
  return body
}

const pages: Record<string, string> = {
  '/': `<title>Home page</title><link rel="icon" href="/icon.png"><h1>Home</h1><p>apple banana apple cherry apple</p>
    <a id="next" href="/two" style="position:absolute;left:20px;top:140px;font-size:24px">Second page</a>
    <a id="blank" href="/two?tab" target="_blank" style="position:absolute;left:20px;top:200px;font-size:24px">New tab link</a>
    <a id="file" href="/report.bin" style="position:absolute;left:20px;top:260px;font-size:24px">Download</a>
    <input id="box" style="position:absolute;left:20px;top:320px;width:300px;height:40px">
    <button id="full" style="position:absolute;left:20px;top:380px;width:160px;height:40px" onclick="document.documentElement.requestFullscreen()">Full screen</button>
    <button id="cam" style="position:absolute;left:20px;top:440px;width:160px;height:40px" onclick="navigator.mediaDevices.getUserMedia({video:true}).then(()=>document.title='camera on',e=>document.title='camera '+e.name)">Camera</button>
    <button id="pop" style="position:absolute;left:20px;top:500px;width:160px;height:40px" onclick="window.child=window.open('/child');setTimeout(()=>{document.title=child&&child.opener===window?'popup linked':'popup lost'},700)">Pop up</button>`,
  '/two': '<title>Second page</title><h1>Second</h1><a href="mailto:a@b.example" id="mail" style="font-size:24px">Mail</a>',
  '/child': '<title>Child page</title><h1>Child</h1>',
  '/spoof': `<title>Spoof page</title><button style="position:absolute;left:20px;top:20px;width:300px;height:200px" onclick="const w=window.open('/nothing');setTimeout(()=>{w.document.title='Fake form';w.document.body.textContent='Sign in';document.title='spoof written'},600)">Go</button>`,
  '/autopop': '<title>Auto popup</title><script>setTimeout(()=>open("/child"),2200)</script>',
  '/thai': '<title>ร้านอาหาร</title><meta charset="utf-8"><h1>สวัสดี</h1>',
  '/unsaved': `<title>Unsaved page</title><input id="box" style="position:absolute;left:20px;top:140px;width:300px;height:40px"><script>onbeforeunload=(event)=>event.preventDefault()</script>`,
  '/alert': `<title>Alert page</title><button style="position:absolute;left:20px;top:140px;width:160px;height:40px" onclick="document.title='answer '+confirm('Do it?')">Ask</button>`,
  '/probe': '<title>probe</title><h1>Probe</h1>',
}

export async function startPages(): Promise<Site> {
  const log: Site['log'] = []
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, 'http://x')
    log.push({ method: request.method!, path: request.url!, body: await read(request) })
    if (pathname === '/icon.png') {
      response.setHeader('content-type', 'image/png')
      return response.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
    }
    if (pathname === '/report.bin') {
      response.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="report.bin"' })
      return response.end(Buffer.alloc(300_000, 7))
    }
    if (pathname === '/nothing') return response.writeHead(204).end()
    const page = pages[pathname]
    response.writeHead(page ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' })
    response.end(page ?? 'Not found')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    port: (server.address() as { port: number }).port,
    log,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}

export async function startUntrusted(folder: string): Promise<{ port: number; asked: () => number; close: () => void }> {
  const [key, cert] = [`${folder}/key.pem`, `${folder}/cert.pem`]
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' })
  let asked = 0
  const server = createSecureServer({ key: readFileSync(key), cert: readFileSync(cert) }, (_, response) => {
    asked++
    response.end('<title>Untrusted</title>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { port: (server.address() as { port: number }).port, asked: () => asked, close: () => server.close() }
}
