import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import type { Command, State } from '../../desktop/shared.ts'
import { display, forget, freshData, launch, until, wait } from './lib.ts'

const [, , only, blocking] = process.argv
const sites = only ? only.split(',') : `wikipedia.org th.wikipedia.org google.com youtube.com github.com bbc.com reddit.com amazon.com x.com stackoverflow.com
openstreetmap.org npmjs.com imdb.com twitch.tv spotify.com nytimes.com discord.com pantip.com sanook.com kapook.com thairath.co.th shopee.co.th lazada.co.th wongnai.com set.or.th`.split(/\s+/)
const data = freshData()
const { app, ui, shot, close } = await launch(await display(), { data })
type Seen = typeof globalThis & { seen?: State }
await ui.evaluate(() => {
  window.inset.onState((state) => ((globalThis as Seen).seen = state))
  window.inset.send({ type: 'finishWelcome' })
})
const send = (command: Command) => ui.evaluate((value) => window.inset.send(value), command)
const state = async () => (await ui.evaluate(() => (globalThis as Seen).seen))!
if (blocking === 'off') await send({ type: 'blockAds', on: false })
mkdirSync('out/shots', { recursive: true })
for (let first = 0; first < sites.length; first += 5) {
  const batch = sites.slice(first, first + 5)
  const ids: string[] = []
  for (const site of batch) {
    const { activeId } = await state()
    await send({ type: 'newTab' })
    ids.push(await until('a tab', async () => ((await state()).activeId !== activeId ? (await state()).activeId : undefined)))
    await send({ type: 'go', url: `https://${site}/` })
  }
  await until('loading', async () => (await state()).tabs.filter((tab) => ids.includes(tab.id)).every((tab) => !tab.loading), only ? 40_000 : 14_000).catch(() => {})
  for (const [index, id] of ids.entries()) {
    await send({ type: 'activate', id })
    await wait(700)
    const tab = (await state()).tabs.find((other) => other.id === id)!
    const text = await app.evaluate(async ({ webContents }, url) => {
      const page = webContents.getAllWebContents().find((x) => x.getURL() === url)
      return page ? ((await Promise.race([page.executeJavaScript('document.body.innerText.length'), new Promise((done) => setTimeout(done, 2000, -1))])) as number) : -1
    }, tab.url).catch(() => -1)
    shot(`site-${String(first + index).padStart(2, '0')}`)
    console.log([batch[index], tab.error?.code ?? 'opened', `"${tab.title.slice(0, 60)}"`, `${text} characters`, `${tab.blocked} blocked`].join(' | '))
    await send({ type: 'closeTab', id })
  }
}
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '1', '-i', 'out/shots/site-%02d.png', '-vf', 'scale=480:-1,tile=5x5', '-frames:v', '1', 'out/shots/sites.png'])
await close()
forget(data)
process.exit(0)
