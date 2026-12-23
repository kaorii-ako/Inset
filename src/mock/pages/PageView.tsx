import { hostOf } from '../../shell/url.ts'
import type { Action, Site } from '../world.ts'
import { articles } from './articles.ts'
import { Farefinder } from './Farefinder.tsx'
import { Northline } from './Northline.tsx'
import styles from './pages.module.css'
import { SitePage } from './SitePage.tsx'
import { queryOf, tripUrls, tripView } from './routes.ts'

type Props = {
  url: string
  site: Site
  offline: boolean
  send: (action: Action) => void
  onNavigate: (url: string) => void
}

export function PageView({ url, site, offline, send, onNavigate }: Props) {
  const view = tripView(url)
  if (view && hostOf(url) === 'farefinder.example') return <Farefinder view={view} />
  if (view) {
    return (
      <Northline
        view={view}
        site={site}
        offline={offline}
        send={send}
        onNavigate={(next) => onNavigate(tripUrls[next])}
      />
    )
  }
  const query = queryOf(url)
  if (query !== undefined) return <Results query={query} onNavigate={onNavigate} />
  const article = articles[url]
  return (
    <SitePage name={article?.site ?? hostOf(url)} width="read" lang={article?.lang}>
        <h1>{article?.title ?? hostOf(url)}</h1>
        {(article?.body ?? ["This is a stand-in page. The prototype doesn't load real sites."]).map((text) => (
          <p key={text} className={styles.paragraph}>
            {text}
          </p>
        ))}
    </SitePage>
  )
}

function Results({ query, onNavigate }: { query: string; onNavigate: (url: string) => void }) {
  const words = query.toLowerCase().split(/\s+/)
  const hits = Object.entries(articles).filter(([, { title, body }]) =>
    words.some((word) => word.length > 2 && `${title} ${body.join(' ')}`.toLowerCase().includes(word)),
  )
  return (
    <SitePage name="Search" width="read">
        <h1>{query}</h1>
        <p className={styles.note}>
          {hits.length ? `${hits.length} found in the sample pages` : 'Nothing found in the sample pages.'}
        </p>
        <ul className={styles.hits}>
          {hits.map(([url, { title, body, lang }]) => (
            <li key={url} lang={lang}>
              <a
                href={url}
                onClick={(event) => {
                  event.preventDefault()
                  onNavigate(url)
                }}
              >
                {title}
              </a>
              <p>{body[0]}</p>
            </li>
          ))}
        </ul>
    </SitePage>
  )
}
