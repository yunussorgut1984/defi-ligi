import { describe, expect, it } from 'vitest';
import { parseRankingText } from '../importRanking';

describe('toplu sıralama metni okuma', () => {
  it("Excel'den yapıştırılan başlıklı tablo (sekme), sıraya göre dizilir", () => {
    const t = 'Sıra\tAd Soyad\tE-posta\tTelefon\n2\tAyşe Demir\tayse@x.com\t0555 111 22 33\n1\tAli Veli\t\t\n3\tCan Şahin\tcan@x.com\t\n';
    const r = parseRankingText(t);
    expect(r.errors).toEqual([]);
    expect(r.columns).toEqual(['sira', 'ad', 'eposta', 'telefon']);
    expect(r.rows).toEqual([
      { full_name: 'Ali Veli' },
      { full_name: 'Ayşe Demir', email: 'ayse@x.com', phone: '0555 111 22 33' },
      { full_name: 'Can Şahin', email: 'can@x.com' },
    ]);
  });

  it('başlık sütun sırası farklı olabilir; Türkçe Excel CSV (;) ve BOM', () => {
    const t = '﻿E-POSTA;İsim;Sıra No\r\nb@x.com;Bora Ak;2\r\na@x.com;Ece Su;1\r\n';
    const r = parseRankingText(t);
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => x.full_name)).toEqual(['Ece Su', 'Bora Ak']);
    expect(r.rows[0].email).toBe('a@x.com');
  });

  it('başlıksız: ilk sütun sayıysa sıra; değilse satır sırası', () => {
    expect(parseRankingText('1,Ali Veli,ali@x.com\n2,Ece Su').rows).toEqual([
      { full_name: 'Ali Veli', email: 'ali@x.com' },
      { full_name: 'Ece Su' },
    ]);
    expect(parseRankingText('Ali Veli\nEce Su\n').rows.map((x) => x.full_name)).toEqual(['Ali Veli', 'Ece Su']);
  });

  it('başlıksız listede e-posta yerine telefon yazılmışsa telefona alınır', () => {
    expect(parseRankingText('Ali Veli;0555 1112233').rows[0]).toEqual({ full_name: 'Ali Veli', phone: '0555 1112233' });
    expect(parseRankingText('Ali Veli;0555;ali@x.com').rows[0]).toEqual({ full_name: 'Ali Veli', email: 'ali@x.com', phone: '0555' });
  });

  it('tırnaklı CSV hücresi', () => {
    expect(parseRankingText('"Veli, Ali";"a@x.com"').rows[0]).toEqual({ full_name: 'Veli, Ali', email: 'a@x.com' });
  });

  it('hatalar: boş liste, eksik ad, geçersiz e-posta, tekrar eden sıra, boşluk, tekrar eden e-posta', () => {
    expect(parseRankingText('  \n').errors[0]).toMatch(/boş/);
    expect(parseRankingText('Sıra;Ad\n1;\n').errors[0]).toMatch(/ad soyad eksik/);
    expect(parseRankingText('Ad;E-posta\nAli Veli;ali-at-x\n').errors[0]).toMatch(/geçersiz/);
    expect(parseRankingText('1;Ali Veli\n1;Ece Su').errors[0]).toMatch(/iki kez/);
    expect(parseRankingText('1;Ali Veli\n3;Ece Su').errors[0]).toMatch(/2\. sıra eksik/);
    expect(parseRankingText('Ad;E-posta\nAli Veli;a@x.com\nEce Su;A@X.com').errors[0]).toMatch(/iki kez/);
    expect(parseRankingText('Sıra;Ad\nbir;Ali Veli').errors[0]).toMatch(/sayı olmalı/);
  });
});
