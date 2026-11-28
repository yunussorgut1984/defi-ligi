/**
 * Türkiye saati (Europe/Istanbul) yardımcıları.
 * Türkiye 2016'dan beri yaz saati uygulamıyor ve sabit UTC+3'tür; bu yüzden
 * sabit ofset kullanmak hem doğru hem de cihaz saat diliminden bağımsızdır.
 */
import type { LeagueSettings } from './settings';

const OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface IstanbulParts {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Pazar ... 6 = Cumartesi */
  weekday: number;
}

export function toIstanbul(date: Date): IstanbulParts {
  const d = new Date(date.getTime() + OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: d.getUTCDay(),
  };
}

/** İstanbul yerel saatiyle verilen anı gerçek bir Date'e çevirir. month: 1-12 (taşmalar otomatik düzelir). */
export function istanbulDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second, ms) - OFFSET_MS);
}

/** Verilen anın İstanbul'daki gününün başlangıcı + `addDays` gün, saat `hour`:00. */
function dayAt(date: Date, addDays: number, hour: number, minute = 0, second = 0, ms = 0): Date {
  const p = toIstanbul(date);
  return istanbulDate(p.year, p.month, p.day + addDays, hour, minute, second, ms);
}

/** Kural 6.1: teklifin gönderildiği günün ertesi günü saat 10:00. */
export function responseDeadline(sentAt: Date, s: LeagueSettings): Date {
  return dayAt(sentAt, 1, s.responseHour);
}

/** Kural 4: girilen skor ertesi gün 10:00'a kadar onaylanmazsa otomatik onaylanır. */
export function scoreConfirmDeadline(scoreEnteredAt: Date, s: LeagueSettings): Date {
  return dayAt(scoreEnteredAt, 1, s.responseHour);
}

/** Kural 6.5: kabul günü dahil `playDays` gün → son günün 23:59:59.999'u. */
export function playDeadline(acceptedAt: Date, s: LeagueSettings): Date {
  return dayAt(acceptedAt, s.playDays - 1, 23, 59, 59, 999);
}

/** Kural 6.6: sonucun kesinleştiği günün ertesi günü saat 10:00'a kadar bekleme. */
export function waitingPeriodEnd(resultFinalizedAt: Date, s: LeagueSettings): Date {
  return dayAt(resultFinalizedAt, 1, s.responseHour);
}

/** Kural 6.7: tatil başlangıç gününden itibaren `vacationDays` gün; son günün 23:59:59.999'u. */
export function vacationEnd(startDay: Date, s: LeagueSettings): Date {
  return dayAt(startDay, s.vacationDays - 1, 23, 59, 59, 999);
}

export interface Season {
  /** Sezonun başladığı yıl (ör. 2026 → Kasım 2026 – Haziran 2027). */
  startYear: number;
  start: Date;
  /** Son anı (bitiş ayının son günü 23:59:59.999). */
  end: Date;
  /** Bu andan itibaren yeni teklif yapılamaz. */
  blackoutStart: Date;
}

export function seasonFor(startYear: number, s: LeagueSettings): Season {
  const endYear = s.seasonEndMonth < s.seasonStartMonth ? startYear + 1 : startYear;
  const start = istanbulDate(startYear, s.seasonStartMonth, 1);
  // Bitiş ayının son günü: bir sonraki ayın 0. günü.
  const lastDay = new Date(Date.UTC(endYear, s.seasonEndMonth, 0)).getUTCDate();
  const end = istanbulDate(endYear, s.seasonEndMonth, lastDay, 23, 59, 59, 999);
  const blackoutStart = istanbulDate(endYear, s.seasonEndMonth, lastDay - s.endOfSeasonBlackoutDays + 1);
  return { startYear, start, end, blackoutStart };
}

/** Verilen an hangi sezonun içinde? Sezon arasındaysa null. */
export function currentSeason(now: Date, s: LeagueSettings): Season | null {
  const { year } = toIstanbul(now);
  for (const startYear of [year, year - 1]) {
    const season = seasonFor(startYear, s);
    if (now >= season.start && now <= season.end) return season;
  }
  return null;
}

export function isOffSeason(now: Date, s: LeagueSettings): boolean {
  return currentSeason(now, s) === null;
}

/** Kural 6.8: sezon içinde ve son N gün yasağına girmemişse teklif yapılabilir. */
export function isChallengeWindowOpen(now: Date, s: LeagueSettings): boolean {
  const season = currentSeason(now, s);
  return season !== null && now < season.blackoutStart;
}

/** Kural 6.7: kırmızı haftalık düşüş anı — her Pazar 23:59 (İstanbul). `now`dan sonraki ilk Pazar. */
export function nextWeeklyDrop(now: Date): Date {
  const p = toIstanbul(now);
  const daysUntilSunday = (7 - p.weekday) % 7;
  const candidate = dayAt(now, daysUntilSunday, 23, 59);
  return candidate > now ? candidate : new Date(candidate.getTime() + 7 * DAY_MS);
}
