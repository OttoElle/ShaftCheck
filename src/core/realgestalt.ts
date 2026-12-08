/**
 * Mögliche Realgestalt eines zylindrischen Mantels innerhalb seiner Spezifikation (Ideal neben Real).
 *
 * Modell (bewusst einfach, zur Anschauung, kein Messverfahren):
 * - Örtliches Zweipunktmaß d(x) linear zwischen zwei Werten (Kegeligkeit), nach ISO 14405-1 nur Zweipunktmaß.
 * - Querschnitt als Gleichdick mit drei Bögen: r(φ) = d(x)/2 + a·cos 3φ. Das Zweipunktmaß bleibt dabei überall d(x),
 *   die Rundheitsabweichung ist 2a. Das ist die Form, die ein reines Größenmaß nicht erkennt.
 * - Achse gebogen (Bogenhöhe f) und gegen die Bezugsachse versetzt (e).
 *
 * Grenzen:
 * - Hüllbedingung Ⓔ: max. örtlicher Radius + a + f ≤ Maximum-Material-Maß/2 (ideale Hülle, ISO 14405-1);
 *   die Form nutzt den Platz bis zur Hülle, das örtliche Maß rückt dafür bis zum Minimum-Material-Maß.
 * - Zylinderform t: 2a + 2f ≤ t; Rundheit t: 2a ≤ t (Geradheit dann frei).
 * - Rundlauf t (↗, je Querschnitt): 2(e + f) + 2a ≤ t; Gesamtrundlauf (⌰) zusätzlich + halbe Durchmesserdifferenz.
 * Was keine Spezifikation begrenzt, bekommt einen Beispielwert, der sichtbar größer als die Maßtoleranz ist.
 */

export type Begrenzung = 'spez' | 'huelle' | 'lauf' | 'frei';

export interface MantelSpez {
  /** Nenndurchmesser in mm */
  d: number;
  /** oberes und unteres Abmaß des Durchmessers in mm */
  es: number;
  ei: number;
  /** Hüllbedingung Ⓔ */
  huelle: boolean;
  /** Formtoleranz: Zylinderform (begrenzt Rundheit und Geradheit) oder nur Rundheit */
  form?: { t: number; art: 'zylinder' | 'rund' };
  /** Lauftoleranz zur Bezugsachse: Rundlauf je Querschnitt oder Gesamtrundlauf */
  lauf?: { t: number; art: 'rund' | 'gesamt' };
}

export interface RealMantel {
  /** örtliche Zweipunktmaße am linken und rechten Ende in mm */
  dLinks: number;
  dRechts: number;
  /** Bogenamplitude der Gleichdickform (radial) in mm */
  a: number;
  /** Bogenhöhe der Achse in mm */
  f: number;
  /** Versatz der Achse zur Bezugsachse in mm */
  e: number;
  /** was die jeweilige Abweichung begrenzt */
  grenze: { groesse: Begrenzung; form: Begrenzung; achse: Begrenzung; lage: Begrenzung };
  /** Kennwerte des Beispiels in mm */
  rundheit: number;
  geradheit: number;
  rundlauf: number;
  /** größte Abweichung von der Nenngeometrie (radial) in mm, für den Maßstab */
  maxAbw: number;
}

/** Beispielwert für nicht begrenzte Abweichungen: deutlich größer als die Maßtoleranz */
const FREI = 1.5;

export function realgestalt(s: MantelSpez): RealMantel {
  const T = Math.max(s.es - s.ei, 1e-4);
  const lms = s.d + s.ei;
  const mms = s.d + s.es;
  // gewünschte Form- und Achsabweichung aus der Spezifikation, sonst Beispielwert
  let a: number;
  let f: number;
  let form: Begrenzung = 'spez';
  let achse: Begrenzung = 'spez';
  if (s.form?.art === 'zylinder') {
    a = s.form.t / 4;
    f = s.form.t / 4;
  } else if (s.form?.art === 'rund') {
    a = s.form.t / 2;
    f = (FREI * T) / 2;
    achse = 'frei';
  } else {
    a = (FREI * T) / 2;
    f = (FREI * T) / 2;
    form = 'frei';
    achse = 'frei';
  }
  let dMin = lms;
  let dMax = mms;
  let groesse: Begrenzung = 'spez';
  if (s.huelle) {
    // Hülle: Form und Biegung dürfen den Raum zwischen örtlichem Maß und Maximum-Material-Maß nutzen,
    // höchstens also T/2 radial, wenn das Teil überall im Minimum-Material-Maß ist
    const budget = T / 2;
    if (a + f > budget) {
      // die Hülle ist hier enger als Form- bzw. Achsangabe: sie ist maßgebend
      const k = budget / (a + f);
      a *= k;
      f *= k;
      form = 'huelle';
      achse = 'huelle';
    }
    dMax = mms - 2 * (a + f);
    groesse = 'huelle';
  }
  // Lauf: begrenzt Versatz, Biegung, Rundheit (und beim Gesamtrundlauf die Kegeligkeit)
  let e: number;
  let lage: Begrenzung = 'spez';
  if (s.lauf) {
    const taper = s.lauf.art === 'gesamt' ? (dMax - dMin) / 2 : 0;
    const bedarf = 2 * f + 2 * a + taper;
    if (bedarf > s.lauf.t) {
      const k = s.lauf.t / bedarf;
      a *= k;
      f *= k;
      if (taper) {
        const mitte = (dMin + dMax) / 2;
        const halb = ((dMax - dMin) / 2) * k;
        dMin = mitte - halb;
        dMax = mitte + halb;
      }
      // der Lauf ist hier enger als Form- bzw. Achsangabe: er ist maßgebend
      form = 'lauf';
      achse = 'lauf';
      if (taper) groesse = 'lauf';
      e = 0;
    } else e = (s.lauf.t - bedarf) / 2;
  } else {
    e = FREI * T;
    lage = 'frei';
  }
  const rundheit = 2 * a;
  const geradheit = 2 * f;
  const rundlauf = 2 * (e + f) + 2 * a + (s.lauf?.art === 'gesamt' ? (dMax - dMin) / 2 : 0);
  const maxAbw = Math.max(Math.abs(dMax - s.d) / 2, Math.abs(dMin - s.d) / 2) + a + e + f;
  return { dLinks: dMin, dRechts: dMax, a, f, e, grenze: { groesse, form, achse, lage }, rundheit, geradheit, rundlauf, maxAbw };
}

/** örtliches Zweipunktmaß an der Stelle ξ ∈ [0, 1] */
export const realDurchmesser = (r: RealMantel, xi: number) => r.dLinks + (r.dRechts - r.dLinks) * xi;

/** Lage der Achse (nach oben) an der Stelle ξ: Versatz + Bogen */
export const realAchse = (r: RealMantel, xi: number) => r.e + r.f * 4 * xi * (1 - xi);

/** Radius des Querschnitts an der Stelle ξ in Richtung φ (φ = 0 oben), bezogen auf die eigene Achse */
export const realRadius = (r: RealMantel, xi: number, phi: number) => realDurchmesser(r, xi) / 2 + r.a * Math.cos(3 * phi);
