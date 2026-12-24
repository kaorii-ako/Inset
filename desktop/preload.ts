import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge } from './shared.ts'

const bridge: Bridge = {
  send: (command) => ipcRenderer.send('command', command),
  onState: (listener) => void ipcRenderer.on('state', (_, state) => listener(state)),
  onSignal: (listener) => void ipcRenderer.on('signal', (_, signal, detail) => listener(signal, detail)),
  history: (query) => ipcRenderer.invoke('history', query),
  bookmarks: (query) => ipcRenderer.invoke('bookmarks', query),
  sources: () => ipcRenderer.invoke('sources'),
}

contextBridge.exposeInMainWorld('inset', bridge)
