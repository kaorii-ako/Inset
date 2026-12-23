import { useEffect, useId, useRef } from 'react'
import { Button } from '../components/Button.tsx'
import type { Card } from './machine.ts'
import styles from './ApprovalCard.module.css'

const guardMs = 600

export type OtherTab = { title: string; onShow: () => void }

type Props = {
  card: Card
  otherTab?: OtherTab
  locked: boolean
  takeFocus: boolean
  onApprove: () => void
  onDecline: () => void
}

export function ApprovalCard({ card, otherTab, locked, takeFocus, onApprove, onDecline }: Props) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const shownAt = useRef(Infinity)

  useEffect(() => {
    shownAt.current = performance.now()
  }, [locked])

  useEffect(() => {
    if (takeFocus) heading.current?.focus()
  }, [takeFocus])

  return (
    <section className={styles.card} aria-labelledby={id}>
      {otherTab && (
        <p className={styles.tab}>
          <span>Tab</span>
          <strong title={otherTab.title}>{otherTab.title}</strong>
          <Button
            size="small"
            onClick={() => {
              otherTab.onShow()
              heading.current?.focus()
            }}
          >
            Show tab
          </Button>
        </p>
      )}
      <h2 id={id} ref={heading} tabIndex={-1} className={styles.heading}>
        {card.question}
      </h2>
      <dl className={styles.facts}>
        <dt>Site</dt>
        <dd className={styles.site}>{card.site}</dd>
        {card.amount && (
          <div>
            <dt>Amount</dt>
            <dd>{card.amount}</dd>
            {card.changedFrom && <dd>Changed from {card.changedFrom}</dd>}
          </div>
        )}
        {card.rows.map(([label, ...values]) => (
          <div key={label}>
            <dt>{label}</dt>
            {values.map((value) => (
              <dd key={value}>
                <data value={value}>{value}</data>
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <div className={styles.actions}>
        <Button
          variant="primary"
          disabled={locked}
          aria-describedby={locked ? `${id}-locked` : undefined}
          onClick={() => {
            if (performance.now() - shownAt.current >= guardMs) onApprove()
          }}
        >
          {card.approve}
        </Button>
        <Button onClick={onDecline}>{card.decline}</Button>
      </div>
      {locked && (
        <p id={`${id}-locked`} className={styles.hint}>
          Open the tab to review it first.
        </p>
      )}
    </section>
  )
}
