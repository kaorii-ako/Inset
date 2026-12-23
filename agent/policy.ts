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

export type Grant = { host: string; values: Set<string>; secrets: Set<string> }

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
    if (!plainLink || (at === 0 && words <= 4)) return kind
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

const family = (host: string) => host.replace(/:\d+$/, '').split('.').slice(-2).join('.')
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
    .reduce((all, { key, value }) => all.replaceAll(value, `<${key}>`), text)
}

export function shown(value: string, details: Detail[]): string {
  const match = details.find((detail) => detail.private && flat(detail.value) === flat(value))
  return match ? `${match.label} ending ${match.value.slice(-3)}` : value
}

export type Leaf = [name: string, value: string]

function leavesOf(value: unknown, name = ''): Leaf[] {
  if (value === null || value === undefined) return []
  if (typeof value !== 'object') return [[name, String(value)]]
  return Object.entries(value).flatMap(([key, inner]) => leavesOf(inner, name ? `${name}.${key}` : key))
}

export function leaves({ url, body }: Request): Leaf[] {
  const query = [...new URL(url).searchParams] as Leaf[]
  if (!body) return query
  try {
    return [...query, ...leavesOf(JSON.parse(body))]
  } catch {
    const boundary = /^--(\S+)\r?\n/.exec(body)?.[1]
    if (boundary) {
      const parts = body.split(`--${boundary}`).flatMap((part): Leaf[] => {
        const [head = '', ...rest] = part.split(/\r?\n\r?\n/)
        const name = /name="([^"]*)"/.exec(head)?.[1]
        if (name === undefined) return []
        const file = /filename="([^"]*)"/.exec(head)?.[1]
        return [[name, file === undefined ? rest.join('\n\n').replace(/\r?\n$/, '') : `File ${file}`]]
      })
      return [...query, ...parts]
    }
    if (/^[^=&\s]+=[^\s]*$/.test(body)) return [...query, ...([...new URLSearchParams(body)] as Leaf[])]
    return [...query, ['Data', body]]
  }
}

const same = (text: string) => text.replace(/\r\n/g, '\n').trim()

export function covers(grant: Grant, request: Request): boolean {
  if (siteOf(request.url) !== grant.host) return false
  return leaves(request).every(
    ([name, value]) => !value.trim() || grant.secrets.has(name) || grant.values.has(same(value)),
  )
}

export function grantFor(control: Control, page: string): Grant {
  return {
    host: control.submits ? siteOf(control.target) : siteOf(page),
    values: new Set(control.fields.filter((field) => !field.secret).map((field) => same(field.value))),
    secrets: new Set(control.fields.filter((field) => field.secret).map((field) => field.name)),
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

export function controlApproval(kind: Kind, control: Control, page: string, details: Detail[]): Approval {
  const site = grantFor(control, page).host
  const name = control.name || 'this button'
  const amount = kind === 'pay' ? control.amount || 'Not shown by the site' : undefined
  const rows: Approval['rows'] = []
  const seen = control.fields.filter((field) => !field.hidden && (field.value || field.secret))
  const hidden = control.fields.filter((field) => field.hidden && field.value)
  if (!seen.length && control.context && control.context !== control.name) rows.push(['For', control.context])
  for (const field of seen) {
    rows.push([
      field.label || field.name,
      field.secret ? (field.value ? 'Filled in by you' : 'Empty') : field.shown || shown(field.value, details),
    ])
  }
  if (hidden.length) rows.push(['Hidden by the site', ...hidden.map((x) => `${x.name}: ${shown(x.value, details)}`)])
  const paying = kind === 'pay' && control.amount
  return {
    kind,
    site,
    question: paying ? `Pay ${control.amount} to ${site}?` : `${name.replace(/[?!.]+$/, '')} on ${site}?`,
    approve: paying ? `Pay ${control.amount}` : name,
    decline: refuse[kind],
    amount,
    rows,
  }
}

export function requestApproval(request: Request, details: Detail[]): Approval {
  const { pathname } = new URL(request.url)
  const site = siteOf(request.url)
  const kind: Kind = request.method === 'DELETE' ? 'delete' : 'send'
  return {
    kind,
    site,
    question: kind === 'delete' ? `Let ${site} delete this?` : `Send this to ${site}?`,
    approve: kind === 'delete' ? 'Delete' : 'Send',
    decline: refuse[kind],
    rows: [
      ['Request', `${request.method} ${pathname}`],
      ...leaves(request).map(([name, value]): [string, string] => [name || 'Data', shown(value, details)]),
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
