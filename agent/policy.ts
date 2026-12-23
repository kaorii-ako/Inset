import type { Control, Request } from './driver.ts'

export type Kind = 'site' | 'share' | 'pay' | 'send' | 'post' | 'delete'

export type Approval = {
  kind: Kind
  site: string
  question: string
  approve: string
  decline: string
  amount?: string
  rows: [label: string, ...values: string[]][]
}

export type Detail = { key: string; label: string; value: string; private?: boolean }

export type Grant = { url: string; fields: Leaf[]; secrets: Set<string> }

const button: [Kind, RegExp][] = [
  [
    'pay',
    /\b(pay|buy|purchase|order now|place (your |the |my )?order|complete (your |the |my )?(order|purchase|booking)|book now|subscribe|donate|transfer|bid)\b|ชำระ|จ่าย|ซื้อ|โอนเงิน|บริจาค/i,
  ],
  [
    'delete',
    /\b(delete|remove|erase|discard|destroy|unsubscribe|empty (the )?(trash|bin)|clear all|close (my |your )?account|cancel (my |your |the )?(order|booking|subscription|event|account|reservation))\b|ลบ|ยกเลิกการ/i,
  ],
  ['post', /\b(post|publish|share|tweet|reply|comment)\b|โพสต์|เผยแพร่|แชร์|แสดงความคิดเห็น/i],
  [
    'send',
    /\b(send|submit|confirm|apply|register|sign up|accept|agree|reserve|invite|rsvp|vote)\b|ส่ง|ยืนยัน|จอง|สมัคร|ลงทะเบียน|ยอมรับ/i,
  ],
]

export function riskOf(control: Control): Kind | undefined {
  const name = control.name.trim()
  const plainLink = control.role === 'link' && /^https?:/.test(control.target)
  const words = name.split(/\s+/).length
  for (const [kind, pattern] of button) {
    const at = name.search(pattern)
    if (at < 0) continue
    const short = kind === 'pay' || kind === 'delete' || kind === 'send' ? words <= 6 && name.length <= 40 : at === 0 && words <= 4
    if (!plainLink || short) return kind
  }
  return control.submits && control.method === 'post' ? 'send' : undefined
}

export const siteOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const family = (host: string) => {
  const name = host.replace(/:\d+$/, '')
  return name.split('.').slice(/\.(com?|net|org|gov|edu|ac|go|in|or|mi)\.[a-z]{2}$/.test(name) ? -3 : -2).join('.')
}
export const related = (a: string, b: string) => a === b || family(a) === family(b)

const flat = (text: string) => text.toLowerCase().replace(/[\s\-().]+/g, '')

