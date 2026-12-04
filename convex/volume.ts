/**
 * Volumes are kept to the hundredth of a kg. Floating point makes 33.3 x 3 come
 * out as 99.89999999999999 while 99.9 x 1 is 99.9: on screen both read "99,9",
 * but compared raw the first one ranked below. Every volume that is stored,
 * summed or compared goes through here, on the server and on the phone, so
 * equal-looking volumes tie.
 */
export function cleanVolume(volume: number): number {
  return Math.round(volume * 100) / 100;
}
