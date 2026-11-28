/**
 * Kural 6.7: Tatil ve Kırmızı. Onay gerekmez; oyuncu kendisi başlatır.
 */
import type { PlayerState, RuleCheck } from './challenge';
import type { LeagueSettings } from './settings';
import { isOffSeason } from './time';

const ok: RuleCheck = { ok: true };
const fail = (code: string, message: string): RuleCheck => ({ ok: false, code, message });

/** Tatil başlatıldığı an başlar; bitiş `vacationEnd` ile hesaplanır. */
export function canStartVacation(
  p: PlayerState,
  usedThisSeason: number,
  now: Date,
  s: LeagueSettings,
): RuleCheck {
  if (isOffSeason(now, s)) return fail('off_season', 'Sezon arasında tatil hakkı kullanılamaz.');
  if (p.status !== 'aktif') return fail('not_active', 'Tatil yalnızca aktif oyuncular için başlatılabilir.');
  if (p.hasOpenChallenge) return fail('open_challenge', 'Açık teklifiniz veya maçınız sonuçlanmadan tatile çıkamazsınız.');
  if (usedThisSeason >= s.vacationsPerSeason) {
    return fail('no_rights', `Bu sezonki ${s.vacationsPerSeason} tatil hakkınızın tamamını kullandınız.`);
  }
  return ok;
}

export function remainingVacations(usedThisSeason: number, s: LeagueSettings): number {
  return Math.max(0, s.vacationsPerSeason - usedThisSeason);
}

export function canEnterRed(p: PlayerState, now: Date, s: LeagueSettings): RuleCheck {
  if (isOffSeason(now, s)) return fail('off_season', 'Sezon arasında kırmızıya geçilemez.');
  if (p.status !== 'aktif' && p.status !== 'tatilde') {
    return fail('not_active', 'Kırmızıya yalnızca aktif veya tatildeki oyuncular geçebilir.');
  }
  if (p.hasOpenChallenge) return fail('open_challenge', 'Açık teklifiniz veya maçınız sonuçlanmadan kırmızıya geçemezsiniz.');
  return ok;
}

/** Kırmızıdan çıkış her zaman serbesttir (sezon arası dahil). */
export function canExitRed(p: PlayerState): RuleCheck {
  return p.status === 'kirmizi' ? ok : fail('not_red', 'Kırmızıda değilsiniz.');
}

/** Pazar 23:59 haftalık düşüşü sezon arasında çalışmaz (Kural 6.8). */
export function shouldApplyWeeklyRedDrop(now: Date, s: LeagueSettings): boolean {
  return !isOffSeason(now, s);
}
