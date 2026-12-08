/**
 * E DIN 2769:2026-09 (Entwurf): Tabellenwerte für die allgemeinen Spezifikationen nach ISO 22081.
 * Hier umgesetzt: einzelne Allgemeintoleranzwerte für Flächenprofile (Tabelle 1, Grad A1 … D8 nach dem Durchmesser SD
 * der kleinsten umschriebenen Kugel des Teils) und variable Allgemeintoleranzwerte für Linear size (Tabelle 4, Klasse a … d).
 */

export type Din2769Buchstabe = 'A' | 'B' | 'C' | 'D';
export type Din2769Klasse = 'a' | 'b' | 'c' | 'd';

/** obere Grenzen der Bereiche (bis einschließlich) für SD (Tabelle 1) und Nennmaß (Tabelle 4) in mm */
const BEREICHE = [3, 6, 30, 120, 400, 1000, 2000, 4000];

/** Tabelle 1: einzelne Allgemeintoleranzwerte für Flächenprofile in mm, Kennzahl 1 … 8 */
const PROFIL: Record<Din2769Buchstabe, number[]> = {
  A: [0.1, 0.1, 0.2, 0.3, 0.4, 0.6, 1, 2],
  B: [0.2, 0.2, 0.4, 0.6, 1, 1.6, 2.4, 4],
  C: [0.4, 0.6, 1, 1.6, 2.4, 4, 6, 8],
  D: [0.6, 1, 2, 3, 5, 8, 12, 16],
};

/** Tabelle 4: variable Allgemeintoleranzwerte für Linear size, ± in mm */
const GROESSE: Record<Din2769Klasse, number[]> = {
  a: [0.05, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 1],
  b: [0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 2],
  c: [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 4],
  d: [0.3, 0.5, 1, 1.5, 2.5, 4, 6, 8],
};

const bereich = (x: number) => BEREICHE.findIndex((b) => x <= b + 1e-9);

/** Kennzahl 1 … 8 aus dem Durchmesser SD der kleinsten umschriebenen Kugel; undefined über 4000 mm */
export function din2769Kennzahl(sd: number): number | undefined {
  const i = bereich(sd);
  return i < 0 ? undefined : i + 1;
}

/** Flächenprofilwert (Zonenbreite) in mm für Grad Buchstabe + Kennzahl, z. B. B5 → 1 */
export const din2769Profil = (b: Din2769Buchstabe, kennzahl: number): number | undefined => PROFIL[b][kennzahl - 1];

/** Allgemeines Größenmaß ± in mm nach Klasse und Nennmaß */
export function din2769Groesse(k: Din2769Klasse, nenn: number): number | undefined {
  const i = bereich(nenn);
  return i < 0 || !(nenn > 0) ? undefined : GROESSE[k][i];
}

/** SD einer Welle: kleinste umschriebene Kugel eines Zylinders mit Länge L und größtem Durchmesser D */
export const wellenSD = (L: number, D: number) => Math.hypot(L, D);
