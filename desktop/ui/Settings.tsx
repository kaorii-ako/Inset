import { useId, useState } from 'react'
import { Button } from '../../src/components/Button.tsx'
import { ClearData, Fact, Section } from '../../src/screens/Settings.tsx'
import settings from '../../src/screens/Settings.module.css'
import type { Detail, Engine, State, Theme, UpdateInfo } from '../shared.ts'
import styles from './App.module.css'
import { send } from './bridge.ts'
import { EverydaySettings } from './Everyday.tsx'
import { ModelSetup } from './ModelSetup.tsx'
import { size } from './Pages.tsx'

const themes: [Theme, string][] = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
]
const engines: [Engine, string][] = [
  ['duckduckgo', 'DuckDuckGo'],
  ['brave', 'Brave Search'],
  ['google', 'Google'],
  ['bing', 'Bing'],
]
const permissionNames: Record<string, string> = {
  media: 'Camera and microphone',
  notifications: 'Notifications',
  'clipboard-read': 'Read what you copied',
}

const updateText = ({ possible, state, next, received, size: all, version, problem }: UpdateInfo) => {
  if (problem) return problem
  if (!possible) return 'This copy cannot update itself. Only the AppImage can.'
  if (state === 'checking') return 'Checking for updates.'
  if (state === 'downloading') return `Downloading ${next}: ${size(received)} of ${size(all)}.`
  if (state === 'ready') return `Version ${next} is ready.`
  if (state === 'current') return `Version ${version} is the newest.`
  return 'Not checked yet.'
}

const memory = ({ memory, gpuMemory }: State['model']) =>
  [gpuMemory && `${size(gpuMemory)} on the graphics card`, memory && `${size(memory)} in main memory`].filter(Boolean).join(', ')

