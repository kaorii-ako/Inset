import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import styles from './IconButton.module.css'

type Props = ComponentProps<'button'> & { icon: LucideIcon; label: string; hint?: string }

export function IconButton({ icon: Icon, label, hint, className = '', ...rest }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      className={`${styles.button} ${className}`}
      {...rest}
    >
      <Icon />
    </button>
  )
}
