import { safeStorage, type WebContents } from 'electron'
import type { Login } from './shared.ts'
import type { Store } from './store.ts'

type Saved = Login & { password: string }
const world = 998

export const loginSite = (url: string): string | undefined => {
  if (!URL.canParse(url)) return undefined
  const { protocol, origin, hostname } = new URL(url)
  return protocol === 'https:' || (protocol === 'http:' && /^(localhost|.+\.localhost|127\.0\.0\.1)$/.test(hostname)) ? origin : undefined
}

const fields = `
  const seen = (node) => node.getClientRects().length > 0 && !node.disabled && !node.readOnly && getComputedStyle(node).visibility !== 'hidden'
  const inputs = [...document.querySelectorAll('input')].filter(seen)
  const secrets = inputs.filter((node) => node.type === 'password')
  const secret = secrets.find((node) => node.autocomplete === 'current-password') ?? secrets[0]
  const before = secret ? inputs.slice(0, inputs.indexOf(secret)) : inputs
  const name = before.filter((node) => /^(text|email|tel|)$/.test(node.type) && (!secret || node.form === secret.form)).at(-1)
`

export class Passwords {
  #store: Store<{ sealed?: string }>
  #saved: Saved[] = []

  constructor(store: Store<{ sealed?: string }>) {
    this.#store = store
    const { sealed } = store.value
    if (!sealed || !this.safe) return
    try {
      this.#saved = JSON.parse(safeStorage.decryptString(Buffer.from(sealed, 'base64'))) as Saved[]
    } catch {
      this.locked = true
    }
  }

  locked = false

  get safe() {
    return safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
  }

  get list(): Login[] {
    return this.#saved.map(({ id, site, name }) => ({ id, site, name }))
  }

  for(url: string): Login[] {
    const site = loginSite(url)
    return site ? this.list.filter((login) => login.site === site) : []
  }

  secret(id: number) {
    return this.#saved.find((login) => login.id === id)?.password
  }

  #keep(saved: Saved[]) {
    if (!this.safe || this.locked) throw new Error('There is no system keyring, so nothing was saved.')
    this.#store.set({ sealed: safeStorage.encryptString(JSON.stringify(saved)).toString('base64') })
    this.#saved = saved
  }

  remove(id: number) {
    this.#keep(this.#saved.filter((login) => login.id !== id))
  }

  async save(contents: WebContents): Promise<boolean> {
    const site = loginSite(contents.getURL())
    if (!site) return false
    const found = await this.#run<{ site: string; name: string; password: string } | undefined>(
      contents,
      `(() => {${fields}
        return secret?.value ? { site: location.origin, name: name?.value ?? '', password: secret.value } : undefined
      })()`,
    )
    if (typeof found?.password !== 'string' || found.site !== site) return false
    const { name, password } = found
    const old = this.#saved.find((login) => login.site === site && login.name === name)
    const id = old?.id ?? this.#saved.reduce((highest, login) => Math.max(highest, login.id), 0) + 1
    this.#keep([...this.#saved.filter((login) => login !== old), { id, site, name: name.slice(0, 300), password: password.slice(0, 2000) }])
    return true
  }

  async fill(contents: WebContents, id: number): Promise<boolean> {
    const login = this.#saved.find((other) => other.id === id)
    if (!login || login.site !== loginSite(contents.getURL())) return false
    return !!(await this.#run<boolean>(
      contents,
      `(() => {
        if (location.origin !== ${JSON.stringify(login.site)} || window !== top) return false
        ${fields}
        const put = (node, value) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(node, value)
          for (const type of ['input', 'change']) node.dispatchEvent(new Event(type, { bubbles: true }))
        }
        if (name) put(name, ${JSON.stringify(login.name)})
        if (secret) put(secret, ${JSON.stringify(login.password)})
        return !!(name || secret)
      })()`,
    ))
  }

  #run<Value>(contents: WebContents, code: string): Promise<Value | undefined> {
    return contents.executeJavaScriptInIsolatedWorld(world, [{ code }]).catch(() => undefined) as Promise<Value | undefined>
  }

  flush() {
    this.#store.flush()
  }
}
