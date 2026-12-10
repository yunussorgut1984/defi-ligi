/**
 * Oyuncu istatistikleri, form, rozetler, lig akışı ve yönetici lig istatistikleri.
 * Saf fonksiyonlar (UI ve veritabanından bağımsız); veri `challenges` ve `rank_history` tablolarından gelir.
 * Bu hesaplar lig kuralı değildir, sıralamayı etkilemez; yalnızca gösterim içindir.
 */
import { toIstanbul } from '../rules/time';

/** İstatistik için gereken maç alanları (challenges satırının alt kümesi). */
export interface MatchLike {
  id: string;
  challenger_id: string;
  defender_id: string;
  status: string;
  /** [teklif yapan, savunan] çiftleri halinde düz dizi */
  sets: number[] | null;
  winner_id: string | null;
  result_type: string | null;
  resolved_at: string | null;
  sent_at?: string;
  season_start_year?: number | null;
}

export interface RankHistoryLike {
  player_id: string;
  old_rank: number | null;
  new_rank: number | null;
  reason: string;
  challenge_id: string | null;
  created_at: string;
}

export type FormResult = 'G' | 'M';

const isDone = (m: MatchLike) => m.status === 'tamamlandi';
const involves = (m: MatchLike, pid: string) => m.challenger_id === pid || m.defender_id === pid;
const time = (s: string | null | undefined) => (s ? new Date(s).getTime() : 0);

/** Oyuncunun tamamlanmış maçları, en yeniden eskiye. */
export function playerMatches(matches: readonly MatchLike[], pid: string): MatchLike[] {
  return matches.filter((m) => isDone(m) && involves(m, pid)).sort((a, b) => time(b.resolved_at) - time(a.resolved_at));
}

/** Çifte hükmende (6.5) kazanan yoktur: iki oyuncu da mağlup sayılır. */
export function resultFor(m: MatchLike, pid: string): FormResult {
  return m.winner_id === pid ? 'G' : 'M';
}

/** Son N maçın sonucu, en yeni solda. */
export function recentForm(matches: readonly MatchLike[], pid: string, n = 5): FormResult[] {
  return playerMatches(matches, pid)
    .slice(0, n)
    .map((m) => resultFor(m, pid));
}

/** Oyuncunun bakış açısından set çiftleri: [kendisi, rakip]. */
export function setsFor(m: MatchLike, pid: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (!m.sets) return out;
  const challenger = m.challenger_id === pid;
  for (let i = 0; i + 1 < m.sets.length; i += 2) {
    const [c, d] = [m.sets[i], m.sets[i + 1]];
    out.push(challenger ? [c, d] : [d, c]);
  }
  return out;
}

export interface PlayerStats {
  played: number;
  wins: number;
  losses: number;
  /** Galibiyet yüzdesi (0-100), maç yoksa null */
  winPct: number | null;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  /** Şu anki seri: pozitif = üst üste galibiyet, negatif = üst üste mağlubiyet */
  currentStreak: number;
  longestWinStreak: number;
}

export function playerStats(matches: readonly MatchLike[], pid: string): PlayerStats {
  const mine = playerMatches(matches, pid);
  let wins = 0;
  let setsWon = 0;
  let setsLost = 0;
  let gamesWon = 0;
  let gamesLost = 0;
  for (const m of mine) {
    if (m.winner_id === pid) wins++;
    for (const [a, b] of setsFor(m, pid)) {
      gamesWon += a;
      gamesLost += b;
      if (a > b) setsWon++;
      else setsLost++;
    }
  }

  // Seriler: eskiden yeniye
  let longest = 0;
  let run = 0;
  for (const m of [...mine].reverse()) {
    run = m.winner_id === pid ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (const m of mine) {
    const r = resultFor(m, pid);
    if (current === 0) current = r === 'G' ? 1 : -1;
    else if (r === 'G' && current > 0) current++;
    else if (r === 'M' && current < 0) current--;
    else break;
  }

  return {
    played: mine.length,
    wins,
    losses: mine.length - wins,
    winPct: mine.length ? Math.round((wins / mine.length) * 100) : null,
    setsWon,
    setsLost,
    gamesWon,
    gamesLost,
    currentStreak: current,
    longestWinStreak: longest,
  };
}

// ---------------------------------------------------------------- rozetler

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  description: string;
}

