import { homedir } from 'node:os'
import { LocalModel } from '../model.ts'
import { runAll, runTask } from './evaluate.ts'
import { development, heldOut } from './tasks.ts'

const [set = 'development', times = '3', name = set, only] = process.argv.slice(2)
const workers = Number(process.env.WORKERS ?? 3)
const model = await LocalModel.start({
  server: 'vendor/llama/llama-server',
  file: process.env.MODEL ?? `${homedir()}/llm/Qwen3.5-9B-GGUF/Qwen3.5-9B-Q4_K_M.gguf`,
  parallel: workers,
})
const tasks = (set === 'held-out' ? heldOut : development).filter((task) => !only || only.split(',').includes(task.id))
try {
  await runAll(tasks, Number(times), (task) => runTask(task, model.think), name, workers)
} finally {
  await model.stop()
}
