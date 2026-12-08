import type { ChangeEvent } from 'react'

export function cleanInput(event: ChangeEvent<HTMLInputElement>, clean: (text: string) => string): string {
  const input = event.currentTarget
  const value = clean(input.value)
  if (input.value !== value) input.value = value
  return value
}
