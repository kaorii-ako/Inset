import { toUrl } from '../src/shell/url.ts'

const files = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|md|zip|rar|png|jpe?g|gif|mov|mp[34]|sh|py|rs|ps1?|exe)$/i

export function sitesIn(task: string): string[] {
  const words = task.split(/[\s,;()"'“”]+/).map((word) => word.replace(/[.!?:]+$/, ''))
  const urls = words.filter((word) => !files.test(word) && /[a-z]/i.test(word)).flatMap((word) => toUrl(word) ?? [])
  return [...new Set(urls.map((url) => new URL(url).host.replace(/^www\./, '')))]
}
