const shapes = {
  ready: {},
  newTab: {},
  newWindow: {},
  closeTab: { id: 'string' },
  reopenTab: {},
  activate: { id: 'string' },
  openPage: { page: 'string' },
  go: { url: 'string' },
  search: { text: 'string' },
  back: {},
  forward: {},
  reload: {},
  stopLoading: {},
  hole: { x: 'number', y: 'number', width: 'number', height: 'number' },
  overlay: { on: 'boolean' },
  focusPage: {},
  appMenu: {},
  showAgentTab: {},
  answer: { text: 'string' },
  minimize: {},
  maximize: {},
  closeWindow: {},
  quit: {},
  tabMenu: { id: 'string' },
  setGroup: { id: 'string', group: 'string' },
  find: { text: 'string', forward: 'boolean', next: 'boolean' },
  endFind: {},
  zoom: { by: 'number' },
  permission: { id: 'number', allow: 'boolean' },
  dismissPopup: { open: 'boolean' },
  cancelDownload: { id: 'number' },
  showDownload: { id: 'number' },
  forgetVisit: { url: 'string' },
  clearData: {},
  forgetPermission: { key: 'string' },
  theme: { value: 'string' },
  searchEngine: { value: 'string' },
  keepHistory: { on: 'boolean' },
  restoreTabs: { on: 'boolean' },
  sidebar: { collapsed: 'boolean' },
  agentPane: { open: 'boolean', width: 'number' },
  checkUpdates: { on: 'boolean' },
  checkNow: {},
  restartToUpdate: {},
  hideNotice: {},
  finishWelcome: {},
  chooseModel: {},
  startModel: {},
  stopModel: {},
  useAgent: { on: 'boolean' },
  detail: { key: 'string', value: 'string' },
  startTask: { task: 'string' },
  stopTask: {},
  tell: { text: 'string' },
  decide: { id: 'number', yes: 'boolean' },
} as const

type Kinds = { string: string; number: number; boolean: boolean }
type Shapes = typeof shapes
export type Command = {
  [Type in keyof Shapes]: { type: Type } & {
    [Key in keyof Shapes[Type]]: Shapes[Type][Key] extends keyof Kinds ? Kinds[Shapes[Type][Key]] : never
  }
}[keyof Shapes]

const longest = 20_000

export function parseCommand(input: unknown): Command | undefined {
  if (typeof input !== 'object' || input === null) return undefined
  const { type, ...rest } = input as Record<string, unknown>
  if (typeof type !== 'string' || !Object.hasOwn(shapes, type)) return undefined
  const shape = shapes[type as keyof Shapes] as Record<string, keyof Kinds>
  if (Object.keys(rest).length !== Object.keys(shape).length) return undefined
  for (const [key, kind] of Object.entries(shape)) {
    const value = rest[key]
    if (typeof value !== kind) return undefined
    if (typeof value === 'number' && !Number.isFinite(value)) return undefined
    if (typeof value === 'string' && value.length > longest) return undefined
  }
  return input as Command
}

export type PageError = { kind: 'address' | 'blocked' | 'offline' | 'refused' | 'slow' | 'certificate' | 'crashed' | 'other'; code: string }

export type TabInfo = {
  id: string
  url: string
  title: string
  image?: string
  pinned: boolean
  group?: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  error?: PageError
}

export type Visit = { url: string; title: string; at: number }
export type Download = { id: number; name: string; site: string; received: number; total: number; state: 'going' | 'done' | 'cancelled' | 'failed' }
export type Asking = { id: number; site: string; permission: string }
export type Theme = 'system' | 'light' | 'dark'
export type Engine = 'duckduckgo' | 'google' | 'bing' | 'brave'

export type Card = {
  id: number
  kind: 'site' | 'share' | 'pay' | 'send' | 'post' | 'delete'
  question: string
  approve: string
  decline: string
  site: string
  amount?: string
  changedFrom?: string
  rows: [label: string, ...values: string[]][]
}
export type AgentStep = { text: string; site: string; log: string[]; outcome?: 'ok' | 'declined' | 'failed' | 'handed over' }
export type AgentInfo = {
  available: boolean
  on: boolean
  rate: string
  status: 'idle' | 'working' | 'waiting' | 'done' | 'stopped' | 'failed'
  task: string
  steps: AgentStep[]
  said: string[]
  card?: Card
  question?: string
  result?: string
  tabId?: string
  viewed: boolean
}
export type ModelInfo = {
  file?: string
  name?: string
  size?: number
  state: 'none' | 'stopped' | 'starting' | 'running' | 'failed'
  problem?: string
  memory?: number
  gpuMemory?: number
}
export type Detail = { key: string; label: string; value: string }

export type UpdateInfo = {
  state: 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'failed'
  version: string
  days: number
  old: boolean
  possible: boolean
  next?: string
  notes?: string
  received?: number
  size?: number
  checkedAt?: number
  problem?: string
}

export type Settings = {
  theme: Theme
  engine: Engine
  keepHistory: boolean
  restoreTabs: boolean
  checkUpdates: boolean
  permissions: string[]
  agentOn: boolean
  welcomed: boolean
  modelFile?: string
}

export type State = {
  tabs: TabInfo[]
  activeId?: string
  recent: Visit[]
  downloads: Download[]
  asking?: Asking
  popup?: string
  found?: { at: number; of: number }
  zoom: number
  fullScreen: boolean
  maximized: boolean
  sidebarCollapsed: boolean
  agentOpen: boolean
  agentWidth: number
  settings: Settings
  details: Detail[]
  agent: AgentInfo
  model: ModelInfo
  update: UpdateInfo
  notice: boolean
}

export type Signal = 'focusAddress' | 'find' | 'newGroup' | 'focusCard'

export type Bridge = {
  send(command: Command): void
  onState(listener: (state: State) => void): void
  onSignal(listener: (signal: Signal, detail?: string) => void): void
  history(query: string): Promise<Visit[]>
}
