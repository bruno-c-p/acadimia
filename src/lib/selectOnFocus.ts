import type { FocusEvent, SyntheticEvent } from 'react'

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
    setTimeout(() => justFocused.delete(input), 600)
  },
  onPointerUp: keepSelection,
  onMouseUp: keepSelection,
  onBlur(event: FocusEvent<HTMLInputElement>) {
    justFocused.delete(event.currentTarget)
  },
}
