/**
 * Optionales Modul Spezifikation: Allgemeintoleranzen, Bezugssystem und die Liste aller Eigenschaften der Welle mit der
 * Abweichung, die ohne Einzelangabe zulässig ist (Toleranzlandkarte). Die Geometrie kommt aus der Gestaltung, die
 * Lagerstellen aus Lagersitzen und Entwurf.
 */
import { eigenschaften, groesseText, kontur, type Eigenschaft, type GeoKlasse, type Groessenmass, type LaengenKlasse } from '../core';
import { lagersitz } from './lagerModel';
import type { Welle } from './model';
import { eintraege, type Standardwerte } from './standard';

export interface SpezifikationEinstellungen {
  /** vorbelegte, noch nicht geprüfte Werte (Pfade relativ zu diesem Objekt) */
  standard?: Standardwerte;
  /** System der Allgemeintoleranzen: ISO 2768 (Teil 1 und 2) oder ISO 22081 */
  system: '2768' | '22081';
  /** ISO 22081: Flächenprofiltoleranz in mm zum Bezugssystem A–B, C */
  profil: number;
  /** ISO 22081: allgemeine Größenmaßspezifikation */
  groesse: Groessenmass;
  /** Allgemeintoleranz für Längen und Winkel (ISO 2768-1); bei ISO 22081 Tabelle für die Größenmaße */
  laenge: LaengenKlasse;
  /** Allgemeintoleranz für Form und Lage (ISO 2768-2), 'keine' = nur Teil 1 */
  geo: GeoKlasse;
  /** Längsmaße als Kette der Abschnittslängen oder als Lagen ab dem linken Wellenende */
  bemassung: 'kette' | 'bezug';
}

const STANDARD_PFADE = ['system', 'profil', 'groesse', 'laenge', 'geo', 'bemassung'];

export function neueSpezifikation(): SpezifikationEinstellungen {
  return { system: '22081', profil: 0.5, groesse: { art: 'tabelle' }, laenge: 'm', geo: 'K', bemassung: 'kette' };
}

export function spezifikationAnlegen(): Partial<Welle> {
  const s = neueSpezifikation();
  return { spezifikation: { ...s, standard: eintraege(s, STANDARD_PFADE) } };
}

/** Kurzschreibweise der Allgemeintoleranz wie im Schriftfeld, z. B. „ISO 2768-mK“ */
export const allgemeinText = (s: Pick<SpezifikationEinstellungen, 'system' | 'profil' | 'groesse' | 'laenge' | 'geo'>) =>
  s.system === '22081'
    ? `ISO 22081 ⌓${s.profil.toLocaleString('de-DE')} A–B C, Größenmaße ${groesseText(s.groesse, s.laenge)}`
    : `ISO 2768-${s.laenge}${s.geo === 'keine' ? '' : s.geo}`;

/** Festlager der Welle: aus der Lagerung, sonst aus dem Entwurf */
export function festlagerStelle(p: Welle): 'A' | 'B' {
  const l = p.lagerung;
  if (l) return l.lastQuelle === 'entwurf' && p.entwurf ? p.entwurf.festlager : l.festlager;
  return p.entwurf?.festlager ?? 'A';
}

export interface SpezifikationsDaten {
  eigenschaften: Eigenschaft[];
  /** Lagersitze A und B (gemeinsamer Bezug A–B) */
  lagerA?: ReturnType<typeof lagersitz>;
  lagerB?: ReturnType<typeof lagersitz>;
  /** Schulter, an der das Festlager anliegt (Bezug C): Abschnitt und Seite */
  bezugC?: { abschnittId: string; seite: 'links' | 'rechts'; x: number; d: number };
  festlager: 'A' | 'B';
  fehler?: string;
}

const cache = new WeakMap<object, { s: SpezifikationEinstellungen; e: Welle['entwurf']; l: Welle['lagerung']; d: SpezifikationsDaten }>();

export function spezifikationsDaten(p: Welle): SpezifikationsDaten {
  const g = p.gestaltung;
  const s = p.spezifikation ?? neueSpezifikation();
  const festlager = festlagerStelle(p);
  if (!g || !g.abschnitte.length) return { eigenschaften: [], festlager, fehler: 'Die Spezifikation braucht die Kontur aus der Gestaltung.' };
  const c = cache.get(g);
  if (c && c.s === s && c.e === p.entwurf && c.l === p.lagerung) return c.d;
  const lagerA = lagersitz(p, 'A');
  const lagerB = lagersitz(p, 'B');
  // Bezug C: Anlageschulter des Festlagers, bevorzugt zur Wellenmitte hin
  let bezugC: SpezifikationsDaten['bezugC'];
  const fest = festlager === 'A' ? lagerA : lagerB;
  if (fest && lagerA && lagerB) {
    const k = kontur(g.abschnitte);
    const i = k.findIndex((x) => x.abschnitt.id === fest.id);
    const innen = festlager === 'A' ? 1 : -1;
    for (const dir of [innen, -innen]) {
      const n = k[i + dir];
      if (n && n.abschnitt.art !== 'kegel' && n.abschnitt.d > fest.d) {
        bezugC = { abschnittId: n.abschnitt.id, seite: dir > 0 ? 'links' : 'rechts', x: dir > 0 ? n.x0 : n.x1, d: n.abschnitt.d };
        break;
      }
    }
  }
  const liste = eigenschaften(g.abschnitte, {
    system: s.system,
    profil: s.profil,
    groesse: s.groesse,
    bezugC,
    laenge: s.laenge,
    geo: s.geo,
    bemassung: s.bemassung,
    lagerA: lagerA?.id,
    lagerB: lagerB?.id,
    bohrungen: g.bohrungen,
  });
  const fehler = !lagerA || !lagerB ? 'Für den gemeinsamen Bezug A–B braucht die Gestaltung zwei Lagersitze; ohne sie fehlen die Lauftoleranzen.' : undefined;
  const d: SpezifikationsDaten = { eigenschaften: liste, lagerA, lagerB, bezugC, festlager, fehler };
  cache.set(g, { s, e: p.entwurf, l: p.lagerung, d });
  return d;
}

/** Zusammenfassung für Modulkarte und Ergebnis */
export function spezifikationZahlen(d: SpezifikationsDaten) {
  const e = d.eigenschaften;
  return {
    gesamt: e.length,
    funktion: e.filter((x) => x.status === 'funktion').length,
    norm: e.filter((x) => x.status === 'norm').length,
    allgemein: e.filter((x) => x.status === 'allgemein').length,
    unbegrenzt: e.filter((x) => x.unbegrenzt).length,
  };
}
