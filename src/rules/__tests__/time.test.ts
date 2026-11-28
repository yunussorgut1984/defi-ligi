import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS as S } from '../settings';
import {
  currentSeason,
  isChallengeWindowOpen,
  isOffSeason,
  istanbulDate,
  nextWeeklyDrop,
  playDeadline,
  responseDeadline,
  toIstanbul,
  vacationEnd,
  waitingPeriodEnd,
} from '../time';

const ist = (d: Date) => {
  const p = toIstanbul(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')} ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
};

describe('Kural 6.1: cevap süresi ertesi gün 10:00', () => {
  it('Pazartesi 22:30 → Salı 10:00', () => {
    // 30 Kasım 2026 Pazartesi
    expect(ist(responseDeadline(istanbulDate(2026, 11, 30, 22, 30), S))).toBe('2026-12-01 10:00');
  });
  it('Pazartesi 08:00 → yine Salı 10:00', () => {
    expect(ist(responseDeadline(istanbulDate(2026, 11, 30, 8, 0), S))).toBe('2026-12-01 10:00');
  });
  it('İstanbul gece yarısından sonra (UTC hâlâ önceki gün) doğru günü kullanır', () => {
    // İstanbul 1 Aralık 01:30 = UTC 30 Kasım 22:30
    expect(ist(responseDeadline(istanbulDate(2026, 12, 1, 1, 30), S))).toBe('2026-12-02 10:00');
  });
  it('ay ve yıl geçişi', () => {
    expect(ist(responseDeadline(istanbulDate(2026, 12, 31, 15, 0), S))).toBe('2027-01-01 10:00');
  });
});

describe('Kural 6.5: kabul günü dahil 4 gün', () => {
  it('Pazartesi kabul → Perşembe 23:59', () => {
    const d = playDeadline(istanbulDate(2026, 11, 30, 18, 0), S);
    expect(ist(d)).toBe('2026-12-03 23:59');
    expect(toIstanbul(d).weekday).toBe(4);
  });
});

describe('Kural 6.6: maç sonrası bekleme', () => {
  it('sonuç günü + 1 gün 10:00', () => {
    expect(ist(waitingPeriodEnd(istanbulDate(2026, 12, 5, 20, 0), S))).toBe('2026-12-06 10:00');
  });
});

describe('Kural 6.7: tatil 5 gün', () => {
  it('Pazartesi başlayan tatil Cuma 23:59 biter', () => {
    expect(ist(vacationEnd(istanbulDate(2026, 11, 30, 9, 0), S))).toBe('2026-12-04 23:59');
  });
});

describe('Kural 6.7: haftalık kırmızı düşüşü Pazar 23:59', () => {
  it('Çarşamba → aynı haftanın Pazarı', () => {
    expect(ist(nextWeeklyDrop(istanbulDate(2026, 12, 2, 12, 0)))).toBe('2026-12-06 23:59');
  });
  it('Pazar 23:59 sonrası → bir sonraki Pazar', () => {
    expect(ist(nextWeeklyDrop(istanbulDate(2026, 12, 6, 23, 59, 30)))).toBe('2026-12-13 23:59');
  });
  it('Pazar öğlen → aynı gün 23:59', () => {
    expect(ist(nextWeeklyDrop(istanbulDate(2026, 12, 6, 12, 0)))).toBe('2026-12-06 23:59');
  });
});

describe('Kural 6.8: sezon (Kasım–Haziran) ve son 4 gün', () => {
  it('Kasım ve Haziran sezon içi, Temmuz–Ekim sezon arası', () => {
    expect(currentSeason(istanbulDate(2026, 11, 1, 0, 0), S)?.startYear).toBe(2026);
    expect(currentSeason(istanbulDate(2027, 6, 30, 23, 59), S)?.startYear).toBe(2026);
    expect(isOffSeason(istanbulDate(2027, 7, 1, 0, 0), S)).toBe(true);
    expect(isOffSeason(istanbulDate(2026, 10, 31, 23, 59), S)).toBe(true);
    expect(isOffSeason(istanbulDate(2027, 2, 15), S)).toBe(false);
  });

  it('son 4 gün (27–30 Haziran) teklif yapılamaz', () => {
    expect(isChallengeWindowOpen(istanbulDate(2027, 6, 26, 23, 59), S)).toBe(true);
    expect(isChallengeWindowOpen(istanbulDate(2027, 6, 27, 0, 0), S)).toBe(false);
    expect(isChallengeWindowOpen(istanbulDate(2027, 6, 30, 12, 0), S)).toBe(false);
    expect(isChallengeWindowOpen(istanbulDate(2027, 8, 1), S)).toBe(false);
    expect(isChallengeWindowOpen(istanbulDate(2026, 11, 1, 0, 0), S)).toBe(true);
  });

  it('26 Haziran teklifi sezon içinde kapanır', () => {
    const sent = istanbulDate(2027, 6, 26, 23, 0);
    const respond = responseDeadline(sent, S);
    expect(ist(respond)).toBe('2027-06-27 10:00');
    expect(ist(playDeadline(respond, S))).toBe('2027-06-30 23:59');
  });
});
