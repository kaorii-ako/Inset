import { FiltersEngine, Request } from '@ghostery/adblocker'
import type { OnBeforeRequestListenerDetails, Session } from 'electron'
import { readFileSync } from 'node:fs'

const kinds: Record<string, string> = { subFrame: 'sub_frame', mainFrame: 'main_frame', xhr: 'xmlhttprequest', cspReport: 'csp_report', webSocket: 'websocket' }

export const siteName = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '')

export class Blocker {
  #engine?: FiltersEngine
  #allowed: (site: string) => boolean
  #blocked: (contentsId: number) => void

  constructor(file: string, allowed: (site: string) => boolean, blocked: (contentsId: number) => void) {
    this.#allowed = allowed
    this.#blocked = blocked
    try {
      this.#engine = FiltersEngine.deserialize(readFileSync(file))
    } catch (error) {
      console.error('Blocking is not available.', error)
    }
  }

  get ready() {
    return !!this.#engine
  }

  check(url: string, page: string, type: string, allowed = this.#allowed): { cancel?: true; redirectURL?: string } | undefined {
    if (!this.#engine || type === 'mainFrame' || !/^(https?|wss?):/.test(url) || !/^https?:/.test(page) || allowed(siteName(page))) return undefined
    const { match, redirect } = this.#engine.match(Request.fromRawDetails({ url, sourceUrl: page, type: (kinds[type] ?? type) as 'script' }))
    if (!match && !redirect) return undefined
    return redirect ? { redirectURL: redirect.dataUrl } : { cancel: true }
  }

  watch(web: Session, allowed = this.#allowed) {
    web.webRequest.onBeforeRequest(({ url, webContents, referrer, resourceType }: OnBeforeRequestListenerDetails, callback) => {
      const result = this.check(url, webContents?.getURL() || referrer, resourceType, allowed)
      if (result && webContents) this.#blocked(webContents.id)
      callback(result ?? {})
    })
  }
}
