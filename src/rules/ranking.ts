/**
 * Sıralama işlemleri. Sıralama, oyuncu id'lerinin dizisidir: index 0 = 1. sıra.
 * Tüm fonksiyonlar saftır (girdiyi değiştirmez) ve sonuç her zaman 1..N kesintisizdir.
 * Sunucudaki Postgres fonksiyonları aynı mantığı uygular; bu dosya o mantığın referansıdır.
 */
export type Ranking = readonly string[];

export class RankingError extends Error {}

function indexOf(order: Ranking, id: string): number {
  const i = order.indexOf(id);
  if (i < 0) throw new RankingError(`Oyuncu sıralamada yok: ${id}`);
  return i;
}

/** 1 tabanlı sıra. */
export function rankOf(order: Ranking, id: string): number {
  return indexOf(order, id) + 1;
}

/**
 * Oyuncuyu `newRank` sırasına taşır; aradakiler kayar (Kural 5 ve yönetici taşıması).
 * newRank listenin dışındaysa sınırlara çekilir.
 */
export function movePlayer(order: Ranking, id: string, newRank: number): string[] {
  const from = indexOf(order, id);
  const rest = order.filter((_, i) => i !== from);
  const to = Math.min(Math.max(newRank, 1), order.length) - 1;
  rest.splice(to, 0, id);
  return rest;
}

/**
 * Kural 5: teklif yapan kazanırsa savunanın sırasına yerleşir, aradakiler (savunan dahil) birer aşağı kayar.
 * Teklif yapan kaybederse sıralama değişmez.
 */
export function applyChallengeResult(
  order: Ranking,
  challengerId: string,
  defenderId: string,
  challengerWon: boolean,
): string[] {
  const c = indexOf(order, challengerId);
  const d = indexOf(order, defenderId);
  if (!challengerWon || c < d) return [...order];
  return movePlayer(order, challengerId, d + 1);
}

/**
 * Kural 6.5 / 6.7 düşürme algoritması:
 * 1. Oyuncular çıkarılır, aradakiler yukarı kayar.
 * 2. Hedef = eski sıra + düşüş (liste sonunu aşarsa son sıra).
 * 3. Hedefi küçük olandan başlayarak yerleştirilir.
 */
export function dropPlayers(order: Ranking, drops: ReadonlyArray<{ id: string; places: number }>): string[] {
  if (drops.length === 0) return [...order];
  const ids = new Set(drops.map((d) => d.id));
  if (ids.size !== drops.length) throw new RankingError('Aynı oyuncu iki kez düşürülemez');

  const targets = drops
    .map((d) => ({ id: d.id, oldIndex: indexOf(order, d.id), target: rankOf(order, d.id) + d.places }))
    // Aynı hedefte eski sırası üstte olan önce yerleşir (göreli sıraları korunur).
    .sort((a, b) => a.target - b.target || a.oldIndex - b.oldIndex);

  const result = order.filter((id) => !ids.has(id));
  for (const t of targets) {
    const at = Math.min(t.target, result.length + 1) - 1;
    result.splice(at, 0, t.id);
  }
  return result;
}

/** Oyuncuyu sıralamadan çıkarır (silme, pasif); alttakiler birer yukarı kayar. */
export function removePlayer(order: Ranking, id: string): string[] {
  indexOf(order, id);
  return order.filter((x) => x !== id);
}

/** Yeni oyuncuyu ekler (Kural 7.0). Varsayılan: son sıra. */
export function insertPlayer(order: Ranking, id: string, rank?: number): string[] {
  if (order.includes(id)) throw new RankingError(`Oyuncu zaten sıralamada: ${id}`);
  const result = [...order];
  const at = rank === undefined ? result.length : Math.min(Math.max(rank, 1), result.length + 1) - 1;
  result.splice(at, 0, id);
  return result;
}

/** Sıra değişimlerini döndürür (rank_history kaydı için). */
export function diffRanks(before: Ranking, after: Ranking): Array<{ id: string; from: number | null; to: number | null }> {
  const changes: Array<{ id: string; from: number | null; to: number | null }> = [];
  const all = new Set([...before, ...after]);
  for (const id of all) {
    const from = before.indexOf(id);
    const to = after.indexOf(id);
    if (from !== to) changes.push({ id, from: from < 0 ? null : from + 1, to: to < 0 ? null : to + 1 });
  }
  return changes;
}
