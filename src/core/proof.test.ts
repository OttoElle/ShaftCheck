/**
 * Prüfungen des Nachweises, die die Beiblatt-Beispiele nicht abdecken.
 */
import { describe, expect, it } from 'vitest';
import { berechneQuerschnitt, findMaterial, type CrossSectionInput } from './index';

const zero = { m: 0, a: 0, max: 0 };

const basis = (over: Partial<CrossSectionInput> = {}): CrossSectionInput => ({
  d: 40,
  di: 0,
  deff: 40,
  notch: { kind: 'none' },
  material: findMaterial('42CrMo4')!,
  surface: { Rz: 6.3, KV: 1, hardLayer: false },
  loads: { F: zero, Mb: zero, Mt: zero },
  loadCase: 2,
  ...over,
});

describe('Sicherheit gegen Dauerbruch, DIN 743-1 Gl. (2)', () => {
  it('Zug/Druck- und Biegeanteil werden linear addiert', () => {
    const r = berechneQuerschnitt(
      basis({ loads: { F: { m: 0, a: 60000, max: 60000 }, Mb: { m: 0, a: 1000, max: 1000 }, Mt: zero } }),
    );
    const { zd, b } = r.components;
    const soll = 1 / (zd.a / zd.adk!.ADK + b.a / b.adk!.ADK);
    expect(r.SD).toBeCloseTo(soll, 9);
  });

  it('Torsion wird quadratisch überlagert', () => {
    const r = berechneQuerschnitt(
      basis({ loads: { F: { m: 0, a: 30000, max: 30000 }, Mb: { m: 0, a: 500, max: 500 }, Mt: { m: 0, a: 400, max: 400 } } }),
    );
    const { zd, b, t } = r.components;
    const soll = 1 / Math.sqrt((zd.a / zd.adk!.ADK + b.a / b.adk!.ADK) ** 2 + (t.a / t.adk!.ADK) ** 2);
    expect(r.SD).toBeCloseTo(soll, 9);
  });

  it('nur Biegung: S = σbADK / σba (Gl. 3)', () => {
    const r = berechneQuerschnitt(basis({ loads: { F: zero, Mb: { m: 0, a: 800, max: 800 }, Mt: zero } }));
    expect(r.SD).toBeCloseTo(r.components.b.adk!.ADK / r.components.b.a, 9);
  });
});

describe('Profilwelle mit harter Randschicht, DIN 743-2 Bild 1', () => {
  const profil = (group: 'einsatzstahl' | 'nitrierstahl') =>
    berechneQuerschnitt(
      basis({
        notch: { kind: 'keilwelle', profil: 'keilwelle' },
        material: { name: 'X', group, sigmaB: 1000, sigmaS: 700 },
        surface: { Rz: 6.3, KV: 1.3, hardLayer: true, sigmaBRand: 2300 },
        loads: { F: zero, Mb: { m: 0, a: 300, max: 300 }, Mt: zero },
      }),
    );

  it('einsatzgehärteter Einsatzstahl: β = 1 und KV = 1', () => {
    const r = profil('einsatzstahl');
    expect(r.components.b.notch.beta).toBe(1);
    expect(r.components.b.KV).toBe(1);
  });

  it('andere harte Randschicht: β nach Bild 1, KV wie eingegeben', () => {
    const r = profil('nitrierstahl');
    expect(r.components.b.notch.beta).toBeGreaterThan(1);
    expect(r.components.b.KV).toBe(1.3);
  });
});

it('Hinweis bei σB(d) > 2000 N/mm² (Gültigkeit von KF)', () => {
  const r = berechneQuerschnitt(
    basis({ deff: 16, material: { name: 'X', group: 'verguetungsstahl', sigmaB: 2100, sigmaS: 1800 }, loads: { F: zero, Mb: { m: 0, a: 100, max: 100 }, Mt: zero } }),
  );
  expect(r.notes.some((n) => n.text.includes('2000'))).toBe(true);
});

describe('Geltungsbereich: nicht abgedeckte Fälle', () => {
  const last = { Mb: { m: 0, a: 200, max: 200 }, F: zero, Mt: zero };
  it('Vollwelle mit Absatz ist abgedeckt', () => {
    expect(berechneQuerschnitt(basis({ notch: { kind: 'absatz', D: 48, r: 2 }, loads: last })).nichtAbgedeckt).toEqual([]);
  });
  it('dünne Wand an einer Umlaufkerbe, Querbohrung in Hohlwelle, Grenzen von außen', () => {
    expect(berechneQuerschnitt(basis({ di: 34, notch: { kind: 'absatz', D: 48, r: 2 }, loads: last })).nichtAbgedeckt).toHaveLength(1);
    expect(berechneQuerschnitt(basis({ di: 10, notch: { kind: 'absatz', D: 48, r: 2 }, loads: last })).nichtAbgedeckt).toEqual([]);
    expect(berechneQuerschnitt(basis({ di: 10, notch: { kind: 'querbohrung', dL: 6 }, loads: last })).nichtAbgedeckt).toHaveLength(1);
    expect(berechneQuerschnitt(basis({ loads: last, grenzen: ['Gewinde'] })).nichtAbgedeckt).toEqual(['Gewinde']);
  });
  it('Formzahlgleichung außerhalb ihres Bereichs', () => {
    expect(berechneQuerschnitt(basis({ notch: { kind: 'absatz', D: 48, r: 0.05 }, loads: last })).nichtAbgedeckt.length).toBeGreaterThan(0);
  });
});
