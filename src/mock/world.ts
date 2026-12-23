import { idle, reduce, type Event, type Facts, type Payment, type State } from '../agent/machine.ts'

export type Details = { name: string; email: string; passport: string }

export type Site = {
  details: Details
  accepted: boolean
  bag: boolean
  payments: Payment[]
}

export type World = { agent: State; site: Site }

export type Action =
  | Event
  | { type: 'edit'; field: keyof Details; value: string }
  | { type: 'submitDetails' }
  | { type: 'toggleBag' }
  | { type: 'pay' }
  | { type: 'settled' }

const profile: Details = { name: 'Niran Suksai', email: 'niran@mail.example', passport: 'AB1234482' }
const emptySite: Site = {
  details: { name: '', email: '', passport: '' },
  accepted: false,
  bag: false,
  payments: [],
}

export const total = (site: Site) => (site.bag ? '฿11,840' : '฿11,240')

const filledIn = ({ name, email, passport }: Details): Details => ({
  name: name || profile.name,
  email: email || profile.email,
  passport: passport || profile.passport,
})

function read(site: Site): Facts {
  const { name, email, passport } = filledIn(site.details)
  const filled = Object.values(site.details).filter(Boolean).length
  return {
    shared: filled === 0 ? 'none' : filled === 3 ? 'all' : 'some',
    details: [name, email, `Passport ending ${passport.slice(-3)}`],
    accepted: site.accepted,
    total: total(site),
    payment: site.payments[0],
  }
}

export const newWorld: World = { agent: { ...idle, facts: read(emptySite) }, site: emptySite }

function submitPayment(site: Site, by: Payment['by']): Site {
  const payment: Payment = { by, amount: total(site), settled: false, confirmation: 'NL4821' }
  return { ...site, payments: [...site.payments, payment] }
}

function observed(agent: State, site: Site): World {
  return { agent: reduce(agent, { type: 'observe', facts: read(site) }), site }
}

export function worldReduce({ agent, site }: World, action: Action): World {
  switch (action.type) {
    case 'edit':
      if (site.accepted && site.payments.length) return { agent, site }
      return userActed(agent, { ...site, details: { ...site.details, [action.field]: action.value } })
    case 'submitDetails':
      return Object.values(site.details).every(Boolean)
        ? userActed(agent, { ...site, accepted: true })
        : { agent, site }
    case 'toggleBag':
      return site.payments.length ? { agent, site } : userActed(agent, { ...site, bag: !site.bag })
    case 'pay':
      return site.accepted && !site.payments.length
        ? userActed(agent, submitPayment(site, 'you'))
        : { agent, site }
    case 'settled':
      return observed(agent, {
        ...site,
        payments: site.payments.map((payment) => ({ ...payment, settled: true })),
      })
    case 'start': {
      const next = reduce(agent, action)
      return next === agent ? { agent, site } : observed(next, emptySite)
    }
    case 'approve':
      return approve(agent, site)
    case 'advance': {
      const next = reduce(agent, action)
      const filled = agent.decision === 'approved' && next.current > agent.current && !site.accepted
      return filled ? resume(agent, { ...site, accepted: true }) : { agent: next, site }
    }
    default:
      return { agent: reduce(agent, action), site }
  }
}

function userActed(agent: State, site: Site): World {
  const world = observed(agent, site)
  return { ...world, agent: reduce(world.agent, { type: 'pageUsed' }) }
}

function resume(agent: State, site: Site): World {
  const world = observed(agent, site)
  return { ...world, agent: reduce(world.agent, { type: 'advance' }) }
}

function approve(agent: State, site: Site): World {
  if (agent.status !== 'waiting' || !agent.card) return { agent, site }
  const facts = read(site)
  const approval = agent.steps[agent.current]?.approval
  const current = approval?.needed(facts) ? approval.card(facts) : undefined
  if (JSON.stringify(current) !== JSON.stringify({ ...agent.card, changedFrom: undefined })) {
    return { agent: reduce(agent, { type: 'pageUsed' }), site }
  }
  const approved = reduce(agent, { type: 'approve' })
  if (site.accepted) return observed(approved, submitPayment(site, 'agent'))
  return observed(approved, { ...site, details: filledIn(site.details) })
}
