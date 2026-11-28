/**
 * Kural 3: maç en fazla 3 set, 2 seti alan kazanır.
 * Geçerli set skorları: 6-0..6-4, 7-5, 7-6 (her iki yönde).
 */
export type SetScore = readonly [number, number];

export type MatchValidation =
  | { ok: true; winner: 'challenger' | 'defender'; sets: SetScore[] }
  | { ok: false; error: string };

export function isValidSet([a, b]: SetScore): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi === 6) return lo <= 4;
  if (hi === 7) return lo === 5 || lo === 6;
  return false;
}

/** Skorlar her zaman [teklif yapan, savunan] sırasıyla verilir. */
export function validateMatch(sets: ReadonlyArray<SetScore>): MatchValidation {
  if (sets.length < 2 || sets.length > 3) return { ok: false, error: 'Maç 2 veya 3 setten oluşmalı' };

  let challengerSets = 0;
  let defenderSets = 0;
  for (let i = 0; i < sets.length; i++) {
    if (challengerSets === 2 || defenderSets === 2) {
      return { ok: false, error: 'Maç 2-0 bittiyse 3. set girilemez' };
    }
    const set = sets[i];
    if (!isValidSet(set)) return { ok: false, error: `${i + 1}. set skoru geçersiz: ${set[0]}-${set[1]}` };
    if (set[0] > set[1]) challengerSets++;
    else defenderSets++;
  }

  if (challengerSets < 2 && defenderSets < 2) return { ok: false, error: 'Set 1-1 ise 3. set skoru girilmeli' };
  return { ok: true, winner: challengerSets === 2 ? 'challenger' : 'defender', sets: [...sets] };
}
