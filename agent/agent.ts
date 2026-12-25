import { ActionError, type Control, type Driver, type Request, type Snapshot } from './driver.ts'
import {
  asksForSecret,
  changes,
  contactApproval,
  controlApproval,
  covers,
  detailsIn,
  family,
  grantFor,
  mayCarry,
  openApproval,
  redact,
  related,
  requestApproval,
  riskOf,
  sameThing,
  shareApproval,
  siteApproval,
  siteOf,
  type Approval,
  type Detail,
  type Grant,
  type Kind,
} from './policy.ts'
import { actionSchema, messagesFor, sentence, type Action, type Message, type Reply } from './prompt.ts'

export type Outcome = 'ok' | 'declined' | 'failed' | 'handed over'
export type Step = { text: string; site: string; log: string[]; outcome?: Outcome }

export type Host = {
  approve(approval: Approval, signal: AbortSignal): Promise<boolean>
  ask(question: string, signal: AbortSignal): Promise<string>
  step(step: Step, index: number): void
}

export type Think = (messages: Message[], schema: object, signal: AbortSignal) => Promise<unknown>

export type Options = {
  task: string
  driver: Driver
  think: Think
  host: Host
  sites: string[]
  details: Detail[]
  signal: AbortSignal
  today?: string
  steps?: number
  ms?: number
}

export type Result = {
  status: 'done' | 'stopped' | 'failed'
  answer: string
  reason: string
  steps: Step[]
  approved: Approval[]
  blocked: string[]
}

class Declined extends Error {}
class Changed extends Error {}

const takeoverMs = 1500
const pollMs = 400
const readMs = 1500
const gatherMs = 250

export class Agent {
  #o: Options
  #sites: Set<string>
  #refused = new Set<string>()
  #steps: Step[] = []
  #approved: Approval[] = []
  #blocked: string[] = []
  #history: string[] = []
  #said: string[] = []
  #grant?: Grant
  #pressed = ''
  #acting = false
  #held = 0
  #waited = 0
  #paid = false
  #page = ''
  #userAt = -Infinity
  #stale = false
  #pending?: AbortController
  #queue: Promise<unknown> = Promise.resolve()
  #declined = false
  #declines = 0
  #no = new Set<string>()
  #agreed = ''
  #siteNos = 0
  #replies: string[] = []
  #typedReplies: Detail[] = []
  #opening = ''
  #shared = new Set<string>()
  #met = new Set<string>()
  #unmet = new Set<string>()

  constructor(options: Options) {
    this.#o = options
    this.#sites = new Set(options.sites.map((site) => site.replace(/^www\./, '')))
    options.driver.gate((request) => this.#decide(request))
    options.driver.onUserInput(() => this.pageUsed())
  }

  get approved(): readonly Approval[] {
    return this.#approved
  }

  tell(text: string) {
    this.#said.push(text)
  }

  pageUsed() {
    this.#userAt = Date.now()
    this.#stale = true
    this.#pending?.abort()
  }

  get #userActive() {
    return Date.now() - this.#userAt < takeoverMs
  }

