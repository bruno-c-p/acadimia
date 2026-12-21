export function cleanVolume(volume: number): number {
  return Math.round(volume * 100) / 100;
}

// Sum the decimal loads as integers. Round once so set order cannot break a tie.
export function volumeOf(sets: readonly ({ kg: number; reps: number } | null)[]): number {
  let total = 0n;
  let places = 2;
  for (const set of sets) {
    if (set === null || !Number.isFinite(set.kg) || !Number.isInteger(set.reps)) continue;
    const [amount, exponent = "0"] = String(set.kg).split("e");
    const [whole, fraction = ""] = amount.split(".");
    const digits = fraction.length - Number(exponent);
    if (digits > places) {
      total *= 10n ** BigInt(digits - places);
      places = digits;
    }
    total += BigInt(whole + fraction) * BigInt(set.reps) * 10n ** BigInt(places - digits);
  }
  const perHundredth = 10n ** BigInt(places - 2);
  return Number((total + perHundredth / 2n) / perHundredth) / 100;
}

export function heavier(a: { kg: number; reps: number }, b: { kg: number; reps: number }): boolean {
  return a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);
}

export function exerciseKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
}

export const MAX_KG = 1000;
export const MAX_REPS = 999;

export function validKg(kg: number): boolean {
  return kg > 0 && kg <= MAX_KG;
}

export function validReps(reps: number): boolean {
  return Number.isInteger(reps) && reps > 0 && reps <= MAX_REPS;
}
