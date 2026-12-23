import { hostOf, isInternal, newTabUrl } from './url.ts'

export type Tab = { id: string; urls: string[]; at: number; pinned?: boolean; group?: string }
export type Tabs = {
  list: Tab[]
  activeId?: string
  agentId?: string
  originId?: string
  recent: string[]
  history: boolean
  nextId: number
}

export type TabsAction =
  | { type: 'open'; url: string }
  | { type: 'close'; id: string }
  | { type: 'activate'; id: string }
  | { type: 'go'; url: string }
  | { type: 'step'; by: -1 | 1 }
  | { type: 'agentStart' }
  | { type: 'keepHistory'; on: boolean }
  | { type: 'clearHistory' }
  | { type: 'agentGo'; url: string; show: boolean }
  | { type: 'redirect'; from: string; to: string }

export const urlOf = (tab: Tab) => tab.urls[tab.at] ?? newTabUrl

export const activeTab = (tabs: Tabs) => tabs.list.find((tab) => tab.id === tabs.activeId)

export function ordered(list: Tab[]): Tab[] {
  const open = list.filter((tab) => !tab.pinned)
  const groups = [...new Set(open.flatMap((tab) => tab.group ?? []))]
  return [
    ...groups.flatMap((group) => open.filter((tab) => tab.group === group)),
    ...open.filter((tab) => !tab.group),
  ]
}

function push(tab: Tab, url: string): Tab {
  if (urlOf(tab) === url) return tab
  const urls = [...tab.urls.slice(0, tab.at + 1), url]
  return { ...tab, urls, at: urls.length - 1 }
}

function replace(tabs: Tabs, id: string | undefined, change: (tab: Tab) => Tab): Tabs {
  return { ...tabs, list: tabs.list.map((tab) => (tab.id === id ? change(tab) : tab)) }
}

function remember(tabs: Tabs, url: string): Tabs {
  if (!tabs.history || isInternal(url) || hostOf(url) === 'search.example') return tabs
  return { ...tabs, recent: [url, ...tabs.recent.filter((other) => other !== url)].slice(0, 6) }
}

function add(tabs: Tabs, url: string, group?: string): Tabs {
  const id = `tab-${tabs.nextId}`
  return {
    ...tabs,
    list: [...tabs.list, { id, urls: [url], at: 0, group }],
    activeId: id,
    nextId: tabs.nextId + 1,
  }
}

export function tabsReduce(tabs: Tabs, action: TabsAction): Tabs {
  const active = activeTab(tabs)
  switch (action.type) {
    case 'open':
      return remember(add(tabs, action.url), action.url)
    case 'activate':
      return { ...tabs, activeId: action.id }
    case 'go':
      return remember(
        active && !active.pinned
          ? replace(tabs, active.id, (tab) => push(tab, action.url))
          : add(tabs, action.url),
        action.url,
      )
    case 'step':
      return active?.urls[active.at + action.by]
        ? replace(tabs, active.id, (tab) => ({ ...tab, at: tab.at + action.by }))
        : tabs
    case 'close': {
      const order = ordered(tabs.list)
      const index = order.findIndex((tab) => tab.id === action.id)
      const next = index < 0 ? order[0] : (order[index + 1] ?? order[index - 1])
      return {
        ...tabs,
        list: tabs.list.filter((tab) => tab.pinned || tab.id !== action.id),
        activeId: tabs.activeId === action.id ? next?.id : tabs.activeId,
        agentId: tabs.agentId === action.id ? undefined : tabs.agentId,
      }
    }
    case 'keepHistory':
      return { ...tabs, history: action.on }
    case 'clearHistory':
      return { ...tabs, recent: [], list: tabs.list.map((tab) => ({ ...tab, urls: [urlOf(tab)], at: 0 })) }
    case 'agentStart':
      return { ...tabs, agentId: undefined, originId: tabs.activeId }
    case 'agentGo': {
      let next = tabs
      if (!tabs.list.some((tab) => tab.id === tabs.agentId)) {
        const origin = tabs.list.find((tab) => tab.id === tabs.originId)
        const reuse = origin && urlOf(origin) === newTabUrl
        if (!reuse) next = add(tabs, action.url, origin?.group)
        next = { ...next, agentId: reuse ? origin.id : next.activeId }
      }
      next = replace(next, next.agentId, (tab) => push(tab, action.url))
      return { ...next, activeId: action.show ? next.agentId : tabs.activeId }
    }
    case 'redirect':
      return {
        ...tabs,
        list: tabs.list.map((tab) => (urlOf(tab) === action.from ? push(tab, action.to) : tab)),
      }
  }
}
