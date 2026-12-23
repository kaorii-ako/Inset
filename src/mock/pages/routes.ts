import { AppWindow, Globe, Plane, Search, Settings, type LucideIcon } from 'lucide-react'
import { hostOf, newTabUrl, settingsUrl } from '../../shell/url.ts'
import { articles } from './articles.ts'

const fares = 'https://farefinder.example/'
const book = 'https://northline.example/book/nl614/'

export const tripUrls = {
  home: fares,
  form: `${fares}?from=BKK&to=KIX&date=2027-03-14`,
  results: `${fares}flights?from=BKK&to=KIX&date=2027-03-14`,
  direct: `${fares}flights?from=BKK&to=KIX&date=2027-03-14&stops=0`,
  compared: `${fares}flights?from=BKK&to=KIX&date=2027-03-14&stops=0&max=12000`,
  passenger: `${book}passenger`,
  payment: `${book}payment`,
  confirmed: `${book}confirmation`,
} as const

export type TripView = keyof typeof tripUrls

const titles: Record<TripView, string> = {
  home: 'Farefinder',
  form: 'Farefinder',
  results: 'Bangkok to Osaka, 23 flights',
  direct: 'Bangkok to Osaka, 9 direct flights',
  compared: 'Bangkok to Osaka, 6 under ฿12,000',
  passenger: 'Passenger details, Northline Air',
  payment: 'Review and pay, Northline Air',
  confirmed: 'Booked, Northline Air',
}

const perStep: TripView[] = ['home', 'form', 'results', 'direct', 'compared', 'passenger', 'payment', 'confirmed']

export const urlForStep = (current: number) => tripUrls[perStep[current] ?? 'home']

export const tripView = (url: string) =>
  (Object.keys(tripUrls) as TripView[]).find((view) => tripUrls[view] === url)

export const queryOf = (url: string) =>
  hostOf(url) === 'search.example' ? (new URL(url).searchParams.get('q') ?? '') : undefined

export function describe(url: string): { title: string; icon: LucideIcon; lang?: string } {
  if (url === newTabUrl) return { title: 'New tab', icon: AppWindow }
  if (url === settingsUrl) return { title: 'Settings', icon: Settings }
  const article = articles[url]
  if (article) return article
  const view = tripView(url)
  if (view) return { title: titles[view], icon: hostOf(url) === 'northline.example' ? Plane : Search }
  const query = queryOf(url)
  return query === undefined ? { title: hostOf(url), icon: Globe } : { title: `${query}, search`, icon: Search }
}
