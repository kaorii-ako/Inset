import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../src/components/Button.tsx'
import { IconButton } from '../../src/components/IconButton.tsx'
import type { State } from '../shared.ts'
import styles from './App.module.css'
import { send } from './bridge.ts'

const wants: Record<string, string> = {
  media: 'use your camera or microphone',
  notifications: 'show notifications',
  'clipboard-read': 'read what you copied',
  openExternal: 'open another app',
}

export function FindBar({ found, focusKey, onClose }: { found: State['found']; focusKey: number; onClose: () => void }) {
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.select(), [focusKey])
  const next = (forward: boolean) => send({ type: 'find', text, forward, next: true })
  return (
    <form
      role="search"
      className={`${styles.bar} ${styles.find}`}
      onSubmit={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
        if (event.key === 'Enter' && event.target === input.current) next(!event.shiftKey)
      }}
    >
      <input
        ref={input}
        autoFocus
        aria-label="Find in page"
        placeholder="Find in page"
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          send({ type: 'find', text: event.target.value, forward: true, next: false })
        }}
      />
      <span className={styles.count} role="status">
        {text && found && (found.of ? `${found.at} of ${found.of}` : 'No matches')}
      </span>
      <IconButton icon={ChevronUp} label="Previous match" disabled={!found?.of} onClick={() => next(false)} />
      <IconButton icon={ChevronDown} label="Next match" disabled={!found?.of} onClick={() => next(true)} />
      <IconButton icon={X} label="Close find" onClick={onClose} />
    </form>
  )
}

export function UpdateNotice({ update, notice }: Pick<State, 'update' | 'notice'>) {
  const ready = update.state === 'ready'
  if (!notice || (!ready && !update.old)) return null
  return (
    <div className={styles.bar} role="status">
      <p>
        {update.problem ??
          (ready
            ? `Inset ${update.next} is ready.`
            : `This version of Inset is ${update.days} days old and is probably missing security fixes.`)}
      </p>
      {ready ? (
        <Button size="small" onClick={() => send({ type: 'restartToUpdate' })}>
          Restart to update
        </Button>
      ) : (
        <Button size="small" onClick={() => send({ type: 'openPage', page: 'settings' })}>
          Open Settings
        </Button>
      )}
      <IconButton icon={X} label="Dismiss" onClick={() => send({ type: 'hideNotice' })} />
    </div>
  )
}

export function Prompts({ asking, popup, crashed }: Pick<State, 'asking' | 'popup' | 'crashed'>) {
  return (
    <>
      {crashed && (
        <div className={styles.bar} role="status">
          <p>Inset closed unexpectedly last time.</p>
          <Button size="small" onClick={() => send({ type: 'restoreSession' })}>
            Reopen my tabs
          </Button>
        </div>
      )}
      {asking && (
        <div className={styles.bar} role="alert">
          <p>
            <strong>{asking.site}</strong> wants to {wants[asking.permission] ?? asking.permission}.
          </p>
          <Button size="small" onClick={() => send({ type: 'permission', id: asking.id, allow: true })}>
            Allow
          </Button>
          <Button size="small" onClick={() => send({ type: 'permission', id: asking.id, allow: false })}>
            Don't allow
          </Button>
        </div>
      )}
      {popup !== undefined && (
        <div className={styles.bar} role="status">
          <p>Inset stopped this page from opening a new tab.</p>
          {/^https?:/.test(popup) && (
            <Button size="small" onClick={() => send({ type: 'dismissPopup', open: true })}>
              Open it
            </Button>
          )}
          <IconButton icon={X} label="Dismiss" onClick={() => send({ type: 'dismissPopup', open: false })} />
        </div>
      )}
    </>
  )
}
