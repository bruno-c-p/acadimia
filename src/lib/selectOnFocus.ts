import type { FocusEvent, SyntheticEvent } from 'react'

// How long after the tap that focused a field the browser may still move the caret.
// iOS Safari places it late, after the keyboard opens, and later still when it was already open.
const GRACE_MS = 1000

const justFocused = new WeakMap<HTMLInputElement, { at: number; value: string }>()

function selectAll(input: HTMLInputElement) {
  if (document.activeElement !== input) return
  try {
    input.setSelectionRange(0, input.value.length)
  } catch {
    input.select()
  }
}

function settling(input: HTMLInputElement): boolean {
  const focus = justFocused.get(input)
  if (focus === undefined) return false
  if (performance.now() - focus.at <= GRACE_MS && input.value === focus.value) return true
  justFocused.delete(input)
  return false
}

function keepSelection(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget
  if (!settling(input)) return
  event.preventDefault()
  selectAll(input)
}

// The browser collapsing the selection to a caret right after focus undoes the select all, so redo it.
function onSelectionChange() {
  const input = document.activeElement
  if (!(input instanceof HTMLInputElement) || !settling(input)) return
  if (input.value !== '' && input.selectionStart === input.selectionEnd) selectAll(input)
}

if (typeof document !== 'undefined') document.addEventListener('selectionchange', onSelectionChange)

function release(event: SyntheticEvent<HTMLInputElement>) {
  justFocused.delete(event.currentTarget)
}

export const selectOnFocus = {
  onFocus(event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget
    justFocused.set(input, { at: performance.now(), value: input.value })
    selectAll(input)
    requestAnimationFrame(() => selectAll(input))
    setTimeout(() => selectAll(input), 50)
  },
  onPointerUp: keepSelection,
  onMouseUp: keepSelection,
  onClick: keepSelection,
  onTouchEnd: keepSelection,
  onKeyDown: release,
  onBlur: release,
}