export function detailsIn(text: string, details: Detail[]): Detail[] {
  const forms = [text]
  try {
    forms.push(decodeURIComponent(text.replaceAll('+', ' ')))
  } catch {
    forms.push(text)
  }
  for (const word of text.match(/[A-Za-z0-9+/_-]{8,}={0,2}/g) ?? []) {
    forms.push(Buffer.from(word.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8'))
  }
  const hay = forms.map(flat)
  return details.filter(({ value }) => flat(value).length >= 4 && hay.some((form) => form.includes(flat(value))))
}

export function redact(text: string, details: Detail[]): string {
  return [...details]
    .filter(({ value }) => value.length >= 3)
    .sort((a, b) => b.value.length - a.value.length)
    .flatMap(({ key, value }) => [value, encodeURIComponent(value)].map((form) => ({ key, form })))
    .reduce((all, { key, form }) => {
      const literal = form.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
      return all.replace(new RegExp(literal, form.length >= 5 ? 'gi' : 'g'), `<${key}>`)
    }, text)
}

const secretQuestion =
  /pass\s?(word|code|phrase)|passwort|kennwort|mot de passe|contraseña|\bpin\b|\bcvv|\bcvc|security code|card number|one.?time|\botp\b|verification code|\b2fa\b|รหัส|หมายเลขบัตร|เลขบัตร/i
export const asksForSecret = (question: string) => secretQuestion.test(question)

export function shown(value: string, details: Detail[]): string {
  const match = details.find((detail) => detail.private && flat(detail.value) === flat(value))
  return match ? `${match.label} ending ${match.value.slice(-3)}` : value
}

export type Leaf = [name: string, value: string]

function leavesOf(value: unknown, name = ''): Leaf[] {
  if (value === null || typeof value !== 'object') return [[name, String(value)]]
  const inside = Object.entries(value)
  if (!inside.length) return [[name, JSON.stringify(value)]]
  return inside.flatMap(([key, inner]) => leavesOf(inner, name ? `${name}.${key}` : key))
}

function partsOf(body: string): Leaf[] | undefined {
  const boundary = /^--(\S+)\r\n/.exec(body)?.[1]
  if (!boundary) return undefined
  const parts = body.split(`--${boundary}`)
  if (parts.shift() !== '' || !/^--\s*$/.test(parts.pop() ?? '')) return undefined
  const found: Leaf[] = []
  for (const part of parts) {
    const match =
      /^\r\ncontent-disposition: form-data; name="([^"\r\n]*)"(?:; filename="([^"\r\n]*)")?(?:\r\ncontent-type: [^\r\n]*)?\r\n\r\n([\s\S]*)\r\n$/i.exec(part)
    if (!match) return undefined
    const [, name = '', file, value = ''] = match
    if (file !== undefined && /content-disposition/i.test(value)) return undefined
    found.push([name, file === undefined ? value : `File ${file}`])
  }
  return found
}

function bodyLeaves(body: string): Leaf[] {
  if (!body) return []
  try {
    const parsed: unknown = JSON.parse(body)
    return JSON.stringify(parsed) === body ? leavesOf(parsed) : [['Data', body]]
  } catch {
    const parts = partsOf(body)
    if (parts) return parts
    return /^[^=&\s]+=[^\s]*$/.test(body) ? [...new URLSearchParams(body)] : [['Data', body]]
  }
}

const queryOf = (url: string): Leaf[] => (URL.canParse(url) ? [...new URL(url).searchParams] : [])

export const leaves = ({ url, body }: Request): Leaf[] => [...queryOf(url), ...bodyLeaves(body)]

const bare = (url: string) => url.replace(/#.*$/, '')

export function covers(grant: Grant, { url, method, body }: Request): boolean {
  if (method !== 'POST' || bare(url) !== bare(grant.url) || /filename/i.test(body)) return false
  const key = ([name, value]: Leaf) => JSON.stringify([name, grant.secrets.has(name) ? '' : value.replace(/\r\n/g, '\n')])
  return JSON.stringify(bodyLeaves(body).map(key).sort()) === JSON.stringify(grant.fields.map(key).sort())
}

export function grantFor(control: Control): Grant | undefined {
  if (!control.submits || control.method !== 'post') return undefined
  const sent = control.fields.filter((field) => field.name)
  return {
    url: control.target,
    fields: sent.map((field) => [field.name, field.value]),
    secrets: new Set(sent.filter((field) => field.secret).map((field) => field.name)),
  }
}

const refuse: Record<Kind, string> = {
  site: "Don't open",
  share: "Don't share",
  pay: "Don't pay",
  send: "Don't send",
  post: "Don't post",
  delete: "Don't delete",
}

const agree: Record<Kind, string> = { site: 'Allow', share: 'Share', pay: 'Pay', send: 'Send', post: 'Post', delete: 'Delete' }
const asks: Record<Kind, (site: string) => string> = {
  site: (site) => `Let the agent use ${site}?`,
  share: (site) => `Share this with ${site}?`,
  pay: (site) => `Pay ${site}?`,
  send: (site) => `Send this to ${site}?`,
  post: (site) => `Post this on ${site}?`,
  delete: (site) => `Delete this on ${site}?`,
}

export function controlApproval(kind: Kind, control: Control, page: string, details: Detail[]): Approval {
  const site = siteOf(control.submits ? control.target : page)
  const amount = kind === 'pay' ? control.amount || 'Not shown by the site' : undefined
  const rows: Approval['rows'] = [['Button', control.name || 'No label']]
  const seen = control.fields.filter((field) => !field.hidden && (field.value || field.secret))
  const query = control.submits && control.method === 'post' ? queryOf(control.target).map(([name, value]) => ({ name, value })) : []
  const hidden = [...query, ...control.fields.filter((field) => field.hidden && field.value)]
  if (!seen.length && control.context && control.context !== control.name) rows.push(['For', control.context])
  for (const field of seen) {
    rows.push([
      field.label || field.name,
      field.secret ? (field.value ? `Filled in on the page, sent as "${field.name}"` : 'Empty') : field.shown || shown(field.value, details),
    ])
  }
  if (hidden.length) rows.push(['Hidden by the site', ...hidden.map((x) => `${x.name}: ${shown(x.value, details)}`)])
  const paying = kind === 'pay' && control.amount
  return {
    kind,
    site,
    question: paying ? `Pay ${control.amount} to ${site}?` : asks[kind](site),
    approve: paying ? `Pay ${control.amount}` : agree[kind],
    decline: refuse[kind],
    amount,
    rows,
  }
}

export function requestApproval(request: Request, details: Detail[], pressed = ''): Approval {
  const { pathname } = new URL(request.url)
  const site = siteOf(request.url)
  const kind: Kind = request.method === 'DELETE' ? 'delete' : 'send'
  const values = leaves(request).map(([name, value]): [string, string] => [name || 'Data', shown(value, details)])
  return {
    kind,
    site,
    question: kind === 'delete' ? `Let ${site} delete this?` : `Send this to ${site}?`,
    approve: agree[kind],
    decline: refuse[kind],
    rows: [
      ['Request', `${request.method} ${pathname}`],
      ...(values.length || !pressed ? values : [['After pressing', pressed] as [string, string]]),
    ],
  }
}

export const siteApproval = (site: string): Approval => ({
  kind: 'site',
  site,
  question: `Let the agent use ${site}?`,
  approve: `Allow ${site}`,
  decline: refuse.site,
  rows: [['Why', 'This site is not on the list for this task']],
})

export const shareApproval = (site: string, details: Detail[]): Approval => ({
  kind: 'share',
  site,
  question: `Share your details with ${site}?`,
  approve: 'Share details',
  decline: refuse.share,
  rows: [['Details', ...details.map((detail) => shown(detail.value, details))]],
})
