export function heavier(a: { kg: number; reps: number }, b: { kg: number; reps: number }): boolean {
  return a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);
}

export function cleanVolume(volume: number): number {
  return Math.round(volume * 100) / 100;
}
