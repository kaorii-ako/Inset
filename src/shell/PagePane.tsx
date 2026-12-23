import type { ReactNode } from 'react'
import styles from './PagePane.module.css'

type Props = { title: string; notice?: string; bars?: ReactNode; children: ReactNode }

export function PagePane({ title, notice, bars, children }: Props) {
  return (
    <div className={styles.pane} data-hole-pane>
      {notice && <p className={styles.notice}>{notice}</p>}
      {bars}
      <main className={styles.page} aria-label={title} tabIndex={0}>
        {children}
      </main>
    </div>
  )
}
