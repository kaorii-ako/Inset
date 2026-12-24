import { ArrowUp, Square } from 'lucide-react'
import { useRef, useState, type CSSProperties, type Dispatch, type KeyboardEvent, type PointerEvent } from 'react'
import { brand } from '../brand.ts'
import { Button } from '../components/Button.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { ApprovalCard, type OtherTab } from './ApprovalCard.tsx'
import { isActive, modelText, outcome, problemText, statusText, type Event, type State } from './machine.ts'
import { StepList } from './StepList.tsx'
import styles from './AgentPane.module.css'

export const paneWidth = { min: 320, start: 380, max: 520 }

type Props = {
  state: State
  dispatch: Dispatch<Event>
  modelRunning: boolean
  offline: boolean
  sample?: string
  setup?: { text: string; hint?: string; action?: string; onAction?: () => void }
  question?: { text: string; onContinue: () => void }
  focusCard: boolean
  otherTab?: OtherTab
  locked: boolean
  width: number
  onResize: (width: number) => void
  onStart: (task: string) => void
  onStartModel: () => void
  onRetry: () => void
  onOpenPage: () => void
}

export function AgentPane(props: Props) {
  const { state, dispatch, modelRunning, sample, setup, question, width, onStart } = props
  const { status, card } = state
  const active = isActive(status)
  const result = outcome(state)
  const heading = useRef<HTMLHeadingElement>(null)
  const act = (action: () => void) => () => {
    action()
    heading.current?.focus()
  }
  return (
    <aside className={styles.frame} style={{ '--width': `${width}px` } as CSSProperties} aria-label="Agent">
      <Resizer width={width} onResize={props.onResize} />
      <div className={styles.pane}>
        <header className={styles.header}>
          <span data-status={status} className={styles.status}>
            {question ? 'Needs you' : status === 'idle' && !modelRunning ? 'Model stopped' : statusText[status]}
          </span>
          {active && (
            <Button size="small" onClick={act(() => dispatch({ type: 'stop' }))}>
              <Square className={styles.stopIcon} />
              Stop
            </Button>
          )}
        </header>
        <h1 ref={heading} tabIndex={-1} className={styles.task}>
          {status === 'idle' ? `What should ${brand.name} do?` : state.task}
        </h1>
        {status === 'idle' ? (
          modelRunning && (
            <div className={styles.block}>
              <p className={styles.quiet}>It asks before it pays, sends, posts, deletes or shares your details.</p>
              {sample && (
                <Button className={styles.sample} onClick={act(() => onStart(sample))}>
                  {sample}
                </Button>
              )}
            </div>
          )
        ) : (
          <StepList state={state} />
        )}
        {card && (
          <ApprovalCard
            card={card}
            otherTab={props.otherTab}
            locked={props.locked}
            takeFocus={props.focusCard}
            onApprove={act(() => dispatch({ type: 'approve' }))}
            onDecline={act(() => dispatch({ type: 'decline' }))}
          />
        )}
        {question && (
          <div className={styles.block}>
            <p className={styles.problem}>{question.text}</p>
            <p className={styles.quiet}>Never type passwords, codes or card numbers here.</p>
            <Button onClick={act(question.onContinue)}>Continue</Button>
          </div>
        )}
        {setup && !active ? (
          <div className={styles.block}>
            <p className={styles.problem}>{setup.text}</p>
            {setup.hint && <p className={styles.quiet}>{setup.hint}</p>}
            {setup.action && <Button onClick={act(() => setup.onAction?.())}>{setup.action}</Button>}
          </div>
        ) : (
          <Problem {...props} act={act} />
        )}
        {result && (status !== 'failed' || state.result !== undefined) && <p className={styles.result}>{result}</p>}
        <Composer
          label={question ? 'Answer the agent' : active ? 'Message the agent' : 'Describe a task'}
          disabled={!!setup && !active}
          onSend={(text) => (active ? dispatch({ type: 'message', text }) : onStart(text))}
        />
      </div>
    </aside>
  )
}

type ProblemProps = Props & { act: (action: () => void) => () => void }

function Problem({ state, modelRunning, offline, sample, act, ...on }: ProblemProps) {
  const problem = state.problem ?? (state.status === 'idle' && !modelRunning ? 'model' : undefined)
  if (!problem) return null
  const facts = outcome(state)
  return (
    <div className={styles.block}>
      <p className={styles.problem}>{problemText(state) ?? modelText}</p>
      {facts && <p className={styles.quiet}>{facts}</p>}
      <div className={styles.actions}>
        {problem === 'model' && <Button onClick={act(on.onStartModel)}>Start model</Button>}
        {(problem === 'site' || problem === 'offline') && (
          <Button disabled={offline} onClick={act(on.onRetry)}>
            Try again
          </Button>
        )}
        {problem === 'site' && <Button onClick={on.onOpenPage}>Open the page</Button>}
        {problem === 'unknown' && sample && <Button onClick={act(() => on.onStart(sample))}>Run the sample task</Button>}
      </div>
    </div>
  )
}

function Resizer({ width, onResize }: { width: number; onResize: (width: number) => void }) {
  const { min, max } = paneWidth
  const set = (value: number) => onResize(Math.round(Math.min(max, Math.max(min, value))))
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const { currentTarget, pointerId, clientX } = event
    if (!currentTarget.hasPointerCapture(pointerId)) return
    set(currentTarget.parentElement!.getBoundingClientRect().right - clientX)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: width + 16, ArrowRight: width - 16, Home: min, End: max }[event.key]
    if (next === undefined || event.altKey) return
    event.preventDefault()
    set(next)
  }
  return (
    <div
      className={styles.resizer}
      role="separator"
      aria-label="Resize agent pane"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    />
  )
}

export function Composer({ label, disabled, onSend }: { label: string; disabled?: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  const send = () => {
    if (!text.trim()) return
    onSend(text.trim())
    setText('')
  }
  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      <textarea
        rows={1}
        aria-label={label}
        placeholder={label}
        disabled={disabled}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            send()
          }
        }}
      />
      <IconButton type="submit" icon={ArrowUp} label="Send" disabled={!text.trim()} />
    </form>
  )
}
