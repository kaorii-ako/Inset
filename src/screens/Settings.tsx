import { useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { logins, model } from '../mock/settings.ts'
import { readTheme, saveTheme, type Theme } from '../preferences.ts'
import styles from './Settings.module.css'

type Props = {
  modelRunning: boolean
  agentActive: boolean
  onModel: () => void
  history: boolean
  onHistory: (on: boolean) => void
  onClear: () => void
}

const themes: [Theme, string][] = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
]

export function Settings({ modelRunning, agentActive, onModel, history, onHistory, onClear }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const [theme, setTheme] = useState(readTheme)
  const [cleared, setCleared] = useState(false)

  const ask = () => {
    dialog.current?.showModal()
    keep.current?.focus()
  }

  return (
    <div className={styles.column}>
      <h1>Settings</h1>

      <Section title="Model">
        <dl>
          <Fact name="Name" value={model.name} />
          <Fact name="File size" value={model.size} />
          <Fact name="Memory used" value={modelRunning ? model.memory : '0 GB'} />
          <Fact name="Status" value={modelRunning ? 'Running' : 'Stopped'} />
        </dl>
        <div className={styles.row}>
          <p className={styles.hint}>
            {!modelRunning && 'The agent needs the model to work.'}
            {modelRunning && (agentActive ? 'Stopping it interrupts the current task.' : 'It runs on this computer.')}
          </p>
          <Button onClick={onModel}>{modelRunning ? 'Stop model' : 'Start model'}</Button>
        </div>
      </Section>

      <Section title="Privacy">
        <label className={styles.row}>
          <span>
            Keep browsing history
            <span className={styles.hint}>Adds the sites you visit to Recent on a new tab.</span>
          </span>
          <input type="checkbox" checked={history} onChange={(event) => onHistory(event.target.checked)} />
        </label>
        <div className={styles.row}>
          <div>
            Clear browsing data
            <p className={styles.hint} role="status">
              {cleared ? 'Browsing data cleared.' : "Recent sites and your tabs' back and forward history."}
            </p>
          </div>
          <Button onClick={ask}>Clear data</Button>
        </div>
      </Section>

      <Section title="Passwords">
        <p className={styles.line}>The agent can fill passwords but never sees them.</p>
        <ul aria-label="Saved sites">
          {logins.map(([site, user]) => (
            <li key={site} className={styles.row}>
              {site}
              <span className={styles.value}>{user}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Appearance">
        <div className={styles.themes} role="radiogroup" aria-label="Appearance">
          {themes.map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name={id}
                checked={theme === value}
                onChange={() => {
                  setTheme(value)
                  saveTheme(value)
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </Section>

      <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-clear`}>
        <form method="dialog">
          <h2 id={`${id}-clear`}>Clear browsing data?</h2>
          <p>
            This removes your recent sites and every tab's back and forward history. Open tabs and saved
            passwords stay.
          </p>
          <div className={styles.actions}>
            <Button
              type="submit"
              variant="primary"
              onClick={() => {
                onClear()
                setCleared(true)
              }}
            >
              Clear data
            </Button>
            <Button type="submit" ref={keep}>
              Keep data
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div className={styles.row}>
      <dt>{name}</dt>
      <dd className={styles.value}>{value}</dd>
    </div>
  )
}
