import type { ChangeEvent } from 'react'

/**
 * For an input that drops what it doesn't accept (letters in a weight, symbols
 * in a group code): returns the cleaned text and puts it back in the field.
 * React reset the field to the state on every keystroke; Preact only does when
 * the state changes, so a rejected key would otherwise stay on screen.
 */
export function cleanInput(event: ChangeEvent<HTMLInputElement>, clean: (text: string) => string): string {
  const input = event.currentTarget
  const value = clean(input.value)
  if (input.value !== value) input.value = value
  return value
}
