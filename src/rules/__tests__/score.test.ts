import { describe, expect, it } from 'vitest';
import { isValidSet, validateMatch } from '../score';

describe('Kural 3: set skoru', () => {
  it.each([
    [6, 0], [6, 4], [4, 6], [7, 5], [5, 7], [7, 6], [6, 7],
  ])('%i-%i geçerli', (a, b) => expect(isValidSet([a, b])).toBe(true));

  it.each([
    [6, 5], [6, 6], [7, 4], [8, 6], [5, 3], [0, 0], [-1, 6], [6.5, 2],
  ])('%d-%d geçersiz', (a, b) => expect(isValidSet([a, b])).toBe(false));
});

describe('Kural 3: maç skoru', () => {
  it('2-0 biten maçta kazanan belirlenir', () => {
    expect(validateMatch([[6, 3], [7, 5]])).toMatchObject({ ok: true, winner: 'challenger' });
    expect(validateMatch([[3, 6], [6, 7]])).toMatchObject({ ok: true, winner: 'defender' });
  });

  it('1-1 sonrası 3. set kazananı belirler', () => {
    expect(validateMatch([[6, 3], [4, 6], [7, 6]])).toMatchObject({ ok: true, winner: 'challenger' });
    expect(validateMatch([[6, 3], [4, 6], [2, 6]])).toMatchObject({ ok: true, winner: 'defender' });
  });

  it('2-0 biten maçta 3. set girilemez', () => {
    expect(validateMatch([[6, 3], [6, 3], [6, 1]])).toMatchObject({ ok: false });
  });

  it('1-1 ise 3. set zorunlu', () => {
    expect(validateMatch([[6, 3], [3, 6]])).toMatchObject({ ok: false });
  });

  it('set sayısı 2 veya 3 olmalı', () => {
    expect(validateMatch([[6, 3]])).toMatchObject({ ok: false });
    expect(validateMatch([])).toMatchObject({ ok: false });
  });

  it('geçersiz set skoru reddedilir', () => {
    expect(validateMatch([[6, 5], [6, 3]])).toMatchObject({ ok: false });
  });
});
