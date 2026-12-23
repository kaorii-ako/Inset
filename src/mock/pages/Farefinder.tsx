import styles from './pages.module.css'
import { SitePage } from './SitePage.tsx'
import type { TripView } from './routes.ts'

type Flight = { from: string; to: string; airline: string; stops: string; price: number }

const direct: Flight[] = [
  { from: '09:40', to: '17:05', airline: 'Northline Air', stops: 'Direct', price: 11240 },
  { from: '00:55', to: '08:20', airline: 'Tern Airways', stops: 'Direct', price: 11390 },
  { from: '23:15', to: '06:35', airline: 'Palmway', stops: 'Direct', price: 11450 },
  { from: '14:10', to: '21:40', airline: 'Lantern Air', stops: 'Direct', price: 11680 },
  { from: '08:05', to: '15:30', airline: 'Tern Airways', stops: 'Direct', price: 11820 },
  { from: '16:30', to: '23:55', airline: 'Northline Air', stops: 'Direct', price: 11960 },
  { from: '10:50', to: '18:15', airline: 'Blue Harbour', stops: 'Direct', price: 13100 },
  { from: '12:25', to: '19:50', airline: 'Palmway', stops: 'Direct', price: 13740 },
  { from: '07:15', to: '14:40', airline: 'Blue Harbour', stops: 'Direct', price: 14900 },
]

const withStops: Flight[] = [
  { from: '06:20', to: '18:45', airline: 'Lantern Air', stops: '1 stop', price: 8930 },
  { from: '11:05', to: '23:30', airline: 'Palmway', stops: '1 stop', price: 9210 },
  { from: '05:45', to: '21:10', airline: 'Tern Airways', stops: '2 stops', price: 9480 },
]

const price = (value: number) => `฿${value.toLocaleString('en')}`

const lists: Record<string, { heading: string; note: string; flights: Flight[] }> = {
  results: { heading: '23 flights', note: 'Any number of stops. Showing the first 12.', flights: [...withStops, ...direct] },
  direct: { heading: '9 direct flights', note: 'Lowest price first', flights: direct },
  compared: { heading: '6 direct flights under ฿12,000', note: 'Lowest price first', flights: direct.slice(0, 6) },
}

export function Farefinder({ view }: { view: TripView }) {
  const list = lists[view]
  return (
    <SitePage name="Farefinder" links={['Flights', 'Saved']} width="wide">
        <h1>{list ? list.heading : 'Where to?'}</h1>
        <dl className={styles.trip}>
          {[
            ['From', view === 'home' ? 'Any airport' : 'Bangkok BKK'],
            ['To', view === 'home' ? 'Any airport' : 'Osaka KIX'],
            ['Date', view === 'home' ? 'Any day' : '14 March'],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {list && (
          <>
            <p className={styles.note}>{list.note}</p>
            <ol className={styles.flights}>
              {list.flights.map((flight, index) => (
                <li key={flight.from} data-best={(view === 'compared' && index === 0) || undefined}>
                  <time>{`${flight.from} to ${flight.to}`}</time>
                  <span>{flight.airline}</span>
                  <span>{flight.stops}</span>
                  <data value={flight.price}>{price(flight.price)}</data>
                </li>
              ))}
            </ol>
          </>
        )}
    </SitePage>
  )
}
