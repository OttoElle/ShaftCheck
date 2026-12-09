import { describe, expect, it } from 'vitest';
import type { Abschnitt } from '../../core';
import { cadElemente } from './auftrag';

const ab = (id: string, d: number, l: number, extra: Partial<Abschnitt> = {}): Abschnitt => ({ id, art: 'zylinder', name: id, d, l, elemente: [], uebergang: { kind: 'absatz', r: 1 }, ...extra });

describe('cadElemente', () => {
  it('Passfedernut mit Maßen nach DIN 6885-1, Querbohrung, Längsnut zum nahen Ende', () => {
    const w = [
      ab('g', 30, 15, { art: 'gewinde', gewinde: { P: 1.5, laengsnut: true } }),
      ab('n', 35, 40, { elemente: [{ id: 'p', kind: 'passfeder', anzahl: 2, xRel: 5, laenge: 28 }, { id: 'q', kind: 'querbohrung', xRel: 36, dL: 4 }] }),
      ab('e', 30, 40),
    ];
    const { nuten, querbohrungen, fehlt } = cadElemente(w);
    // d = 35: b = 10, t1 = 5
    expect(nuten[1]).toMatchObject({ x0: 20, x1: 48, b: 10, rGrund: 12.5, rAussen: 17.5, rund: true, doppelt: true });
    expect(querbohrungen).toEqual([{ x: 51, dL: 4, d: 35 }]);
    // Gewinde links: Nut offen zum linken Ende
    expect(nuten[0]).toMatchObject({ x0: -1, x1: 15, rund: false });
    expect(nuten[0].rGrund).toBeCloseTo((30 - 1.22687 * 1.5) / 2 - 1, 9);
    expect(fehlt).toEqual([]);
  });

  it('Profilwelle wird als fehlend gemeldet', () => {
    const { fehlt } = cadElemente([ab('a', 40, 50, { elemente: [{ id: 'k', kind: 'keilwelle', profil: 'keilwelle', xRel: 0, laenge: 30, df: 36, auslauf: 5 }] })]);
    expect(fehlt).toHaveLength(1);
  });

  it('zu kurze Passfedernut: Meldung nennt die Länge als Ursache', () => {
    const { fehlt } = cadElemente([ab('n', 42, 20, { elemente: [{ id: 'p', kind: 'passfeder', anzahl: 1, xRel: 5, laenge: 10 }] })]);
    expect(fehlt[0]).toMatch(/Nutlänge 10 mm nicht größer als die Nutbreite b = 12 mm/);
  });
});
