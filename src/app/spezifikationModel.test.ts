import { describe, expect, it } from 'vitest';
import { beispielWelle } from './beispiel';
import { offeneVorschlaege, spezifikationAnlegen, spezifikationPruefung, spezifikationsDaten, type AngabeWahl } from './spezifikationModel';
import { liesAngabe } from './spezifikationVorschlaege';
import type { Welle } from './model';

// Ids der Beispielwelle sind zufällig: eine Welle für alle Tests, Angaben je Test als neue Einstellungen
const basis: Welle = { ...beispielWelle(), ...spezifikationAnlegen() };
const welle = (angaben?: Record<string, AngabeWahl>): Welle => (angaben ? { ...basis, spezifikation: { ...basis.spezifikation!, angaben } } : basis);
const finde = (p: Welle, endung: string, art?: string) => {
  const d = spezifikationsDaten(p);
  const a = p.gestaltung!.abschnitte.find((x) => !art || x.art === art)!;
  return { d, x: d.eigenschaften.find((e) => e.id === `${a.id}${endung}`)!, a };
};

describe('Vorschläge der Spezifikation (Beispielwelle)', () => {
  it('Lagersitz bekommt eine Passung mit Hüllbedingung aus TB 14-8', () => {
    const { x } = finde(welle(), ':d', 'lagersitz');
    expect(x.status).toBe('einzeln');
    expect(x.angabe?.herkunft).toBe('vorschlag');
    expect(x.angabe?.text).toMatch(/^k[56] Ⓔ/);
    expect(x.angabe?.abmasse?.[0]).toBeGreaterThan(0);
  });

  it('Passfedernut: Breite P9 und Symmetrie zur Achse A–B', () => {
    const d = spezifikationsDaten(welle());
    const b = d.eigenschaften.find((e) => e.id.endsWith(':b'))!;
    expect(b.angabe?.text).toMatch(/^P9 \(−0,0\d+\/−0,0\d+\)/);
    expect(d.eigenschaften.find((e) => e.id.endsWith(':sym'))?.angabe?.text).toMatch(/^⌯ .* A–B$/);
  });

  it('Bestätigen, eigener Wert und bewusst allgemein', () => {
    const { x } = finde(welle(), ':d', 'lagersitz');
    expect(finde(welle({ [x.id]: { art: 'bestaetigt' } }), ':d', 'lagersitz').x.angabe?.herkunft).toBe('bestaetigt');
    const eigen = finde(welle({ [x.id]: { art: 'eigen', wert: 'm6' } }), ':d', 'lagersitz').x;
    expect(eigen.angabe?.herkunft).toBe('eigen');
    expect(eigen.angabe?.text).toMatch(/^m6/);
    const allg = finde(welle({ [x.id]: { art: 'allgemein' } }), ':d', 'lagersitz').x;
    expect(allg.status).toBe('allgemein');
    expect(allg.bewusstAllgemein).toBe(true);
  });

  it('Texthinweise und Rauheit an Flächen ohne Funktion zählen nicht als offene Vorschläge', () => {
    const d = spezifikationsDaten(welle());
    const offen = offeneVorschlaege(d);
    expect(offen.some((x) => x.id.endsWith(':geradheit'))).toBe(false);
    expect(offen.every((x) => x.status !== 'allgemein')).toBe(true);
  });

  it('Alles bestätigt: keine offenen Vorschläge, Ergebnis ohne Widerspruch', () => {
    const p0 = welle();
    const angaben: Record<string, AngabeWahl> = {};
    for (const x of offeneVorschlaege(spezifikationsDaten(p0))) if (x.vorschlag?.eingabe !== 'rz') angaben[x.id] = { art: 'bestaetigt' };
    const p = welle(angaben);
    const d = spezifikationsDaten(p);
    expect(offeneVorschlaege(d).every((x) => x.vorschlag?.eingabe === 'rz')).toBe(true);
    const r = spezifikationPruefung(p, d);
    expect(r.widersprueche).toEqual([]);
  });

  it('Widerspruch: Formtoleranz neben Ⓔ nicht kleiner als die Maßtoleranz', () => {
    const { x, a } = finde(welle(), ':d', 'lagersitz');
    const p = welle({ [x.id]: { art: 'bestaetigt' }, [`${a.id}:rundheit`]: { art: 'eigen', wert: '0,05' } });
    const r = spezifikationPruefung(p, spezifikationsDaten(p));
    expect(r.widersprueche.some((w) => /wirkungslos/.test(w))).toBe(true);
  });
});

describe('liesAngabe', () => {
  it('Wellen- und Nutfelder nach ISO 286', () => {
    expect(liesAngabe('k6', { eingabe: 'wellenfeld' }, 40).abmasse).toEqual([0.018, 0.002]);
    expect(liesAngabe('P9', { eingabe: 'nutfeld' }, 12).abmasse).toEqual([-0.018, -0.061]);
    expect(liesAngabe('xy', { eingabe: 'wellenfeld' }, 40).fehler).toBeTruthy();
  });
});

describe('Schritte je Abschnitt', () => {
  it('Eigenschaften landen im passenden Schritt', async () => {
    const { spezSchritt } = await import('./spezifikationModel');
    expect(spezSchritt({ id: 'a:d' })).toBe(0);
    expect(spezSchritt({ id: 'a:l' })).toBe(0);
    expect(spezSchritt({ id: 'a:rundheit' })).toBe(1);
    expect(spezSchritt({ id: 'a:schulter-links' })).toBe(2);
    expect(spezSchritt({ id: 'a:rz' })).toBe(3);
    expect(spezSchritt({ id: 'a:radius' })).toBe(4);
    expect(spezSchritt({ id: 'a:e1:b' })).toBe(4);
  });
  it('Art umschalten: Zylinderform → Rundheit, Ⓔ abwählen', () => {
    const { a } = finde(welle(), ':d', 'lagersitz');
    const p = welle({ [`${a.id}:rundheit`]: { art: 'eigen', wert: '0,006', symbol: '○' }, [`${a.id}:d`]: { art: 'eigen', wert: 'k5', huelle: false } });
    const d = spezifikationsDaten(p);
    expect(d.eigenschaften.find((x) => x.id === `${a.id}:rundheit`)?.angabe?.text).toBe('○ 0,006');
    expect(d.eigenschaften.find((x) => x.id === `${a.id}:d`)?.angabe?.text).not.toContain('Ⓔ');
  });
  it('Standard: ISO 22081 mit DIN 2769 (B + Kennzahl, Größenmaß b)', async () => {
    const { allgemeinText } = await import('./spezifikationModel');
    expect(allgemeinText(basis.spezifikation!, basis)).toBe('ISO 22081, DIN 2769 – B5 – b (⌓1 A–B C)');
  });
});
