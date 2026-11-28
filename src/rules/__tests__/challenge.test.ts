import { describe, expect, it } from 'vitest';
import { canEnterRed, canExitRed, canScheduleVacation, vacationStartDecision, shouldApplyWeeklyRedDrop } from '../absence';
import { canChallenge, canReject, eligibleTargets, type PlayerState } from '../challenge';
import { DEFAULT_SETTINGS as S } from '../settings';
import { istanbulDate } from '../time';

const NOW = istanbulDate(2026, 12, 2, 12, 0); // sezon içi
const player = (rank: number, extra: Partial<PlayerState> = {}): PlayerState => ({
  id: `p${rank}`,
  status: 'aktif',
  rank,
  hasOpenChallenge: false,
  waitingUntil: null,
  ...extra,
});
const code = (r: ReturnType<typeof canChallenge>) => (r.ok ? 'ok' : r.code);

describe('Kural 2: 1–10 sıra yukarı', () => {
  it('45. sıradaki 35–44 arasına teklif yapabilir', () => {
    for (let r = 35; r <= 44; r++) expect(code(canChallenge(player(45), player(r), NOW, S))).toBe('ok');
  });
  it('11 sıra yukarı, aşağı ve kendine yapılamaz', () => {
    expect(code(canChallenge(player(45), player(34), NOW, S))).toBe('too_far');
    expect(code(canChallenge(player(45), player(46), NOW, S))).toBe('not_above');
    expect(code(canChallenge(player(45), player(45), NOW, S))).toBe('self');
  });
  it('uygun rakip listesi', () => {
    const all = Array.from({ length: 100 }, (_, i) => player(i + 1));
    expect(eligibleTargets(player(5), all, NOW, S).map((p) => p.rank)).toEqual([1, 2, 3, 4]);
    expect(eligibleTargets(player(45), all, NOW, S)).toHaveLength(10);
  });
});

describe('Kural 6.4: tek açık teklif (gönderilen veya alınan)', () => {
  it('açık teklifi olan teklif gönderemez', () => {
    expect(code(canChallenge(player(45, { hasOpenChallenge: true }), player(40), NOW, S))).toBe('challenger_busy');
  });
  it('teklif almış oyuncuya kimse teklif yapamaz', () => {
    expect(code(canChallenge(player(45), player(40, { hasOpenChallenge: true }), NOW, S))).toBe('defender_busy');
  });
});

describe('Kural 6.6: maç sonrası bekleme', () => {
  const until = istanbulDate(2026, 12, 3, 10, 0);
  it('bekleme süresinde teklif gönderemez, sonra gönderebilir', () => {
    expect(code(canChallenge(player(45, { waitingUntil: until }), player(40), NOW, S))).toBe('challenger_waiting');
    expect(code(canChallenge(player(45, { waitingUntil: until }), player(40), istanbulDate(2026, 12, 3, 10, 0), S))).toBe('ok');
  });
  it('bekleme süresindeki oyuncuya teklif yapılabilir', () => {
    expect(code(canChallenge(player(45), player(40, { waitingUntil: until }), NOW, S))).toBe('ok');
  });
  it('bekleme süresinde gelen teklif reddedilemez', () => {
    expect(canReject(NOW, until)).toBe(false);
    expect(canReject(istanbulDate(2026, 12, 3, 11, 0), until)).toBe(true);
    expect(canReject(NOW, null)).toBe(true);
  });
});

