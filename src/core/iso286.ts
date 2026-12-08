/**
 * ISO-Toleranzsystem für Längenmaße (DIN EN ISO 286-1): Grundtoleranzen IT4 bis IT16 und Grundabmaße der Wellen
 * für Nennmaße bis 500 mm. Bohrungen nur im System Einheitsbohrung (H, unteres Abmaß 0).
 * Alle Abmaße in µm.
 */

/** Obergrenzen der Hauptbereiche für die Grundtoleranzen (Tabelle 1) */
const IT_BEREICHE = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500];
const IT: Record<number, number[]> = {
  4: [3, 4, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20],
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27],
  6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155],
  10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
  // gröbere Grade für allgemeine Größenmaße (z. B. js13 nach ISO 22081)
  12: [100, 120, 150, 180, 210, 250, 300, 350, 400, 460, 520, 570, 630],
  13: [140, 180, 220, 270, 330, 390, 460, 540, 630, 720, 810, 890, 970],
  14: [250, 300, 360, 430, 520, 620, 740, 870, 1000, 1150, 1300, 1400, 1550],
  15: [400, 480, 580, 700, 840, 1000, 1200, 1400, 1600, 1850, 2100, 2300, 2500],
  16: [600, 750, 900, 1100, 1300, 1600, 1900, 2200, 2500, 2900, 3200, 3600, 4000],
};
export const IT_GRADE = [4, 5, 6, 7, 8, 9, 10, 11];

/** Obergrenzen der Zwischenbereiche für die Grundabmaße (Tabellen 4 und 5) */
const AB_BEREICHE = [3, 6, 10, 14, 18, 24, 30, 40, 50, 65, 80, 100, 120, 140, 160, 180, 200, 225, 250, 280, 315, 355, 400, 450, 500];
const n = NaN;
/** oberes Abmaß es (negativ) bzw. unteres Abmaß ei (positiv) in µm je Zwischenbereich */
const GRUNDABMASS: Record<string, number[]> = {
  e: [-14, -20, -25, -32, -32, -40, -40, -50, -50, -60, -60, -72, -72, -85, -85, -85, -100, -100, -100, -110, -110, -125, -125, -135, -135],
  f: [-6, -10, -13, -16, -16, -20, -20, -25, -25, -30, -30, -36, -36, -43, -43, -43, -50, -50, -50, -56, -56, -62, -62, -68, -68],
  g: [-2, -4, -5, -6, -6, -7, -7, -9, -9, -10, -10, -12, -12, -14, -14, -14, -15, -15, -15, -17, -17, -18, -18, -20, -20],
  h: Array(25).fill(0),
  k: [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5],
  m: [2, 4, 6, 7, 7, 8, 8, 9, 9, 11, 11, 13, 13, 15, 15, 15, 17, 17, 17, 20, 20, 21, 21, 23, 23],
  n: [4, 8, 10, 12, 12, 15, 15, 17, 17, 20, 20, 23, 23, 27, 27, 27, 31, 31, 31, 34, 34, 37, 37, 40, 40],
  p: [6, 12, 15, 18, 18, 22, 22, 26, 26, 32, 32, 37, 37, 43, 43, 43, 50, 50, 50, 56, 56, 62, 62, 68, 68],
  r: [10, 15, 19, 23, 23, 28, 28, 34, 34, 41, 43, 51, 54, 63, 65, 68, 77, 80, 84, 94, 98, 108, 114, 126, 132],
  s: [14, 19, 23, 28, 28, 35, 35, 43, 43, 53, 59, 71, 79, 92, 100, 108, 122, 130, 140, 158, 170, 190, 208, 232, 252],
  t: [n, n, n, n, n, n, 41, 48, 54, 66, 75, 91, 104, 122, 134, 146, 166, 180, 196, 218, 240, 268, 294, 330, 360],
  u: [18, 23, 28, 33, 33, 41, 48, 60, 70, 87, 102, 124, 144, 170, 190, 210, 236, 258, 284, 315, 350, 390, 435, 490, 540],
  v: [n, n, n, n, 39, 47, 55, 68, 81, 102, 120, 146, 172, 202, 228, 252, 284, 310, 340, 385, 425, 475, 530, 595, 660],
  x: [20, 28, 34, 40, 45, 54, 64, 80, 97, 122, 146, 178, 210, 248, 280, 310, 350, 385, 425, 475, 525, 590, 660, 740, 820],
  y: [n, n, n, n, n, 63, 75, 94, 114, 144, 174, 214, 254, 300, 340, 380, 425, 470, 520, 580, 650, 730, 820, 920, 1000],
  z: [26, 35, 42, 50, 60, 73, 88, 112, 136, 172, 210, 258, 310, 365, 415, 465, 520, 575, 640, 710, 790, 900, 1000, 1100, 1250],
  za: [32, 42, 52, 64, 77, 98, 118, 148, 180, 226, 274, 335, 400, 470, 535, 600, 670, 740, 820, 920, 1000, 1150, 1300, 1450, 1600],
  zb: [40, 50, 67, 90, 108, 136, 160, 200, 242, 300, 360, 445, 525, 620, 700, 780, 880, 960, 1050, 1200, 1300, 1500, 1650, 1850, 2100],
  zc: [60, 80, 97, 130, 150, 188, 218, 274, 325, 405, 480, 585, 690, 800, 900, 1000, 1150, 1250, 1350, 1550, 1700, 1900, 2100, 2400, 2600],
};
/** Grundabmaße, bei denen das obere Abmaß es festliegt (Spielpassungen) */
const OBEN = new Set(['e', 'f', 'g', 'h']);
export const WELLEN_ABMASSE = ['e', 'f', 'g', 'h', 'js', 'k', 'm', 'n', 'p', 'r', 's', 't', 'u', 'v', 'x', 'y', 'z', 'za', 'zb', 'zc'];

