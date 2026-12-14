import { loaderFor, loadSkeletons, prefetch } from '../screens/loaders'
import { parse } from './router'

export function prefetchHash(hash: string) {
  const route = parse(hash)
  prefetch(loaderFor(route))
  if (route.name !== 'today') prefetch(loadSkeletons)
}

// One listener for every in-app link: hover (mouse), touchstart (finger down,
// ~100ms before the click) and focus (keyboard) all start the route's chunk.
export function prefetchLinksOnIntent() {
  const onIntent = (event: Event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const link = target.closest('a[href^="#/"]')
    if (link !== null) prefetchHash(link.getAttribute('href')!)
  }
  document.addEventListener('pointerover', onIntent, { passive: true })
  document.addEventListener('touchstart', onIntent, { passive: true })
  document.addEventListener('focusin', onIntent, { passive: true })
}
