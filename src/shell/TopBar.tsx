import { ArrowLeft, ArrowRight, PanelRight, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from '../components/IconButton.tsx'
import { isMac, WindowControls } from '../components/WindowControls.tsx'
import { hints } from '../keymap.ts'
import styles from './TopBar.module.css'

type Props = {
  onBack?: () => void
  onForward?: () => void
  onReload?: () => void
  address: ReactNode
  menu?: ReactNode
  agentOpen: boolean
  onToggleAgent: () => void
}

export function TopBar({ onBack, onForward, onReload, address, menu, agentOpen, onToggleAgent }: Props) {
  return (
    <header className={styles.bar}>
      <div className={styles.side}>
        <IconButton icon={ArrowLeft} label="Back" disabled={!onBack} onClick={onBack} />
        <IconButton icon={ArrowRight} label="Forward" disabled={!onForward} onClick={onForward} />
        <IconButton icon={RotateCw} label="Reload" disabled={!onReload} onClick={onReload} />
      </div>
      {address}
      <div className={`${styles.side} ${styles.end}`}>
        {menu}
        <IconButton
          icon={PanelRight}
          label={agentOpen ? 'Hide agent' : 'Show agent'}
          hint={hints.toggleAgent}
          aria-expanded={agentOpen}
          onClick={onToggleAgent}
        />
        {!isMac && <WindowControls />}
      </div>
    </header>
  )
}
