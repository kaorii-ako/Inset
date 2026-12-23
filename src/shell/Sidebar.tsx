import { ChevronRight, PanelLeft, Plus, Settings, X, type LucideIcon } from 'lucide-react'
import type { MouseEvent } from 'react'
import { IconButton } from '../components/IconButton.tsx'
import { isMac, WindowControls } from '../components/WindowControls.tsx'
import { hints } from '../keymap.ts'
import styles from './Sidebar.module.css'

export type TabView = {
  id: string
  title: string
  icon: LucideIcon
  lang?: string
  pinned?: boolean
  group?: string
}

type Props = {
  tabs: TabView[]
  activeId?: string
  agentId?: string
  agentWaiting?: boolean
  collapsed: boolean
  onToggle: () => void
  onActivate: (id: string) => void
  onClose: (id: string) => void
  onNewTab: () => void
  onSettings: () => void
}

export function Sidebar({ tabs, collapsed, onToggle, onNewTab, onSettings, ...rows }: Props) {
  const open = tabs.filter((tab) => !tab.pinned)
  const groups = [...new Set(open.flatMap((tab) => tab.group ?? []))]
  const row = (tab: TabView) => <TabRow key={tab.id} tab={tab} collapsed={collapsed} {...rows} />
  return (
    <nav className={styles.sidebar} aria-label="Tabs" data-collapsed={collapsed || undefined}>
      <header className={styles.header}>
        {isMac && !collapsed && <WindowControls />}
        <span className={styles.square}>
          <IconButton
            icon={PanelLeft}
            label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
            hint={hints.toggleSidebar}
            aria-expanded={!collapsed}
            onClick={onToggle}
          />
        </span>
      </header>
      <ul className={styles.pinned} aria-label="Pinned sites">
        {tabs
          .filter((tab) => tab.pinned)
          .map(({ id, title, icon: Icon }) => (
            <li key={id}>
              <button
                type="button"
                className={styles.tile}
                aria-label={title}
                aria-current={id === rows.activeId ? 'page' : undefined}
                title={collapsed ? undefined : title}
                onClick={() => rows.onActivate(id)}
              >
                <Icon />
                {collapsed && <span className={styles.label}>{title}</span>}
              </button>
            </li>
          ))}
      </ul>
      <div className={styles.tabs}>
        {groups.map((group) => (
          <details key={group} open>
            <summary className={styles.group}>
              <ChevronRight />
              <span className={styles.label}>{group}</span>
            </summary>
            <ul>{open.filter((tab) => tab.group === group).map(row)}</ul>
          </details>
        ))}
        <ul className={styles.loose}>{open.filter((tab) => !tab.group).map(row)}</ul>
      </div>
      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.row}
          title={collapsed ? undefined : `New tab (${hints.newTab})`}
          onClick={onNewTab}
          data-new-tab
        >
          <Plus />
          <span className={styles.label}>New tab</span>
        </button>
        <button type="button" className={styles.row} onClick={onSettings}>
          <Settings />
          <span className={styles.label}>Settings</span>
        </button>
      </footer>
    </nav>
  )
}

type RowProps = { tab: TabView } & Pick<Props, 'activeId' | 'agentId' | 'agentWaiting' | 'collapsed' | 'onActivate' | 'onClose'>

function TabRow({ tab, activeId, agentId, agentWaiting, collapsed, onActivate, onClose }: RowProps) {
  const { id, title, icon: Icon, lang } = tab
  const close = (event: MouseEvent<HTMLButtonElement>) => {
    const item = event.currentTarget.closest('li')
    const nav = event.currentTarget.closest('nav')
    const neighbour = item?.nextElementSibling ?? item?.previousElementSibling
    onClose(id)
    const target = neighbour?.querySelector('button') ?? nav?.querySelector<HTMLElement>('[data-new-tab]')
    target?.focus()
  }
  return (
    <li className={styles.item}>
      <button
        type="button"
        className={styles.row}
        aria-current={id === activeId ? 'page' : undefined}
        title={collapsed ? undefined : title}
        onClick={() => onActivate(id)}
      >
        <span className={styles.favicon}>
          <Icon />
          {id === agentId && (
            <span
              className={styles.dot}
              role="img"
              aria-label={agentWaiting ? 'Agent needs your approval in this tab' : 'Agent is using this tab'}
              data-waiting={agentWaiting || undefined}
            />
          )}
        </span>
        <span className={styles.label} lang={lang}>
          {title}
        </span>
      </button>
      {!collapsed && (
        <span className={`${styles.square} ${styles.close}`}>
          <IconButton icon={X} label={`Close ${title}`} onClick={close} />
        </span>
      )}
    </li>
  )
}
