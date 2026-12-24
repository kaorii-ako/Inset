export type Request = {
  url: string
  method: string
  body: string
  main: boolean
  ping: boolean
}

export type Field = {
  name: string
  label: string
  value: string
  shown: string
  hidden: boolean
  secret: boolean
}

export type Control = {
  ref: number
  role: string
  name: string
  context: string
  amount: string
  submits: boolean
  method: string
  target: string
  fields: Field[]
}

export type Snapshot = {
  url: string
  title: string
  lines: string[]
  first: number
  controls: { ref: number; role: string }[]
  secrets: { label: string; filled: boolean }[]
  hash: string
}

export type Decide = (request: Request) => Promise<boolean>

export interface Driver {
  gate(decide: Decide): void
  onUserInput(listener: () => void): void
  acceptDialogs(accept: boolean): void
  snapshot(): Promise<Snapshot>
  describe(ref: number): Promise<Control>
  open(url: string, held: () => boolean): Promise<void>
  click(ref: number): Promise<void>
  type(ref: number, text: string): Promise<void>
  enter(ref: number): Promise<void>
  select(ref: number, option: string): Promise<void>
  scroll(direction: 'up' | 'down'): Promise<void>
  back(): Promise<void>
  settle(held: () => boolean): Promise<void>
}

export class ActionError extends Error {}
