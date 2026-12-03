/**
 * The page itself never scrolls: #root is the scroll container (see index.css),
 * so the tab bar stays pinned to the bottom of the screen.
 *
 * iOS (Safari and installed PWAs, iOS 26+) still scrolls the document to show a
 * focused input, and after the keyboard closes it can leave the document scrolled
 * with a stale visual viewport. That's what left the tab bar floating mid-screen
 * with empty space below it. Since the document should always sit at 0, put it
 * back whenever nothing is being typed in.
 */
export function scrollAppToTop() {
  document.getElementById('root')?.scrollTo(0, 0)
}

function typing() {
  const el = document.activeElement
  return el instanceof HTMLElement && (el.isContentEditable || el.matches('input, textarea, select'))
}

function resetDocumentScroll() {
  if (typing()) return
  if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
}

export function keepDocumentPinned() {
  // Focus may move straight to the next input; check once it has settled.
  document.addEventListener('focusout', () => setTimeout(resetDocumentScroll, 50))
  window.visualViewport?.addEventListener('resize', resetDocumentScroll)
  window.addEventListener('scroll', resetDocumentScroll, { passive: true })
}
