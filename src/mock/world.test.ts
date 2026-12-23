import assert from 'node:assert/strict'
import { delay, isActive, outcome, type State } from '../agent/machine.ts'
import { plan, sampleTask } from './task.ts'
import { newWorld, worldReduce, type Action, type World } from './world.ts'

type Name = Exclude<Action['type'], 'start' | 'observe' | 'message' | 'edit' | 'fail'> | 'fail' | 'edit'
const make = (name: Name): Action =>
  name === 'fail'
    ? { type: 'fail', problem: 'model' }
    : name === 'edit'
      ? { type: 'edit', field: 'name', value: 'A' }
      : { type: name }
const run = (world: World, ...names: Name[]) => names.reduce((w, name) => worldReduce(w, make(name)), world)
const begin = (task: string) => worldReduce(newWorld, { type: 'start', task, ...plan(task) })
const says = (world: World) => outcome(world.agent)

const planning = begin(sampleTask)
const step4 = run(planning, 'planned', 'advance', 'advance', 'advance')
const share = run(step4, 'advance', 'advance')
const pay = run(share, 'approve', 'advance')

assert.equal(share.agent.card?.question, 'Share your details with Northline Air?')
assert.equal(share.agent.facts.shared, 'none')
assert.deepEqual(share.agent.card?.rows, [
  ['Details', 'Niran Suksai', 'niran@mail.example', 'Passport ending 482'],
])
assert.equal(run(share, 'edit', 'advance').agent.card?.rows[0]?.[1], 'A')
assert.equal(pay.agent.card?.changedFrom, undefined)
const dearer = run(pay, 'toggleBag', 'advance')
assert.equal(dearer.agent.card?.amount, '฿11,840')
assert.equal(dearer.agent.card?.changedFrom, '฿11,240')
assert.equal(run(dearer, 'approve').site.payments[0]?.amount, '฿11,840')
assert.equal(run(dearer, 'toggleBag', 'advance').agent.card?.changedFrom, '฿11,840')
assert.equal(run(pay, 'toggleBag', 'toggleBag', 'advance').agent.card?.changedFrom, undefined)
assert.equal(pay.agent.card?.approve, 'Pay ฿11,240')
assert.equal(says(run(pay, 'approve', 'settled', 'advance')), 'Booked. Confirmation NL4821')

assert.equal(says(run(share, 'decline', 'advance')), 'Nothing was bought or sent.')
assert.equal(says(run(pay, 'decline', 'advance')), 'Your details were shared. Nothing was bought.')

assert.equal(says(run(planning, 'stop')), 'Stopped before finishing step 1. Nothing was bought or sent.')
assert.equal(says(run(step4, 'advance', 'stop')), 'Stopped after step 4. Nothing was bought or sent.')
assert.equal(says(run(share, 'stop')), 'Stopped after step 5. Nothing was bought or sent.')
assert.equal(says(run(share, 'approve', 'stop')), 'Stopped during step 6. Your details were shared. Nothing was bought.')
assert.equal(says(run(pay, 'stop')), 'Stopped after step 6. Your details were shared. Nothing was bought.')
assert.match(says(run(pay, 'approve', 'stop'))!, /payment was already sent/)
assert.match(says(run(pay, 'approve', 'stop', 'settled'))!, /฿11,240 was paid/)

const userPaid = run(pay, 'pay')
assert.equal(userPaid.agent.card, undefined)
assert.equal(delay(userPaid.agent), undefined)
const finished = run(userPaid, 'settled', 'advance')
assert.equal(finished.agent.status, 'done')
assert.match(says(finished)!, /You paid ฿11,240 yourself/)

const withBag = run(pay, 'toggleBag')
assert.equal(withBag.agent.status, 'working')
assert.equal(run(withBag, 'advance').agent.card?.approve, 'Pay ฿11,840')
assert.equal(run(share, 'edit', 'advance').agent.card?.approve, 'Share details')
assert.match(says(run(share, 'edit', 'stop'))!, /Some of your details/)

const findOnly = 'Find a direct flight from Bangkok to Osaka on 14 March under ฿12,000'
for (const task of [findOnly, `${findOnly}. Don’t book it`, 'Find a flight to Osaka, do not buy anything']) {
  const done = run(begin(task), 'planned', 'advance', 'advance', 'advance', 'advance')
  assert.equal(done.agent.status, 'done', task)
  assert.match(says(done)!, /^Found: .* Nothing was bought or sent\.$/)
}
for (const task of ['Order a pizza', 'Book a flight to Paris', 'Book a flight to Osaka under ฿5,000']) {
  assert.equal(run(begin(task), 'planned').agent.problem, 'unknown', task)
}

const names: Name[] = [
  'planned', 'advance', 'approve', 'decline', 'pageUsed', 'edit', 'submitDetails',
  'toggleBag', 'pay', 'settled', 'stop', 'fail', 'retry',
]
const key = (world: World) =>
  JSON.stringify([{ ...world.agent, rereads: Math.min(world.agent.rereads, 1), steps: 0 }, world.site])
type Node = { world: World; granted: string[] }
const seen = new Set<string>()
const queue: Node[] = [{ world: planning, granted: [] }]
let paidByAgent = 0
let paidByYou = 0
const active = (agent: State) => isActive(agent.status)
while (queue.length) {
  const { world, granted } = queue.pop()!
  for (const name of names) {
    const next = run(world, name)
    const allowed = name === 'approve' && world.agent.card
        ? [...new Set([...granted, world.agent.card.approve])].sort()
        : granted
    const id = key(next) + allowed.join()
    if (seen.has(id)) continue
    seen.add(id)
    assert.ok(seen.size < 20000, 'state space keeps growing')
    const { payments, details } = next.site
    assert.ok(payments.length <= 1, `${payments.length} payments`)
    if (payments[0]?.by === 'agent') {
      paidByAgent++
      assert.ok(allowed.includes(`Pay ${payments[0].amount}`), 'agent paid an amount nobody approved')
    }
    if (payments[0]?.by === 'you') paidByYou++
    if (details.email) assert.ok(allowed.includes('Share details'), 'agent shared without approval')
    if (next.agent.status === 'waiting') assert.ok(next.agent.card, 'waiting without a card')
    if (!active(next.agent) && payments.length) assert.doesNotMatch(says(next) ?? 'paid', /Nothing was bought/)
    if (!active(next.agent) && details.name) assert.match(says(next)!, /shared|Booked/)
    queue.push({ world: next, granted: allowed })
  }
}
assert.ok(paidByAgent && paidByYou)
console.log(`world ok, ${seen.size} reachable states checked`)
