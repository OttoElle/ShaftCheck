/**
 * Optionales Modul Spezifikation: Allgemeintoleranzen, Bezugssystem und die Liste aller Eigenschaften der Welle mit der
 * Abweichung, die ohne Einzelangabe zulässig ist (Toleranzlandkarte). Die Geometrie kommt aus der Gestaltung, die
 * Lagerstellen aus Lagersitzen und Entwurf.
 */
import { eigenschaften, kontur, type Eigenschaft, type GeoKlasse, type LaengenKlasse } from '../core';
import { lagersitz } from './lagerModel';
import type { Welle } from './model';
import { eintraege, type Standardwerte } from './standard';

export interface SpezifikationEinstellungen {
  /** vorbelegte, noch nicht geprüfte Werte (Pfade relativ zu diesem Objekt) */
  standard?: Standardwerte;
  /** Allgemeintoleranz für Längen und Winkel (ISO 2768-1) */
  laenge: LaengenKlasse;
  /** Allgemeintoleranz für Form und Lage (ISO 2768-2), 'keine' = nur Teil 1 */
  geo: GeoKlasse;
  /** Längsmaße als Kette der Abschnittslängen oder als Lagen ab dem linken Wellenende */
  bemassung: 'kette' | 'bezug';
}

const STANDARD_PFADE = ['laenge', 'geo', 'bemassung'];

export function neueSpezifikation(): SpezifikationEinstellungen {
  return { laenge: 'm', geo: 'K', bemassung: 'kette' };
}

export function spezifikationAnlegen(): Partial<Welle> {
  const s = neueSpezifikation();
  return { spezifikation: { ...s, standard: eintraege(s, STANDARD_PFADE) } };
}

/** Kurzschreibweise der Allgemeintoleranz wie im Schriftfeld, z. B. „ISO 2768-mK“ */
export const allgemeinText = (s: Pick<SpezifikationEinstellungen, 'laenge' | 'geo'>) => `ISO 2768-${s.laenge}${s.geo === 'keine' ? '' : s.geo}`;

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
  const liste = eigenschaften(g.abschnitte, { laenge: s.laenge, geo: s.geo, bemassung: s.bemassung, lagerA: lagerA?.id, lagerB: lagerB?.id, bohrungen: g.bohrungen });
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
    unbegrenzt: e.filter((x) => x.geo && x.tol === undefined).length,
  };
}