export const BADGES: readonly Badge[] = [
  { id: 'ilk_mac', emoji: '🎾', title: 'İlk maç', description: 'Ligdeki ilk maçını tamamladı.' },
  { id: 'ilk_galibiyet', emoji: '🥇', title: 'İlk galibiyet', description: 'İlk maçını kazandı.' },
  { id: 'tirmanici', emoji: '🧗', title: 'Tırmanıcı', description: 'Defi kazanıp üst sıraya çıktı.' },
  { id: 'seri_3', emoji: '🔥', title: 'Alev aldı', description: 'Üst üste 3 maç kazandı.' },
  { id: 'seri_5', emoji: '⚡', title: 'Durdurulamaz', description: 'Üst üste 5 maç kazandı.' },
  { id: 'geri_donus', emoji: '💪', title: 'Geri dönüş', description: 'İlk seti kaybettiği bir maçı kazandı.' },
  { id: 'simit', emoji: '🥯', title: 'Simit', description: 'Bir seti 6-0 kazandı.' },
  { id: 'ilk_10', emoji: '🔟', title: 'İlk 10', description: 'Defi kazanarak ilk 10 sıraya girdi.' },
  { id: 'zirve', emoji: '👑', title: 'Zirve', description: 'Defi kazanarak 1. sıraya yükseldi.' },
  { id: 'maratoncu', emoji: '🏃', title: 'Maratoncu', description: '10 maç tamamladı.' },
  { id: 'demir_adam', emoji: '🛡️', title: 'Demir adam', description: '25 maç tamamladı.' },
];

/**
 * Oyuncunun kazandığı rozetler.
 * `history`: oyuncunun sıra geçmişi (İlk 10 / Zirve rozetleri yalnızca defi kazanarak ulaşılan sıradan verilir).
 */
export function earnedBadges(matches: readonly MatchLike[], history: readonly RankHistoryLike[], pid: string): Set<string> {
  const mine = playerMatches(matches, pid);
  const s = playerStats(matches, pid);
  const got = new Set<string>();

  if (s.played >= 1) got.add('ilk_mac');
  if (s.wins >= 1) got.add('ilk_galibiyet');
  if (s.longestWinStreak >= 3) got.add('seri_3');
  if (s.longestWinStreak >= 5) got.add('seri_5');
  if (s.played >= 10) got.add('maratoncu');
  if (s.played >= 25) got.add('demir_adam');

  for (const m of mine) {
    if (m.winner_id !== pid) continue;
    if (m.challenger_id === pid) got.add('tirmanici');
    const sets = setsFor(m, pid);
    if (sets.length > 0 && sets[0][0] < sets[0][1]) got.add('geri_donus');
    if (sets.some(([a, b]) => a === 6 && b === 0)) got.add('simit');
  }

  // Yalnızca defi kazanarak ulaşılan sıralar sayılır (yönetici yerleştirmesi rozet kazandırmaz)
  const ranks = history
    .filter((h) => h.player_id === pid && h.reason === 'defi_galibiyet' && h.new_rank !== null && h.old_rank !== null && h.new_rank < h.old_rank)
    .map((h) => h.new_rank as number);
  const best = ranks.length ? Math.min(...ranks) : null;
  if (best !== null && best <= 10) got.add('ilk_10');
  if (best === 1) got.add('zirve');

  return got;
}

// ---------------------------------------------------------------- lig akışı

export type FeedItem =
  | {
      kind: 'mac';
      at: string;
      match: MatchLike;
      /** Kazanan teklif yapansa çıktığı sıra */
      newRank: number | null;
    }
  | { kind: 'katildi'; at: string; playerId: string; rank: number };

/**
 * Lig akışı: tamamlanan maçlar ve lige katılan oyuncular, en yeniden eskiye.
 * İptal edilen teklifler ve yönetici sıra işlemleri akışta gösterilmez.
 */
export function buildFeed(matches: readonly MatchLike[], history: readonly RankHistoryLike[], limit = 50): FeedItem[] {
  const climbed = new Map<string, number>();
  for (const h of history) {
    if (h.reason === 'defi_galibiyet' && h.challenge_id && h.new_rank !== null) {
      const m = matches.find((x) => x.id === h.challenge_id);
      if (m && m.challenger_id === h.player_id) climbed.set(h.challenge_id, h.new_rank);
    }
  }

  const items: FeedItem[] = [];
  for (const m of matches) {
    if (!isDone(m) || !m.resolved_at) continue;
    items.push({ kind: 'mac', at: m.resolved_at, match: m, newRank: climbed.get(m.id) ?? null });
  }
  for (const h of history) {
    if ((h.reason === 'yonetici_onay' || h.reason === 'yonetici_ekle') && h.old_rank === null && h.new_rank !== null) {
      items.push({ kind: 'katildi', at: h.created_at, playerId: h.player_id, rank: h.new_rank });
    }
  }
  return items.sort((a, b) => time(b.at) - time(a.at)).slice(0, limit);
}

