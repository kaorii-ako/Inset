import type { Place, Step } from '../agent/machine.ts'

const farefinder: Place = { name: 'Farefinder', domain: 'farefinder.example' }
const northline: Place = { name: 'Northline Air', domain: 'northline.example' }

export const sampleTask = 'Find and book a direct flight from Bangkok to Osaka on 14 March under ฿12,000'

export const steps: Step[] = [
  {
    text: 'Open the site',
    site: farefinder,
    ms: 900,
    log: ['GET /', '200 in 412 ms'],
  },
  {
    text: 'Search Bangkok to Osaka, 14 March',
    site: farefinder,
    ms: 1400,
    log: ['fill "From" with "BKK"', 'fill "To" with "KIX"', 'fill "Date" with "14 March"', 'click "Search"'],
  },
  {
    text: 'Filter to direct flights',
    site: farefinder,
    ms: 800,
    log: ['check "Direct only"', '23 flights, now 9'],
  },
  {
    text: 'Compare 6 results under ฿12,000',
    site: farefinder,
    ms: 1600,
    log: ['read 9 rows', '6 rows under 12,000', 'lowest: 11,240 at 09:40'],
  },
  {
    text: 'Open the 09:40 Northline Air flight, ฿11,240',
    site: northline,
    ms: 1100,
    log: ['click "Select" on row 1', 'moved to northline.example'],
  },
  {
    text: 'Fill in passenger details',
    site: northline,
    ms: 1200,
    log: ['fill "Name"', 'fill "Email"', 'fill "Passport number"', 'click "Continue"'],
    approval: {
      needed: (facts) => !facts.accepted,
      card: ({ details }) => ({
        question: 'Share your details with Northline Air?',
        approve: 'Share details',
        decline: "Don't share",
        site: northline.domain,
        rows: [['Details', ...details]],
      }),
    },
  },
  {
    text: 'Pay for the flight',
    site: northline,
    ms: 0,
    log: ['click "Pay now"', 'confirmation shown'],
    approval: {
      needed: (facts) => !facts.payment,
      card: ({ total }) => ({
        question: `Pay ${total} to Northline Air?`,
        approve: `Pay ${total}`,
        decline: "Don't pay",
        site: northline.domain,
        rows: [
          ['Amount', total],
          ['Pay with', 'Card ending 4417'],
          ['Already shared', 'Name, email, passport number'],
        ],
      }),
    },
  },
]

const found = 'Found: Northline Air, direct, 09:40 to 17:05, ฿11,240.'
const knownNumbers = ['14', '12,000', '12000']

export function plan(task: string): { steps: Step[]; found?: string } {
  const text = task.replaceAll('’', "'")
  const numbers = text.match(/\d[\d,]*/g) ?? []
  const known =
    /\bflight\b/i.test(text) &&
    /\bosaka\b/i.test(text) &&
    numbers.every((number) => knownNumbers.includes(number))
  if (!known) return { steps: [] }
  const books = /\b(book|buy|pay)\b/i.test(text) && !/\b(don't|dont|not|never|without|no)\b/i.test(text)
  return books ? { steps } : { steps: steps.slice(0, 4), found }
}
