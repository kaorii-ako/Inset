import { Minus, Square, X } from 'lucide-react'
import styles from './WindowControls.module.css'

export const isMac = /mac/i.test(navigator.platform)

export function WindowControls() {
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
