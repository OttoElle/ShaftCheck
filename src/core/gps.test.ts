import { describe, expect, it } from 'vitest';
import type { Abschnitt } from './contour';
import { allgemeinKante, allgemeinLaenge, allgemeinWinkel, eigenschaften, laengenKette, winkelText, type SpezEingabe } from './gps';
import { kontur } from './contour';

describe('ISO 2768-1 Tabellen', () => {
  it('Tabelle 1: Bereichsgrenzen gehören zum unteren Bereich', () => {
    expect(allgemeinLaenge(3, 'm')).toBe(0.1);
    expect(allgemeinLaenge(30, 'm')).toBe(0.2);
    expect(allgemeinLaenge(30.1, 'm')).toBe(0.3);
    expect(allgemeinLaenge(120, 'f')).toBe(0.15);
    expect(allgemeinLaenge(250, 'c')).toBe(1.2);
    expect(allgemeinLaenge(3000, 'v')).toBe(8);
  });
  it('Tabelle 1: Lücken der Tabelle und Maße unter 0,5 mm', () => {
    expect(allgemeinLaenge(2, 'v')).toBeUndefined();
    expect(allgemeinLaenge(3000, 'f')).toBeUndefined();
    expect(allgemeinLaenge(0.4, 'm')).toBeUndefined();
    expect(allgemeinLaenge(5000, 'm')).toBeUndefined();
  });
  it('Tabelle 2: Rundungen und Fasen, f = m und c = v', () => {
    expect(allgemeinKante(1, 'm')).toBe(0.2);
    expect(allgemeinKante(4, 'f')).toBe(0.5);
    expect(allgemeinKante(8, 'm')).toBe(1);
    expect(allgemeinKante(1, 'v')).toBe(0.4);
    expect(allgemeinKante(6, 'c')).toBe(1);
  });
  it('Tabelle 3: Winkel nach kürzerem Schenkel', () => {
    expect(winkelText(allgemeinWinkel(5, 'm'))).toBe('±1°');
    expect(winkelText(allgemeinWinkel(30, 'm'))).toBe('±0° 30′');
    expect(winkelText(allgemeinWinkel(100, 'f'))).toBe('±0° 20′');
    expect(winkelText(allgemeinWinkel(10, 'c'))).toBe('±1° 30′');
    expect(winkelText(allgemeinWinkel(500, 'v'))).toBe('±0° 20′');
  });
});

const ab = (id: string, art: Abschnitt['art'], d: number, l: number, extra: Partial<Abschnitt> = {}): Abschnitt => ({ id, art, name: id, d, l, elemente: [], uebergang: { kind: 'absatz', r: 1 }, ...extra });

const welle: Abschnitt[] = [
  ab('E', 'wellenende', 30, 50, { elemente: [{ id: 'p', kind: 'passfeder', anzahl: 1, xRel: 5, laenge: 40 }] }),
  ab('A', 'lagersitz', 35, 20),
  ab('Z', 'zylinder', 45, 80),
  ab('B', 'lagersitz', 35, 20, { elemente: [{ id: 's', kind: 'sicherungsring', xRel: 18, m: 1.6, t: 1, r: 0.1, norm: 'regel' }] }),
];
const ein: SpezEingabe = { laenge: 'm', geo: 'keine', bemassung: 'kette', lagerA: 'A', lagerB: 'B' };

describe('Eigenschaften der Welle', () => {
  const e = eigenschaften(welle, ein);
  const get = (id: string) => e.find((x) => x.id === id)!;

  it('Durchmesser: Funktionsflächen nach Abschnittsart, sonst allgemein', () => {
    expect(get('A:d')).toMatchObject({ status: 'funktion', nenn: 35, tol: 0.3 });
    expect(get('E:d')).toMatchObject({ status: 'funktion', tol: 0.2 });
    expect(get('Z:d')).toMatchObject({ status: 'allgemein', tol: 0.3 });
  });

  it('ohne ISO 2768-2 sind Form und Lauf nicht begrenzt', () => {
    expect(get('A:rundheit').tol).toBeUndefined();
    expect(get('Z:rundlauf').tol).toBeUndefined();
    expect(get('A:rundheit').quelle).toMatch(/nicht begrenzt/);
  });

  it('Schultern des Bundes sind Anlageschultern der Lager, Richtung nach Tab. 3', () => {
    const s = get('Z:schulter-links');
    expect(s.status).toBe('funktion');
    expect(s.tol).toBe(1); // Schulterhöhe 5 mm → ±1°
    expect(s.tolLaenge).toBeCloseTo(Math.tan(Math.PI / 180) * 5, 6);
    expect(get('A:schulter-links').grund).toMatch(/Anlageschulter/); // Kupplungsnabe am Wellenende liegt an
    expect(get('Z:d').status).toBe('allgemein');
  });

  it('Passfedernut und Sicherungsringnut haben eigene Toleranzen', () => {
    expect(get('E:p:b')).toMatchObject({ status: 'funktion', nenn: 8 });
    expect(get('E:p:t1')).toMatchObject({ nenn: 4 });
    expect(get('B:s:m').status).toBe('funktion');
  });

  it('Übergangsradius: Hinweis auf den kleinsten zulässigen Radius im Nachweis', () => {
    expect(get('E:radius').hinweis).toMatch(/0,8 mm/);
  });

  it('Kettenbemaßung: Lagerabstand summiert die Kettenmaße', () => {
    // 20 (±0,2) + 80 (±0,3) + 20 (±0,2)
    expect(get('gesamt:lagerabstand').tol).toBeCloseTo(0.7, 9);
    expect(get('gesamt:l')).toMatchObject({ nenn: 170, tol: 0.5 });
  });

  it('Bemaßung ab linkem Ende: Lagen statt Längen', () => {
    const b = eigenschaften(welle, { ...ein, bemassung: 'bezug' });
    expect(b.find((x) => x.id === 'A:l')).toBeUndefined();
    expect(b.find((x) => x.id === 'A:x')).toMatchObject({ nenn: 70, tol: 0.3 });
    // Lagen 50 (±0,3) und 170 (±0,5)
    expect(b.find((x) => x.id === 'gesamt:lagerabstand')!.tol).toBeCloseTo(0.8, 9);
  });

  it('mit ISO 2768-2: Schultern werden Planlauf, Werte noch offen', () => {
    const k = eigenschaften(welle, { ...ein, geo: 'K' });
    const s = k.find((x) => x.id === 'Z:schulter-links')!;
    expect(s.name).toBe('Planlauf zu A–B');
    expect(s.quelle).toMatch(/2768-2/);
  });

  it('Gewinde: eigenes Toleranzsystem', () => {
    const g = eigenschaften([ab('G', 'gewinde', 30, 20, { gewinde: { P: 1.5, laengsnut: false } }), ab('A', 'lagersitz', 35, 20)], ein);
    expect(g.find((x) => x.id === 'G:d')!.status).toBe('norm');
  });

  it('laengenKette mit einem Ende am Wellenanfang', () => {
    expect(laengenKette(kontur(welle), 0, 70, { laenge: 'm', bemassung: 'bezug' })!.tol).toBe(0.3);
  });
});

