export type ProfileDay = { date: string; volume: number; position: number | null; people: number }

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

export function profileStats(days: ProfileDay[], today: string) {
  const trained = days.filter((day) => day.volume > 0)
  return {
    trained: trained.length,
    streak: streak(days, today),
    wins: trained.filter((day) => day.position === 1).length,
  }
}
