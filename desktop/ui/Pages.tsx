import { Folder, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../src/components/Button.tsx'
import { IconButton } from '../../src/components/IconButton.tsx'
import settings from '../../src/screens/Settings.module.css'
import type { Download, ModelInfo, PageError, SetupInfo, Visit } from '../shared.ts'
import styles from './App.module.css'
import { history, send } from './bridge.ts'
import { ModelSetup } from './ModelSetup.tsx'

export const size = (bytes = 0) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.ceil(bytes / 1e3)} KB`

const when = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

export function HistoryPage({ latest }: { latest?: number }) {
  const [query, setQuery] = useState('')
  const [visits, setVisits] = useState<Visit[]>()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let current = true
    void history(query).then((found) => current && setVisits(found))
    return () => {
      current = false
    }
  }, [query, latest, version])
  return (
    <div className={settings.column}>
      <h1>History</h1>
      <input
        type="search"
        className={styles.input}
        aria-label="Search history"
        placeholder="Search history"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {visits?.length === 0 && <p className={styles.empty}>{query ? 'Nothing matches that.' : 'No history yet.'}</p>}
      <ul className={styles.list}>
        {visits?.map(({ url, title, at }, index) => (
          <li key={`${at} ${index}`}>
            <button type="button" className={styles.entry} onClick={() => send({ type: 'go', url })}>
              <span>{title || url}</span>
              <span>{url}</span>
            </button>
            <time className={styles.time} dateTime={new Date(at).toISOString()}>
              {when.format(at)}
            </time>
            <IconButton
              icon={X}
              label={`Remove ${title || url}`}
              onClick={() => {
                send({ type: 'forgetVisit', url })
                setVersion(version + 1)
              }}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

const progress = ({ state, received, total }: Download) => {
  if (state === 'done') return size(received)
  if (state === 'cancelled') return 'Cancelled'
  if (state === 'failed') return "Didn't finish"
  return total ? `${size(received)} of ${size(total)}` : size(received)
}

export function DownloadsPage({ downloads }: { downloads: Download[] }) {
  return (
    <div className={settings.column}>
      <h1>Downloads</h1>
      {!downloads.length && <p className={styles.empty}>Files you download will be listed here until you quit Inset.</p>}
      <ul className={styles.list}>
        {downloads.map((download) => (
          <li key={download.id}>
            <div className={styles.entry}>
              <span>{download.name}</span>
              <span>
                {progress(download)} · {download.site || 'this page'}
              </span>
            </div>
            {download.state === 'going' && (
              <Button size="small" onClick={() => send({ type: 'cancelDownload', id: download.id })}>
                Cancel
              </Button>
            )}
            {download.state === 'done' && (
              <IconButton icon={Folder} label={`Show ${download.name} in folder`} onClick={() => send({ type: 'showDownload', id: download.id })} />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const errors: Record<PageError['kind'], (host: string) => [title: string, text: string]> = {
  address: (host) => [`${host} couldn't be found`, 'Check the address for typing mistakes.'],
  blocked: (host) => [`${host} wasn't opened`, 'The agent tried to open this page and it was not approved.'],
  offline: () => ["You're offline", 'Check your connection, then reload.'],
  refused: (host) => [`${host} didn't answer`, 'The site may be down, or your network may be blocking it.'],
  slow: (host) => [`${host} took too long to answer`, 'The site may be busy. Try again in a moment.'],
  certificate: (host) => [
    `The connection to ${host} isn't private`,
    "The site couldn't prove who it is. Someone may be trying to read what you send, or the site's certificate is out of date. Inset doesn't open sites like this.",
  ],
  crashed: () => ['This page stopped working', 'Reload it to try again.'],
  other: (host) => [`${host} didn't load`, 'Reload it to try again.'],
}

export function ErrorPage({ host, error }: { host: string; error: PageError }) {
  const [title, text] = errors[error.kind](host || 'This page')
  return (
    <div className={styles.error}>
      <h1>{title}</h1>
      <p>{text}</p>
      <code>{error.code}</code>
      {error.kind !== 'certificate' && <Button onClick={() => send({ type: 'reload' })}>Reload</Button>}
    </div>
  )
}

export function Welcome({ model, setup }: { model: ModelInfo; setup: SetupInfo }) {
  return (
    <div className={styles.error}>
      <h1>Welcome to Inset</h1>
      <p>
        Inset is a browser with AI that runs on this computer. It can answer questions about a page, and it has an
        experimental agent that does web tasks. Both need a model: one large file that Inset does not include.
      </p>
      <p>
        Download the recommended model, choose a .gguf file you have, or skip this and use Inset as a normal browser.
      </p>
      <p>The agent is an experiment and doesn't finish every task. It stays off until you turn it on in Settings.</p>
      {!model.name && <ModelSetup setup={setup} />}
      {model.problem && (
        <p role="alert" className={styles.problem}>
          {model.problem}
        </p>
      )}
      {model.name && <p>Chosen: {model.name}</p>}
      <div className={styles.buttons}>
        {model.name ? (
          <Button
            variant="primary"
            onClick={() => send({ type: 'finishWelcome' })}
          >
            Start browsing
          </Button>
        ) : (
          <>
            <Button variant="primary" onClick={() => send({ type: 'chooseModel' })}>
              Choose a file
            </Button>
            <Button onClick={() => send({ type: 'finishWelcome' })}>Skip</Button>
          </>
        )}
      </div>
    </div>
  )
}
