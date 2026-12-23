import styles from './Message.module.css'
import { Button } from './Button.tsx'

type Props = { text: string; action?: string; onAction?: () => void }

export function Message({ text, action, onAction }: Props) {
  return (
    <div className={styles.message}>
      <p>{text}</p>
      {action && <Button onClick={onAction}>{action}</Button>}
    </div>
  )
}
