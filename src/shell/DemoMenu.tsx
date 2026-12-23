import { Button } from '../components/Button.tsx'
import styles from './DemoMenu.module.css'

export type DemoItem = { label: string; onSelect: () => void }

export function DemoMenu({ items }: { items: DemoItem[] }) {
  return (
    <>
      <Button size="small" className={styles.button} popoverTarget="demo-menu">
        Demo
      </Button>
      <div id="demo-menu" popover="auto" role="group" aria-label="Demo states" className={styles.menu}>
        {items.map(({ label, onSelect }, index) => (
          <button
            key={index}
            type="button"
            className={styles.item}
            popoverTarget="demo-menu"
            popoverTargetAction="hide"
            onClick={onSelect}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  )
}
