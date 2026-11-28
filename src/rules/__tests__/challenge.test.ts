import { describe, expect, it } from 'vitest';
import { canEnterRed, canExitRed, canStartVacation, shouldApplyWeeklyRedDrop } from '../absence';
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
    expect(canStartVacation(player(10), 0, NOW, S).ok).toBe(true);
    expect(canStartVacation(player(10), 1, NOW, S).ok).toBe(true);
    expect(canStartVacation(player(10), 2, NOW, S)).toMatchObject({ ok: false, code: 'no_rights' });
  });
  it('açık teklifi varken tatile/kırmızıya geçilemez', () => {
    expect(canStartVacation(player(10, { hasOpenChallenge: true }), 0, NOW, S).ok).toBe(false);
    expect(canEnterRed(player(10, { hasOpenChallenge: true }), NOW, S).ok).toBe(false);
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
    expect(canStartVacation(player(10), 0, JULY, S).ok).toBe(false);
    expect(canEnterRed(player(10), JULY, S).ok).toBe(false);
    expect(shouldApplyWeeklyRedDrop(JULY, S)).toBe(false);
    expect(shouldApplyWeeklyRedDrop(NOW, S)).toBe(true);
  });
  it('kırmızıdan sezon arasında da çıkılabilir', () => {
    expect(canExitRed(player(10, { status: 'kirmizi' })).ok).toBe(true);
  });
});
