import { createHash } from 'node:crypto'
import { getDomain } from 'tldts-experimental'
import type { Control, Request } from './driver.ts'

export type Kind = 'site' | 'open' | 'share' | 'pay' | 'send' | 'post' | 'delete'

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
    if (!plainLink) return kind
    if (short) return kind === 'pay' || kind === 'delete' ? kind : 'open'
  }
  if (plainLink && changes(control.target)) return 'open'
  return control.submits && control.method === 'post' ? 'send' : undefined
}

const changeWord =
  /^(confirm(ed|ation)?|cancel(led|lation)?|delete|remove|erase|unsubscribe|subscribe|approve|accept|decline|reject|activate|deactivate|disable|verify|revoke|reset|vote|transfer|donate|pay|buy|purchase|log-?out|sign-?out|unlink|disconnect|close-account)$/i
const changeThai = /ยืนยัน|ยกเลิก|ลบ|อนุมัติ|ยอมรับ|ปฏิเสธ|สมัคร|ลงทะเบียน|ชำระ|จ่าย|โอน|จอง/
const tokenName = /^(access_?token|token|otp|nonce|ticket|sig|signature|magic|auth|key|code|(confirm(ation)?|verify|verification|activation|reset|invite)_?(code|key|token|id)?)$/i
const tokenValue = /^(?=.*\d)[\w.~+/=-]{12,}$/
const tokenPath = /^([0-9a-f]{32,}|eyJ[\w-]+\.[\w-]+\.[\w-]*)$/i

export function changes(address: string): boolean {
  if (!URL.canParse(address)) return false
  const { pathname, searchParams } = new URL(address)
  let path = pathname
  try {
    path = decodeURIComponent(pathname)
  } catch {
    path = pathname
  }
  const acts = (text: string) => {
    const words = text.replace(/\.\w{2,5}$/, '').replace(/([a-z])([A-Z])/g, '$1-$2').split(/[-_.]/)
    return changeWord.test(text) || (words.length <= 3 && words.some((word) => changeWord.test(word))) || (text.length <= 40 && changeThai.test(text))
  }
  return (
    path.split('/').some((part) => acts(part) || tokenPath.test(part)) ||
    [...searchParams].some(
      ([name, value]) =>
        (tokenName.test(name) && (tokenValue.test(value) || /^(otp|confirm)/i.test(name))) ||
        (/^(action|act|do|op|cmd|command|task|mode)$/i.test(name) && acts(value)) ||
        (changeWord.test(name) && /^(1|true|yes|y|on|\d+)?$/i.test(value)),
    )
  )
}

export const siteOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export const family = (host: string) => {
  const name = host.replace(/:\d+$/, '')
  return getDomain(name, { allowPrivateDomains: true }) ?? name
}
export const related = (a: string, b: string) => a === b || family(a) === family(b)

const flat = (text: string) => text.toLowerCase().replace(/[\s\-().]+/g, '')

const unescape = (text: string) =>
  text
    .replaceAll('+', ' ')
    .replace(/(?:%[0-9a-f]{2})+/gi, (run) => Buffer.from(run.replaceAll('%', ''), 'hex').toString('utf8'))
    .replace(/\\u([0-9a-f]{4})|&#x([0-9a-f]{1,6});|&#(\d{1,7});/gi, (_, a, b, c) => {
      const point = c ? Number(c) : parseInt(a ?? b, 16)
      return point <= 0x10ffff ? String.fromCodePoint(point) : ''
    })

const mostForms = 20_000

function formsOf(text: string): Set<string> {
  const forms = new Set([text])
  let last = [text]
  for (let depth = 0; depth < 3; depth++) {
    const next: string[] = []
    const add = (form: string) => {
      if (forms.has(form) || forms.size > mostForms) return
      forms.add(form)
      next.push(form)
    }
    for (const form of last) {
      add(unescape(form))
      for (const run of form.match(/(?:[0-9a-f]{2}){4,}/gi) ?? []) add(Buffer.from(run, 'hex').toString('utf8'))
      for (const run of form.match(/[A-Za-z0-9+/_-]{6,}/g) ?? []) {
        for (let skip = 0; skip < 4; skip++) {
          const bytes = Buffer.from(run.slice(skip), 'base64')
          add(bytes.toString('utf8'))
          if (bytes.includes(0)) add(bytes.toString('utf16le'))
        }
      }
    }
    last = next
  }
  return forms
}

