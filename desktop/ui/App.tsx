import { Bookmark, Ellipsis, MessageCircleQuestionMark, EyeOff, FileText, KeyRound, Shield, ShieldOff, Star, Globe, History as HistoryIcon, Download as DownloadIcon, MousePointerClick, Plus, Settings as SettingsIcon, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { AgentPane } from '../../src/agent/AgentPane.tsx'
import { idle, type Event, type State as Machine } from '../../src/agent/machine.ts'
import { Button } from '../../src/components/Button.tsx'
import { IconButton } from '../../src/components/IconButton.tsx'
import { Message } from '../../src/components/Message.tsx'
import { WindowActionsContext } from '../../src/components/WindowControls.tsx'
import { NewTab } from '../../src/screens/NewTab.tsx'
import { AddressField } from '../../src/shell/AddressField.tsx'
import type { Intent } from '../../src/shell/Omnibox.tsx'
import { PagePane } from '../../src/shell/PagePane.tsx'
import { Sidebar, type TabView } from '../../src/shell/Sidebar.tsx'
import { TopBar } from '../../src/shell/TopBar.tsx'
import { hostOf, isInternal, newTabUrl, settingsUrl } from '../../src/shell/url.ts'
import shell from '../../src/App.module.css'
import type { AgentInfo, State, TabInfo } from '../shared.ts'
import styles from './App.module.css'
import { AskPane } from './Ask.tsx'
import { FindBar, Prompts, UpdateNotice } from './Bars.tsx'
import { BookmarkBar, BookmarksPage } from './Bookmarks.tsx'
import { onSignal, onState, send } from './bridge.ts'
import { DownloadsPage, ErrorPage, HistoryPage, Welcome } from './Pages.tsx'
import { Settings } from './Settings.tsx'
import { SignInDialog } from './SignIn.tsx'

const inside: Record<string, [title: string, icon: LucideIcon]> = {
  [newTabUrl]: ['New tab', Plus],
  [settingsUrl]: ['Settings', SettingsIcon],
  'inset:history': ['History', HistoryIcon],
  'inset:bookmarks': ['Bookmarks', Bookmark],
  'inset:downloads': ['Downloads', DownloadIcon],
}

const tabView = ({ url, title, image, pinned, group, loading, error, id }: TabInfo, agentTab?: string): TabView => {
  const [name, icon] = inside[url] ?? [title || url, id === agentTab ? MousePointerClick : error ? FileText : Globe]
  return { id, title: name, icon, image, pinned, group, loading }
}

function toMachine({ status, task, steps, said, card, result }: AgentInfo): Machine {
  const thinking = status === 'working' && (!steps.length || !!steps.at(-1)?.outcome)
  return {
    ...idle,
    status,
    task,
    thinking,
    steps: steps.map((step) => ({ ...step, ms: 0, site: { name: step.site, domain: step.site } })),
    current: thinking || status === 'done' ? steps.length : Math.max(0, steps.length - 1),
    messages: said,
    card,
    result: status === 'done' || status === 'stopped' || status === 'failed' ? (result ?? '') : undefined,
  }
}

function agentSetup({ model, agent }: State) {
  if (!agent.on) return { text: 'The agent is off.', hint: 'Turn it on in Settings.', action: 'Open Settings', onAction: () => send({ type: 'openPage', page: 'settings' }) }
  if (model.state === 'running') return undefined
  if (model.state === 'starting') return { text: 'Starting the model.', hint: 'This can take a minute.' }
  if (!model.name) {
    return {
      text: 'The agent needs a model.',
      hint: model.problem ?? 'A model is one large file that runs on this computer. Inset does not include one.',
      action: 'Set up a model',
      onAction: () => send({ type: 'openPage', page: 'settings' }),
    }
  }
  return { text: "The local model isn't running.", hint: model.problem, action: 'Start model', onAction: () => send({ type: 'startModel' }) }
}

function spoken({ agent }: State): string {
  if (agent.question) return `Needs you. ${agent.question}`
  if (agent.card) return `Needs your approval. ${agent.card.question}${agent.card.changedFrom ? ` Changed from ${agent.card.changedFrom}.` : ''}`
  if (agent.status === 'working') return 'Working.'
  return agent.result ?? ''
}

export function App() {
  const [state, setState] = useState<State>()
  const [finding, setFinding] = useState(0)
  const [grouping, setGrouping] = useState<string>()
  const [focusCard, setFocusCard] = useState(false)
  const [told, setTold] = useState<string>()
  const address = useRef<HTMLInputElement>(null)

  useEffect(() => {
    onState(setState)
    onSignal((signal, detail) => {
      if (signal === 'focusAddress') address.current?.focus()
      if (signal === 'find') setFinding((count) => count + 1)
      if (signal === 'newGroup') setGrouping(detail)
      if (signal === 'focusCard') setFocusCard(true)
      if (signal === 'told') setTold(detail)
    })
    send({ type: 'ready' })
  }, [])

  const activeId = state?.activeId
  useEffect(() => setFinding(0), [activeId])
  useEffect(() => {
    if (!told) return
    const timer = setTimeout(() => setTold(undefined), 6000)
    return () => clearTimeout(timer)
  }, [told])
  const waiting = state?.agent.status === 'waiting'
  useEffect(() => {
    if (!waiting) setFocusCard(false)
  }, [waiting])
  useOverlay()

  if (!state) return null
  const { agent, tabs } = state
  const tab = tabs.find((other) => other.id === activeId)
  const agentTab = tabs.find((other) => other.id === agent.tabId)
  const active = agent.status === 'working' || agent.status === 'waiting'
  const url = tab?.url ?? newTabUrl
  const internal = !tab || isInternal(url)
  const showsPage = !!tab && !internal && !tab.error
  const views = tabs.map((other) => tabView(other, agent.tabId))

  const run = (intent: Intent) => {
    if (intent.kind === 'go') send({ type: 'go', url: intent.url })
    if (intent.kind === 'search') send({ type: 'search', text: intent.text })
    if (intent.kind === 'ask') send({ type: 'startTask', task: intent.text })
  }
  const shared = { sites: state.recent, agentBusy: active, canAsk: agent.available && agent.on, onRun: run }

  const dispatch = (event: Event) => {
    if (event.type === 'stop') send({ type: 'stopTask' })
    if (event.type === 'message') send({ type: 'tell', text: event.text })
    if (agent.card && event.type === 'approve') send({ type: 'decide', id: agent.card.id, yes: true })
    if (agent.card && event.type === 'decline') send({ type: 'decide', id: agent.card.id, yes: false })
  }

  const page = () => {
    if (!tab) return <Message text="No open tabs." action="New tab" onAction={() => send({ type: 'newTab' })} />
    if (tab.error) return <ErrorPage host={hostOf(url)} error={tab.error} />
    if (showsPage) return <Hole />
    if (url === settingsUrl) return <Settings state={state} />
    if (url === 'inset:history') return <HistoryPage latest={state.recent[0]?.at} />
    if (url === 'inset:bookmarks') return <BookmarksPage count={state.bookmarks} folders={state.folders} />
    if (url === 'inset:downloads') return <DownloadsPage downloads={state.downloads} />
    if (agent.available && !state.private && !state.settings.welcomed) return <Welcome model={state.model} setup={state.setup} />
    return <NewTab key={tab.id} recent={state.recent.slice(0, 6).map((visit) => ({ ...visit, icon: Globe }))} {...shared} />
  }

  return (
    <WindowActionsContext
      value={{
        minimize: () => send({ type: 'minimize' }),
        maximize: () => send({ type: 'maximize' }),
        maximized: state.maximized,
        close: () => send({ type: 'closeWindow' }),
      }}
    >
      <div className={styles.window} data-page={showsPage || undefined}>
        <p className="sr-only" role="status">
          {spoken(state)}
        </p>
        <Sidebar
          tabs={views}
          activeId={activeId}
          agentId={active ? agent.tabId : undefined}
          agentWaiting={waiting}
          collapsed={state.sidebarCollapsed}
          onToggle={() => send({ type: 'sidebar', collapsed: !state.sidebarCollapsed })}
          onActivate={(id) => send({ type: 'activate', id })}
          onClose={(id) => send({ type: 'closeTab', id })}
          onNewTab={() => send({ type: 'newTab' })}
          onSettings={() => send({ type: 'openPage', page: 'settings' })}
          onMenu={(id) => send({ type: 'tabMenu', id })}
        />
        <div className={shell.column}>
          <TopBar
            onBack={tab?.canGoBack ? () => send({ type: 'back' }) : undefined}
            onForward={tab?.canGoForward ? () => send({ type: 'forward' }) : undefined}
            onReload={tab && !internal ? () => send({ type: 'reload' }) : undefined}
            onStop={tab?.loading ? () => send({ type: 'stopLoading' }) : undefined}
            address={
              <AddressField url={url} insecure={showsPage && isInsecure(url)} inputRef={address} {...shared} />
            }
            menu={
              <>
                {state.private && (
                  <span className={styles.private}>
                    <EyeOff /> Private
                  </span>
                )}
                {showsPage && tab.id !== agent.tabId && (
                  <>
                    {state.settings.savePasswords && <IconButton icon={KeyRound} label={state.logins ? 'Fill in a saved password' : 'Passwords'} aria-haspopup="menu" data-on={state.logins > 0 || undefined} onClick={() => send({ type: 'passwordMenu' })} />}
                    {state.settings.blockAds && (
                      <IconButton
                        icon={state.blocksHere ? Shield : ShieldOff}
                        label={state.blocksHere ? `Blocked ${tab.blocked} on this page. Stop blocking on this site` : 'Block ads and trackers on this site'}
                        aria-pressed={state.blocksHere}
                        onClick={() => send({ type: 'blockHere', on: !state.blocksHere })}
                      />
                    )}
                    <IconButton icon={Star} label={state.bookmarked ? 'Remove bookmark' : 'Add bookmark'} data-on={state.bookmarked || undefined} aria-pressed={state.bookmarked} onClick={() => send({ type: 'toggleBookmark' })} />
                  </>
                )}
                {agent.available && !state.private && (
                  <IconButton icon={MessageCircleQuestionMark} label="Ask about this page" aria-pressed={state.askOpen} onClick={() => send({ type: 'askPane', open: !state.askOpen })} />
                )}
                <IconButton icon={Ellipsis} label="Menu" aria-haspopup="menu" onClick={() => send({ type: 'appMenu' })} />
              </>
            }
            agentOpen={state.agentOpen}
            onToggleAgent={
              agent.available ? () => send({ type: 'agentPane', open: !state.agentOpen, width: state.agentWidth }) : undefined
            }
          />
          {state.settings.bookmarkBar && <BookmarkBar bar={state.bar} folders={state.folders} />}
          <div className={shell.panes}>
            <PagePane
              title={tab ? tabView(tab).title : 'No open tabs'}
              bars={
                <>
                  <UpdateNotice update={state.update} notice={state.notice} />
                  <Prompts asking={state.asking} popup={state.popup} crashed={state.crashed} />
                  {told && (
                    <div className={styles.bar} role="status">
                      <p>{told}</p>
                    </div>
                  )}
                  {finding > 0 && showsPage && (
                    <FindBar
                      found={state.found}
                      focusKey={finding}
                      onClose={() => {
                        setFinding(0)
                        send({ type: 'endFind' })
                        send({ type: 'focusPage' })
                      }}
                    />
                  )}
                </>
              }
            >
              {page()}
            </PagePane>
            {state.askOpen && !state.private && <AskPane state={state} readable={showsPage} />}
            {state.agentOpen && agent.available && (
              <AgentPane
                state={toMachine(agent)}
                dispatch={dispatch}
                modelRunning={state.model.state === 'running'}
                offline={false}
                setup={agentSetup(state)}
                question={agent.question ? { text: agent.question, onContinue: () => send({ type: 'answer', text: '' }) } : undefined}
                focusCard={focusCard}
                otherTab={
                  active && agent.tabId !== activeId
                    ? {
                        title: agentTab ? tabView(agentTab).title : 'A tab in another window',
                        onShow: () => send({ type: 'showAgentTab' }),
                      }
                    : undefined
                }
                locked={!agent.viewed}
                width={state.agentWidth}
                onResize={(width) => send({ type: 'agentPane', open: true, width })}
                onStart={(task) => send({ type: 'startTask', task })}
                onStartModel={() => send({ type: 'startModel' })}
                onRetry={() => send({ type: 'startTask', task: agent.task })}
                onOpenPage={() => send({ type: 'showAgentTab' })}
              />
            )}
          </div>
        </div>
        {state.signIn && <SignInDialog key={state.signIn.id} signIn={state.signIn} />}
        {grouping && <GroupDialog onEnd={() => setGrouping(undefined)} onName={(group) => send({ type: 'setGroup', id: grouping, group })} />}
      </div>
    </WindowActionsContext>
  )
}

const isInsecure = (url: string) => url.startsWith('http:') && !/^(localhost|.*\.localhost|127\..*)$/.test(hostOf(url))

function useOverlay() {
  useEffect(() => {
    let shown = false
    const look = () => {
      const now = !!document.querySelector('[role=listbox], dialog[open], nav[data-collapsed]:is(:hover, :has(:focus-visible))')
      if (now !== shown) send({ type: 'overlay', on: now })
      shown = now
    }
    const observer = new MutationObserver(look)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'data-collapsed'] })
    const events = ['mouseover', 'focusin', 'focusout'] as const
    for (const name of events) document.addEventListener(name, look)
    document.documentElement.addEventListener('mouseleave', look)
    return () => {
      observer.disconnect()
      for (const name of events) document.removeEventListener(name, look)
      document.documentElement.removeEventListener('mouseleave', look)
    }
  }, [])
}

function Hole() {
  const hole = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let last = ''
    const measure = () => {
      const { x, y, width, height } = hole.current!.getBoundingClientRect()
      const now = [x, y, width, height].join(' ')
      if (now === last) return
      last = now
      Object.assign(frame.current!.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
      send({ type: 'hole', x, y, width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(hole.current!)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={hole} className={styles.hole}>
      <div ref={frame} className={styles.frame} />
    </div>
  )
}

function GroupDialog({ onName, onEnd }: { onName: (group: string) => void; onEnd: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  useEffect(() => dialog.current?.showModal(), [])
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) onName(name)
    onEnd()
  }
  return (
    <dialog ref={dialog} className={styles.rename} onClose={onEnd}>
      <form onSubmit={save}>
        <label>
          Name this group
          <input className={styles.input} autoFocus maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className={styles.buttons}>
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            Create group
          </Button>
          <Button onClick={onEnd}>Cancel</Button>
        </div>
      </form>
    </dialog>
  )
}
