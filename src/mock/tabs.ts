import type { Tabs } from '../shell/tabs.ts'

const tab = (id: string, url: string, rest = {}) => ({ id, urls: [url], at: 0, ...rest })
const pinned = { pinned: true }
const trip = { group: 'Osaka trip' }

export const startTabs: Tabs = {
  list: [
    tab('mail', 'https://mail.example/', pinned),
    tab('calendar', 'https://calendar.example/', pinned),
    tab('files', 'https://files.example/', pinned),
    tab('chat', 'https://chat.example/', pinned),
    tab('rail', 'https://railnotes.example/kansai', trip),
    tab('weather', 'https://forecast.example/osaka', trip),
    tab('metro', 'https://citymaps.example/osaka/th', trip),
    tab('invoice', 'https://files.example/invoice', { group: 'Work' }),
    tab('scaling', 'https://penguinpost.example/scaling'),
    tab('news', 'https://ledger.example/'),
  ],
  activeId: 'rail',
  recent: [
    'https://railnotes.example/kansai',
    'https://citymaps.example/osaka/th',
    'https://forecast.example/osaka',
    'https://penguinpost.example/scaling',
    'https://ledger.example/',
    'https://files.example/invoice',
  ],
  history: true,
  nextId: 1,
}
