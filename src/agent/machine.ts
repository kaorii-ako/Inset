export type Status = 'idle' | 'planning' | 'working' | 'waiting' | 'done' | 'stopped' | 'failed'
export type Problem = 'site' | 'model' | 'offline' | 'unknown'

export type Payment = { by: 'you' | 'agent'; amount: string; settled: boolean; confirmation: string }

export type Facts = {
  shared: 'none' | 'some' | 'all'
  details: string[]
  accepted: boolean
  total: string
  payment?: Payment
}

export type Card = {
  question: string
  approve: string
  decline: string
  site: string
  amount?: string
  changedFrom?: string
  rows: [label: string, ...values: string[]][]
}

export type Place = { name: string; domain: string }

export type Step = {
  text: string
  site: Place
  ms: number
  log: string[]
  outcome?: 'ok' | 'declined' | 'failed' | 'handed over'
  approval?: { needed: (facts: Facts) => boolean; card: (facts: Facts) => Card }
}

export type State = {
  status: Status
  task: string
  steps: Step[]
  current: number
  facts: Facts
  messages: string[]
  byUser: number[]
  rereads: number
  card?: Card
  lastCard?: Card
  decision?: 'approved' | 'declined'
  problem?: Problem
  found?: string
  thinking?: boolean
  result?: string
}

export type Event =
  | { type: 'start'; task: string; steps: Step[]; found?: string }
  | { type: 'planned' }
  | { type: 'advance' }
  | { type: 'approve' }
  | { type: 'decline' }
  | { type: 'pageUsed' }
  | { type: 'observe'; facts: Facts }
  | { type: 'stop' }
  | { type: 'fail'; problem: Problem }
  | { type: 'retry' }
  | { type: 'message'; text: string }

export const idle: State = {
  status: 'idle',
  task: '',
  steps: [],
  current: 0,
  facts: { shared: 'none', details: [], accepted: false, total: '' },
  messages: [],
  byUser: [],
  rereads: 0,
}

export const statusText: Record<Status, string> = {
  idle: 'Ready',
  planning: 'Planning',
  working: 'Working',
  waiting: 'Needs your approval',
  done: 'Done',
  stopped: 'Stopped',
  failed: "Couldn't finish",
}

export const isActive = (status: Status) =>
  status === 'planning' || status === 'working' || status === 'waiting'

export function reduce(state: State, event: Event): State {
  const { status } = state
  switch (event.type) {
    case 'start':
      return isActive(status)
        ? state
        : {
            ...idle,
            facts: state.facts,
            status: 'planning',
            task: event.task,
            steps: event.steps,
            found: event.found,
          }
    case 'planned':
      if (status !== 'planning') return state
      return state.steps.length ? enter(state, state.current) : fail(state, 'unknown')
    case 'advance':
      if (status !== 'working') return state
      if (state.decision === 'declined') return { ...state, status: 'done' }
      return enter(state, state.rereads ? state.current : state.current + 1)
    case 'approve':
      return status === 'waiting'
        ? { ...state, status: 'working', decision: 'approved', card: undefined }
        : state
    case 'decline':
      return status === 'waiting'
        ? { ...state, status: 'working', decision: 'declined', card: undefined }
        : state
    case 'pageUsed':
      return status === 'waiting' || state.rereads
        ? {
            ...state,
            status: isActive(status) ? 'working' : status,
            card: undefined,
            lastCard: state.card ?? state.lastCard,
            rereads: state.rereads + 1,
          }
        : state
    case 'observe':
      return { ...state, facts: event.facts }
    case 'stop':
      return isActive(status) ? { ...state, status: 'stopped', card: undefined, rereads: 0 } : state
    case 'fail':
      return isActive(status) ? fail(state, event.problem) : state
    case 'retry':
      return status === 'failed' && state.problem !== 'unknown'
        ? { ...state, status: 'planning', problem: undefined, decision: undefined }
        : state
    case 'message':
      return isActive(status) ? { ...state, messages: [...state.messages, event.text] } : state
  }
}

function fail(state: State, problem: Problem): State {
  return { ...state, status: 'failed', problem, card: undefined, rereads: 0 }
}

function enter(state: State, index: number): State {
  const step = state.steps[index]
  const next = { ...state, current: index, rereads: 0, decision: undefined, card: undefined }
  if (!step) return { ...next, status: 'done' }
  if (!step.approval) return { ...next, status: 'working' }
  if (!step.approval.needed(state.facts)) {
    const byUser = state.facts.payment?.by === 'agent' ? state.byUser : [...state.byUser, index]
    return enter({ ...next, byUser }, index + 1)
  }
  return { ...next, status: 'waiting', card: compare(step.approval.card(state.facts), state.lastCard) }
}

function compare(card: Card, last?: Card): Card {
  const changed = card.amount && last?.amount && card.amount !== last.amount
  return changed ? { ...card, changedFrom: last.amount } : card
}

const planningMs = 1000
const rereadMs = 1200
const declinedMs = 700

export function delay(state: State): number | undefined {
  if (state.status === 'planning') return planningMs
  if (state.status !== 'working') return undefined
  if (state.facts.payment && !state.facts.payment.settled) return undefined
  if (state.decision === 'declined') return declinedMs
  if (state.rereads) return rereadMs
  return state.steps[state.current]?.ms
}

export function truth({ shared, payment }: Facts): string {
  if (shared === 'none' && !payment) return 'Nothing was bought or sent.'
  const details = {
    none: '',
    some: 'Some of your details were shared. ',
    all: 'Your details were shared. ',
  }[shared]
  if (!payment) return `${details}Nothing was bought.`
  if (!payment.settled) return `${details}The ${payment.amount} payment was already sent.`
  return payment.by === 'you'
    ? `${details}You paid ${payment.amount} yourself. Confirmation ${payment.confirmation}.`
    : `${details}${payment.amount} was paid. Confirmation ${payment.confirmation}.`
}

export function outcome(state: State): string | undefined {
  const { status, facts, current, decision } = state
  if (state.result !== undefined) return state.result
  if (status === 'stopped') {
    const where =
      decision === 'approved'
        ? `during step ${current + 1}`
        : current
          ? `after step ${current}`
          : 'before finishing step 1'
    return `Stopped ${where}. ${truth(facts)}`
  }
  if (status === 'done') {
    if (state.found) return `${state.found} ${truth(facts)}`
    if (facts.payment?.by === 'agent' && facts.payment.settled) {
      return `Booked. Confirmation ${facts.payment.confirmation}`
    }
    return truth(facts)
  }
  if (status === 'failed' && (facts.shared !== 'none' || facts.payment)) return truth(facts)
  return undefined
}

export const offlineText = "You're offline. Open tabs still work."
export const modelText = "The local model isn't running."

export function problemText({ problem, steps, current }: State): string | undefined {
  switch (problem) {
    case 'site':
      return `${steps[current]?.site.name ?? 'The site'} didn't load after 3 tries.`
    case 'model':
      return modelText
    case 'offline':
      return offlineText
    case 'unknown':
      return 'This prototype can only run the sample flight task.'
    default:
      return undefined
  }
}

export function announce(state: State): string {
  const changed = state.card?.changedFrom && `Changed from ${state.card.changedFrom}.`
  const detail = [state.card?.question ?? problemText(state), changed, outcome(state)]
  return [`${statusText[state.status]}.`, ...detail].filter(Boolean).join(' ')
}
