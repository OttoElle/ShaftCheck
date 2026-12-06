import { describe, expect, it } from 'vitest';
import type { Abschnitt } from './contour';
import { aussenkanten, kantenHinweise, profilVolumen, wellenprofil } from './profil';

const ab = (id: string, d: number, l: number, extra: Partial<Abschnitt> = {}): Abschnitt => ({
  id,
  art: 'zylinder',
  name: id,
  d,
  l,
  elemente: [],
  uebergang: { kind: 'absatz', r: 0 },
  ...extra,
});

describe('wellenprofil', () => {
  it('scharfkantige Welle: geschlossener Zug von Achse zu Achse, Volumen wie Zylinder', () => {
    const w = [ab('a', 30, 40), ab('b', 40, 20), ab('c', 30, 40)];
    const p = wellenprofil(w);
    expect(p.segmente[0].a).toEqual([0, 0]);
    expect(p.segmente[p.segmente.length - 1].b).toEqual([100, 0]);
    for (let i = 1; i < p.segmente.length; i++) expect(p.segmente[i].a).toEqual(p.segmente[i - 1].b);
    const V = Math.PI * (15 * 15 * 80 + 20 * 20 * 20);
    expect(profilVolumen(p.segmente)).toBeCloseTo(V, 6);
  });

  it('Außenkanten nur an Wellenenden und Bundkanten', () => {
    const m = aussenkanten([ab('a', 30, 40), ab('b', 40, 20), ab('c', 30, 40)]);
    expect(m.get('a')).toEqual({ links: true, rechts: false });
    expect(m.get('b')).toEqual({ links: true, rechts: true });
    expect(m.get('c')).toEqual({ links: false, rechts: true });
  });

  it('Fase 1×45° am Wellenende nimmt den Ringkegel weg', () => {
    const p = wellenprofil([ab('a', 30, 40, { kanten: { links: { kind: 'fase', b: 1 } } })]);
    expect(p.segmente.some((s) => s.typ === 'linie' && s.a[0] === 0 && Math.abs(s.a[1] - 14) < 1e-9 && Math.abs(s.b[0] - 1) < 1e-9 && s.b[1] === 15)).toBe(true);
    const V = Math.PI * 225 * 40 - 2 * Math.PI * (15 - 1 / 3) * 0.5;
    expect(profilVolumen(p.segmente)).toBeCloseTo(V, 6);
  });

  it('Übergangsradius als Viertelkreis in der Kehle, Radius an der Bundkante', () => {
    const p = wellenprofil([ab('a', 30, 40, { uebergang: { kind: 'absatz', r: 2 } }), ab('b', 40, 20, { kanten: { links: { kind: 'radius', r: 1 } } })]);
    const boegen = p.segmente.filter((s) => s.typ === 'bogen');
    expect(boegen).toHaveLength(2);
    const kehle = boegen[0];
    expect(kehle.typ === 'bogen' && kehle.m).toEqual([38, 17]);
    expect(kehle.a).toEqual([38, 15]);
    const kante = boegen[1];
    expect(kante.typ === 'bogen' && kante.m[0]).toBeCloseTo(41, 9);
    expect(kante.typ === 'bogen' && kante.m[1]).toBeCloseTo(19, 9);
    // Kehle füllt Volumen auf, Kantenradius nimmt weg: (1 − π/4)·r² Fläche je Ecke
    const ohne = Math.PI * (225 * 40 + 400 * 20);
    const kehleA = (1 - Math.PI / 4) * 4;
    const kehleR = 15 + 2 - (10 - 3 * Math.PI) / (12 - 3 * Math.PI) * 2;
    expect(profilVolumen(p.segmente)).toBeGreaterThan(ohne);
    expect(profilVolumen(p.segmente)).toBeLessThan(ohne + 2 * Math.PI * kehleR * kehleA);
  });

  it('zu große Fase wird verkleinert und als Hinweis gemeldet', () => {
    const w = [ab('a', 30, 40, { uebergang: { kind: 'absatz', r: 2 } }), ab('b', 40, 20, { kanten: { links: { kind: 'fase', b: 6 } } })];
    const p = wellenprofil(w);
    expect(p.gekuerzt).toHaveLength(1);
    expect(p.gekuerzt[0].faktor).toBeLessThan(1);
    expect(kantenHinweise(w)[0].text).toMatch(/Fase links/);
  });

  it('Bohrung begrenzt die Fase an der Stirnfläche', () => {
    const w = [ab('a', 30, 40, { kanten: { links: { kind: 'fase', b: 4 } } })];
    expect(wellenprofil(w).gekuerzt).toHaveLength(0);
    expect(wellenprofil(w, { bohrungen: { links: { stufen: [{ di: 24, tiefe: 10 }], grund: 'flach' } } }).gekuerzt).toHaveLength(1);
  });

  it('Nuten und Freistich nur mit elemente', () => {
    const w = [
      ab('a', 30, 40, { uebergang: { kind: 'freistich', r: 0.6, t: 0.3 }, elemente: [{ id: 'n', kind: 'rundnut', xRel: 20, t: 1, r: 2 }] }),
      ab('b', 40, 20),
    ];
    const ohne = profilVolumen(wellenprofil(w).segmente);
    const mit = profilVolumen(wellenprofil(w, { elemente: true }).segmente);
    expect(mit).toBeLessThan(ohne);
    const p = wellenprofil(w, { elemente: true });
    expect(Math.min(...p.segmente.flatMap((s) => (s.typ === 'bogen' ? [s.b[1], s.durch[1]] : [s.b[1]])).filter((r) => r > 0))).toBeCloseTo(14, 9);
  });
});

describe('faseVorschlag', () => {
  it('Richtwert am Ende, an der Schulter bleibt Anlagefläche', async () => {
    const { faseVorschlag } = await import('./profil');
    const w = [ab('a', 30, 40, { uebergang: { kind: 'absatz', r: 1 } }), ab('b', 40, 20, { uebergang: { kind: 'absatz', r: 1 } }), ab('c', 35, 40)];
    expect(faseVorschlag(w, 'a', 'links')).toBe(1);
    // Schulter 30 → 40: (5 − 1)/2 = 2, Richtwert 1,5
    expect(faseVorschlag(w, 'b', 'links')).toBe(1.5);
    // Schulter 40 → 35: (2,5 − 1)/2 = 0,75 → 0,7
    expect(faseVorschlag(w, 'b', 'rechts')).toBe(0.7);
  });
});
