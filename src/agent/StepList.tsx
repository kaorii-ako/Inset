import { Ban, Check, CircleAlert, CircleStop, CircleX, LoaderCircle, MessageSquare } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { isActive, type State } from './machine.ts'
import styles from './StepList.module.css'

export function StepList({ state }: { state: State }) {
  const [open, setOpen] = useState<number>()
  const end = useRef<HTMLLIElement>(null)
  const { steps, status, current, messages } = state
  const planning = status === 'planning' || !!state.thinking
  const shown = steps.slice(0, planning ? current : current + 1).map((step, index) => ({ step, index }))
  const groups = shown.filter(({ step, index }) => step.site.domain !== steps[index - 1]?.site.domain)

  useEffect(() => {
    end.current?.parentElement?.scrollTo({ top: end.current.offsetTop })
  }, [current, status, messages.length])

  const row = ({ step, index }: (typeof shown)[number]) => {
    const isCurrent = index === current && status !== 'done'
    const note = noteFor(state, index)
    const expanded = open === index
    return (
      <li key={index}>
        <button
          type="button"
          className={styles.row}
          data-current={(isCurrent && isActive(status)) || undefined}
          aria-current={isCurrent ? 'step' : undefined}
          aria-expanded={expanded}
          onClick={() => setOpen(expanded ? undefined : index)}
        >
          <StepIcon state={state} index={index} />
          <span className={styles.text}>
            {step.text}
            {note && <span className={styles.note}>{note}</span>}
          </span>
        </button>
        {expanded && <pre className={styles.log}>{logFor(state, index).join('\n')}</pre>}
      </li>
    )
  }

  return (
    <ol className={styles.list} aria-label="Steps">
      {groups.map(({ step: { site }, index: first }, group) => (
        <li key={first} className={styles.group}>
          <p className={styles.site}>{site.domain}</p>
          <ol>{shown.slice(first, groups[group + 1]?.index).map(row)}</ol>
        </li>
      ))}
      {planning && (
        <li className={styles.row} data-current>
          <LoaderCircle className={styles.spinner} aria-hidden />
          <span className={styles.text}>{state.thinking && current ? 'Working out the next step' : 'Working out the steps'}</span>
        </li>
      )}
      {messages.map((message, index) => (
        <li key={`message-${index}`} className={styles.row}>
          <MessageSquare aria-label="You said" />
          <span className={styles.text}>{message}</span>
        </li>
      ))}
      <li ref={end} aria-hidden />
    </ol>
  )
}

const isDeclined = (state: State, index: number) =>
  state.steps[index]?.outcome === 'declined' || (index === state.current && state.decision === 'declined')

function noteFor(state: State, index: number): string | undefined {
  if (isDeclined(state, index)) return 'You declined this'
  if (state.steps[index]?.outcome === 'failed') return "This didn't work"
  if (state.steps[index]?.outcome === 'handed over') return 'You did this part yourself'
  if (state.byUser.includes(index)) return 'You did this yourself'
  if (index === state.current && state.rereads) return 'You used the page. Reading it again'
  return undefined
}

function logFor(state: State, index: number): string[] {
  const { steps, current, status, decision } = state
  if (state.byUser.includes(index)) return ['done by you, no agent actions']
  if (steps[index]?.outcome && steps[index].log.length) return steps[index].log
  if (index < current || decision === 'approved') return steps[index]?.log ?? []
  return status === 'working' && !decision && !state.rereads ? ['in progress'] : ['not done']
}

function StepIcon({ state, index }: { state: State; index: number }) {
  if (isDeclined(state, index)) return <Ban aria-label="Declined" />
  if (state.steps[index]?.outcome === 'failed') return <CircleX aria-label="Didn't work" />
  if (index < state.current) return <Check aria-label="Done" />
  switch (state.status) {
    case 'waiting':
      return <CircleAlert className={styles.warning} aria-label="Waiting for you" />
    case 'stopped':
      return <CircleStop aria-label="Stopped" />
    case 'failed':
      return <CircleX className={styles.danger} aria-label="Failed" />
    default:
      return <LoaderCircle className={styles.spinner} aria-label="Working" />
  }
}
