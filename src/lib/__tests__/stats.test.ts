import { describe, expect, it } from 'vitest';
import {
  buildFeed,
  earnedBadges,
  leagueStats,
  monthStart,
  playerStats,
  rankMovers,
  recentForm,
  type MatchLike,
  type RankHistoryLike,
} from '../stats';

let n = 0;
function match(p: Partial<MatchLike> & { c: string; d: string; w: string | null; at: string }): MatchLike {
  n++;
  return {
    id: p.id ?? `m${n}`,
    challenger_id: p.c,
    defender_id: p.d,
    status: p.status ?? 'tamamlandi',
    sets: p.sets ?? null,
    winner_id: p.w,
    result_type: p.result_type ?? 'normal',
    resolved_at: p.at,
  };
}

const hist = (player_id: string, old_rank: number | null, new_rank: number | null, created_at: string, reason = 'defi_galibiyet', challenge_id: string | null = null): RankHistoryLike => ({
  player_id,
  old_rank,
  new_rank,
  reason,
  challenge_id,
  created_at,
});

describe('form ve istatistik', () => {
  const ms = [
    match({ c: 'A', d: 'B', w: 'A', sets: [6, 4, 6, 3], at: '2026-11-02T10:00:00Z' }),
    match({ c: 'A', d: 'C', w: 'C', sets: [4, 6, 6, 7], at: '2026-11-05T10:00:00Z' }),
    match({ c: 'D', d: 'A', w: 'A', sets: [6, 3, 4, 6, 5, 7], at: '2026-11-08T10:00:00Z' }),
    match({ c: 'A', d: 'E', w: 'A', result_type: 'hukmen_red', at: '2026-11-10T10:00:00Z' }),
    match({ c: 'A', d: 'F', w: 'X', status: 'iptal', at: '2026-11-11T10:00:00Z' }),
  ];

  it('son maçlar en yeni solda; iptal sayılmaz', () => {
    expect(recentForm(ms, 'A')).toEqual(['G', 'G', 'M', 'G']);
    expect(recentForm(ms, 'A', 2)).toEqual(['G', 'G']);
  });

  it('set ve oyun sayıları oyuncunun bakışından (savunanken ters çevrilir)', () => {
    const s = playerStats(ms, 'A');
    expect(s).toMatchObject({ played: 4, wins: 3, losses: 1, winPct: 75 });
    // A-B: 6-4 6-3 | A-C: 4-6 6-7 | D-A (A savunan): 3-6 6-4 7-5 → A: 2 set kazandı 1 kaybetti
    expect(s.setsWon).toBe(2 + 0 + 2);
    expect(s.setsLost).toBe(0 + 2 + 1);
    expect(s.gamesWon).toBe(12 + 10 + 16);
    expect(s.gamesLost).toBe(7 + 13 + 15);
  });

  it('seriler', () => {
    const s = playerStats(ms, 'A');
    expect(s.currentStreak).toBe(2);
    expect(s.longestWinStreak).toBe(2);
    expect(playerStats(ms, 'C').currentStreak).toBe(1);
    expect(playerStats(ms, 'B').currentStreak).toBe(-1);
  });

  it('çifte hükmen iki oyuncu için de mağlubiyettir', () => {
    const m = [match({ c: 'A', d: 'B', w: null, result_type: 'cifte_hukmen', at: '2026-11-02T10:00:00Z' })];
    expect(recentForm(m, 'A')).toEqual(['M']);
    expect(recentForm(m, 'B')).toEqual(['M']);
  });

  it('maçı olmayan oyuncu', () => {
    expect(playerStats([], 'Z')).toMatchObject({ played: 0, winPct: null, currentStreak: 0, longestWinStreak: 0 });
  });
});

describe('rozetler', () => {
  it('maç ve sıra geçmişinden hesaplanır', () => {
    const ms = [
      match({ c: 'A', d: 'B', w: 'A', sets: [3, 6, 6, 0, 6, 4], at: '2026-11-02T10:00:00Z' }),
      match({ c: 'C', d: 'A', w: 'A', sets: [4, 6, 4, 6], at: '2026-11-03T10:00:00Z' }),
      match({ c: 'A', d: 'D', w: 'A', result_type: 'hukmen_cevapsiz', at: '2026-11-04T10:00:00Z' }),
    ];
    const got = earnedBadges(ms, [hist('A', 12, 9, '2026-11-02T10:00:00Z')], 'A');
    expect([...got].sort()).toEqual(['geri_donus', 'ilk_10', 'ilk_galibiyet', 'ilk_mac', 'seri_3', 'simit', 'tirmanici'].sort());
    expect(got.has('zirve')).toBe(false);
  });

  it('savunurken kazanmak tırmanıcı rozeti vermez', () => {
    const ms = [match({ c: 'B', d: 'A', w: 'A', sets: [4, 6, 4, 6], at: '2026-11-02T10:00:00Z' })];
    expect(earnedBadges(ms, [], 'A').has('tirmanici')).toBe(false);
  });

  it('zirve ve ilk 10 yalnızca defi kazanarak; yönetici yerleştirmesi sayılmaz', () => {
    const byAdmin = [hist('A', null, 1, '2026-11-01T10:00:00Z', 'yonetici_onay'), hist('A', 5, 1, '2026-11-02T10:00:00Z', 'yonetici_tasima')];
    expect(earnedBadges([], byAdmin, 'A').size).toBe(0);
    // Başkası defiyi kazanınca bir sıra aşağı kayma (defi_galibiyet ama sıra kaybı) da sayılmaz
    expect(earnedBadges([], [hist('A', 9, 10, '2026-11-02T10:00:00Z')], 'A').has('ilk_10')).toBe(false);
    const won = earnedBadges([], [hist('A', 2, 1, '2026-11-03T10:00:00Z')], 'A');
    expect(won.has('zirve')).toBe(true);
    expect(won.has('ilk_10')).toBe(true);
  });

  it('maçı olmayan oyuncunun rozeti yok', () => {
    expect(earnedBadges([], [], 'A').size).toBe(0);
  });
});

