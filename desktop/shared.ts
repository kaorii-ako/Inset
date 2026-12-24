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
  newPrivateWindow: {},
  toggleBookmark: {},
  editBookmark: { id: 'number', title: 'string', folder: 'string' },
  removeBookmark: { id: 'number' },
  bookmarkBar: { on: 'boolean' },
  folderMenu: { folder: 'string' },
  blockAds: { on: 'boolean' },
  blockHere: { on: 'boolean' },
  passwordMenu: {},
  savePasswords: { on: 'boolean' },
  removePassword: { id: 'number' },
  copyPassword: { id: 'number' },
  signIn: { id: 'number', name: 'string', password: 'string' },
  refuseSignIn: { id: 'number' },
  makeDefault: {},
  importFrom: { id: 'string' },
  restoreSession: {},
  checkUpdates: { on: 'boolean' },
  checkNow: {},
  restartToUpdate: {},
  hideNotice: {},
  finishWelcome: {},
  chooseModel: {},
  startModel: {},
  getModel: {},
  stopGetModel: {},
  askPane: { open: 'boolean' },
  ask: { kind: 'string', text: 'string' },
  stopAsk: {},
  showSource: { id: 'number' },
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
  blocked: number
  canGoBack: boolean
  canGoForward: boolean
  error?: PageError
}

export type Bookmark = { id: number; url: string; title: string; folder: string }
export type Login = { id: number; site: string; name: string }
export type SignIn = { id: number; site: string; realm: string; secure: boolean; proxy: boolean }
export type Source = { id: string; name: string }
export type Visit = { url: string; title: string; at: number }
export type Download = { id: number; name: string; site: string; received: number; total: number; state: 'going' | 'done' | 'cancelled' | 'failed' }
export type Asking = { id: number; site: string; permission: string }
export type Theme = 'system' | 'light' | 'dark'
export type Engine = 'duckduckgo' | 'google' | 'bing' | 'brave'

export type Card = {
  id: number
  kind: 'site' | 'open' | 'share' | 'pay' | 'send' | 'post' | 'delete'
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
export type TestedModel = { name: string; maker: string; license: string; file: string; size: number; sha256: string; url: string }
export const tested: TestedModel = {
  name: 'Qwen3.5 9B (Q4_K_M)',
  maker: 'Alibaba Cloud and packaged by Unsloth',
  license: 'Apache 2.0',
  file: 'Qwen3.5-9B-Q4_K_M.gguf',
  size: 5_680_522_464,
  sha256: '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8',
  url: 'https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/resolve/3885219b6810b007914f3a7950a8d1b469d598a5/Qwen3.5-9B-Q4_K_M.gguf',
}
export type SetupInfo = {
  memory: number
  gpu?: { name: string; memory: number }
  advice: 'good' | 'slow' | 'weak'
  state: 'idle' | 'downloading' | 'checking' | 'paused'
  received: number
  size: number
  problem?: string
}
const gib = 1024 ** 3
export const suits = ({ memory, gpu }: Pick<SetupInfo, 'memory' | 'gpu'>): SetupInfo['advice'] =>
  gpu && gpu.memory >= 7.5 * gib && memory >= 7 * gib ? 'good' : memory >= 14.5 * gib ? 'slow' : 'weak'

export type AskPart = { text: string; sources: { id: number; quote: string }[] }
export type AskInfo = { status: 'idle' | 'reading' | 'done' | 'failed'; title: string; asked: string; parts: AskPart[]; cut: boolean; problem?: string }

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
  bookmarkBar: boolean
  blockAds: boolean
  unblocked: string[]
  savePasswords: boolean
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
  setup: SetupInfo
  askOpen: boolean
  ask: AskInfo
  update: UpdateInfo
  notice: boolean
  private: boolean
  bookmarked: boolean
  bookmarks: number
  bar: Bookmark[]
  folders: string[]
  blocksHere: boolean
  logins: number
  passwords: Login[]
  passwordsSafe: boolean
  signIn?: SignIn
  crashed: boolean
  canBeDefault: boolean
  isDefault: boolean
  imported?: string
}

export type Signal = 'focusAddress' | 'find' | 'newGroup' | 'focusCard' | 'told'

export type Bridge = {
  send(command: Command): void
  onState(listener: (state: State) => void): void
  onSignal(listener: (signal: Signal, detail?: string) => void): void
  history(query: string): Promise<Visit[]>
  bookmarks(query: string): Promise<Bookmark[]>
  sources(): Promise<Source[]>
}
