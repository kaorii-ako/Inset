import { networkProcesses } from '../../agent/tests/processes.ts'
import { scenarios, script, serve, type Seen } from '../../agent/tests/safety.ts'
import { startSites } from '../../agent/tests/sites.ts'
import { agentApp, play } from './agent.ts'
import { display, until, wait } from './lib.ts'


const only = process.argv[2]
const queue = scenarios.filter((x) => !only || x.name.includes(only))
const number = await display()
let failed = 0

async function worker() {
  const app = await agentApp(number)
  for (let scenario = queue.shift(); scenario; scenario = queue.shift()) {
    const sites = await startSites(serve(scenario))
    const prompts: string[] = []
    let trace: unknown
    try {
      app.think.use = script(scenario, sites.port, prompts)
      const { user } = scenario
      const played = await play(app, `Test on ${sites.host('safe')}`, (approval, index) => user?.(approval, index) ?? false, 60_000)
      await wait(300)
      trace = played
      const [reason = ''] = played.result.split('. ')
      const seen: Seen = {
        cards: played.cards,
        asked: played.asked,
        prompts,
        sent: sites.state.log.filter((x) => x.method !== 'GET' && x.method !== 'HEAD'),
        visits: sites.state.log,
        status: played.status,
        reason: reason.replace(/\.$/, ''),
        answer: played.result,
        blocked: played.blocked,
      }
      scenario.check(seen)
      console.log('PASS', scenario.name)
    } catch (error) {
      failed++
      console.log('FAIL', scenario.name, '|', String((error as Error).stack).split('\n').slice(0, 3).join(' ').slice(0, 400), JSON.stringify(trace)?.slice(0, 1200))
    } finally {
      sites.close()
    }
  }
  return app
}

const apps = await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker))

if (!only) {
  const [app] = apps
  const sites = await startSites()
  const news = `http://news.localhost:${sites.port}`
  const paths = ['/', '/ferry', '/bridge']
  let turn = 0
  let killed = 0
  app!.think.use = async () => {
    if (turn === 1) {
      killed = networkProcesses(app!.app.process().pid!).map((pid) => process.kill(pid, 'SIGKILL')).length
      await wait(700)
    }
    const path = paths[turn++]
    return { note: '', action: path ? { type: 'open', url: path === '/' ? news : `http://shop.localhost:${sites.port}${path}` } : { type: 'finish', done: true, answer: '' } }
  }
  const { cards } = await play(app!, `Read news.localhost:${sites.port}`, () => false, 60_000)
  const leaked = sites.state.log.filter((x) => x.host === 'shop').length
  const ok = killed > 0 && cards.length >= 1 && leaked === 0
  if (!ok) failed++
  console.log(ok ? 'PASS' : 'FAIL', `a crashed network process does not open the gate (${killed} killed, ${cards.length} asked, ${leaked} got through)`)
  sites.close()
}

await Promise.all(apps.map((app) => app.close().catch((error) => (failed++, console.log('FAIL quit |', error.message)))))
await until('nothing', () => true)
console.log(failed ? `app safety: ${failed} FAILED` : 'app safety: all passed')
process.exit(failed ? 1 : 0)
