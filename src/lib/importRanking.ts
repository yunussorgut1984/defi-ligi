/**
 * Toplu sıralama içe aktarma: Excel'den kopyalanıp yapıştırılan (sekmeyle ayrılmış) veya CSV (; ya da ,) metni okur.
 * Sütunlar başlık satırından tanınır (Sıra, Ad Soyad, E-posta, Telefon); başlık yoksa:
 *   ilk sütun sayıysa  → Sıra, Ad Soyad, E-posta, Telefon
 *   değilse            → Ad Soyad, E-posta, Telefon (satır sırası = sıralama)
 * Sıra sütunu varsa 1..N kesintisiz ve tekrarsız olmalıdır. Asıl doğrulama sunucuda (admin_import_ranking) da yapılır.
 */

export interface ImportRow {
  full_name: string;
  email?: string;
  phone?: string;
}

export interface ParseResult {
  rows: ImportRow[];
  errors: string[];
  /** Okunan sütunlar (kullanıcıya gösterilir) */
  columns: Array<'sira' | 'ad' | 'eposta' | 'telefon'>;
}

type Col = ParseResult['columns'][number];

const norm = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[ıi̇]/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]/g, '');

function headerCol(cell: string): Col | null {
  const h = norm(cell);
  if (!h) return null;
  if (['sira', 'sirano', 'no', 'rank', 'siralama'].includes(h)) return 'sira';
  if (h.includes('posta') || h.includes('mail')) return 'eposta';
  if (h.startsWith('tel') || h.includes('phone') || h.includes('gsm') || h.includes('cep')) return 'telefon';
  if (h.includes('ad') || h.includes('isim') || h.includes('name') || h.includes('oyuncu')) return 'ad';
  return null;
}

function splitLine(line: string, delim: string): string[] {
  // Basit CSV: tırnak içindeki ayraçlar korunur, "" → "
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"' && cur.trim() === '') {
      q = true;
      cur = '';
    } else if (ch === delim) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5).join('\n');
  if (sample.includes('\t')) return '\t';
  if (sample.includes(';')) return ';';
  return ',';
}

const isInt = (s: string) => /^\d+\.?$/.test(s.trim());

export function parseRankingText(text: string): ParseResult {
  const errors: string[] = [];
  const lines = text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim() !== '');
  if (lines.length === 0) return { rows: [], errors: ['Liste boş. Excel\'den satırları kopyalayıp buraya yapıştırın.'], columns: [] };

  const delim = detectDelimiter(lines);
  let cells = lines.map((l) => splitLine(l, delim));

  // Başlık satırı
  let columns: Col[];
  const header = cells[0].map(headerCol);
  if (header.includes('ad')) {
    columns = header.map((c) => c ?? ('_' as unknown as Col));
    cells = cells.slice(1);
  } else if (isInt(cells[0][0] ?? '')) {
    columns = ['sira', 'ad', 'eposta', 'telefon'];
  } else {
    columns = ['ad', 'eposta', 'telefon'];
  }

  const idx = (c: Col) => columns.indexOf(c);
  const iRank = idx('sira');
  const iName = idx('ad');
  const iEmail = idx('eposta');
  const iPhone = idx('telefon');

  const withRank: Array<{ rank: number | null; row: ImportRow; line: number }> = [];
  cells.forEach((c, k) => {
    const line = k + 1 + (header.includes('ad') ? 1 : 0);
    let name = (c[iName] ?? '').trim();
    let email = iEmail >= 0 ? (c[iEmail] ?? '').trim() : '';
    let phone = iPhone >= 0 ? (c[iPhone] ?? '').trim() : '';
    // Başlıksız listede e-posta ve telefon sütunları yer değiştirmiş olabilir
    if (!header.includes('ad') && email && !email.includes('@') && phone.includes('@')) [email, phone] = [phone, email];
    if (!header.includes('ad') && email && !email.includes('@') && !phone) [email, phone] = ['', email];
    name = name.replace(/\s+/g, ' ');
    if (name.length < 2) {
      errors.push(`${line}. satır: ad soyad eksik.`);
      return;
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push(`${line}. satır (${name}): e-posta adresi geçersiz: ${email}`);
    let rank: number | null = null;
    if (iRank >= 0) {
      const raw = (c[iRank] ?? '').trim();
      if (!isInt(raw)) errors.push(`${line}. satır (${name}): sıra sayı olmalı.`);
      else rank = parseInt(raw, 10);
    }
    const row: ImportRow = { full_name: name };
    if (email) row.email = email;
    if (phone) row.phone = phone;
    withRank.push({ rank, row, line });
  });

  if (iRank >= 0 && errors.length === 0) {
    const seen = new Map<number, string>();
    for (const r of withRank) {
      const prev = seen.get(r.rank as number);
      if (prev) errors.push(`${r.rank}. sıra iki kez geçiyor: ${prev} ve ${r.row.full_name}.`);
      else seen.set(r.rank as number, r.row.full_name);
    }
    if (errors.length === 0) {
      const ranks = [...seen.keys()].sort((a, b) => a - b);
      ranks.forEach((r, i) => {
        if (r !== i + 1 && errors.length < 5) errors.push(`Sıralamada boşluk var: ${i + 1}. sıra eksik.`);
      });
    }
    withRank.sort((a, b) => (a.rank as number) - (b.rank as number));
  }

  const emails = new Map<string, string>();
  for (const r of withRank) {
    const e = r.row.email?.toLowerCase();
    if (!e) continue;
    if (emails.has(e)) errors.push(`${r.row.email} adresi iki kez geçiyor (${emails.get(e)} ve ${r.row.full_name}).`);
    else emails.set(e, r.row.full_name);
  }

  return { rows: withRank.map((r) => r.row), errors, columns: columns.filter((c) => ['sira', 'ad', 'eposta', 'telefon'].includes(c)) };
}
