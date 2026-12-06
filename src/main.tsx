import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './ui/App'
import './styles.css'

export function mountApp(rootEl: HTMLElement | null): boolean {
  if (!rootEl) return false
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  return true
}

if (typeof document !== 'undefined') {
  mountApp(document.getElementById('root'))
}