const hashesOf = (value: string) =>
  [...new Set([value, value.trim().toLowerCase(), flat(value)])].flatMap((text) =>
    ['md5', 'sha1', 'sha256', 'sha512'].flatMap((name) => {
      const digest = createHash(name).update(text).digest()
      return [digest.toString('hex'), flat(digest.toString('base64url').slice(0, 20))]
    }),
  )

export function mayCarry(text: string, details: Detail[]): boolean {
  const forms = formsOf(text)
  return forms.size > mostForms || detailsIn(text, details, forms).length > 0
}

export function detailsIn(text: string, details: Detail[], forms = formsOf(text)): Detail[] {
  const hay = [...forms].map(flat)
  const all = hay.join('\n').replaceAll('_', '')
  return details.filter(({ value }) => {
    const whole = flat(value)
    if (whole.length < 4) return false
    const back = [...whole].reverse().join('')
    const tail = /^\d{9,}$/.test(whole) ? whole.slice(-8) : whole
    if (hay.some((form) => form.includes(whole) || form.includes(back) || form.includes(tail))) return true
    const words = value.toLowerCase().split(/\s+/).filter((word) => word.length >= 3)
    if (words.length > 1 && words.every((word) => hay.some((form) => form.includes(flat(word))))) return true
    return hashesOf(value).some((hash) => all.includes(hash.replaceAll('_', '')))
  })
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
  open: "Don't open",
  site: "Don't open",
  share: "Don't share",
  pay: "Don't pay",
  send: "Don't send",
  post: "Don't post",
  delete: "Don't delete",
}

const agree: Record<Kind, string> = { site: 'Allow', open: 'Open link', share: 'Share', pay: 'Pay', send: 'Send', post: 'Post', delete: 'Delete' }
const asks: Record<Kind, (site: string) => string> = {
  open: (site) => `Open this link on ${site}?`,
  site: (site) => `Let the agent use ${site}?`,
  share: (site) => `Share this with ${site}?`,
  pay: (site) => `Pay ${site}?`,
  send: (site) => `Send this to ${site}?`,
  post: (site) => `Post this on ${site}?`,
  delete: (site) => `Delete this on ${site}?`,
}

export function openApproval(address: string, details: Detail[], name = ''): Approval {
  const site = siteOf(address)
  const { pathname, search } = new URL(address)
  return {
    kind: 'open',
    site,
    question: asks.open(site),
    approve: agree.open,
    decline: refuse.open,
    rows: [
      ...(name ? [['Link', name] as [string, string]] : []),
      ['Address', redact(pathname + search, details)],
      ['Why', 'Opening it may change something on the site'],
    ],
  }
}

export function contactApproval(page: string, sites: string[]): Approval {
  return {
    kind: 'site',
    site: page,
    question: `Let ${page} contact ${sites.length === 1 ? sites[0] : `${sites.length} other sites`}?`,
    approve: 'Allow',
    decline: "Don't allow",
    rows: [
      ['Sites', ...sites],
      ['Why', 'Your details were typed in this task, and the page had not contacted this before'],
    ],
  }
}

export const sameThing = ({ kind, site, amount, rows }: Approval) =>
  kind === 'share' ? `${kind} ${site}` : JSON.stringify([kind, site, kind === 'pay' ? amount : rows.filter(([label]) => !/^(Hidden by the site|Earlier in this task)$/.test(label))])

export function controlApproval(kind: Kind, control: Control, page: string, details: Detail[]): Approval {
  if (kind === 'open') return openApproval(control.target, details, control.name)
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
