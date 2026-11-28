/** Türkiye saatiyle gösterim (cihaz saat diliminden bağımsız). */
import { toIstanbul } from '@/rules/time';

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const pad = (n: number) => String(n).padStart(2, '0');

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const p = toIstanbul(new Date(value));
  return `${p.day} ${MONTHS[p.month - 1]} ${DAYS[p.weekday]} ${pad(p.hour)}:${pad(p.minute)}`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const p = toIstanbul(new Date(value));
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

/** "3 saat 20 dk kaldı" / "süre doldu" */
export function timeLeft(deadline: string | Date | null | undefined, now = new Date()): string {
  if (!deadline) return '';
  const ms = new Date(deadline).getTime() - now.getTime();
  if (ms <= 0) return 'süre doldu';
  const mins = Math.floor(ms / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d} gün ${h} saat kaldı`;
  if (h > 0) return `${h} saat ${m} dk kaldı`;
  return `${m} dk kaldı`;
}

/** {6,4,3,6,7,5} → "6-4  3-6  7-5" (teklif yapan önce) */
export function formatSets(sets: number[] | null | undefined): string {
  if (!sets || sets.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < sets.length; i += 2) parts.push(`${sets[i]}-${sets[i + 1]}`);
  return parts.join('  ');
}

/** Bugünden itibaren İstanbul günleri: 'YYYY-MM-DD' */
export function upcomingDays(count: number, from = new Date()): Array<{ value: string; label: string }> {
  const out: Array<{ value: string; label: string }> = [];
  for (let i = 0; i < count; i++) {
    const p = toIstanbul(new Date(from.getTime() + i * 86400000));
    out.push({
      value: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
      label: `${p.day} ${MONTHS[p.month - 1]} ${DAYS[p.weekday]}`,
    });
  }
  return out;
}
