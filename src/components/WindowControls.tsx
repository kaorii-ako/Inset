import { Copy, Minus, Square, X } from 'lucide-react'
import { createContext, use } from 'react'
import { IconButton } from './IconButton.tsx'
import styles from './WindowControls.module.css'

export const isMac = /mac/i.test(navigator.platform)

export type WindowActions = { minimize: () => void; maximize: () => void; maximized: boolean; close: () => void }
export const WindowActionsContext = createContext<WindowActions | undefined>(undefined)

export function WindowControls() {
  const actions = use(WindowActionsContext)
  if (actions && isMac) return <span className={styles.native} />
  if (actions) {
    return (
      <span className={styles.real}>
        <IconButton icon={Minus} label="Minimize" onClick={actions.minimize} />
        <IconButton icon={actions.maximized ? Copy : Square} label={actions.maximized ? 'Restore' : 'Maximize'} onClick={actions.maximize} />
        <IconButton icon={X} label="Close window" onClick={actions.close} />
      </span>
    )
  }
  return isMac ? (
    <span className={styles.mac} aria-hidden>
      <i />
      <i />
      <i />
    </span>
  ) : (
    <span className={styles.linux} aria-hidden>
      <Minus />
      <Square />
      <X />
    </span>
  )
}
