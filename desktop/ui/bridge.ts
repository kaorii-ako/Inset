import type { Bridge } from '../shared.ts'

declare global {
  interface Window {
    inset: Bridge
  }
}

export const { send, onState, onSignal, history, bookmarks, sources } = window.inset
