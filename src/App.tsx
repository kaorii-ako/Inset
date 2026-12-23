import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { AgentPane, paneWidth } from './agent/AgentPane.tsx'
import { announce, delay, isActive, modelText, offlineText } from './agent/machine.ts'
import { Message } from './components/Message.tsx'
import { commandFor, type Command } from './keymap.ts'
import { PageView } from './mock/pages/PageView.tsx'
import { describe, tripUrls, urlForStep } from './mock/pages/routes.ts'
import { pay, payTabs } from './mock/scenes.ts'
import { startTabs } from './mock/tabs.ts'
import { plan, sampleTask } from './mock/task.ts'
import { newWorld, worldReduce } from './mock/world.ts'
import { readHistory, saveHistory } from './preferences.ts'
import { NewTab } from './screens/NewTab.tsx'
import { Settings } from './screens/Settings.tsx'
import { AddressField } from './shell/AddressField.tsx'
import { DemoMenu } from './shell/DemoMenu.tsx'
import type { Intent } from './shell/Omnibox.tsx'
import { PagePane } from './shell/PagePane.tsx'
import { Sidebar } from './shell/Sidebar.tsx'
import { activeTab, tabsReduce, urlOf, type TabsAction } from './shell/tabs.ts'
import { TopBar } from './shell/TopBar.tsx'
import { hostOf, isInternal, newTabUrl, searchUrl, settingsUrl } from './shell/url.ts'
import styles from './App.module.css'

const narrow = window.matchMedia('(max-width: 1099px)')
const phone = window.matchMedia('(max-width: 767px)')
const atPay = new URLSearchParams(location.search).get('at') === 'pay'
const settleMs = 1200

function followPhone(onChange: () => void) {
  phone.addEventListener('change', onChange)
  return () => phone.removeEventListener('change', onChange)
}

export function App() {
  const onePane = useSyncExternalStore(followPhone, () => phone.matches)
  const [{ agent, site }, dispatch] = useReducer(worldReduce, atPay ? pay : newWorld)
  const [tabs, changeTabs] = useReducer(tabsReduce, atPay ? payTabs : startTabs, (tabs) => ({
    ...tabs,
    history: readHistory(),
  }))
  const [agentOpen, setAgentOpen] = useState(atPay || !onePane)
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
  const inAgentTab = !!tab && tab === agentTab
  const viewing = inAgentTab && !(onePane && agentOpen)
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

  const view = (action: TabsAction) => {
    changeTabs(action)
    if (onePane) setAgentOpen(false)
  }

  const openSettings = () => {
    const open = tabs.list.find((other) => urlOf(other) === settingsUrl)
    view(open ? { type: 'activate', id: open.id } : { type: 'open', url: settingsUrl })
  }

  const navigate = (action: TabsAction) => {
    view(action)
    if (inAgentTab) dispatch({ type: 'pageUsed' })
  }

  const reload = () => {
    setSiteDown(false)
    setReloads(reloads + 1)
    if (inAgentTab) dispatch({ type: 'pageUsed' })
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
    newTab: () => view({ type: 'open', url: newTabUrl }),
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
      onSelect: () => toggleModel(),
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

  const toggleModel = () => (modelRunning ? setModelRunning(false) : startModel())

  const seen = [...new Set([...tabs.recent, ...tabs.list.map(urlOf)])].filter((other) => !isInternal(other))
  const sites = seen.map((other) => ({ url: other, title: describe(other).title }))
  const shared = { sites, agentBusy: active, onRun: run }
  const loads = !cached || (!!url && (isInternal(url) || cached.includes(url)))
  const failed = siteDown && problem === 'site' && viewing

  const page = () => {
    if (!tab || !url) return <Message text="No open tabs." action="New tab" onAction={commands.newTab} />
    if (!loads) return <Message text={offlineText} />
    if (failed) return <Message text={`${hostOf(url)} didn't load.`} action="Reload" onAction={reload} />
    if (url === newTabUrl) {
      const recent = tabs.recent.map((other) => ({ url: other, ...describe(other) }))
      return <NewTab key={tab.id} recent={recent} {...shared} />
    }
    if (url === settingsUrl) {
      return (
        <Settings
          modelRunning={modelRunning}
          agentActive={active}
          onModel={toggleModel}
          history={tabs.history}
          onHistory={(on) => {
            saveHistory(on)
            changeTabs({ type: 'keepHistory', on })
          }}
          onClear={() => changeTabs({ type: 'clearHistory' })}
        />
      )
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
        onActivate={(id) => view({ type: 'activate', id })}
        onClose={closeTab}
        onNewTab={commands.newTab}
        onSettings={openSettings}
      />
      <div className={styles.column}>
        <TopBar
          onBack={tab && tab.at > 0 ? () => navigate({ type: 'step', by: -1 }) : undefined}
          onForward={tab?.urls[tab.at + 1] ? () => navigate({ type: 'step', by: 1 }) : undefined}
          onReload={url && !isInternal(url) && !offline ? reload : undefined}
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
                      onShow: () => view({ type: 'activate', id: agentTab.id }),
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
                if (tabs.agentId) view({ type: 'activate', id: tabs.agentId })
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
