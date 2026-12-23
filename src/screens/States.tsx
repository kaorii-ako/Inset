import { Plus, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { AgentPane, paneWidth } from '../agent/AgentPane.tsx'
import { offlineText } from '../agent/machine.ts'
import { Button } from '../components/Button.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { Message } from '../components/Message.tsx'
import { WindowControls } from '../components/WindowControls.tsx'
import { Farefinder } from '../mock/pages/Farefinder.tsx'
import { Northline } from '../mock/pages/Northline.tsx'
import { describe, tripUrls } from '../mock/pages/routes.ts'
import { begin, pay, planning, run, share, step4 } from '../mock/scenes.ts'
import { startTabs } from '../mock/tabs.ts'
import { sampleTask } from '../mock/task.ts'
import { newWorld, worldReduce, type World } from '../mock/world.ts'
import { AddressField } from '../shell/AddressField.tsx'
import { optionsFor, Suggestions } from '../shell/Omnibox.tsx'
import { PagePane } from '../shell/PagePane.tsx'
import { Sidebar } from '../shell/Sidebar.tsx'
import { urlOf } from '../shell/tabs.ts'
import { TopBar } from '../shell/TopBar.tsx'
import { NewTab } from './NewTab.tsx'
import { Settings } from './Settings.tsx'
import styles from './States.module.css'

const none = () => {}
const fail = (world: World, problem: 'site' | 'model' | 'offline') => worldReduce(world, { type: 'fail', problem })

const findOnly = begin('Find a direct flight from Bangkok to Osaka on 14 March under ฿12,000')

type Extra = { modelRunning?: boolean; offline?: boolean; locked?: boolean; away?: boolean }

const agents: [string, World, Extra?][] = [
  ['Ready', newWorld],
  ['Ready, model stopped', newWorld, { modelRunning: false }],
  ['Planning', planning],
  ['Working', step4],
  ['Working, with a message', worldReduce(step4, { type: 'message', text: 'Morning flights only, please' })],
  ['Approval, share details', share],
  ['Approval, pay', pay],
  ['Approval, tab not viewed yet', pay, { away: true, locked: true }],
  ['Approval, tab viewed, now elsewhere', pay, { away: true }],
  ['Page used during approval', run(pay, 'toggleBag')],
  ['Asked again, new amount', run(pay, 'toggleBag', 'advance')],
  ['Declined, share details', run(share, 'decline', 'advance')],
  ['Declined, pay', run(pay, 'decline', 'advance')],
  ['Done, booked', run(pay, 'approve', 'settled', 'advance')],
  ['Done, you paid', run(pay, 'pay', 'settled', 'advance')],
  ['Done, find only', run(findOnly, 'planned', 'advance', 'advance', 'advance', 'advance')],
  ['Stopped', run(step4, 'advance', 'stop')],
  ['Stopped, details shared', run(pay, 'stop')],
  ['Stopped, payment sent', run(pay, 'approve', 'stop')],
  ['Failed', fail(run(planning, 'planned'), 'site')],
  ['Failed, model stopped', fail(pay, 'model'), { modelRunning: false }],
  ['Failed, offline', fail(step4, 'offline'), { offline: true }],
  ['Failed, unknown task', run(begin('Order a pizza'), 'planned')],
]

const views = startTabs.list.map((tab) => ({ ...tab, ...describe(urlOf(tab)) }))
const recent = startTabs.recent.map((url) => ({ url, ...describe(url) }))
const field = { sites: recent, agentBusy: false, onRun: none }
const paid = run(pay, 'approve', 'settled')
const settings = { onModel: none, history: true, onHistory: none, onClear: none }
const trip = { offline: false, send: none, onNavigate: none }

const pages: [string, string | undefined, ReactNode][] = [
  ['New tab', undefined, <NewTab recent={recent} autoFocus={false} {...field} />],
  ['New tab, nothing recent', undefined, <NewTab recent={[]} autoFocus={false} {...field} />],
  ['No tabs', undefined, <Message text="No open tabs." action="New tab" onAction={none} />],
  ['Offline, page open', offlineText, <Farefinder view="compared" />],
  ['Offline, page not open', undefined, <Message text={offlineText} />],
  ['Page failed', undefined, <Message text="farefinder.example didn't load." action="Reload" onAction={none} />],
  ['Settings', undefined, <Settings modelRunning agentActive={false} {...settings} />],
  ['Settings, during a task', undefined, <Settings modelRunning agentActive {...settings} />],
  ['Settings, model stopped', undefined, <Settings modelRunning={false} agentActive={false} {...settings} />],
  ['Passenger details', undefined, <Northline view="passenger" site={share.site} {...trip} />],
  ['Review and pay', undefined, <Northline view="payment" site={pay.site} {...trip} />],
  ['Booked', undefined, <Northline view="confirmed" site={paid.site} {...trip} />],
]

const samples: [string, string, boolean, number][] = [
  ['Suggestions, a search', 'osaka weather', false, 1],
  ['Suggestions, an address', 'railnotes.example', false, 0],
  ['Suggestions, agent busy', 'book a table', true, 1],
]

export function States() {
  return (
    <main className={styles.page}>
      <meta name="robots" content="noindex" />
      <h1>States</h1>

      <Section title="Controls">
        <Item title="Buttons">
          <div className={styles.row}>
            <Button variant="primary">Pay ฿11,240</Button>
            <Button>Don't pay</Button>
            <Button disabled>Try again</Button>
          </div>
        </Item>
        <Item title="Icon buttons">
          <div className={styles.row}>
            <IconButton icon={Plus} label="New tab" />
            <IconButton icon={RotateCw} label="Reload" disabled />
            <WindowControls />
          </div>
        </Item>
        <Item title="Type and prices">
          <p>
            <data value="11240">฿11,240</data> แผนที่รถไฟใต้ดินโอซาก้า
          </p>
        </Item>
      </Section>

      <Section title="Address field">
        <Item title="At rest">
          <AddressField url={tripUrls.payment} inputRef={{ current: null }} {...field} />
        </Item>
        {samples.map(([title, text, busy, index]) => (
          <Item key={title} title={title}>
            <div className={styles.menu}>
              <Suggestions id={title.replaceAll(' ', '-')} options={optionsFor(text, recent, busy)} index={index} onRun={none} />
            </div>
          </Item>
        ))}
      </Section>

      <Section title="Shell">
        {[false, true].map((collapsed) => (
          <Item key={String(collapsed)} title={collapsed ? 'Sidebar, collapsed, agent waiting' : 'Sidebar, agent working'}>
            <div className={styles.shell}>
              <Sidebar
                tabs={views}
                activeId="weather"
                agentId="rail"
                agentWaiting={collapsed}
                collapsed={collapsed}
                onToggle={none}
                onActivate={none}
                onClose={none}
                onNewTab={none}
                onSettings={none}
              />
            </div>
          </Item>
        ))}
        <Item title="Top bar" wide>
          <TopBar
            onBack={none}
            onReload={none}
            address={<AddressField url={tripUrls.home} inputRef={{ current: null }} {...field} />}
            agentOpen
            onToggleAgent={none}
          />
        </Item>
      </Section>

      <Section title="Page pane">
        {pages.map(([title, notice, content]) => (
          <Item key={title} title={title}>
            <div className={styles.pane}>
              <PagePane title={title} notice={notice}>
                {content}
              </PagePane>
            </div>
          </Item>
        ))}
      </Section>

      <Section title="Agent pane">
        {agents.map(([title, { agent }, { modelRunning = true, offline = false, locked = false, away } = {}]) => (
          <Item key={title} title={title}>
            <div className={styles.agent}>
              <AgentPane
                state={agent}
                dispatch={none}
                modelRunning={modelRunning}
                offline={offline}
                sample={sampleTask}
                focusCard={false}
                otherTab={away ? { title: describe(tripUrls.payment).title, onShow: none } : undefined}
                locked={locked}
                width={paneWidth.min}
                onResize={none}
                onStart={none}
                onStartModel={none}
                onRetry={none}
                onOpenPage={none}
              />
            </div>
          </Item>
        ))}
      </Section>
    </main>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2>{title}</h2>
      <div className={styles.grid}>{children}</div>
    </section>
  )
}

function Item({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <figure className={styles.item} data-wide={wide}>
      <figcaption>{title}</figcaption>
      {children}
    </figure>
  )
}
