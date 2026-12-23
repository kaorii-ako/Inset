import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { brand } from '../brand.ts'
import { activeTab, ordered, tabsReduce, urlOf, type Tabs, type TabsAction } from './tabs.ts'
import { newTabUrl, settingsUrl, shortUrl, toUrl } from './url.ts'

assert.equal(toUrl('rail.example'), 'https://rail.example/')
assert.equal(toUrl('localhost:5173/app'), 'http://localhost:5173/app')
assert.equal(toUrl('localhost.example/app'), 'https://localhost.example/app')
assert.equal(toUrl('http://a.example/x?q=1'), 'http://a.example/x?q=1')
assert.equal(toUrl('192.168.1.1'), 'https://192.168.1.1/')
for (const text of ['', 'osaka weather', '3.14', 'me@mail.example', 'javascript:alert(1)', 'file:///etc', 'https://', 'osaka']) {
  assert.equal(toUrl(text), undefined, text)
}
assert.equal(shortUrl(toUrl('https://bank.example@evil.example/a')!), 'evil.example/a')

const start: Tabs = {
  list: [
    { id: 'pin', urls: ['https://pin.example'], at: 0, pinned: true },
    { id: 'loose', urls: ['https://loose.example'], at: 0 },
    { id: 'grouped', urls: ['https://grouped.example'], at: 0, group: 'Trip' },
  ],
  activeId: 'loose',
  recent: [],
  history: true,
  nextId: 1,
}
const run = (tabs: Tabs, ...actions: TabsAction[]) => actions.reduce(tabsReduce, tabs)
const at = (tabs: Tabs) => activeTab(tabs) && urlOf(activeTab(tabs)!)

assert.deepEqual(ordered(start.list).map((tab) => tab.id), ['grouped', 'loose'])
assert.equal(run(start, { type: 'close', id: 'loose' }).activeId, 'grouped')
const empty = run(start, { type: 'close', id: 'loose' }, { type: 'close', id: 'grouped' })
assert.equal(empty.activeId, undefined)
assert.equal(empty.list.length, 1)

const moved = run(start, { type: 'go', url: 'https://b.example/' }, { type: 'step', by: -1 })
assert.equal(at(moved), 'https://loose.example')
assert.equal(at(run(moved, { type: 'step', by: 1 })), 'https://b.example/')
assert.equal(at(run(moved, { type: 'step', by: -1 })), 'https://loose.example')

const begin: TabsAction = { type: 'agentStart' }
const go = (url: string, show: boolean): TabsAction => ({ type: 'agentGo', url, show })
const visit = (id: string): TabsAction => ({ type: 'activate', id })
const agentTab = (tabs: Tabs) => tabs.list.find((tab) => tab.id === tabs.agentId)

const agent = run(start, begin, go('https://f.example/', true))
assert.equal(agent.list.length, 4)
assert.equal(agent.activeId, agent.agentId)
assert.equal(agentTab(agent)?.group, undefined)
const away = run(agent, visit('loose'), go('https://g.example/', false))
assert.equal(at(away), 'https://loose.example')
assert.equal(run(agent, { type: 'close', id: agent.agentId! }).agentId, undefined)

const grouped = run(start, visit('grouped'), begin, visit('loose'), go('https://f.example/', true))
assert.equal(agentTab(grouped)?.group, 'Trip')
const reused = run(start, { type: 'open', url: newTabUrl }, begin, go('https://f.example/', true))
assert.equal(reused.list.length, 4)
const reopened = run(
  grouped,
  { type: 'close', id: grouped.agentId! },
  visit('loose'),
  go('https://f.example/', false),
)
assert.equal(reopened.activeId, 'loose')
assert.equal(agentTab(reopened)?.group, 'Trip')

const visited = run(start, { type: 'go', url: 'https://b.example/' })
assert.deepEqual(visited.recent, ['https://b.example/'])
const cleared = run(visited, { type: 'clearHistory' }, { type: 'step', by: -1 })
assert.deepEqual(cleared.recent, [])
assert.equal(at(cleared), 'https://b.example/')
const off = run(start, { type: 'keepHistory', on: false }, { type: 'go', url: 'https://b.example/' })
assert.deepEqual(off.recent, [])
assert.deepEqual(run(start, { type: 'open', url: settingsUrl }).recent, [])

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
assert.ok(html.includes(`<title>${brand.fullName}</title>`))

console.log('shell ok')
