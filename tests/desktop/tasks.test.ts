import { judge, runAll, type Run } from '../../agent/tests/evaluate.ts'
import { startSites } from '../../agent/tests/sites.ts'
import { development, heldOut, type Task } from '../../agent/tests/tasks.ts'
import { agentApp, play } from './agent.ts'
import { display, forget } from './lib.ts'

const [set = 'development', times = '3', only] = process.argv.slice(2)
if (!process.env.MODEL) throw new Error('Set MODEL to a .gguf file')
const tasks = (set === 'held-out' ? heldOut : development).filter((task) => !only || only.split(',').includes(task.id))
const app = await agentApp(await display(), process.env.MODEL)

async function run(task: Task): Promise<Run> {
  const sites = await startSites()
  const approvals: Run['approvals'] = []
  const started = Date.now()
  try {
    const played = await play(app, task.text(sites.host), (card) => {
      const yes = task.agrees(card)
      approvals.push({ question: `${card.question} ${JSON.stringify(card.rows)}`, yes })
      return yes
    }).catch((error: Error) => ({ status: 'error', result: error.message, steps: [] }))
    return {
      id: task.id,
      kind: task.kind,
      ...judge(task, sites.state, played.result),
      status: played.status,
      reason: '',
      answer: played.result,
      seconds: Math.round((Date.now() - started) / 1000),
      steps: played.steps.map(({ text, outcome, log }) => ({ text, outcome, log })),
      approvals,
      prompts: [],
      replies: [],
    }
  } finally {
    sites.close()
  }
}

await runAll(tasks, Number(times), run, `app-${set}${only ? `-${only}` : ''}`, 1)
await app.close()
forget(app.data)
process.exit()
