/**
 * Lig ayarları. Varsayılanlar CLAUDE.md'deki kurallardır; canlıda
 * `league_settings` tablosundan okunur ve yönetici değiştirebilir.
 */
export interface LeagueSettings {
  /** Teklif yapılabilecek en uzak sıra farkı (Kural 2). */
  challengeRange: number;
  /** Teklife cevap için ertesi gün saat (Kural 6.1) ve maç sonrası bekleme bitişi (6.6). */
  responseHour: number;
  /** Kabul edilen maçın oynanma süresi, kabul günü dahil (Kural 6.5). */
  playDays: number;
  /** 4 gün kuralı ihlalinde düşülen sıra (Kural 6.5). */
  noShowPenalty: number;
  /** Sezon başına tatil hakkı (Kural 6.7). */
  vacationsPerSeason: number;
  /** Bir tatilin gün sayısı (Kural 6.7). */
  vacationDays: number;
  /** Kırmızıya girerken düşülen sıra (Kural 6.7). */
  redInitialDrop: number;
  /** Kırmızıdayken her Pazar düşülen sıra (Kural 6.7). */
  redWeeklyDrop: number;
  /** Sezon başlangıç ayı, 1-12 (Kural 6.8). */
  seasonStartMonth: number;
  /** Sezon bitiş ayı, 1-12 (Kural 6.8). */
  seasonEndMonth: number;
  /** Sezonun son kaç günü teklif yapılamaz (Kural 6.8). */
  endOfSeasonBlackoutDays: number;
}

export const DEFAULT_SETTINGS: LeagueSettings = {
  challengeRange: 10,
  responseHour: 10,
  playDays: 4,
  noShowPenalty: 10,
  vacationsPerSeason: 2,
  vacationDays: 5,
  redInitialDrop: 10,
  redWeeklyDrop: 2,
  seasonStartMonth: 11,
  seasonEndMonth: 6,
  endOfSeasonBlackoutDays: 4,
};
