import { describe, expect, it } from 'vitest';
import { realAchse, realDurchmesser, realgestalt, realRadius } from './realgestalt';

const k6 = { d: 40, es: 0.018, ei: 0.002 };
const zweipunkt = (r: ReturnType<typeof realgestalt>, xi: number, phi: number) => realRadius(r, xi, phi) + realRadius(r, xi, phi + Math.PI);

describe('Realgestalt eines Mantels', () => {
  it('Gleichdick: Zweipunktmaß in jeder Richtung gleich, also innerhalb der Maßtoleranz', () => {
    const r = realgestalt({ ...k6, huelle: false });
    for (const xi of [0, 0.5, 1])
      for (const phi of [0, 0.4, 1.1, 2]) {
        const d2 = zweipunkt(r, xi, phi);
        expect(d2).toBeCloseTo(realDurchmesser(r, xi), 9);
        expect(d2).toBeGreaterThanOrEqual(40.002 - 1e-9);
        expect(d2).toBeLessThanOrEqual(40.018 + 1e-9);
      }
  });

  it('ohne Ⓔ und ohne Formangabe: Form und Lage nicht begrenzt, Beispiel größer als die Maßtoleranz', () => {
    const r = realgestalt({ ...k6, huelle: false });
    expect(r.grenze).toEqual({ groesse: 'spez', form: 'frei', achse: 'frei', lage: 'frei' });
    expect(r.rundheit).toBeGreaterThan(0.016);
  });

  it('mit Ⓔ: Hülle im Maximum-Material-Maß wird nirgends überschritten', () => {
    const r = realgestalt({ ...k6, huelle: true });
    expect(r.grenze.form).toBe('huelle');
    for (const xi of [0, 0.25, 0.5, 0.75, 1]) expect(realDurchmesser(r, xi) / 2 + r.a + (realAchse(r, xi) - r.e)).toBeLessThanOrEqual(40.018 / 2 + 1e-9);
    expect(r.dLinks).toBeCloseTo(40.002, 9);
  });

  it('Zylinderform und Rundlauf: Angaben eingehalten, Lauf begrenzt den Versatz', () => {
    const r = realgestalt({ ...k6, huelle: true, form: { t: 0.004, art: 'zylinder' }, lauf: { t: 0.012, art: 'rund' } });
    expect(r.grenze.form).toBe('spez');
    expect(r.rundheit + r.geradheit).toBeCloseTo(0.004, 9);
    expect(r.rundlauf).toBeCloseTo(0.012, 9);
    expect(r.e).toBeCloseTo((0.012 - 0.004) / 2, 9);
  });

  it('Lauf kleiner als Form: Lauf ist maßgebend, kein Versatz mehr möglich', () => {
    const r = realgestalt({ ...k6, huelle: false, form: { t: 0.02, art: 'zylinder' }, lauf: { t: 0.008, art: 'gesamt' } });
    expect(r.e).toBe(0);
    expect(r.rundlauf).toBeCloseTo(0.008, 9);
    expect(r.grenze).toEqual({ groesse: 'lauf', form: 'lauf', achse: 'lauf', lage: 'spez' });
  });
});
