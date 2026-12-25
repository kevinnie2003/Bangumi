import { render } from 'preact'
import { App, SCREENS } from './app'
import { importLegacy } from './lib/legacy'
import { restoreNavigation, saveNavigation } from './lib/router'
import { trimCache } from './lib/store'
import { setupViewport } from './lib/viewport'
import './styles.css'
import './screens.css'

setupViewport()
await importLegacy()
restoreNavigation(SCREENS)
render(<App />, document.getElementById('app')!)

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNavigation()
})
window.addEventListener('pagehide', saveNavigation)

const whenIdle = (callback: () => void) => setTimeout(callback, 3000)

whenIdle(trimCache)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const url = `${import.meta.env.BASE_URL}sw.js`
  navigator.serviceWorker.register(url, { updateViaCache: 'none' }).then(
    registration => {
      registration.installing?.postMessage('hello')
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {})
      })
    },
    () => {}
  )
}
