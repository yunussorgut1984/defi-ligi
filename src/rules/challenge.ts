/**
 * Teklif kuralları: Kural 2, 6.1, 6.2, 6.4, 6.6, 6.7, 6.8.
 * Yönetici bu kontrollere tabi değildir (Kural 7.2); bu fonksiyonlar oyuncu işlemleri içindir.
 */
import type { LeagueSettings } from './settings';
import { isChallengeWindowOpen } from './time';

export type PlayerStatus = 'onay_bekliyor' | 'aktif' | 'reddedildi' | 'pasif' | 'tatilde' | 'kirmizi';

export interface PlayerState {
  id: string;
  status: PlayerStatus;
  /** Sıralamada değilse null. */
  rank: number | null;
  /** Gönderilen veya alınan, sonuçlanmamış teklifi var mı (Kural 6.4). */
  hasOpenChallenge: boolean;
  /** Maç sonrası bekleme bitişi (Kural 6.6); yoksa null. */
  waitingUntil: Date | null;
  /** Tatil başlangıç günü geldi ama açık maç nedeniyle ertelendi (Kural 6.7). */
  vacationDelayed?: boolean;
}

export type RuleCheck = { ok: true } | { ok: false; code: string; message: string };

const ok: RuleCheck = { ok: true };
const fail = (code: string, message: string): RuleCheck => ({ ok: false, code, message });

export function isInWaitingPeriod(p: PlayerState, now: Date): boolean {
  return p.waitingUntil !== null && now < p.waitingUntil;
}

export function canChallenge(
  challenger: PlayerState,
  defender: PlayerState,
  now: Date,
  s: LeagueSettings,
): RuleCheck {
  if (!isChallengeWindowOpen(now, s)) {
    return fail('window_closed', 'Şu an teklif yapılamaz (sezon arası veya sezonun son günleri).');
  }
  if (challenger.id === defender.id) return fail('self', 'Kendinize teklif yapamazsınız.');
  if (challenger.status !== 'aktif' || challenger.rank === null) {
    return fail('challenger_inactive', 'Teklif yapabilmek için aktif oyuncu olmalısınız.');
  }
  if (challenger.hasOpenChallenge) return fail('challenger_busy', 'Zaten açık bir teklifiniz var.');
  if (challenger.vacationDelayed) {
    return fail('challenger_vacation', 'Tatiliniz başlamak üzere; yeni teklif gönderemezsiniz.');
  }
  if (isInWaitingPeriod(challenger, now)) {
    return fail('challenger_waiting', 'Maç sonrası bekleme süresindesiniz; ertesi gün 10:00\'a kadar teklif gönderemezsiniz.');
  }
  if (defender.status !== 'aktif' || defender.rank === null) {
    return fail('defender_unavailable', 'Bu oyuncu şu an teklif alamaz (tatilde, kırmızıda veya pasif).');
  }
  if (defender.hasOpenChallenge) return fail('defender_busy', 'Bu oyuncunun açık bir teklifi var.');
  if (defender.vacationDelayed) return fail('defender_vacation', 'Bu oyuncu tatile çıkmak üzere.');

  const diff = challenger.rank - defender.rank;
  if (diff < 1) return fail('not_above', 'Yalnızca sizden yukarıdaki oyunculara teklif yapabilirsiniz.');
  if (diff > s.challengeRange) {
    return fail('too_far', `En fazla ${s.challengeRange} sıra yukarıya teklif yapabilirsiniz.`);
  }
  return ok;
}

/**
 * Kural 6.6: teklif, savunan bekleme süresindeyken geldiyse reddedilemez.
 * (Reddetmek Kural 6.2 gereği hükmen mağlubiyettir; bu kontrol yalnızca butonun gösterilmesini belirler.)
 */
export function canReject(challengeSentAt: Date, defenderWaitingUntil: Date | null): boolean {
  return defenderWaitingUntil === null || challengeSentAt >= defenderWaitingUntil;
}

/** Teklif yapan oyuncunun sıralamadaki uygun rakipleri (oyuncu panelinde vurgulanır). */
export function eligibleTargets(
  challenger: PlayerState,
  players: ReadonlyArray<PlayerState>,
  now: Date,
  s: LeagueSettings,
): PlayerState[] {
  return players.filter((p) => canChallenge(challenger, p, now, s).ok);
}