export function Settings({ state }: { state: State }) {
  const id = useId()
  const { settings: saved, model, agent, details, update } = state
  const running = model.state === 'running'
  const active = agent.status === 'working' || agent.status === 'waiting'
  return (
    <div className={settings.column}>
      <h1>Settings</h1>

      {agent.available && (
        <Section title="Model">
          <p className={settings.line}>The agent and “Ask about this page” use a model that runs on this computer. Pages and questions are never sent anywhere for this.</p>
          {(!model.name || state.setup.state !== 'idle') && <ModelSetup setup={state.setup} />}
          {model.name && (
            <dl>
              <Fact name="Name" value={model.name} />
              <Fact name="File size" value={size(model.size)} />
              <Fact name="Memory used" value={running ? memory(model) || 'Measuring' : 'None. The model is stopped.'} />
            </dl>
          )}
          <div className={settings.row}>
            <p className={settings.hint} role="status">
              {model.problem ??
                (model.state === 'starting'
                  ? 'Starting. This can take a minute.'
                  : running && active
                    ? 'Stopping it interrupts the current task.'
                    : model.name
                      ? model.file
                      : 'Or choose a .gguf file you already have.')}
            </p>
            <span className={styles.buttons} data-inline>
              <Button onClick={() => send({ type: 'chooseModel' })}>{model.name ? 'Change' : 'Choose file'}</Button>
              {model.name && (
                <Button onClick={() => send({ type: running || model.state === 'starting' ? 'stopModel' : 'startModel' })}>
                  {running || model.state === 'starting' ? 'Stop model' : 'Start model'}
                </Button>
              )}
            </span>
          </div>
        </Section>
      )}

      {agent.available && (
        <Section title="Experimental">
          <label className={settings.row}>
            <span>
              Use the agent
              <span className={settings.hint}>{agent.rate}</span>
            </span>
            <input type="checkbox" checked={agent.on} onChange={(event) => send({ type: 'useAgent', on: event.target.checked })} />
          </label>
          <div className={settings.row}>
            <div>
              Your details
              <p className={settings.hint}>
                The agent can fill these in after you approve it each time. They stay on this computer.
              </p>
            </div>
          </div>
          {details.map((detail) => (
            <DetailField key={detail.key} detail={detail} />
          ))}
        </Section>
      )}

      <Section title="Search">
        <div className={settings.row}>
          <label htmlFor={`${id}-engine`}>Search with</label>
          <select
            id={`${id}-engine`}
            className={styles.select}
            value={saved.engine}
            onChange={(event) => send({ type: 'searchEngine', value: event.target.value })}
          >
            {engines.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </Section>

      <Section title="Privacy">
        <label className={settings.row}>
          <span>
            Keep browsing history
            <span className={settings.hint}>Used for History, Recent and address suggestions.</span>
          </span>
          <input type="checkbox" checked={saved.keepHistory} onChange={(event) => send({ type: 'keepHistory', on: event.target.checked })} />
        </label>
        <label className={settings.row}>
          <span>
            Reopen tabs when Inset starts
            <span className={settings.hint}>Pinned sites always come back.</span>
          </span>
          <input type="checkbox" checked={saved.restoreTabs} onChange={(event) => send({ type: 'restoreTabs', on: event.target.checked })} />
        </label>
        {saved.permissions.map((key) => {
          const [site = '', permission = ''] = key.split(' ')
          return (
            <div key={key} className={settings.row}>
              <div>
                {site}
                <p className={settings.hint}>{permissionNames[permission] ?? permission}</p>
              </div>
              <Button aria-label={`Stop allowing ${site}`} onClick={() => send({ type: 'forgetPermission', key })}>
                Stop allowing
              </Button>
            </div>
          )
        })}
        <ClearData
          hint="History, cookies, saved site data and cached files."
          warning="This removes your history, cookies, site data and cached files, and signs you out of websites. Open tabs, downloaded files, your details and your model stay."
          onClear={() => send({ type: 'clearData' })}
        />
      </Section>

      <EverydaySettings state={state} />

      <Section title="Updates">
        <dl>
          <Fact name="Version" value={`${update.version}, built ${update.days === 0 ? 'today' : update.days === 1 ? '1 day ago' : `${update.days} days ago`}`} />
        </dl>
        {update.old && (
          <p className={styles.problem}>
            This version is more than 30 days old. It is probably missing security fixes.
          </p>
        )}
        <div className={settings.row}>
          <p className={settings.hint} role="status">
            {updateText(update)}
          </p>
          {update.state === 'ready' ? (
            <Button variant="primary" onClick={() => send({ type: 'restartToUpdate' })}>
              Restart to update
            </Button>
          ) : (
            <Button disabled={!update.possible || update.state === 'checking' || update.state === 'downloading'} onClick={() => send({ type: 'checkNow' })}>
              Check now
            </Button>
          )}
        </div>
        {update.state === 'ready' && update.notes && <p className={styles.notes}>{update.notes}</p>}
        <label className={settings.row}>
          <span>
            Check for updates every day
            <span className={settings.hint}>Inset asks the release page on GitHub and downloads new versions. It sends nothing about you.</span>
          </span>
          <input type="checkbox" checked={saved.checkUpdates} onChange={(event) => send({ type: 'checkUpdates', on: event.target.checked })} />
        </label>
      </Section>

      <Section title="Appearance">
        <div className={settings.themes} role="radiogroup" aria-label="Appearance">
          {themes.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name={id} checked={saved.theme === value} onChange={() => send({ type: 'theme', value })} />
              {label}
            </label>
          ))}
        </div>
      </Section>
    </div>
  )
}

function DetailField({ detail: { key, label, value } }: { detail: Detail }) {
  const [text, setText] = useState(value)
  return (
    <label className={styles.detail}>
      {label}
      <input
        className={styles.input}
        autoComplete="off"
        spellCheck={false}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => text !== value && send({ type: 'detail', key, value: text })}
      />
    </label>
  )
}
