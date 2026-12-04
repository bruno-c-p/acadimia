import type { FocusEvent, SyntheticEvent } from 'react'

/**
 * Selects the whole value when a set's kg or reps input gets focus, so a tap
 * on a prefilled load lets you type the new number straight away.
 *
 * iOS Safari places the caret where you tapped after `focus` fires, which
 * undoes a plain `select()` in the focus handler. So the selection is made
 * again after the tap settles, and the pointerup that would move the caret is
 * cancelled for the tap that focused the field (pointerup and mouseup both,
 * since iOS fires the emulated mouse events after the pointer ones). A second tap on a field that
 * already has focus still places the caret normally, for fixing one digit.
 */
const justFocused = new WeakSet<HTMLInputElement>()

function selectAll(input: HTMLInputElement) {
  if (document.activeElement !== input) return
  try {
    input.setSelectionRange(0, input.value.length)
  } catch {
    input.select()
  }
}

function keepSelection(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget
  if (!justFocused.has(input)) return
  event.preventDefault()
  selectAll(input)
}

export const selectOnFocus = {
  onFocus(event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget
    justFocused.add(input)
    selectAll(input)
    requestAnimationFrame(() => selectAll(input))
    setTimeout(() => selectAll(input), 50)
    // A focus from the keyboard's "next" button has no pointerup to wait for.
    setTimeout(() => justFocused.delete(input), 600)
  },
  onPointerUp: keepSelection,
  onMouseUp: keepSelection,
  onBlur(event: FocusEvent<HTMLInputElement>) {
    justFocused.delete(event.currentTarget)
  },
}
