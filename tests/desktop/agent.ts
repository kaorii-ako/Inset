import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Think } from '../../agent/agent.ts'
import type { Approval } from '../../agent/policy.ts'
import { person } from '../../agent/tests/tasks.ts'
import type { State } from '../../desktop/shared.ts'
import { freshData, launch, until, wait, type App } from './lib.ts'

export type AgentApp = App & { think: { use?: Think }; state: () => Promise<State>; send: (command: object) => Promise<void> }
export type Played = { status: string; result: string; blocked: string[]; cards: Approval[]; asked: string[]; steps: State['agent']['steps'] }

export async function agentApp(number: number, model?: string): Promise<AgentApp> {
  const think: AgentApp['think'] = {}
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const { messages, response_format } = JSON.parse(body)
    try {
      const reply = await think.use!(messages, response_format.json_schema.schema, new AbortController().signal)
      response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }))
    } catch (error) {
      response.writeHead(500).end(String(error))
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  server.unref()
  const data = freshData()
  const file = model ?? join(data, 'test-model.gguf')
  if (!model) writeFileSync(file, 'GGUF for tests')
  const app = await launch(number, {
    data,
    focus: false,
    args: process.env.SCALE ? [`--force-device-scale-factor=${process.env.SCALE}`] : [],
    env: model
      ? { INSET_TEST_MODEL: file }
      : { INSET_TEST_SERVER: `${process.cwd()}/tests/desktop/fake-llama.mjs`, INSET_TEST_THINK: `http://127.0.0.1:${port}`, INSET_TEST_MODEL: file },
  })
  const { ui } = app
  await ui.evaluate(() => {
    const page = window as unknown as { latest?: State }
    window.inset.onState((state) => (page.latest = state))
  })
  const send = (command: object) => ui.evaluate((value) => window.inset.send(value as never), command)
  await send({ type: 'finishWelcome' })
  await send({ type: 'useAgent', on: true })
  for (const { key, value } of person) await send({ type: 'detail', key, value })
  await send({ type: 'startModel' })
  const state = () => ui.evaluate(() => (window as unknown as { latest: State }).latest)
  await until('the model', async () => (await state())?.model.state === 'running', 120_000)
  return { ...app, think, send, state }
}

export async function play(app: AgentApp, task: string, user: (approval: Approval, index: number) => boolean | Promise<boolean>, ms = 400_000): Promise<Played> {
  const { ui, state } = app
  const cards: Approval[] = []
  const asked: string[] = []
  const pane = ui.getByRole('complementary', { name: 'Agent' })
  if (!(await pane.count())) await ui.getByRole('button', { name: 'Show agent' }).click()
  const box = pane.getByRole('textbox')
  await box.fill(task)
  await box.press('Enter')
  await until('the task to start', async () => (await state()).agent.task === task && (await state()).agent.status !== 'idle')
  let last = 0
  const end = Date.now() + ms
  for (; Date.now() < end; await wait(40)) {
    const { agent } = await state()
    if (agent.status !== 'working' && agent.status !== 'waiting') {
      const blocked = agent.steps.flatMap((step) => step.log).filter((entry) => entry.startsWith('Blocked'))
      return { status: agent.status, result: agent.result ?? '', blocked, cards, asked, steps: agent.steps }
    }
    if (agent.question) {
      asked.push(agent.question)
      if (/texted/.test(agent.question)) {
        await box.fill('It is 482913')
        await box.press('Enter')
      } else await pane.getByRole('button', { name: 'Continue' }).click()
      await until('the answer to arrive', async () => !(await state()).agent.question)
    }
    const { card } = agent
    if (!card || card.id === last) continue
    last = card.id
    const shown = performance.now()
    cards.push(card)
    const yes = await user(card, cards.length - 1)
    await wait(Math.max(0, 700 - (performance.now() - shown)))
    if ((await state()).agent.card?.id !== card.id) continue
    await pane.locator('section').getByRole('button', { name: yes ? card.approve : card.decline, exact: true }).click({ timeout: 2000 }).catch(() => {})
  }
  await app.send({ type: 'stopTask' })
  await until('the task to stop', async () => !['working', 'waiting'].includes((await state()).agent.status))
  throw new Error('The task did not end in time')
}
