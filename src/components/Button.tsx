import type { ComponentProps } from 'react'
import styles from './Button.module.css'

type Props = ComponentProps<'button'> & { variant?: 'primary' | 'secondary'; size?: 'normal' | 'small' }

export function Button({ variant = 'secondary', size = 'normal', className = '', ...rest }: Props) {
  return <button type="button" className={`${styles.button} ${styles[variant]} ${styles[size] ?? ''} ${className}`} {...rest} />
}
