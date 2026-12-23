import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/500.css'
import './tokens.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { brand } from './brand.ts'
import { States } from './screens/States.tsx'

document.title = brand.fullName

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname === '/states' ? <States /> : <App />}
  </StrictMode>,
)
