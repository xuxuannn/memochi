import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { ThemeProvider } from './lib/useTheme'
import { loadThemePref, resolveTheme } from './lib/theme'
import './styles/tokens.css'
import './styles/app.css'

// set the theme before first paint
document.documentElement.dataset.theme = resolveTheme(loadThemePref(), window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
)
