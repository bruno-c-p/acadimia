/**
 * localStorage that never throws. Private mode, blocked or full storage just
 * means nothing is kept on the phone: the app keeps working while it stays open.
 */
export function getItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function setItem(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage blocked or full
  }
}

export function removeItem(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // storage blocked
  }
}

/** Parsed JSON stored under `key`, or `fallback` when missing or unreadable. */
export function readJSON<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(getItem(key) ?? 'null') as T | null) ?? fallback
  } catch {
    return fallback
  }
}

export function writeJSON(key: string, value: unknown) {
  setItem(key, JSON.stringify(value))
}

/** Listeners for a module-level value read with `useSyncExternalStore`. */
export function listeners() {
  const set = new Set<() => void>()
  return {
    subscribe(listener: () => void) {
      set.add(listener)
      return () => void set.delete(listener)
    },
    notify() {
      set.forEach((listener) => listener())
    },
  }
}
