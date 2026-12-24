export type Key = { key: string; code: string; control: boolean; meta: boolean; alt: boolean; shift: boolean }
export type KeyCommand =
  | 'newTab' | 'closeTab' | 'focusAddress' | 'find' | 'reload' | 'reopenTab' | 'newWindow' | 'newPrivateWindow' | 'bookmark' | 'bookmarkBar' | 'bookmarks' | 'nextTab' | 'previousTab'
  | 'back' | 'forward' | 'zoomIn' | 'zoomOut' | 'zoomReset' | 'fullScreen' | 'toggleAgent' | 'toggleSidebar'
  | 'history' | 'downloads' | 'devTools' | 'quit' | `tab${number}`

const main: Record<string, KeyCommand> = {
  KeyT: 'newTab', KeyW: 'closeTab', KeyL: 'focusAddress', KeyF: 'find', KeyR: 'reload', KeyN: 'newWindow',
  KeyH: 'history', KeyJ: 'downloads', KeyD: 'bookmark', KeyQ: 'quit',
  Equal: 'zoomIn', NumpadAdd: 'zoomIn', Minus: 'zoomOut', NumpadSubtract: 'zoomOut', Digit0: 'zoomReset', Numpad0: 'zoomReset',
}
const mainShift: Record<string, KeyCommand> = { KeyT: 'reopenTab', KeyN: 'newPrivateWindow', KeyB: 'bookmarkBar', KeyO: 'bookmarks', KeyR: 'reload', KeyI: 'devTools', Equal: 'zoomIn' }

export function keyCommand({ code, control, meta, alt, shift }: Key, mac: boolean): KeyCommand | undefined {
  const primary = mac ? meta && !control : control && !meta
  if (code === 'Tab' && control && !alt && !meta) return shift ? 'previousTab' : 'nextTab'
  if (primary && !alt) {
    const digit = /^Digit([1-9])$/.exec(code)?.[1]
    if (digit && !shift) return `tab${Number(digit)}`
    if (mac && code === 'BracketLeft' && !shift) return 'back'
    if (mac && code === 'BracketRight' && !shift) return 'forward'
    return (shift ? mainShift : main)[code]
  }
  if (alt && !control && !meta && !shift) {
    if (code === 'KeyJ') return 'toggleAgent'
    if (code === 'KeyB') return 'toggleSidebar'
    if (!mac && code === 'ArrowLeft') return 'back'
    if (!mac && code === 'ArrowRight') return 'forward'
  }
  if (!alt && !control && !meta && !shift) {
    if (code === 'F5') return 'reload'
    if (code === 'F11') return 'fullScreen'
    if (code === 'F12') return 'devTools'
  }
  return undefined
}
