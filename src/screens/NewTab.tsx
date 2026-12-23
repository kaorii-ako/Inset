import type { LucideIcon } from 'lucide-react'
import { Omnibox, type Intent, type KnownSite } from '../shell/Omnibox.tsx'
import { hostOf } from '../shell/url.ts'
import styles from './NewTab.module.css'

type Recent = KnownSite & { icon: LucideIcon; lang?: string }
type Props = {
  recent: Recent[]
  sites: KnownSite[]
  agentBusy: boolean
  canAsk?: boolean
  onRun: (intent: Intent) => void
  autoFocus?: boolean
}

export function NewTab({ recent, sites, agentBusy, canAsk, onRun, autoFocus = true }: Props) {
  return (
    <div className={styles.screen}>
      <h1 className="sr-only">New tab</h1>
      <div className={styles.column}>
        <Omnibox
          variant="page"
          label="Search, or type a URL"
          url=""
          rest=""
          sites={sites}
          agentBusy={agentBusy}
          canAsk={canAsk}
          onRun={onRun}
          autoFocus={autoFocus}
        />
        {recent.length > 0 && (
          <>
            <h2 className={styles.heading}>Recent</h2>
            <ul>
              {recent.slice(0, 6).map(({ url, title, icon: Icon, lang }) => (
                <li key={url}>
                  <button type="button" className={styles.row} onClick={() => onRun({ kind: 'go', url })}>
                    <Icon />
                    <span className={styles.title} lang={lang}>
                      {title}
                    </span>
                    <span className={styles.site}>{hostOf(url)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
