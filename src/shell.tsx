import { renderToString } from 'preact-render-to-string'
import { ScreenSkeleton } from './screens/Skeletons'

/**
 * The "Hoje" skeleton as plain HTML, written into index.html at build time
 * (see vite.config.ts). On a slow connection it shows as soon as the page
 * arrives, while the JavaScript is still downloading, instead of a blank
 * screen. The app replaces it on its first render.
 */
export function renderShell(): string {
  return renderToString(<ScreenSkeleton route={{ name: 'today' }} />)
}
