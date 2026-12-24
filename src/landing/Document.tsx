import { Fragment, type ReactNode } from 'react'
import { brand } from '../brand.ts'
import logo from './logo.svg?raw'
import styles from './Landing.module.css'

const pages: Record<string, string> = { 'PRIVACY.md': '/privacy', 'CHANGELOG.md': '/changelog', 'SECURITY.md': '/security' }

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/).map((part, index) => {
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    const [, name, target = ''] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part) ?? []
    const href = pages[target] ?? (/^(https|mailto):/.test(target) ? target : undefined)
    return name ? href ? <a key={index} href={href}>{name}</a> : <Fragment key={index}>{name}</Fragment> : part
  })
}

const cells = (row: string) => row.split('|').slice(1, -1).map((cell) => cell.trim())

function block(text: string, key: number): ReactNode {
  const heading = /^(#{1,3}) (.*)$/.exec(text)
  if (heading) {
    const Tag = `h${heading[1]!.length}` as 'h1'
    return <Tag key={key}>{inline(heading[2]!)}</Tag>
  }
  const lines = text.split('\n')
  if (text.startsWith('1. ')) return <ol key={key}>{lines.map((line) => <li key={line}>{inline(line.replace(/^\d+\. /, ''))}</li>)}</ol>
  if (text.startsWith('- ')) return <ul key={key}>{text.slice(2).split(/\n- /).map((item) => <li key={item}>{inline(item)}</li>)}</ul>
  if (text.startsWith('|')) {
    const [head = '', , ...rows] = lines
    return (
      <div key={key} className={styles.table} tabIndex={0} role="region" aria-label={cells(head)[0]}>
        <table>
          <thead>
            <tr>{cells(head).map((cell) => <th key={cell}>{inline(cell)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row}>{cells(row).map((cell, index) => <td key={index}>{inline(cell)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return <p key={key}>{inline(text)}</p>
}

export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <a href="/" className={styles.wordmark} aria-label={`${brand.name}, home`} dangerouslySetInnerHTML={{ __html: logo }} />
      </header>
      <main>{children}</main>
      <footer className={styles.footer}>
        <a href="/privacy">Privacy</a>
        <a href="/security">Security</a>
        <a href="/changelog">Changelog</a>
      </footer>
    </div>
  )
}

export function Document({ text }: { text: string }) {
  return (
    <SiteFrame>
      <article className={styles.document}>{text.trim().split(/\n\n+(?!- )|\n(?=#)|(?<=^#.*)\n/m).filter((part) => part.trim()).map((part, index) => block(part.trim(), index))}</article>
    </SiteFrame>
  )
}
