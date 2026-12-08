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
  document.addEventListener('focusout', () => setTimeout(resetDocumentScroll, 50))
  window.visualViewport?.addEventListener('resize', resetDocumentScroll)
  window.addEventListener('scroll', resetDocumentScroll, { passive: true })
}
