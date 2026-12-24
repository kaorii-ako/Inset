import { X } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Composer } from '../../src/agent/AgentPane.tsx'
import pane from '../../src/agent/AgentPane.module.css'
import { Button } from '../../src/components/Button.tsx'
import { IconButton } from '../../src/components/IconButton.tsx'
import type { State } from '../shared.ts'
import styles from './App.module.css'
import { send } from './bridge.ts'

const jobs = { summarize: 'Summarize', explain: 'Explain', thai: 'Translate to Thai', english: 'Translate to English' }

export function AskPane({ state, readable }: { state: State; readable: boolean }) {
  const { ask, model, agent } = state
  const working = agent.status === 'working' || agent.status === 'waiting'
  const running = model.state === 'running'
  const ready = running && readable && !working && ask.status !== 'reading'
  const why = working ? 'The agent is using the model. Wait for its task to end.' : !readable ? 'Open a web page to ask about it.' : ''
  return (
    <aside className={pane.frame} style={{ '--width': `${state.agentWidth}px` } as CSSProperties} aria-label="Ask about this page">
      <div className={pane.pane}>
        <header className={pane.header}>
          <span className={pane.status}>{ask.status === 'reading' ? 'Reading the page' : 'Ask about this page'}</span>
          {ask.status === 'reading' ? (
            <Button size="small" onClick={() => send({ type: 'stopAsk' })}>
              Stop
            </Button>
          ) : (
            <IconButton icon={X} label="Close" onClick={() => send({ type: 'askPane', open: false })} />
          )}
        </header>
        <div className={styles.answers}>
          {ask.asked ? (
            <>
              <h1 className={pane.task}>{ask.asked}</h1>
              <p className={pane.quiet}>From “{ask.title}”</p>
            </>
          ) : (
            <p className={pane.quiet}>The model on this computer reads the text of this tab when you ask. It takes no actions and does not see what you typed into forms.</p>
          )}
          <div aria-live="polite">
            {ask.parts.map((part, index) => (
              <div key={index} className={styles.part}>
                <p>{part.text}</p>
                {part.sources.map(({ id, quote }) => (
                  <button key={id} type="button" className={styles.quote} title="Show on the page" onClick={() => send({ type: 'showSource', id })}>
                    {quote}
                  </button>
                ))}
                {!part.sources.length && <p className={pane.quiet}>Not linked to any text on the page. Check it yourself.</p>}
              </div>
            ))}
          </div>
          {ask.problem && <p className={pane.problem}>{ask.problem}</p>}
          {ask.cut && <p className={pane.quiet}>This page is long. Only the first part was read.</p>}
          {ask.status === 'done' && <p className={pane.quiet}>A local model wrote this and it can be wrong. Press a quote to see it on the page.</p>}
        </div>
        <div className={pane.block}>
          {!running && (
            <>
              <p className={pane.problem}>{model.state === 'starting' ? 'Starting the model.' : model.name ? "The local model isn't running." : 'This needs a model on this computer.'}</p>
              {model.problem && <p className={pane.quiet}>{model.problem}</p>}
              {model.state !== 'starting' && (
                <Button onClick={() => send(model.name ? { type: 'startModel' } : { type: 'openPage', page: 'settings' })}>{model.name ? 'Start model' : 'Set up a model'}</Button>
              )}
            </>
          )}
          {running && why && <p className={pane.quiet}>{why}</p>}
          {running && (
            <div className={pane.actions}>
              {Object.entries(jobs).map(([kind, name]) => (
                <Button key={kind} size="small" disabled={!ready} onClick={() => send({ type: 'ask', kind, text: name })}>
                  {name}
                </Button>
              ))}
            </div>
          )}
        </div>
        <Composer label="Ask a question about this page" disabled={!ready} onSend={(text) => send({ type: 'ask', kind: 'question', text })} />
      </div>
    </aside>
  )
}
