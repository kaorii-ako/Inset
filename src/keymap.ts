export type Command = 'newTab' | 'closeTab' | 'focusAddress' | 'toggleAgent' | 'toggleSidebar'

const bindings: Record<string, Command> = {
  KeyT: 'newTab',
  KeyW: 'closeTab',
  KeyL: 'focusAddress',
  KeyJ: 'toggleAgent',
  KeyB: 'toggleSidebar',
}

export const dismissKey = 'Escape'

export const hints: Record<Command, string> = {
  newTab: 'Alt+T',
  closeTab: 'Alt+W',
  focusAddress: 'Alt+L',
  toggleAgent: 'Alt+J',
  toggleSidebar: 'Alt+B',
}

export function commandFor(event: KeyboardEvent): Command | undefined {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return undefined
  return bindings[event.code]
}