describe('lig akışı', () => {
  it('maçlar ve katılımlar en yeniden eskiye; kazanan teklif yapanın yeni sırası eklenir', () => {
    const m1 = match({ id: 'x1', c: 'A', d: 'B', w: 'A', sets: [6, 4, 6, 4], at: '2026-11-03T10:00:00Z' });
    const m2 = match({ id: 'x2', c: 'C', d: 'D', w: 'D', sets: [4, 6, 4, 6], at: '2026-11-04T10:00:00Z' });
    const m3 = match({ id: 'x3', c: 'E', d: 'F', w: 'E', status: 'iptal', at: '2026-11-05T10:00:00Z' });
    const h = [
      hist('A', 15, 12, '2026-11-03T10:00:00Z', 'defi_galibiyet', 'x1'),
      hist('B', 12, 13, '2026-11-03T10:00:00Z', 'defi_galibiyet', 'x1'),
      hist('N', null, 30, '2026-11-06T10:00:00Z', 'yonetici_onay'),
      hist('K', 5, 7, '2026-11-07T10:00:00Z', 'yonetici_tasima'),
    ];
    const feed = buildFeed([m1, m2, m3], h);
    expect(feed.map((f) => (f.kind === 'mac' ? f.match.id : `katildi:${f.playerId}`))).toEqual(['katildi:N', 'x2', 'x1']);
    const x1 = feed.find((f) => f.kind === 'mac' && f.match.id === 'x1');
    expect(x1 && x1.kind === 'mac' && x1.newRank).toBe(12);
    const x2 = feed.find((f) => f.kind === 'mac' && f.match.id === 'x2');
    expect(x2 && x2.kind === 'mac' && x2.newRank).toBeNull();
  });
});

describe('ayın yükselenleri', () => {
  it('ay başı Türkiye saatine göre', () => {
    // 1 Aralık 01:00 İstanbul = 30 Kasım 22:00 UTC → ay Aralık
    expect(monthStart(new Date('2026-11-30T22:00:00Z')).toISOString()).toBe('2026-11-30T21:00:00.000Z');
    expect(monthStart(new Date('2026-12-10T12:00:00Z')).toISOString()).toBe('2026-11-30T21:00:00.000Z');
  });

  it('dönem başındaki sıra ile şu anki sıra karşılaştırılır', () => {
    const since = new Date('2026-12-01T00:00:00+03:00');
    const h = [
      hist('A', 20, 18, '2026-11-20T10:00:00Z'), // dönem öncesi, sayılmaz
      hist('A', 18, 14, '2026-12-03T10:00:00Z'),
      hist('A', 14, 10, '2026-12-08T10:00:00Z'),
      hist('B', 14, 15, '2026-12-03T10:00:00Z'),
      hist('N', null, 30, '2026-12-04T10:00:00Z', 'yonetici_onay'), // yeni katılan, sayılmaz
    ];
    const movers = rankMovers(h, [{ id: 'A', rank: 10 }, { id: 'B', rank: 16 }, { id: 'N', rank: 30 }, { id: 'C', rank: 3 }], since);
    expect(movers).toEqual([
      { playerId: 'A', from: 18, to: 10, gain: 8 },
      { playerId: 'B', from: 14, to: 16, gain: -2 },
    ]);
  });
});

describe('yönetici lig istatistikleri', () => {
  it('sonuç tipleri, aylık sayılar, en aktifler ve hiç oynamayanlar', () => {
    const ms = [
      match({ c: 'A', d: 'B', w: 'A', at: '2026-11-02T10:00:00Z' }),
      match({ c: 'A', d: 'C', w: 'C', at: '2026-11-30T22:30:00Z' }), // İstanbul'da 1 Aralık
      match({ c: 'D', d: 'A', w: 'D', result_type: 'hukmen_red', at: '2026-12-02T10:00:00Z' }),
      match({ c: 'B', d: 'C', w: null, result_type: 'cifte_hukmen', at: '2026-12-03T10:00:00Z' }),
      match({ c: 'B', d: 'D', w: 'B', result_type: 'hukmen_cevapsiz', at: '2026-12-04T10:00:00Z' }),
      match({ c: 'E', d: 'D', w: null, status: 'iptal', result_type: null, at: '2026-12-05T10:00:00Z' }),
    ];
    const s = leagueStats(ms, [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }, { id: 'E' }, { id: 'F' }], 2);
    expect(s).toMatchObject({
      completed: 5,
      normal: 2,
      forfeits: 2,
      forfeitRejected: 1,
      forfeitNoAnswer: 1,
      doubleForfeits: 1,
      cancelled: 1,
      forfeitPct: 60,
    });
    expect(s.perMonth).toEqual([
      { month: '2026-11', count: 1 },
      { month: '2026-12', count: 4 },
    ]);
    expect(s.mostActive).toEqual([
      { playerId: 'A', played: 3, wins: 1 },
      { playerId: 'B', played: 3, wins: 1 },
    ]);
    expect(s.inactive).toEqual(['E', 'F']);
  });
});
