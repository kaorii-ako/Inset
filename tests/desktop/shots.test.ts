import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { agentApp } from './agent.ts'
import { display, forget, until, wait } from './lib.ts'

if (!process.env.MODEL) throw new Error('Set MODEL to a .gguf file')
const app = await agentApp(await display(), process.env.MODEL)
const { ui, state, send, shot } = app
const go = async (url: string) => {
  await send({ type: 'go', url })
  await until(url, async () => {
    const { tabs, activeId } = await state()
    const tab = tabs.find((x) => x.id === activeId)
    return tab && !tab.loading && tab.url.startsWith('http') && tab.title
  }, 40_000)
}
mkdirSync('public/screens', { recursive: true })
const keep = (name: string) => {
  shot(name)
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', `out/shots/${name}.png`, '-vf', 'crop=1438:898:0:0', '-pix_fmt', 'rgb24', '-compression_level', '100', '-pred', 'mixed', `public/screens/${name}.png`])
}
await send({ type: 'theme', value: 'light' })
await send({ type: 'useAgent', on: false })
for (const url of ['https://en.wikivoyage.org/wiki/Bangkok', 'https://th.wikipedia.org/wiki/กรุงเทพมหานคร']) {
  await go(url)
  await send({ type: 'newTab' })
}
await go('https://en.wikipedia.org/wiki/Chao_Phraya_River')
await wait(2500)
keep('browser')
await until('the model to stop', async () => (await state()).model.state === 'stopped')
await send({ type: 'startModel' })
await until('the model', async () => (await state()).model.state === 'running', 200_000)
await send({ type: 'askPane', open: true })
const pane = ui.getByRole('complementary', { name: 'Ask about this page' })
for (const [name, ask] of [
  ['question', async () => {
    await pane.getByRole('textbox').fill('Where does the river begin, and how long is it?')
    await pane.getByRole('textbox').press('Enter')
  }],
  ['summary', () => pane.getByRole('button', { name: 'Summarize' }).click()],
] as const) {
  const started = Date.now()
  await wait(300)
  await ask()
  await until('reading', async () => (await state()).ask.status === 'reading')
  await until('the answer', async () => (await state()).ask.status !== 'reading', 900_000)
  const { ask: info, model } = await state()
  console.log(name, Math.round((Date.now() - started) / 1000), 's', JSON.stringify({ ...info, memory: model.memory, gpu: model.gpuMemory }))
  if (name === 'question') {
    await pane.locator('button[title="Show on the page"]').first().click()
    await wait(800)
    keep('ask')
  }
}
await app.close()
forget(app.data)
process.exit()
