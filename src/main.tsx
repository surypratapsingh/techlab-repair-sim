import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './ui/App'
import './styles.css'

export function mountApp(
  root: Element | null = typeof document !== 'undefined' ? document.getElementById('root') : null,
): boolean {
  if (!root) return false
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  return true
}

mountApp()
