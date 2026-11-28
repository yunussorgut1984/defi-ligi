import { describe, expect, it } from 'vitest';
import {
  applyChallengeResult,
  diffRanks,
  dropPlayers,
  insertPlayer,
  movePlayer,
  rankOf,
  removePlayer,
} from '../ranking';

/** p1..pN sıralaması */
const ladder = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('Kural 5: teklif sonucu', () => {
  it('45. sıradaki 38. sıradakini yenerse 38. olur, 38–44 birer aşağı kayar', () => {
    const after = applyChallengeResult(ladder(100), 'p45', 'p38', true);
    expect(rankOf(after, 'p45')).toBe(38);
    for (let r = 38; r <= 44; r++) expect(rankOf(after, `p${r}`)).toBe(r + 1);
    expect(rankOf(after, 'p37')).toBe(37);
    expect(rankOf(after, 'p46')).toBe(46);
    expect(after).toHaveLength(100);
  });

  it('teklif yapan kaybederse sıralama değişmez', () => {
    const before = ladder(100);
    expect(applyChallengeResult(before, 'p45', 'p38', false)).toEqual(before);
  });

  it('girdiyi değiştirmez', () => {
    const before = ladder(10);
    const copy = [...before];
    applyChallengeResult(before, 'p5', 'p2', true);
    expect(before).toEqual(copy);
  });
});

describe('Kural 6.5 / 6.7: sıra düşürme', () => {
  it('30. ve 35. sıradakiler 10 düşünce 40. ve 45. olur', () => {
    const after = dropPlayers(ladder(100), [
      { id: 'p30', places: 10 },
      { id: 'p35', places: 10 },
    ]);
    expect(rankOf(after, 'p30')).toBe(40);
    expect(rankOf(after, 'p35')).toBe(45);
    // 31–34 bir yukarı, 36–40 iki yukarı (iki boşluk), 41–45 bir yukarı (p30 araya girdi)
    expect(rankOf(after, 'p31')).toBe(30);
    expect(rankOf(after, 'p36')).toBe(34);
    expect(rankOf(after, 'p40')).toBe(38);
    expect(rankOf(after, 'p41')).toBe(39);
    expect(rankOf(after, 'p46')).toBe(46);
    expect(new Set(after).size).toBe(100);
  });

  it('liste sonunu aşarsa son sıraya düşer', () => {
    const after = dropPlayers(ladder(100), [{ id: 'p95', places: 10 }]);
    expect(rankOf(after, 'p95')).toBe(100);
    expect(rankOf(after, 'p100')).toBe(99);
  });

  it('son sıradaki oyuncu daha fazla düşmez', () => {
    const before = ladder(100);
    expect(dropPlayers(before, [{ id: 'p100', places: 2 }])).toEqual(before);
  });

  it('sondaki iki kırmızı oyuncu göreli sıralarını korur', () => {
    const before = ladder(100);
    expect(
      dropPlayers(before, [
        { id: 'p99', places: 2 },
        { id: 'p100', places: 2 },
      ]),
    ).toEqual(before);
  });

  it('aynı oyuncu iki kez düşürülemez', () => {
    expect(() => dropPlayers(ladder(5), [{ id: 'p1', places: 1 }, { id: 'p1', places: 2 }])).toThrow();
  });
});

describe('Yönetici işlemleri (Kural 7)', () => {
  it('oyuncuyu istenen sıraya taşır, sıralama kesintisiz kalır', () => {
    const after = movePlayer(ladder(10), 'p9', 2);
    expect(after).toEqual(['p1', 'p9', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p10']);
    expect(movePlayer(ladder(5), 'p1', 5)).toEqual(['p2', 'p3', 'p4', 'p5', 'p1']);
  });

  it('silinen oyuncunun altındakiler yukarı kayar', () => {
    expect(removePlayer(ladder(4), 'p2')).toEqual(['p1', 'p3', 'p4']);
  });

  it('yeni oyuncu varsayılan son sıraya, istenirse seçilen sıraya eklenir', () => {
    expect(insertPlayer(ladder(3), 'yeni')).toEqual(['p1', 'p2', 'p3', 'yeni']);
    expect(insertPlayer(ladder(3), 'yeni', 2)).toEqual(['p1', 'yeni', 'p2', 'p3']);
    expect(() => insertPlayer(ladder(3), 'p1')).toThrow();
  });

  it('diffRanks yalnızca değişen sıraları döndürür', () => {
    const before = ladder(5);
    const after = applyChallengeResult(before, 'p4', 'p2', true);
    expect(diffRanks(before, after)).toEqual([
      { id: 'p2', from: 2, to: 3 },
      { id: 'p3', from: 3, to: 4 },
      { id: 'p4', from: 4, to: 2 },
    ]);
  });
});
