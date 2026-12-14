export function cleanVolume(volume: number): number {
  return Math.round(volume * 100) / 100;
}

export function heavier(a: { kg: number; reps: number }, b: { kg: number; reps: number }): boolean {
  return a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);
}

export function exerciseKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
}