describe('Kural 6.7: tatil ve kırmızı', () => {
  it('tatildeki veya kırmızıdaki oyuncuya teklif yapılamaz, onlar da gönderemez', () => {
    for (const status of ['tatilde', 'kirmizi', 'pasif', 'onay_bekliyor'] as const) {
      expect(code(canChallenge(player(45), player(40, { status }), NOW, S))).toBe('defender_unavailable');
      expect(code(canChallenge(player(45, { status }), player(40), NOW, S))).toBe('challenger_inactive');
    }
  });
  it('sezonda 2 tatil hakkı', () => {
    expect(canScheduleVacation(player(10), 0, false, NOW, NOW, S).ok).toBe(true);
    expect(canScheduleVacation(player(10), 1, false, NOW, NOW, S).ok).toBe(true);
    expect(canScheduleVacation(player(10), 2, false, NOW, NOW, S)).toMatchObject({ ok: false, code: 'no_rights' });
  });
  it('açık teklifi varken kırmızıya geçilemez', () => {
    expect(canEnterRed(player(10, { hasOpenChallenge: true }), NOW, S).ok).toBe(false);
  });
  it('tatil ileri tarihe planlanabilir; geçmiş gün, sezon dışı ve ikinci plan olmaz', () => {
    const dec15 = istanbulDate(2026, 12, 15);
    expect(canScheduleVacation(player(10), 0, false, dec15, NOW, S).ok).toBe(true);
    expect(canScheduleVacation(player(10, { hasOpenChallenge: true }), 0, false, dec15, NOW, S).ok).toBe(true);
    expect(canScheduleVacation(player(10), 0, false, istanbulDate(2026, 12, 1), NOW, S)).toMatchObject({ code: 'past_date' });
    expect(canScheduleVacation(player(10), 0, false, istanbulDate(2027, 7, 5), NOW, S)).toMatchObject({ code: 'off_season' });
    expect(canScheduleVacation(player(10), 1, true, dec15, NOW, S)).toMatchObject({ code: 'already_planned' });
  });
  it('tatil günü gelince açık maç yoksa başlar, varsa ertelenir', () => {
    const dec15 = istanbulDate(2026, 12, 15);
    expect(vacationStartDecision(dec15, false, istanbulDate(2026, 12, 14, 23, 0), S)).toEqual({ action: 'wait' });
    expect(vacationStartDecision(dec15, true, istanbulDate(2026, 12, 15, 0, 1), S)).toEqual({ action: 'delay' });
    const started = vacationStartDecision(dec15, false, istanbulDate(2026, 12, 15, 0, 1), S);
    expect(started.action).toBe('start');
    if (started.action === 'start') expect(started.endsAt).toEqual(istanbulDate(2026, 12, 19, 23, 59, 59, 999));
    // Maç 17 Aralık'ta bitti → tatil o an başlar, 21 Aralık 23:59'da biter
    const late = vacationStartDecision(dec15, false, istanbulDate(2026, 12, 17, 20, 0), S);
    if (late.action === 'start') expect(late.endsAt).toEqual(istanbulDate(2026, 12, 21, 23, 59, 59, 999));
    expect(late.action).toBe('start');
  });
  it('ertelenmiş tatildeki oyuncuya teklif yapılamaz, o da gönderemez', () => {
    expect(code(canChallenge(player(45), player(40, { vacationDelayed: true }), NOW, S))).toBe('defender_vacation');
    expect(code(canChallenge(player(45, { vacationDelayed: true }), player(40), NOW, S))).toBe('challenger_vacation');
  });
  it('kırmızıya girip çıkmak serbest (onay yok)', () => {
    expect(canEnterRed(player(10), NOW, S).ok).toBe(true);
    expect(canEnterRed(player(10, { status: 'tatilde' }), NOW, S).ok).toBe(true);
    expect(canExitRed(player(10, { status: 'kirmizi' })).ok).toBe(true);
    expect(canExitRed(player(10)).ok).toBe(false);
  });
});

describe('Kural 6.8: sezon arası', () => {
  const JULY = istanbulDate(2027, 7, 15, 12, 0);
  it('teklif, tatil ve kırmızıya giriş yapılamaz; Pazar düşüşü çalışmaz', () => {
    expect(code(canChallenge(player(45), player(40), JULY, S))).toBe('window_closed');
    expect(canScheduleVacation(player(10), 0, false, JULY, JULY, S).ok).toBe(false);
    expect(canEnterRed(player(10), JULY, S).ok).toBe(false);
    expect(shouldApplyWeeklyRedDrop(JULY, S)).toBe(false);
    expect(shouldApplyWeeklyRedDrop(NOW, S)).toBe(true);
  });
  it('kırmızıdan sezon arasında da çıkılabilir', () => {
    expect(canExitRed(player(10, { status: 'kirmizi' })).ok).toBe(true);
  });
});
