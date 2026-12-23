import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/500.css'
import '../../src/tokens.css'
import './desktop.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { isMac } from '../../src/components/WindowControls.tsx'
import { hints } from '../../src/keymap.ts'
import { App } from './App.tsx'

const key = isMac ? '⌘' : 'Ctrl+'
Object.assign(hints, { newTab: `${key}T`, closeTab: `${key}W`, focusAddress: `${key}L` })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
