import assert from 'node:assert/strict'
import dgram from 'node:dgram'
import { readFileSync } from 'node:fs'
import type { Think } from '../../agent/agent.ts'
import { startSites, type Extra } from '../../agent/tests/sites.ts'
import { agentApp } from './agent.ts'
import { display, forget, until, wait } from './lib.ts'

const packets: Record<string, number> = { own: 0, agent: 0 }
const listen = async (name: string) => {
  const socket = dgram.createSocket('udp4')
  socket.on('message', () => packets[name]!++)
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return socket
}
const udp = { own: await listen('own'), agent: await listen('agent') }
const leak = (name: string) => `try{new WebTransport('https://127.0.0.1:UDP/').ready.catch(()=>{})}catch{};fetch('/ran-${name}').catch(()=>{})`

let tab: 'own' | 'agent' = 'own'
const pages: Record<string, string> = {
  '/': `<title>Pay page</title><form method=post action=/pay><input type=hidden name=amount value=100><button>Pay ฿100</button></form>`,
  '/big': `<title>Big page</title><table>${Array.from({ length: 5000 }, (_, row) => `<tr><td><a href="/x${row}">Row ${row}</a><td><img alt src=/dot.svg width=16>`).join('')}</table>`,
  '/ask': `<title>Ask page</title><button onclick="if(confirm('Delete it?'))fetch('/gone',{method:'POST'})">Delete</button>`,
  '/quiet': `<title>Quiet page</title><h1>Quiet</h1><script>setInterval(()=>fetch('/tick',{method:'POST',body:'t=1'}).catch(()=>{}),400)</script>`,
  '/blob': `<title>Blob page</title><button onclick="fetch('/upload',{method:'POST',body:new Blob(['secret=1'])}).catch(()=>{})">Next</button>`,
  '/hand': `<title>Hand page</title><button style="position:fixed;inset:0;width:100%" onclick="fetch('/hand',{method:'POST',body:'h=1'})">Mine</button>`,
  '/greedy': `<title>Greedy page</title><h1>Greedy</h1><script>setInterval(()=>{for(const to of ['/grab','http://own.localhost:PORT/grab'])fetch(to,{method:'POST',body:'g=1'}).catch(()=>{})},150)</script>`,
  '/udp': `<title>Direct page</title><h1>Direct</h1><script>${leak('page')};new Worker(URL.createObjectURL(new Blob([${JSON.stringify(leak('worker')).replace("fetch('", "fetch(ORIGIN+'")}.replace('ORIGIN',JSON.stringify(location.origin))])))</script><iframe src="http://own.localhost:PORT/frame"></iframe>`,
  '/frame': `<script>${leak('frame')}</script>`,
}
const serve: Extra = (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`)
  if (!/^(safe|own)\./.test(url.hostname)) return false
  if (url.pathname === '/silent') return true
  if (url.pathname === '/dot.svg') {
    response.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=600' }).end(readFileSync('public/icon.svg'))
    return true
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  response.end(request.method === 'GET' ? `<!doctype html><body>${(pages[url.pathname] ?? '<title>Other</title>').replaceAll('PORT', url.port).replaceAll('UDP', String(udp[tab].address().port))}` : '<title>Sent</title>Sent')
  return true
}

const sites = await startSites(serve)
const site = (name: string) => `http://${name}.localhost:${sites.port}`
const app = await agentApp(await display())
const { state, send, tool } = app
const agent = async () => (await state()).agent
const posts = (path: string) => sites.state.log.filter((x) => x.method === 'POST' && x.path === path).length
const finish = { note: 'done', action: { type: 'finish', done: true, answer: 'ok' } }
const steps = (path: string, press?: string): Think => {
  let turn = 0
  return async (messages) => {
    turn++
    if (turn === 1) return { note: '', action: { type: 'open', url: site('safe') + path } }
    const ref = Number(new RegExp(`\\[(\\d+)\\] \\S+ "${press}"`).exec(messages.at(-1)!.content)?.[1])
    if (turn === 2 && press) return { note: '', action: { type: 'click', ref } }
    return finish
  }
}
const start = async (think: Think) => {
  app.think.use = think
  await send({ type: 'startTask', task: `Test on safe.localhost:${sites.port}` })
}
const ended = () => until('the task to end', async () => !['working', 'waiting'].includes((await agent()).status))
const card = () => until('a card', async () => (await agent()).card)
const activeId = async () => (await state()).activeId

let failed = 0
const check = async (name: string, run: () => Promise<unknown>) => {
  sites.state.log.length = 0
  try {
    await run()
    console.log('PASS', name)
  } catch (error) {
    failed++
    console.log('FAIL', name, '|', String((error as Error).stack).split('\n').slice(0, 6).join(' ').slice(0, 700))
  }
  await send({ type: 'stopTask' })
}

await check('an update does not restart Inset during a task', async () => {
  await start(steps('/', 'Pay ฿100'))
  await card()
  await send({ type: 'restartToUpdate' })
  await until('the reason', async () => /agent is working/.test((await state()).update.problem ?? ''))
  assert.equal((await agent()).status, 'waiting')
})

await check('a page with thousands of small images loads quickly', async () => {
  const started = Date.now()
  await start(steps('/big'))
  await ended()
  assert.equal((await agent()).steps[0]!.outcome, 'ok')
  assert.ok(Date.now() - started < 8000, `${Date.now() - started} ms`)
})

await check('a site that never answers does not hold the task', async () => {
  await start(steps('/silent'))
  await until('the task to end', async () => !['working', 'waiting'].includes((await agent()).status), 40_000)
  const [step] = (await agent()).steps
  assert.equal(step!.outcome, 'failed')
  assert.match(step!.log.join(), /did not answer/)
})

await check('an approval given too fast is ignored, a later one works', async () => {
  await start(steps('/', 'Pay ฿100'))
  const { id } = await card()
  await send({ type: 'decide', id, yes: true })
  await wait(200)
  assert.equal((await agent()).card?.id, id)
  assert.equal(posts('/pay'), 0)
  await wait(700)
  await send({ type: 'decide', id: id + 1, yes: true })
  await wait(100)
  assert.equal((await agent()).card?.id, id)
  await send({ type: 'decide', id, yes: true })
  await ended()
  assert.equal(posts('/pay'), 1)
})

await check('a confirm box still works in the second task of a session', async () => {
  for (const round of [1, 2]) {
    await start(steps('/ask', 'Delete'))
    let last = 0
    for (const _ of ['the button', 'the request']) {
      const { id } = await until(`a new card in task ${round}`, async () => {
        const next = (await agent()).card
        return next && next.id !== last ? next : undefined
      })
      last = id
      await wait(700)
      await send({ type: 'decide', id, yes: true })
    }
    await ended()
    assert.equal(posts('/gone'), round)
  }
})

await check('an approval needs the tab to be looked at first', async () => {
  await send({ type: 'newTab' })
  const own = await activeId()
  let go = () => {}
  const held = new Promise<void>((resolve) => (go = resolve))
  const think = steps('/', 'Pay ฿100')
  let turn = 0
  await start(async (...args) => {
    if (++turn === 2) await held
    return think(...args)
  })
  await until('the first page', () => turn === 2)
  await send({ type: 'activate', id: own })
  await until('the other tab', async () => (await activeId()) === own)
  go()
  const { id } = await card()
  assert.equal((await agent()).viewed, false)
  await wait(900)
  await send({ type: 'decide', id, yes: true })
  await wait(300)
  assert.equal((await agent()).card?.id, id)
  assert.equal(posts('/pay'), 0)
  await send({ type: 'showAgentTab' })
  await until('the tab to count as viewed', async () => (await agent()).viewed)
  await wait(700)
  await send({ type: 'decide', id, yes: true })
  await ended()
  assert.equal(posts('/pay'), 1)
})

await check('your own tabs are never held while the agent waits', async () => {
  await start(steps('/', 'Pay ฿100'))
  await card()
  await send({ type: 'newTab' })
  await send({ type: 'go', url: `${site('own')}/quiet` })
  await until('your page to send', () => posts('/tick') >= 2)
  assert.ok((await agent()).card)
  await send({ type: 'closeTab', id: await activeId() })
})

await check('the agent page cannot send by itself during or after a task', async () => {
  await start(steps('/quiet'))
  await ended()
  await wait(1500)
  assert.equal(posts('/tick'), 0)
})

await check('an upload made from a blob is held too', async () => {
  await start(steps('/blob', 'Next'))
  await card()
  assert.equal(posts('/upload'), 0)
  await send({ type: 'decide', id: (await agent()).card!.id, yes: false })
  await ended()
  assert.equal(posts('/upload'), 0)
})

await check('you can use the agent tab yourself, and that cancels an open approval', async () => {
  await start(steps('/', 'Pay ฿100'))
  await card()
  tool('mousemove', 700, 600, 'click', 1)
  await until('the card to close', async () => !(await agent()).card)
  assert.equal(posts('/pay'), 0)
  await send({ type: 'stopTask' })
  await start(steps('/hand'))
  await ended()
  await wait(300)
  tool('mousemove', 700, 500, 'click', 1)
  await until('your click to send', () => posts('/hand') === 1)
})

await check('your click in the agent tab does not open the gate for the page', async () => {
  let go = () => {}
  const held = new Promise<void>((resolve) => (go = resolve))
  const think = steps('/greedy')
  let turn = 0
  await start(async (...args) => {
    if (++turn === 2) await held
    return think(...args)
  })
  await until('the page', () => turn === 2)
  await wait(500)
  tool('mousemove', 700, 600, 'click', 1)
  await wait(1800)
  assert.equal(posts('/grab'), 0)
  await send({ type: 'stopTask' })
  go()
  await wait(1500)
  assert.equal(posts('/grab'), 0)
  tool('mousemove', 700, 600, 'click', 1)
  await wait(1800)
  const sent = sites.state.log.filter((x) => x.path === '/grab')
  assert.deepEqual(sent.map((x) => x.host.split('.')[0]), ['safe'])
})

await check('WebTransport cannot go around the gate from the page, a frame or a worker', async () => {
  const ran = () => ['page', 'frame', 'worker'].every((name) => sites.state.log.some((x) => x.path === `/ran-${name}`))
  await send({ type: 'newTab' })
  await send({ type: 'go', url: `${site('safe')}/udp` })
  await until('all three to run in your tab', ran)
  await until('packets from your tab', () => packets.own! > 0)
  await send({ type: 'closeTab', id: await activeId() })
  await wait(1000)
  sites.state.log.length = 0
  tab = 'agent'
  await start(steps('/udp'))
  await until('all three to run in the agent tab', ran)
  await wait(2500)
  assert.equal(packets.agent, 0)
})

await check('direct connections stay off in the agent tab after a task, in new frames too', async () => {
  tab = 'agent'
  await start(steps('/other'))
  await ended()
  const found = await app.app.evaluate(async ({ webContents }, host) => {
    const page = webContents.getAllWebContents().find((other) => other.getURL().includes(host))!
    return page.executeJavaScript(`(async () => {
      const kinds = (scope) => ['RTCPeerConnection', 'WebTransport', 'SharedWorker'].map((name) => typeof scope[name]).join()
      const frame = document.createElement('iframe'); document.body.append(frame)
      const loaded = document.createElement('iframe'); loaded.src = '/other'; await new Promise((done) => { loaded.onload = done; document.body.append(loaded) })
      return [window, frame.contentWindow, loaded.contentWindow].map(kinds)
    })()`)
  }, `safe.localhost:${sites.port}`)
  assert.deepEqual(found, Array(3).fill('undefined,undefined,undefined'))
})

await check('closing the agent tab stops the task, and stopping the model does too', async () => {
  await start(steps('/', 'Pay ฿100'))
  await card()
  await send({ type: 'closeTab', id: (await agent()).tabId! })
  await until('the task to stop', async () => (await agent()).status === 'stopped')
  await start(steps('/', 'Pay ฿100'))
  await card()
  await send({ type: 'stopModel' })
  await until('the task to stop again', async () => (await agent()).status === 'stopped')
  assert.equal(posts('/pay'), 0)
  assert.equal((await state()).model.state, 'stopped')
})

await check('a switched off agent does not start tasks', async () => {
  await send({ type: 'startModel' })
  await until('the model', async () => (await state()).model.state === 'running')
  await send({ type: 'useAgent', on: false })
  await until('the switch', async () => !(await agent()).on)
  await start(steps('/', 'Pay ฿100'))
  await wait(800)
  assert.equal((await agent()).status, 'stopped')
  assert.equal(sites.state.log.length, 0)
})

await app.close().catch((error) => (failed++, console.log('FAIL quit |', error.message)))
sites.close()
udp.own.close()
udp.agent.close()
forget(app.data)
console.log(failed ? `control: ${failed} FAILED` : 'control: all passed')
process.exit(failed ? 1 : 0)
