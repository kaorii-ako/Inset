export const newTabUrl = 'inset:new-tab'

const bareHost = /^(localhost|(\d{1,3}\.){3}\d{1,3}|([^\s/:.@?#]+\.)+[\p{L}][^\s/:.@?#]*)(:\d+)?([/?#]\S*)?$/iu

export function toUrl(text: string): string | undefined {
  const value = text.trim()
  const hasScheme = /^https?:\/\/\S+$/i.test(value)
  if (!hasScheme && !bareHost.test(value)) return undefined
  try {
    return new URL(hasScheme ? value : `https://${value}`).href
  } catch {
    return undefined
  }
}

export function hostOf(url: string): string {
  return url === newTabUrl ? '' : new URL(url).hostname
}

export function shortUrl(url: string): string {
  const { host, pathname, search } = new URL(url)
  return `${host}${pathname === '/' ? '' : pathname}${search}`
}

export const searchUrl = (query: string) => `https://search.example/?q=${encodeURIComponent(query)}`
