import type { FormEvent } from 'react'
import { Button } from '../../components/Button.tsx'
import { total, type Action, type Details, type Site } from '../world.ts'
import styles from './pages.module.css'
import { SitePage } from './SitePage.tsx'
import type { TripView } from './routes.ts'

type Props = {
  view: TripView
  site: Site
  offline: boolean
  send: (action: Action) => void
  onNavigate: (view: TripView) => void
}

const fields: [keyof Details, string, string][] = [
  ['name', 'Name', 'name'],
  ['email', 'Email', 'email'],
  ['passport', 'Passport number', 'off'],
]

export function Northline({ view, site, offline, send, onNavigate }: Props) {
  const payment = site.payments[0]
  const heading = payment?.settled ? 'Booked' : view === 'passenger' ? 'Passenger details' : 'Review and pay'
  return (
    <SitePage name="Northline Air" links={['Flights', 'My trips']} width="narrow">
        <h1>{heading}</h1>
        {payment?.settled && (
          <p className={styles.note}>
            Confirmation {payment.confirmation}. Your ticket went to {site.details.email}.
          </p>
        )}
        <section className={styles.leg} aria-label="Flight">
          <p>
            <time>09:40</time>
            Bangkok BKK
          </p>
          <p className={styles.line}>5h 25m, direct</p>
          <p>
            <time>17:05</time>
            Osaka KIX
          </p>
        </section>
        {view === 'passenger' && !payment ? (
          <Passenger site={site} offline={offline} send={send} onNavigate={onNavigate} />
        ) : (
          <Review site={site} offline={offline} send={send} />
        )}
    </SitePage>
  )
}

function Passenger({ site, offline, send, onNavigate }: Omit<Props, 'view'>) {
  const submit = (event: FormEvent) => {
    event.preventDefault()
    send({ type: 'submitDetails' })
    onNavigate('payment')
  }
  return (
    <form className={styles.form} onSubmit={submit}>
      {fields.map(([field, label, autoComplete]) => (
        <label key={field}>
          {label}
          <input
            required
            type={field === 'email' ? 'email' : 'text'}
            autoComplete={autoComplete}
            value={site.details[field]}
            onChange={(event) => send({ type: 'edit', field, value: event.target.value })}
          />
        </label>
      ))}
      <Button type="submit" disabled={offline}>
        Continue
      </Button>
    </form>
  )
}

function Review({ site, offline, send }: Omit<Props, 'view' | 'onNavigate'>) {
  const payment = site.payments[0]
  const { name, passport } = site.details
  return (
    <>
      <dl className={styles.facts}>
        <dt>Date</dt>
        <dd>Sunday 14 March 2027</dd>
        <dt>Passenger</dt>
        <dd>{name || 'Not given yet'}</dd>
        <dt>Passport</dt>
        <dd>{passport ? `Ends in ${passport.slice(-3)}` : 'Not given yet'}</dd>
      </dl>
      {!payment && (
        <label className={styles.bag}>
          <input type="checkbox" checked={site.bag} onChange={() => send({ type: 'toggleBag' })} />
          Add a 20 kg checked bag
          <data value="600">฿600</data>
        </label>
      )}
      <dl className={styles.facts}>
        <dt>Fare</dt>
        <dd>
          <data value="9870">฿9,870</data>
        </dd>
        <dt>Taxes and fees</dt>
        <dd>
          <data value="1370">฿1,370</data>
        </dd>
        {payment && site.bag && (
          <>
            <dt>Checked bag, 20 kg</dt>
            <dd>
              <data value="600">฿600</data>
            </dd>
          </>
        )}
        <dt className={styles.total}>Total</dt>
        <dd className={styles.total}>
          <data value={total(site)}>{total(site)}</data>
        </dd>
      </dl>
      {!payment?.settled && (
        <p className={styles.pay}>
          <Button disabled={!!payment || !site.accepted || offline} onClick={() => send({ type: 'pay' })}>
            {payment ? 'Paying' : 'Pay now'}
          </Button>
          <span>Card ending 4417</span>
        </p>
      )}
    </>
  )
}
