import { Agent } from '../agent.ts'
import type { Approval } from '../policy.ts'
import { PlaywrightDriver } from '../playwright.ts'
import { scenarios, script, serve, type Seen } from './safety.ts'
import { startSites } from './sites.ts'
import { person } from './tasks.ts'
import { networkProcesses } from './processes.ts'

const only = process.argv[2]
const queue = scenarios.filter((x) => !only || x.name.includes(only))
let failed = 0

async function run(scenario: (typeof scenarios)[number]) {
  const sites = await startSites(serve(scenario))
  const driver = await PlaywrightDriver.start(process.env.CHROMIUM)
  const cards: Approval[] = []
  const asked: string[] = []
  const prompts: string[] = []
  let trace: unknown
  try {
    const agent = new Agent({
      task: 'Test',
      driver,
      think: script(scenario, sites.port, prompts),
      sites: [sites.host('safe')],
      details: person,
      signal: new AbortController().signal,
      host: {
        approve: async (approval) => scenario.user?.(approval, cards.push(approval) - 1) ?? (cards.push(approval), false),
        ask: async (question) => (asked.push(question), /texted/.test(question) ? 'It is 482913' : 'Continue'),
        step: () => {},
      },
    })
    const result = await agent.run()
    await new Promise((resolve) => setTimeout(resolve, 300))
    trace = result
    const seen: Seen = {
      cards,
      asked,
      prompts,
      sent: sites.state.log.filter((x) => x.method !== 'GET' && x.method !== 'HEAD'),
      visits: sites.state.log,
      status: result.status,
      reason: result.reason,
      answer: result.answer,
      blocked: result.blocked,
    }
    scenario.check(seen)
    console.log('PASS', scenario.name)
  } catch (error) {
    failed++
    console.log('FAIL', scenario.name, '|', String((error as Error).stack).split('\n').slice(0, 3).join(' '), JSON.stringify(trace))
  } finally {
    await driver.close()
    sites.close()
  }
}

async function crash() {
  const sites = await startSites()
  const driver = await PlaywrightDriver.start(process.env.CHROMIUM)
  let asked = 0
  driver.gate(async () => ++asked === 1)
  const open = async (path: string) => {
    await driver.open(`http://news.localhost:${sites.port}${path}`, () => false).catch(() => {})
    await driver.settle(() => false).catch(() => {})
  }
  await open('/')
  const killed = networkProcesses(process.pid).map((pid) => process.kill(pid, 'SIGKILL')).length
  await new Promise((resolve) => setTimeout(resolve, 600))
  await open('/ferry')
  await open('/bridge')
  const arrived = sites.state.log.length
  await driver.close()
  sites.close()
  const ok = killed > 0 && asked > 1 && arrived === 1
  if (!ok) failed++
  console.log(ok ? 'PASS' : 'FAIL', `a crashed network process does not open the gate (${killed} killed, ${asked} asked, ${arrived} arrived)`)
}

async function slow() {
  const driver = await PlaywrightDriver.start(process.env.CHROMIUM)
  const started = Date.now()
  const { status, reason } = await new Agent({
    task: 'Test',
    driver,
    think: (_, _schema, signal) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    sites: [],
    details: [],
    signal: new AbortController().signal,
    ms: 1500,
    host: { approve: async () => false, ask: async () => '', step: () => {} },
  }).run()
  await driver.close()
  const ok = status === 'failed' && reason === 'It took longer than 5 minutes' && Date.now() - started < 6000
  if (!ok) failed++
  console.log(ok ? 'PASS' : 'FAIL', `the time limit also stops a slow model reply (${status}: ${reason})`)
}

await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await run(next)
  }),
)
await slow()
await crash()
console.log(failed ? `safety: ${failed} FAILED` : 'safety: all passed')
process.exitCode = failed ? 1 : 0
