import type { ReactNode } from 'react'
import styles from './pages.module.css'

type Props = {
  name: string
  links?: string[]
  width: 'wide' | 'read' | 'narrow'
  lang?: string
  children: ReactNode
}

export function SitePage({ name, links = [], width, lang, children }: Props) {
  return (
    <>
      <header className={styles.bar}>
        <div className={styles[width]}>
          <strong>{name}</strong>
          {links.map((link) => (
            <span key={link}>{link}</span>
          ))}
        </div>
      </header>
      <article className={`${styles[width]} ${styles.body}`} lang={lang}>
        {children}
      </article>
    </>
  )
}
