import { useEffect, useReducer, useRef, useState } from 'react'
import { AgentPane, paneWidth } from './agent/AgentPane.tsx'
import { announce, delay, isActive, modelText, offlineText } from './agent/machine.ts'
import { Message } from './components/Message.tsx'
import { commandFor, type Command } from './keymap.ts'
import { PageView } from './mock/pages/PageView.tsx'
import { describe, tripUrls, urlForStep } from './mock/pages/routes.ts'
import { startTabs } from './mock/tabs.ts'
import { plan, sampleTask } from './mock/task.ts'
import { newWorld, worldReduce } from './mock/world.ts'
import { NewTab } from './screens/NewTab.tsx'
import { AddressField } from './shell/AddressField.tsx'
import { DemoMenu } from './shell/DemoMenu.tsx'
import type { Intent } from './shell/Omnibox.tsx'
import { PagePane } from './shell/PagePane.tsx'
import { Sidebar } from './shell/Sidebar.tsx'
import { activeTab, tabsReduce, urlOf, type TabsAction } from './shell/tabs.ts'
import { TopBar } from './shell/TopBar.tsx'
import { hostOf, newTabUrl, searchUrl } from './shell/url.ts'
import styles from './App.module.css'

const narrow = window.matchMedia('(max-width: 1099px)')
const settleMs = 1200