// ---------------------------------------------------------------- yükselenler

/** Türkiye saatine göre içinde bulunulan ayın ilk anı. */
export function monthStart(now: Date): Date {
  const p = toIstanbul(now);
  return new Date(Date.UTC(p.year, p.month - 1, 1) - 3 * 3600 * 1000);
}

export interface Mover {
  playerId: string;
  from: number;
  to: number;
  /** Kazanılan sıra (pozitif = yükseldi) */
  gain: number;
}

/**
 * `since` tarihinden bu yana sıra değişimi: dönemin başındaki sıra (o tarihten sonraki ilk kaydın eski sırası)
 * ile şu anki sıra karşılaştırılır. Yalnızca şu an sıralamada olan ve dönem başında da sıralamada olan oyuncular.
 */
export function rankMovers(
  history: readonly RankHistoryLike[],
  current: ReadonlyArray<{ id: string; rank: number | null }>,
  since: Date,
): Mover[] {
  const first = new Map<string, RankHistoryLike>();
  for (const h of [...history].sort((a, b) => time(a.created_at) - time(b.created_at))) {
    if (time(h.created_at) < since.getTime()) continue;
    if (!first.has(h.player_id)) first.set(h.player_id, h);
  }
  const out: Mover[] = [];
  for (const p of current) {
    const h = first.get(p.id);
    if (p.rank === null || !h || h.old_rank === null) continue;
    const gain = h.old_rank - p.rank;
    if (gain !== 0) out.push({ playerId: p.id, from: h.old_rank, to: p.rank, gain });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

// ---------------------------------------------------------------- yönetici lig istatistikleri

export interface LeagueStats {
  completed: number;
  normal: number;
  /** 6.1 + 6.2: reddedilen veya cevapsız kalan teklifler */
  forfeits: number;
  forfeitRejected: number;
  forfeitNoAnswer: number;
  /** 6.5: süresinde oynanmayan maçlar */
  doubleForfeits: number;
  adminDecisions: number;
  cancelled: number;
  /** Tamamlananlar içinde hükmen + çifte hükmen oranı (0-100) */
  forfeitPct: number | null;
  /** Ay (YYYY-MM, Türkiye saati) → tamamlanan maç sayısı, eskiden yeniye */
  perMonth: Array<{ month: string; count: number }>;
  /** En çok maç yapan oyuncular */
  mostActive: Array<{ playerId: string; played: number; wins: number }>;
  /** Bu dönemde hiç maç yapmamış, sıralamadaki oyuncular */
  inactive: string[];
}

export function leagueStats(
  matches: readonly MatchLike[],
  ladder: ReadonlyArray<{ id: string }>,
  topN = 5,
): LeagueStats {
  const done = matches.filter(isDone);
  const count = (t: string) => done.filter((m) => m.result_type === t).length;
  const forfeitRejected = count('hukmen_red');
  const forfeitNoAnswer = count('hukmen_cevapsiz');
  const doubleForfeits = count('cifte_hukmen');

  const months = new Map<string, number>();
  for (const m of done) {
    if (!m.resolved_at) continue;
    const p = toIstanbul(new Date(m.resolved_at));
    const key = `${p.year}-${String(p.month).padStart(2, '0')}`;
    months.set(key, (months.get(key) ?? 0) + 1);
  }

  const per = new Map<string, { played: number; wins: number }>();
  for (const m of done) {
    for (const pid of [m.challenger_id, m.defender_id]) {
      const s = per.get(pid) ?? { played: 0, wins: 0 };
      s.played++;
      if (m.winner_id === pid) s.wins++;
      per.set(pid, s);
    }
  }

  return {
    completed: done.length,
    normal: count('normal'),
    forfeits: forfeitRejected + forfeitNoAnswer,
    forfeitRejected,
    forfeitNoAnswer,
    doubleForfeits,
    adminDecisions: count('yonetici'),
    cancelled: matches.filter((m) => m.status === 'iptal').length,
    forfeitPct: done.length ? Math.round(((forfeitRejected + forfeitNoAnswer + doubleForfeits) / done.length) * 100) : null,
    perMonth: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, c]) => ({ month, count: c })),
    mostActive: [...per.entries()]
      .map(([playerId, s]) => ({ playerId, ...s }))
      .sort((a, b) => b.played - a.played || b.wins - a.wins)
      .slice(0, topN),
    inactive: ladder.filter((p) => !per.has(p.id)).map((p) => p.id),
  };
}
