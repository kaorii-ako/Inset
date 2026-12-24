import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/500.css'
import './tokens.css'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { brand } from './brand.ts'
import changelog from '../CHANGELOG.md?raw'
import privacy from '../PRIVACY.md?raw'
import security from '../SECURITY.md?raw'
import { Document } from './landing/Document.tsx'
import { Landing } from './landing/Landing.tsx'
import { applyTheme } from './preferences.ts'
import { States } from './screens/States.tsx'

document.title = brand.fullName
applyTheme()
window.addEventListener('storage', () => applyTheme())

const routes: Record<string, () => ReactNode> = {
  '/app': App,
  '/states': States,
  '/privacy': () => <Document text={privacy} />,
  '/security': () => <Document text={security} />,
  '/changelog': () => <Document text={changelog} />,
}
const Page = routes[location.pathname] ?? Landing

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
