import type { ReactNode } from 'react'
import styles from './PagePane.module.css'

type Props = { title: string; notice?: string; children: ReactNode }

export function PagePane({ title, notice, children }: Props) {
  return (
    <div className={styles.pane}>
      {notice && <p className={styles.notice}>{notice}</p>}
      <main className={styles.page} aria-label={title} tabIndex={0}>
        {children}
      </main>
    </div>
  )
}