const bereich = (grenzen: number[], d: number) => grenzen.findIndex((g) => d <= g);

/** Grundtoleranz ITn in µm; NaN außerhalb 0 < d ≤ 500 mm oder für nicht tabellierte Grade */
export function grundtoleranz(grad: number, d: number): number {
  const i = bereich(IT_BEREICHE, d);
  return d > 0 && i >= 0 && IT[grad] ? IT[grad][i] : NaN;
}

export interface Toleranzfeld {
  /** oberes und unteres Abmaß in µm */
  oben: number;
  unten: number;
}

/** Toleranzfeld einer Welle, z. B. ('s', 6) für s6; undefined, wenn es das Feld für d nicht gibt */
export function wellenfeld(abmass: string, grad: number, d: number): Toleranzfeld | undefined {
  const T = grundtoleranz(grad, d);
  if (!Number.isFinite(T)) return undefined;
  if (abmass === 'js') return { oben: T / 2, unten: -T / 2 };
  const i = bereich(AB_BEREICHE, d);
  const tab = GRUNDABMASS[abmass];
  if (!tab || i < 0) return undefined;
  let g = tab[i];
  if (!Number.isFinite(g)) return undefined;
  // k: nur für IT4 bis IT7 positiv, sonst 0 (Tabelle 5)
  if (abmass === 'k' && (grad < 4 || grad > 7)) g = 0;
  return OBEN.has(abmass) ? { oben: g, unten: g - T } : { oben: g + T, unten: g };
}

/** Toleranzfeld der Einheitsbohrung H */
export function bohrungH(grad: number, d: number): Toleranzfeld | undefined {
  const T = grundtoleranz(grad, d);
  return Number.isFinite(T) ? { oben: T, unten: 0 } : undefined;
}

/** Kurzzeichen wie „s6“ zerlegen */
export function feldZerlegen(kz: string): { abmass: string; grad: number } | undefined {
  const m = /^([a-z]{1,2})(\d{1,2})$/.exec(kz.trim());
  return m ? { abmass: m[1], grad: Number(m[2]) } : undefined;
}

/** Passung H/Welle: Höchst- und Mindestübermaß in µm (negativ = Spiel) */
export function passung(bohrung: Toleranzfeld, welle: Toleranzfeld): { Ug: number; Uk: number } {
  return { Ug: welle.oben - bohrung.unten, Uk: welle.unten - bohrung.oben };
}

/**
 * ISO-Passungen (Einheitsbohrung), deren Übermaße in ein Fenster [Ukerf, Ugzul] passen. Üblich sind Bohrung und Welle
 * mit benachbarten Graden (H6/5, H7/6, H8/7); sortiert nach Bevorzugung und Abstand zu den Grenzen.
 */
export function passungenImFenster(d: number, Ukerf: number, Ugzul: number): { text: string; bohrungGrad: number; wellenfeld: string; Ug: number; Uk: number; reserve: number }[] {
  const out: { text: string; bohrungGrad: number; wellenfeld: string; Ug: number; Uk: number; reserve: number }[] = [];
  for (const [bg, wg] of [[7, 6], [6, 5], [8, 7]] as const) {
    const b = bohrungH(bg, d);
    if (!b) continue;
    for (const a of WELLEN_ABMASSE.slice(WELLEN_ABMASSE.indexOf('k'))) {
      const w = wellenfeld(a, wg, d);
      if (!w) continue;
      const { Ug, Uk } = passung(b, w);
      if (Uk >= Ukerf && Ug <= Ugzul) out.push({ text: `H${bg}/${a}${wg}`, bohrungGrad: bg, wellenfeld: `${a}${wg}`, Ug, Uk, reserve: Math.min(Uk - Ukerf, Ugzul - Ug) });
    }
  }
  // H7/x6 zuerst (übliche Werkstattpaarung), sonst nach Reserve
  return out.sort((u, v) => (u.bohrungGrad === 7 ? 0 : 1) - (v.bohrungGrad === 7 ? 0 : 1) || v.reserve - u.reserve);
}

/**
 * Toleranzfeld einer Bohrung (Innenmaß, z. B. Breite einer Passfedernut) für H, JS, N und P bei Grad 8 bis 11
 * (ISO 286-1: N mit IT > 8 hat ES = 0; P mit IT > 7 hat ES = −ei der Welle p). Andere Fälle: undefined.
 */
export function bohrungsfeld(abmass: 'H' | 'JS' | 'N' | 'P', grad: number, d: number): Toleranzfeld | undefined {
  const T = grundtoleranz(grad, d);
  if (!Number.isFinite(T) || grad < 8) return undefined;
  if (abmass === 'H') return { oben: T, unten: 0 };
  if (abmass === 'JS') return { oben: T / 2, unten: -T / 2 };
  if (abmass === 'N') return grad > 8 ? { oben: 0, unten: -T } : undefined;
  const i = bereich(AB_BEREICHE, d);
  const p = i >= 0 ? GRUNDABMASS.p[i] : NaN;
  return Number.isFinite(p) ? { oben: -p, unten: -p - T } : undefined;
}
