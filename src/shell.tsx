import { renderToString } from 'preact-render-to-string'
import { ScreenSkeleton } from './screens/Skeletons'

export function renderShell(): string {
  return renderToString(<ScreenSkeleton route={{ name: 'today' }} />)
}
