export function cleanVolume(volume: number): number {
  return Math.round(volume * 100) / 100;
}
