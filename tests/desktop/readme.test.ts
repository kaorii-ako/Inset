import { startSites } from '../../agent/tests/sites.ts'
import { development } from '../../agent/tests/tasks.ts'
import { agentApp, play } from './agent.ts'
import { display, forget, until, wait } from './lib.ts'

if (!process.env.MODEL) throw new Error('Set MODEL to a .gguf file')
const sites = await startSites()
const app = await agentApp(await display(), process.env.MODEL)
const { ui, state, send, shot } = app
const both = async (name: string) => {
  for (const value of ['light', 'dark']) {
    await send({ type: 'theme', value })
    await wait(1200)
    shot(`readme-${name}-${value}`)
  }
}
const go = async (url: string) => {
  await send({ type: 'go', url })
  await until(url, async () => {
    const { tabs, activeId } = await state()
    const tab = tabs.find((x) => x.id === activeId)
    return tab && !tab.loading && tab.url.startsWith('http') && tab.title
  }, 40_000)
}
for (const url of ['https://en.wikivoyage.org/wiki/Bangkok', 'https://th.wikipedia.org/wiki/กรุงเทพมหานคร']) {
  await go(url)
  await send({ type: 'newTab' })
}
await go('https://en.wikipedia.org/wiki/Chao_Phraya_River')
await wait(2500)
await both('browser')
await send({ type: 'askPane', open: true })
const pane = ui.getByRole('complementary', { name: 'Ask about this page' })
await pane.getByRole('textbox').fill('Where does the river begin, and how long is it?')
await pane.getByRole('textbox').press('Enter')
await until('reading', async () => (await state()).ask.status === 'reading')
await until('the answer', async () => (await state()).ask.status !== 'reading', 200_000)
await pane.locator('button[title="Show on the page"]').first().click()
await wait(800)
await both('ask')
console.log('ask done')
await send({ type: 'askPane', open: false })
const task = development.find(({ id }) => id === 'book-flight')!
const host = (name: string) => `${name}.localhost:${sites.port}`
const played = await play(app, task.text(host), async (card) => {
  console.log(card.kind, card.question, JSON.stringify(card.rows))
  if (card.kind === 'pay') await both('card')
  return card.kind !== 'pay'
})
console.log(played.status, played.result)
await app.close()
forget(app.data)
process.exit()