describe('ISO 22081', () => {
  const e = eigenschaften(welle, { ...ein, system: '22081', profil: 0.5, groesse: { art: 'tabelle' }, bezugC: { abschnittId: 'Z', seite: 'links' } });
  const get = (id: string) => e.find((x) => x.id === id);

  it('Durchmesser bekommen das allgemeine Größenmaß, Form und Lauf der Zylinder sind nicht begrenzt (Regel D1)', () => {
    expect(get('Z:d')).toMatchObject({ tol: 0.3 });
    expect(get('Z:rundlauf')).toMatchObject({ unbegrenzt: true });
    expect(get('Z:rundlauf')!.quelle).toMatch(/D1/);
    expect(get('A:rundheit')!.quelle).toMatch(/D3/);
  });

  it('Schultern liegen in der Flächenprofilzone, Bezug C braucht eine Einzelangabe', () => {
    expect(get('Z:schulter-rechts')).toMatchObject({ tol: 0.5, zone: true });
    expect(get('Z:schulter-links')).toMatchObject({ status: 'funktion', unbegrenzt: true, name: 'Bezugselement C' });
  });

  it('Bund ist Größenmaß, Absatzlängen gehen über das Profil, Gesamtlänge ist Größenmaß', () => {
    expect(get('Z:l')).toMatchObject({ tol: 0.3, name: 'Länge (Bundbreite)' });
    expect(get('E:l')).toBeUndefined();
    expect(get('gesamt:l')).toMatchObject({ tol: 0.5 });
    expect(get('gesamt:lagerabstand')!.tol).toBe(0.5);
  });

  it('Radien im Profil, Hinweis mit r − t/2', () => {
    expect(get('E:radius')).toMatchObject({ zone: true, tol: 0.5 });
    expect(get('E:radius')!.hinweis).toMatch(/0,75 mm/);
  });

  it('Größenmaß als Toleranzgrad js13', () => {
    const j = eigenschaften(welle, { ...ein, system: '22081', profil: 0.5, groesse: { art: 'js', grad: 13 } });
    expect(j.find((x) => x.id === 'Z:d')!.tol).toBeCloseTo(0.195, 9); // IT13 bei 45 mm = 390 µm
  });
});

describe('Bohrungsfelder für Nutbreiten', () => {
  it('P9, N9, JS9 bei b = 8 mm (ISO 286-2)', async () => {
    const { bohrungsfeld } = await import('./iso286');
    expect(bohrungsfeld('P', 9, 8)).toEqual({ oben: -15, unten: -51 });
    expect(bohrungsfeld('N', 9, 8)).toEqual({ oben: 0, unten: -36 });
    expect(bohrungsfeld('JS', 9, 8)).toEqual({ oben: 18, unten: -18 });
    expect(bohrungsfeld('P', 9, 14)).toEqual({ oben: -18, unten: -61 });
  });
});

describe('Wellensitz nach TB 14-8', () => {
  it('Klassen nach Bauart und Durchmesser', async () => {
    const { lagersitzKlasse, passfederT1Abmass } = await import('./gps');
    expect(lagersitzKlasse('rillenkugel', 15)).toBe('h5');
    expect(lagersitzKlasse('rillenkugel', 35)).toBe('k5');
    expect(lagersitzKlasse('rillenkugel', 120)).toBe('m5');
    expect(lagersitzKlasse('zylinderrollen', 60)).toBe('m5');
    expect(lagersitzKlasse('kegelrollen', 35)).toBe('k6');
    expect(lagersitzKlasse('pendelrollen', 80)).toBe('m6');
    expect(lagersitzKlasse('pendelrollen', 250)).toBeUndefined();
    expect(passfederT1Abmass(8)).toBe(0.2);
  });
});
