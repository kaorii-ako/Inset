export type Theme = 'system' | 'light' | 'dark'

const themeKey = 'inset.theme'
const historyKey = 'inset.history'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    return
  }
}

export function readTheme(): Theme {
  const saved = read(themeKey)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

export function applyTheme(theme: Theme = readTheme()) {
  const { dataset } = document.documentElement
  if (theme === 'system') delete dataset.theme
  else dataset.theme = theme
}

export function saveTheme(theme: Theme) {
  write(themeKey, theme)
  applyTheme(theme)
}

export const readHistory = () => read(historyKey) !== 'off'
export const saveHistory = (on: boolean) => write(historyKey, on ? 'on' : 'off')
