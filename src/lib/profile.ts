export type ProfileDay = { date: string; volume: number; position: number | null; people: number }

/**
 * Published workouts in a row the person trained, counting back from the most
 * recent one. Today's workout doesn't break the streak while it is still open.
 */
export function streak(days: ProfileDay[], today: string): number {
  let count = 0
  for (let at = days.length - 1; at >= 0; at--) {
    const day = days[at]
    if (day.volume > 0) count++
    else if (day.date === today && at === days.length - 1) continue
    else break
  }
  return count
}

/** Headline numbers for the profile. */
export function profileStats(days: ProfileDay[], today: string) {
  const trained = days.filter((day) => day.volume > 0)
  const best = trained.reduce<ProfileDay | null>((top, day) => (top === null || day.volume > top.volume ? day : top), null)
  return {
    total: trained.reduce((sum, day) => sum + day.volume, 0),
    trained: trained.length,
    workouts: days.length,
    streak: streak(days, today),
    wins: trained.filter((day) => day.position === 1).length,
    best,
  }
}
