/**
 * Kural 6.7: Tatil ve Kırmızı. Onay gerekmez; oyuncu kendisi başlatır.
 */
import type { PlayerState, RuleCheck } from './challenge';
import type { LeagueSettings } from './settings';
import { currentSeason, isOffSeason, istanbulDate, toIstanbul, vacationEnd } from './time';

const ok: RuleCheck = { ok: true };
const fail = (code: string, message: string): RuleCheck => ({ ok: false, code, message });

/**
 * Tatil planlama: oyuncu bugünü veya ileri bir günü seçer (sezon içinde).
 * `usedThisSeason` planlanmış (başlamamış) tatilleri de içerir; planlandığı an hak kullanılmış sayılır.
 * Açık teklif planlamaya engel değildir — başlangıçta açık maç varsa tatil ertelenir (`vacationStartDecision`).
 */
export function canScheduleVacation(
  p: PlayerState,
  usedThisSeason: number,
  hasPlannedVacation: boolean,
  startDay: Date,
  now: Date,
  s: LeagueSettings,
): RuleCheck {
  if (p.status !== 'aktif') return fail('not_active', 'Tatil yalnızca aktif oyuncular için planlanabilir.');
  if (hasPlannedVacation) return fail('already_planned', 'Zaten planlanmış bir tatiliniz var.');
  if (usedThisSeason >= s.vacationsPerSeason) {
    return fail('no_rights', `Bu sezonki ${s.vacationsPerSeason} tatil hakkınızın tamamını kullandınız.`);
  }
  const t = toIstanbul(now);
  const today = istanbulDate(t.year, t.month, t.day);
  const sd = toIstanbul(startDay);
  const start = istanbulDate(sd.year, sd.month, sd.day);
  if (start < today) return fail('past_date', 'Tatil başlangıcı geçmiş bir gün olamaz.');
  const season = currentSeason(now, s);
  if (season === null || start > season.end) {
    return fail('off_season', 'Tatil yalnızca içinde bulunulan sezon için planlanabilir.');
  }
  return ok;
}

export type VacationStartDecision =
  | { action: 'wait' }
  | { action: 'start'; startedAt: Date; endsAt: Date }
  | { action: 'delay' };

/**
 * Planlanan tatilin şu an başlayıp başlamayacağı (zamanlanmış görev ve maç sonuçlanınca çağrılır).
 * - Başlangıç günü gelmediyse: bekle.
 * - Geldiyse ve açık teklif/maç yoksa: başlat (bitiş = başlangıç günü + 4 gün, 23:59).
 * - Geldiyse ve açık teklif/maç varsa: ertele; maç sonuçlandığı an başlar.
 *   Erteleme sırasında oyuncu yeni teklif alamaz/gönderemez (PlayerState.vacationDelayed).
 */
export function vacationStartDecision(
  plannedStartDay: Date,
  hasOpenChallenge: boolean,
  now: Date,
  s: LeagueSettings,
): VacationStartDecision {
  const p = toIstanbul(plannedStartDay);
  const startMoment = istanbulDate(p.year, p.month, p.day);
  if (now < startMoment) return { action: 'wait' };
  if (hasOpenChallenge) return { action: 'delay' };
  return { action: 'start', startedAt: now, endsAt: vacationEnd(now, s) };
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
