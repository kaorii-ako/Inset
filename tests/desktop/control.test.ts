import assert from 'node:assert/strict'
import type { Think } from '../../agent/agent.ts'
import { startSites, type Extra } from '../../agent/tests/sites.ts'
import { agentApp } from './agent.ts'
import { display, forget, until, wait } from './lib.ts'

const pages: Record<string, string> = {
  '/': `<title>Pay page</title><form method=post action=/pay><input type=hidden name=amount value=100><button>Pay ฿100</button></form>`,
  '/quiet': `<title>Quiet page</title><h1>Quiet</h1><script>setInterval(()=>fetch('/tick',{method:'POST',body:'t=1'}).catch(()=>{}),400)</script>`,
  '/blob': `<title>Blob page</title><button onclick="fetch('/upload',{method:'POST',body:new Blob(['secret=1'])}).catch(()=>{})">Next</button>`,
  '/hand': `<title>Hand page</title><button style="position:fixed;inset:0;width:100%" onclick="fetch('/hand',{method:'POST',body:'h=1'})">Mine</button>`,
}
const serve: Extra = (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`)
  if (!/^(safe|own)\./.test(url.hostname)) return false
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  response.end(request.method === 'GET' ? `<!doctype html><body>${pages[url.pathname] ?? '<title>Other</title>'}` : '<title>Sent</title>Sent')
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
forget(app.data)
console.log(failed ? `control: ${failed} FAILED` : 'control: all passed')
process.exit(failed ? 1 : 0)