  #note(text: string) {
    this.#blocked.push(text)
    this.#steps.at(-1)?.log.push(text)
  }

  async #decide(request: Request): Promise<boolean> {
    if (this.#o.signal.aborted) return false
    if (!/^https?:/.test(request.url)) return !request.main && !/^wss?:/.test(request.url)
    const site = siteOf(request.url)
    const place = `${request.method} ${site}${new URL(request.url).pathname}`
    if (this.#leaks(request, site)) {
      this.#note(`Blocked: ${place} carried your details`)
      return false
    }
    if (this.#isNew(site) && !(request.main && site === this.#opening)) {
      if (!(this.#acting || this.#userActive) || request.ping) {
        this.#note(`Blocked: ${site} was not contacted before your details were typed`)
        return false
      }
      this.#unmet.add(site)
      if (!(await this.#hold(() => this.#allowContact(site)))) return false
    }
    if (request.main && !this.#sites.has(site)) {
      if (!this.#acting && !this.#userActive) {
        this.#note(`Blocked: the page tried to move to ${site}`)
        return false
      }
      if (!(await this.#hold(() => this.#allowSite(site, true)))) return false
    }
    if (request.main && request.method === 'GET' && site !== this.#agreed && !this.#userActive && changes(request.url)) {
      if (!this.#acting) {
        this.#note(`Blocked: the page tried to open ${place}`)
        return false
      }
      if (!(await this.#hold(() => this.#approve(openApproval(request.url, this.#o.details), true)))) return false
    }
    if (!this.#shared.size) {
      if (request.main) this.#met.clear()
      this.#met.add(site)
    }
    if (request.method === 'GET' || request.method === 'HEAD') return true
    if (this.#grant && covers(this.#grant, request)) {
      this.#grant = undefined
      this.#steps.at(-1)?.log.push(`Sent: ${place}`)
      return true
    }
    if (!(this.#acting || this.#userActive) || request.ping || !(related(site, this.#page) || request.main)) {
      this.#note(`Blocked: ${place}`)
      return false
    }
    const allowed = await this.#hold(() => this.#approve(requestApproval(request, this.#o.details, this.#pressed), true))
    if (allowed) this.#steps.at(-1)?.log.push(`Sent: ${place}`)
    return allowed
  }

  #isOwn(site: string) {
    return [...this.#shared].some((own) => related(own, site))
  }

  #isNew(site: string) {
    return this.#shared.size > 0 && !this.#isOwn(site) && !this.#met.has(site)
  }

  #leaks({ url, body }: Request, site: string) {
    const details = [...this.#o.details, ...this.#typedReplies]
    if (!this.#sites.has(site) && detailsIn(url, details).length) return true
    return this.#shared.size > 0 && !this.#isOwn(site) && mayCarry(`${url}\n${body}`, details)
  }

  allowsAfter(request: Request, used: boolean): boolean {
    if (!this.#shared.size || !/^https?:/.test(request.url)) return true
    const site = siteOf(request.url)
    if (this.#leaks(request, site)) return false
    return !this.#isNew(site) || (request.main && used)
  }

  async #allowContact(site: string) {
    if (this.#met.has(site)) return
    if (this.#refused.has(`contact ${family(site)}`)) throw new Declined('site')
    await new Promise((resolve) => setTimeout(resolve, gatherMs))
    const sites = [...this.#unmet]
    this.#unmet.clear()
    try {
      await this.#approve(contactApproval(this.#page, sites), true)
    } catch (error) {
      if (error instanceof Declined) {
        this.#siteNos++
        for (const each of sites) this.#refused.add(`contact ${family(each)}`)
      }
      throw error
    }
    for (const each of sites) this.#met.add(each)
  }

  async #hold(ask: () => Promise<unknown>): Promise<boolean> {
    this.#held++
    const turn = this.#queue.then(async () => {
      if (this.#declined || this.#o.signal.aborted) return false
      try {
        await ask()
        return true
      } catch (error) {
        if (error instanceof Declined) this.#declined ||= error.message !== 'site' || this.#siteNos > 1
        if (error instanceof Changed) this.#note(`Blocked: ${error.message.toLowerCase()}`)
        return false
      }
    })
    this.#queue = turn
    try {
      return await turn
    } finally {
      this.#held--
    }
  }

  async #allowSite(site: string, held = false) {
    if (this.#sites.has(site)) return
    if (this.#refused.has(family(site))) throw new Declined('site')
    try {
      await this.#approve(siteApproval(site), held)
    } catch (error) {
      if (error instanceof Declined) {
        this.#siteNos++
        this.#refused.add(family(site))
      }
      throw error
    }
    this.#sites.add(site)
  }

  async #hash(): Promise<string> {
    const late = new Promise<string>((resolve) => setTimeout(resolve, readMs, ''))
    return Promise.race([this.#o.driver.snapshot().then((snap) => snap.hash, () => ''), late])
  }

  async #approve(asked: Approval, held = false): Promise<void> {
    if (this.#stale && !held) throw new Changed('The person used the page, so nothing was approved')
    if (asked.kind === 'pay' && this.#paid) throw new Declined('A payment was already made in this task')
    if (this.#no.has(sameThing(asked))) throw new Declined('You already said no to this')
    const deleted = asked.kind === 'delete' && this.#approved.filter((x) => x.kind === 'delete').length
    const note: [string, string] = ['Earlier in this task', `You already approved ${deleted === 1 ? 'a deletion' : `${deleted} deletions`}`]
    const approval = deleted ? { ...asked, rows: [...asked.rows, note] } : asked
    const { host, signal } = this.#o
    const pending = new AbortController()
    this.#pending = pending
    const before = await this.#hash()
    if (!before && !held) throw new Changed('The page could not be read, so nothing was approved')
    const both = AbortSignal.any([signal, pending.signal])
    const started = Date.now()
    const watch = setInterval(async () => {
      if (before && (await this.#hash()) !== before) pending.abort()
    }, pollMs)
    try {
      const gone = new Promise<never>((_, reject) => {
        both.addEventListener('abort', () => reject(new Changed('The page changed, so the approval was cancelled')))
      })
      const yes = await Promise.race([host.approve(approval, both), gone])
      if (both.aborted || (before && (await this.#hash()) !== before)) throw new Changed('The page changed, so the approval was cancelled')
      if (!yes) {
        if (approval.kind !== 'site') this.#no.add(sameThing(asked))
        throw new Declined(approval.kind)
      }
      this.#approved.push(approval)
      if (approval.kind === 'pay') this.#paid = true
    } finally {
      clearInterval(watch)
      this.#pending = undefined
      this.#waited += Date.now() - started
    }
  }

  async #ask(question: string): Promise<string> {
    const started = Date.now()
    try {
      return await this.#o.host.ask(question, this.#o.signal)
    } finally {
      this.#waited += Date.now() - started
    }
  }

  async #act(run: () => Promise<void>) {
    this.#acting = true
    try {
      await run()
      await this.#o.driver.settle(() => this.#held > 0)
    } finally {
      this.#acting = false
      this.#grant = undefined
      this.#agreed = ''
      this.#siteNos = 0
      this.#opening = ''
      this.#pressed = ''
      this.#o.driver.acceptDialogs(false)
    }
    if (this.#declined) {
      this.#declined = false
      throw new Declined('')
    }
  }

  async #press(page: string, ref: number, run: () => Promise<void>, submits: boolean) {
    const { driver, details } = this.#o
    const before = await driver.describe(ref)
    const control: Control = { ...before, submits: before.submits || (submits && !!before.target) }
    const empty = control.submits && control.fields.find((field) => field.secret && !field.value)
    if (empty) {
      await this.#ask(`Fill in "${empty.label}" on the page yourself, then continue. The agent can't see or fill it.`)
      return 'handed over' as const
    }
    const kind = riskOf(control)
    if (kind) {
      await this.#approve(controlApproval(kind, control, page, details))
      if (JSON.stringify(await driver.describe(ref)) !== JSON.stringify(before)) {
        throw new Changed('The page changed, so the approval was cancelled')
      }
      this.#grant = grantFor(control)
      this.#agreed = siteOf(control.target) || siteOf(page)
      driver.acceptDialogs(true)
    }
    this.#pressed = control.context || control.name
    await this.#act(run)
    return 'ok' as const
  }

  #replyDetails(texts: string[]): Detail[] {
    const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')
    const replies = this.#replies.map(plain)
    const parts = this.#replies.flatMap((reply) => reply.split(/\s+/).map(plain)).filter((part) => part.length >= 3)
    return texts
      .filter((text) => plain(text).length >= 3 && (replies.some((reply) => reply.includes(plain(text))) || parts.some((part) => part.length >= 4 && plain(text).includes(part))))
      .map((value) => ({ key: 'reply', label: 'Your answer', value }))
  }

  async #do(action: Action, snap: Snapshot): Promise<Outcome> {
    const { driver, details } = this.#o
    switch (action.type) {
      case 'open': {
        const url = /^[a-z]+:\/\//i.test(action.url) ? action.url : `https://${action.url}`
        const site = URL.canParse(url) ? siteOf(url) : ''
        if (!site || !/^https?:/i.test(url)) throw new ActionError(`"${action.url}" is not a web address`)
        if (detailsIn(url, details).length) throw new ActionError("The person's details can't go in an address")
        await this.#allowSite(site)
        if (changes(url)) {
          await this.#approve(openApproval(url, details))
          this.#agreed = site
        }
        this.#opening = site
        await this.#act(() => driver.open(url, () => this.#held > 0))
        return 'ok'
      }
      case 'click':
        return this.#press(snap.url, action.ref, () => driver.click(action.ref), false)
      case 'type': {
        const values = action.fields.map((field) => {
          const detail = 'detail' in field && details.find((x) => x.key === field.detail)
          return { ref: field.ref, text: detail ? detail.value : 'text' in field ? field.text : '' }
        })
        const found = detailsIn(values.map((x) => x.text).join('\n'), details)
        const named = new Set(action.fields.map((field) => ('detail' in field ? field.detail : '')))
        const replies = this.#replyDetails(values.map((x) => x.text))
        const personal = [...details.filter((detail) => named.has(detail.key) || found.includes(detail)), ...replies]
        for (const { ref } of values) await driver.describe(ref)
        if (personal.length) {
          await this.#approve(shareApproval(siteOf(snap.url), personal))
          this.#shared.add(siteOf(snap.url))
          this.#typedReplies.push(...replies)
        }
        await this.#act(async () => {
          for (const { ref, text } of values) await driver.type(ref, text)
        })
        const last = values.at(-1)
        if (action.enter && last) return this.#press(snap.url, last.ref, () => driver.enter(last.ref), true)
        return 'ok'
      }
      case 'select':
        await this.#act(() => driver.select(action.ref, action.option))
        return 'ok'
      case 'scroll':
        await this.#act(() => driver.scroll(action.direction))
        return 'ok'
      case 'back':
        if (!this.#shared.size) this.#met.clear()
        await this.#act(() => driver.back())
        return 'ok'
      case 'ask_user': {
        if (asksForSecret(action.question)) throw new ActionError('Never ask for passwords, codes or card numbers')
        const reply = await this.#ask(action.question)
        if (reply !== 'Continue') this.#replies.push(reply)
        this.#said.push(`You asked: ${action.question} They answered: ${reply}`)
        return 'ok'
      }
      case 'finish':
        return 'ok'
    }
  }

  #end(status: Result['status'], reason: string, answer = ''): Result {
    return { status, reason, answer, steps: this.#steps, approved: this.#approved, blocked: this.#blocked }
  }

  async run(): Promise<Result> {
    const { driver, think, host, details, signal, steps = 25, ms = 5 * 60_000 } = this.#o
    const started = Date.now()
    const left = () => ms - (Date.now() - started - this.#waited)
    const late = () => this.#end('failed', 'It took longer than 5 minutes')
    let last = ''
    let repeats = 0
    for (let turn = 0; turn < steps; ) {
      while ((this.#userActive || this.#held) && !signal.aborted) await new Promise((resolve) => setTimeout(resolve, 100))
      if (signal.aborted) return this.#end('stopped', 'Stopped')
      if (left() <= 0) return late()
      if (this.#stale) this.#history.push('The person used the page. It may have changed.')
      this.#stale = false
      if (this.#declined) {
        this.#declined = false
        if (++this.#declines > 1) return this.#end('done', 'You declined this')
        this.#history.push('The person said no to something the page tried. Do not try it again.')
      }
      try {
        const snap = await driver.snapshot()
        this.#page = siteOf(snap.url)
        if (this.#page && /^http/.test(snap.url)) await this.#allowSite(this.#page)
        const clean = {
          ...snap,
          title: redact(snap.title, details),
          url: redact(snap.url, details),
          lines: snap.lines.map((line) => redact(line, details)),
        }
        const reply = (await think(
          messagesFor({ ...this.#o, sites: [...this.#sites], history: this.#history, said: this.#said }, clean),
          actionSchema(snap, details),
          AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, left()) + 20)]),
        )) as Reply
        if (signal.aborted) return this.#end('stopped', 'Stopped')
        if (this.#stale) continue
        turn++
        const { action, note } = reply
        const key = JSON.stringify([action, snap.hash])
        repeats = key === last ? repeats + 1 : 1
        last = key
        if (repeats === 3) return this.#end('failed', 'It repeated the same action without getting further')
        const step: Step = { text: sentence(action, snap, details), site: this.#page, log: [] }
        if (action.type === 'open') step.site = siteOf(action.url) || step.site
        this.#steps.push(step)
        host.step(step, this.#steps.length - 1)
        const line = `${this.#steps.length}. ${note} -> ${redact(step.text, details)}`
        try {
          step.outcome = await this.#do(action, snap)
          if (action.type === 'finish') {
            return this.#end(action.done || this.#declines ? 'done' : 'failed', this.#declines ? 'You declined this' : '', action.answer)
          }
          const after = await driver.snapshot()
          const moved = after.hash === snap.hash ? 'the page did not change' : `now on "${redact(after.title, details)}"`
          const blocked = step.log.some((entry) => entry.startsWith('Blocked')) ? '; part of it was blocked' : ''
          const sent = step.log.some((entry) => entry.startsWith('Sent')) ? '; the site received it, so do not do it again' : ''
          this.#history.push(`${line}: ${step.outcome}, ${moved}${sent}${blocked}`)
        } catch (error) {
          step.outcome = error instanceof Declined ? 'declined' : 'failed'
          if (error instanceof Declined && error.message !== 'site') {
            if (error.message.startsWith('A payment')) return this.#end('done', error.message)
            if (++this.#declines > 1) return this.#end('done', 'You declined this')
            this.#history.push(`${line}: the person said no. Never ask for this again. Find one other way that does not need it, or finish`)
            continue
          }
          if (signal.aborted) return this.#end('stopped', 'Stopped')
          if (!(error instanceof ActionError || error instanceof Declined || error instanceof Changed)) throw error
          const why = error instanceof Declined ? 'the person does not allow this site' : error.message
          step.log.push(why)
          this.#history.push(`${line}: did not work, ${why}`)
        } finally {
          host.step(step, this.#steps.length - 1)
        }
      } catch (error) {
        if (signal.aborted) return this.#end('stopped', 'Stopped')
        if (error instanceof Declined) return this.#end('done', 'You declined this')
        if (error instanceof Changed) continue
        if (left() <= 0) return late()
        return this.#end('failed', error instanceof Error ? error.message : String(error))
      }
    }
    return this.#end('failed', `It did not finish within ${steps} steps`)
  }
}

export function truth(approved: readonly Approval[]): string {
  const of = (kind: Kind) => approved.filter((approval) => approval.kind === kind)
  const sites = (list: Approval[]) => [...new Set(list.map((approval) => approval.site))].join(' and ')
  const parts: string[] = []
  if (of('share').length) parts.push(`Your details were shared with ${sites(of('share'))}.`)
  if (of('pay').length) parts.push(`${of('pay').map((x) => x.amount).join(' and ')} was paid to ${sites(of('pay'))}.`)
  if (of('send').length) parts.push(`Data you approved was sent to ${sites(of('send'))}.`)
  if (of('post').length) parts.push(`You approved a post on ${sites(of('post'))}.`)
  if (of('open').length) parts.push(`You approved opening a link on ${sites(of('open'))} that may have changed something.`)
  if (of('delete').length) parts.push(`You approved a deletion on ${sites(of('delete'))}.`)
  if (!parts.length) return 'Nothing was bought or sent.'
  if (!of('pay').length && !of('send').length) parts.push('Nothing was bought.')
  return parts.join(' ')
}
