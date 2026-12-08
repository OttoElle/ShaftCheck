import { describe, expect, it } from 'vitest';
import { allgemeinGroesse } from './gps';
import { din2769Groesse, din2769Kennzahl, din2769Profil, wellenSD } from './din2769';

describe('E DIN 2769:2026-09', () => {
  it('Tabelle 1: Kennzahl aus SD, Flächenprofil je Grad', () => {
    expect(din2769Kennzahl(3)).toBe(1);
    expect(din2769Kennzahl(30)).toBe(3);
    expect(din2769Kennzahl(30.1)).toBe(4);
    expect(din2769Kennzahl(274)).toBe(5);
    expect(din2769Kennzahl(4001)).toBeUndefined();
    expect(din2769Profil('B', 5)).toBe(1);
    expect(din2769Profil('A', 4)).toBe(0.3);
    expect(din2769Profil('D', 8)).toBe(16);
  });
  it('Tabelle 4: Linear size je Klasse', () => {
    expect(din2769Groesse('b', 35)).toBe(0.3);
    expect(din2769Groesse('b', 30)).toBe(0.2);
    expect(din2769Groesse('a', 2)).toBe(0.05);
    expect(din2769Groesse('d', 4000)).toBe(8);
    expect(allgemeinGroesse(25, { art: 'din2769', klasse: 'c' }, 'm')).toBe(0.5);
  });
  it('SD einer Welle', () => {
    expect(wellenSD(272, 40)).toBeCloseTo(274.9, 1);
  });
});
