import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../src/components/Button.tsx'
import type { SignIn } from '../shared.ts'
import styles from './App.module.css'
import { send } from './bridge.ts'

export function SignInDialog({ signIn: { id, site, realm, secure, proxy } }: { signIn: SignIn }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  useEffect(() => dialog.current?.showModal(), [])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    send({ type: 'signIn', id, name, password })
  }
  return (
    <dialog ref={dialog} className={styles.rename} onCancel={() => send({ type: 'refuseSignIn', id })}>
      <form onSubmit={submit}>
        <p>
          <strong>{site}</strong> {proxy ? 'is a proxy that asks you to sign in.' : 'asks you to sign in.'}
        </p>
        {realm && <p className={styles.notes}>It says: {realm}</p>}
        {!secure && <p className={styles.problem}>This connection is not encrypted. Others on your network could read your password.</p>}
        <label>
          Name
          <input className={styles.input} autoFocus autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Password
          <input className={styles.input} type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <div className={styles.buttons}>
          <Button type="submit" variant="primary">
            Sign in
          </Button>
          <Button onClick={() => send({ type: 'refuseSignIn', id })}>Cancel</Button>
        </div>
      </form>
    </dialog>
  )
}