export function App() {
  const [{ agent, site }, dispatch] = useReducer(worldReduce, newWorld)
  const [tabs, changeTabs] = useReducer(tabsReduce, startTabs)
  const [agentOpen, setAgentOpen] = useState(true)
  const [focusCard, setFocusCard] = useState(false)
  const [viewed, setViewed] = useState(false)
  const [agentWidth, setAgentWidth] = useState(paneWidth.start)
  const [collapsed, setCollapsed] = useState(narrow.matches)
  const [reloads, setReloads] = useState(0)
  const [modelRunning, setModelRunning] = useState(true)
  const [cached, setCached] = useState<string[]>()
  const [siteDown, setSiteDown] = useState(false)
  const address = useRef<HTMLInputElement>(null)

  const { status, current, rereads, decision, problem } = agent
  const active = isActive(status)
  const offline = cached !== undefined
  const tab = activeTab(tabs)
  const url = tab ? urlOf(tab) : undefined
  const agentTab = tabs.list.find((other) => other.id === tabs.agentId)
  const viewing = !!tab && tab === agentTab
  const paying = site.payments.some((payment) => !payment.settled)
  const wait = delay(agent)

  useEffect(() => {
    if (wait === undefined) return
    const type = status === 'planning' ? 'planned' : 'advance'
    const timer = setTimeout(() => dispatch({ type }), wait)
    return () => clearTimeout(timer)
  }, [wait, status, current, rereads, decision])

  useEffect(() => {
    if (!paying || offline) return
    const timer = setTimeout(() => {
      dispatch({ type: 'settled' })
      changeTabs({ type: 'redirect', from: tripUrls.payment, to: tripUrls.confirmed })
    }, settleMs)
    return () => clearTimeout(timer)
  }, [paying, offline])

  useEffect(() => {
    if (!active) return
    if (!modelRunning) dispatch({ type: 'fail', problem: 'model' })
    else if (offline) dispatch({ type: 'fail', problem: 'offline' })
  }, [active, modelRunning, offline])

  useEffect(() => {
    const onPage = ['working', 'waiting', 'done'].includes(status) || problem === 'site'
    if (!onPage || rereads) return
    changeTabs({ type: 'agentGo', url: urlForStep(current), show: current === 0 })
  }, [status, current, problem, rereads])

  useEffect(() => {
    if (status !== 'waiting') return setFocusCard(false)
    if (agentOpen) return
    setFocusCard(true)
    setAgentOpen(true)
  }, [status])

  useEffect(() => {
    setViewed((seen) => status === 'waiting' && (viewing || seen))
  }, [status, viewing])

  useEffect(() => {
    const follow = () => setCollapsed(narrow.matches)
    narrow.addEventListener('change', follow)
    return () => narrow.removeEventListener('change', follow)
  }, [])

  const toggleAgent = () => {
    setFocusCard(!agentOpen && status === 'waiting')
    setAgentOpen(!agentOpen)
  }

  const start = (task: string) => {
    if (active) return
    setSiteDown(false)
    setAgentOpen(true)
    changeTabs({ type: 'agentStart' })
    dispatch({ type: 'start', task, ...plan(task) })
  }

  const retry = () => {
    setSiteDown(false)
    dispatch({ type: 'retry' })
  }

  const navigate = (action: TabsAction) => {
    changeTabs(action)
    if (viewing) dispatch({ type: 'pageUsed' })
  }

  const reload = () => {
    setSiteDown(false)
    setReloads(reloads + 1)
    if (viewing) dispatch({ type: 'pageUsed' })
  }

  const closeTab = (id: string) => {
    if (id === tabs.agentId) dispatch({ type: 'stop' })
    changeTabs({ type: 'close', id })
  }

  const run = (intent: Intent) => {
    if (intent.kind === 'go') navigate({ type: 'go', url: intent.url })
    if (intent.kind === 'search') navigate({ type: 'go', url: searchUrl(intent.text) })
    if (intent.kind === 'ask') start(intent.text)
  }

  const commands: Record<Command, () => void> = {
    newTab: () => changeTabs({ type: 'open', url: newTabUrl }),
    closeTab: () => tab && closeTab(tab.id),
    focusAddress: () => address.current?.focus(),
    toggleAgent,
    toggleSidebar: () => setCollapsed(!collapsed),
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = commandFor(event)
      if (!command) return
      event.preventDefault()
      if (!event.repeat) commands[command]()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const demo = [
    {
      label: "Site doesn't load",
      onSelect: () => {
        start(sampleTask)
        setSiteDown(true)
        dispatch({ type: 'planned' })
        dispatch({ type: 'fail', problem: 'site' })
      },
    },
    {
      label: modelRunning ? 'Stop the model' : 'Start the model',
      onSelect: () => (modelRunning ? setModelRunning(false) : startModel()),
    },
    {
      label: offline ? 'Go online' : 'Go offline',
      onSelect: () => setCached(offline ? undefined : tabs.list.flatMap((other) => other.urls)),
    },
  ]

  const startModel = () => {
    setModelRunning(true)
    if (problem === 'model') dispatch({ type: 'retry' })
  }

  const seen = [...new Set([...tabs.recent, ...tabs.list.map(urlOf)])].filter((other) => other !== newTabUrl)
  const sites = seen.map((other) => ({ url: other, title: describe(other).title }))
  const shared = { sites, agentBusy: active, onRun: run }
  const loads = url === newTabUrl || !cached || (!!url && cached.includes(url))
  const failed = siteDown && problem === 'site' && viewing

  const page = () => {
    if (!tab || !url) return <Message text="No open tabs." action="New tab" onAction={commands.newTab} />
    if (!loads) return <Message text={offlineText} />
    if (failed) return <Message text={`${hostOf(url)} didn't load.`} action="Reload" onAction={reload} />
    if (url === newTabUrl) {
      const recent = tabs.recent.map((other) => ({ url: other, ...describe(other) }))
      return <NewTab key={tab.id} recent={recent} {...shared} />
    }
    return (
      <PageView
        url={url}
        site={site}
        offline={offline}
        send={dispatch}
        onNavigate={(next) => navigate({ type: 'go', url: next })}
      />
    )
  }

  const live = [
    offline && problem !== 'offline' && offlineText,
    status === 'idle' && !modelRunning ? modelText : announce(agent),
  ]

  return (
    <div className={styles.window}>
      <p className="sr-only" role="status">
        {live.filter(Boolean).join(' ')}
      </p>
      <Sidebar
        tabs={tabs.list.map((other) => ({ ...other, ...describe(urlOf(other)) }))}
        activeId={tab?.id}
        agentId={active ? tabs.agentId : undefined}
        agentWaiting={status === 'waiting'}
        collapsed={collapsed}
        onToggle={commands.toggleSidebar}
        onActivate={(id) => changeTabs({ type: 'activate', id })}
        onClose={closeTab}
        onNewTab={commands.newTab}
      />
      <div className={styles.column}>
        <TopBar
          onBack={tab && tab.at > 0 ? () => navigate({ type: 'step', by: -1 }) : undefined}
          onForward={tab?.urls[tab.at + 1] ? () => navigate({ type: 'step', by: 1 }) : undefined}
          onReload={url && url !== newTabUrl && !offline ? reload : undefined}
          address={<AddressField url={url ?? newTabUrl} inputRef={address} {...shared} />}
          menu={<DemoMenu items={demo} />}
          agentOpen={agentOpen}
          onToggleAgent={toggleAgent}
        />
        <div className={styles.panes}>
          <PagePane
            key={`${tab?.id} ${url} ${reloads}`}
            title={url ? describe(url).title : 'No open tabs'}
            notice={offline && loads ? offlineText : undefined}
          >
            {page()}
          </PagePane>
          {agentOpen && (
            <AgentPane
              state={agent}
              dispatch={dispatch}
              modelRunning={modelRunning}
              offline={offline}
              sample={sampleTask}
              focusCard={focusCard}
              otherTab={
                agentTab && !viewing
                  ? {
                      title: describe(urlOf(agentTab)).title,
                      onShow: () => changeTabs({ type: 'activate', id: agentTab.id }),
                    }
                  : undefined
              }
              locked={!viewing && !viewed}
              width={agentWidth}
              onResize={setAgentWidth}
              onStart={start}
              onStartModel={startModel}
              onRetry={retry}
              onOpenPage={() => {
                setSiteDown(false)
                if (tabs.agentId) changeTabs({ type: 'activate', id: tabs.agentId })
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
