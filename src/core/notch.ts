/**
 * Formzahlen und Kerbwirkungszahlen nach DIN 743-2.
 */
import { K3, KF, stuetzzahl } from './factors';
import type { LoadType, MaterialGroup, Notch, Note } from './types';

const LOADS: LoadType[] = ['zd', 'b', 't'];

/** Konstanten für Gl. (9), DIN 743-2, Tabelle 3 */
const FORMZAHL_KONSTANTEN = {
  rundnut: {
    zd: { A: 0.22, B: 1.37, C: 0, z: 0 },
    b: { A: 0.2, B: 2.75, C: 0, z: 0 },
    t: { A: 0.7, B: 10.3, C: 0, z: 0 },
  },
  absatz: {
    zd: { A: 0.62, B: 3.5, C: 0, z: 0 },
    b: { A: 0.62, B: 5.8, C: 0.2, z: 3 },
    t: { A: 3.4, B: 19, C: 1, z: 2 },
  },
} as const;

/** Formzahl für Absatz oder Rundnut nach DIN 743-2, Gl. (9) */
export function formzahlGl9(
  form: 'absatz' | 'rundnut',
  load: LoadType,
  d: number,
  D: number,
  r: number,
): number {
  const t = (D - d) / 2;
  const { A, B, C, z } = FORMZAHL_KONSTANTEN[form][load];
  const sum =
    A * (r / t) + 2 * B * (r / d) * (1 + 2 * (r / d)) ** 2 + (C ? C * (r / t) ** z * (d / D) : 0);
  return 1 + 1 / Math.sqrt(sum);
}

/** Bezogenes Spannungsgefälle G' für Absatz oder Rundnut, DIN 743-2, Tabelle 2 */
export function spannungsgefaelle(
  form: 'absatz' | 'rundnut',
  load: LoadType,
  d: number,
  D: number,
  r: number,
): number {
  const t = (D - d) / 2;
  const phi = d / D > 0.67 && r > 0 ? 1 / (4 * Math.sqrt(t / r) + 2) : 0;
  if (form === 'rundnut') return load === 't' ? 1 / r : (2 * (1 + phi)) / r;
  return load === 't' ? 1.15 / r : (2.3 * (1 + phi)) / r;
}

/** Formzahl für Querbohrung, DIN 743-2, Bild 12 (x = 2r/d = dL/d) */
export function formzahlQuerbohrung(load: LoadType, d: number, dL: number): number {
  const x = dL / d;
  if (load === 'zd') return 3 - x;
  if (load === 'b') return 3 + 1.4 * x - 2.8 * Math.sqrt(x);
  return 2.023 - 1.125 * Math.sqrt(x);
}

/** Bezogenes Spannungsgefälle für Querbohrung, DIN 743-2, Bild 12 */
export function spannungsgefaelleQuerbohrung(load: LoadType, d: number, dL: number): number {
  const r = dL / 2;
  if (load === 'zd') return 2.3 / r;
  if (load === 'b') return 2.3 / r + 2 / d;
  return 1.15 / r + 2 / d;
}

/** Passfeder, DIN 743-2, Tabelle 1 (dBK = 40 mm) */
export function betaPassfeder(sigmaBd: number, anzahl: 1 | 2): Record<LoadType, number> {
  const bs = 3.0 * (sigmaBd / 1000) ** 0.38;
  const bt = 0.56 * bs + 0.1;
  const f = anzahl === 2 ? 1.15 : 1;
  return { zd: bs * f, b: bs * f, t: bt * f };
}

/** Pressverband, DIN 743-2, Tabelle 1 (dBK = 40 mm) */
export function betaPressverband(sigmaBd: number): Record<LoadType, number> {
  const bs = 2.7 * (sigmaBd / 1000) ** 0.43;
  return { zd: bs, b: bs, t: 0.65 * bs };
}

/** Keilwelle, Kerbzahnwelle, Zahnwelle, DIN 743-2, Bild 1 (dBK = 29 mm) */
export function betaKeilwelle(
  sigmaBd: number,
  profil: 'keilwelle' | 'kerbzahnwelle' | 'zahnwelle',
): Record<LoadType, number> {
  const bStar = Math.exp(4.2e-7 * sigmaBd ** 2);
  const bt = profil === 'zahnwelle' ? 1 + 0.75 * (bStar - 1) : bStar;
  const k = profil === 'keilwelle' ? 0.45 : profil === 'kerbzahnwelle' ? 0.65 : 0.49;
  const bs = 1 + k * (bStar - 1);
  return { zd: bs, b: bs, t: bt };
}

/** Umlaufende Spitzkerbe, DIN 743-2, Bild 2 (dBK = 15 mm) */
export function betaSpitzkerbe(sigmaBd: number): Record<LoadType, number> {
  const x = sigmaBd / 100;
  const bb = 0.0923 * x + 0.985;
  return { zd: 0.109 * x + 1.074, b: bb, t: 0.8 * bb };
}

/** Strukturradius nach Neuber ρ* in mm, DIN 743-2, 4.2.4 */
export function strukturradius(sigmaSd: number): number {
  return 10 ** -(0.514 + 0.00152 * sigmaSd);
}

/** Umlaufende Rechtecknut, DIN 743-2, 4.2.4 (dBK = 30 mm), ohne Begrenzung */
export function betaRechtecknut(
  d: number,
  D: number,
  r: number,
  m: number,
  sigmaSd: number,
): { beta: Record<LoadType, number>; rho: number; rf: Record<LoadType, number> } {
  const t = (D - d) / 2;
  const rho = strukturradius(sigmaSd);
  const rfS = r + 2.9 * rho;
  const rfT = r + rho;
  const star = {
    zd: 0.9 * (1.27 + 1.17 * Math.sqrt(t / rfS)),
    b: 0.9 * (1.14 + 1.08 * Math.sqrt(t / rfS)),
    t: 1.48 + 0.45 * Math.sqrt(t / rfT),
  };
  const f = m / t >= 1.4 ? 1 : 1.08 * (m / t) ** -0.2;
  return {
    beta: { zd: star.zd * f, b: star.b * f, t: star.t * f },
    rho,
    rf: { zd: rfS, b: rfS, t: rfT },
  };
}

/** Angaben zur Oberflächenrauheit bei experimentell bestimmten Kerbwirkungszahlen */
type KFMode = { mode: 'gl18' } | { mode: 'eins' } | { mode: 'verhaeltnis'; RzB: number };

/** Ergebnis der Kerbberechnung je Beanspruchungsart */
export interface NotchFactors {
  /** Formzahl (falls bekannt) */
  alpha?: number;
  /** bezogenes Spannungsgefälle G' in 1/mm */
  G?: number;
  /** Stützzahl */
  n?: number;
  /** experimentelle Kerbwirkungszahl für dBK */
  betaDBK?: number;
  dBK?: number;
  K3d?: number;
  K3dBK?: number;
  /** Kerbwirkungszahl für den Bauteildurchmesser d */
  beta: number;
  /** Einflussfaktor der Oberflächenrauheit */
  KF: number;
  /** Einflussfaktor der Oberflächenrauheit für Bauteil- und Probenrauheit (Gl. (20), (21)) */
  KFRz?: number;
  KFRzB?: number;
}

export interface NotchResult {
  factors: Record<LoadType, NotchFactors>;
  /** Umdrehungskerbe im Sinne von DIN 743-1, Tabelle 2 */
  umlaufend: boolean;
  /** Strukturradius (nur Rechtecknut) */
  rho?: number;
  /** KV ist zu 1 zu setzen (einsatzgehärtete Profilwelle, DIN 743-2, Bild 1) */
  kvEins?: boolean;
  notes: Note[];
}

export interface NotchContext {
  d: number;
  /** σB(d) = K1(deff)·σB(dB) */
  sigmaBd: number;
  /** σS(d) = K1(deff)·σS(dB) */
  sigmaSd: number;
  Rz: number;
  hardLayer: boolean;
  /** Werkstoffgruppe (für einsatzgehärtete Profilwellen) */
  group?: MaterialGroup;
}

function fromAlphaG(
  alpha: Record<LoadType, number>,
  G: Record<LoadType, number>,
  ctx: NotchContext,
): Record<LoadType, NotchFactors> {
  const out = {} as Record<LoadType, NotchFactors>;
  for (const l of LOADS) {
    const n = stuetzzahl(G[l], ctx.sigmaSd, ctx.hardLayer, alpha[l]);
    out[l] = { alpha: alpha[l], G: G[l], n, beta: alpha[l] / n, KF: KF(ctx.Rz, ctx.sigmaBd, l) };
  }
  return out;
}

function fromExperiment(
  betaDBK: Record<LoadType, number>,
  dBK: number,
  kf: KFMode,
  ctx: NotchContext,
  cap?: Record<LoadType, number>,
): Record<LoadType, NotchFactors> {
  const out = {} as Record<LoadType, NotchFactors>;
  for (const l of LOADS) {
    const bDBK = cap ? Math.min(betaDBK[l], cap[l]) : betaDBK[l];
    const K3d = K3(ctx.d, bDBK);
    const K3dBK = K3(dBK, bDBK);
    let beta = (bDBK * K3dBK) / K3d;
    if (cap) beta = Math.min(beta, cap[l]);
    const f: NotchFactors = { betaDBK: bDBK, dBK, K3d, K3dBK, beta, KF: 1 };
    if (kf.mode === 'gl18') f.KF = KF(ctx.Rz, ctx.sigmaBd, l);
    if (kf.mode === 'verhaeltnis') {
      f.KFRz = KF(ctx.Rz, ctx.sigmaBd, l);
      f.KFRzB = KF(kf.RzB, ctx.sigmaBd, l);
      f.KF = f.KFRz / f.KFRzB;
    }
    out[l] = f;
  }
  return out;
}

const map = (f: (l: LoadType) => number) =>
  ({ zd: f('zd'), b: f('b'), t: f('t') }) as Record<LoadType, number>;

/** Berechnet Formzahlen, Kerbwirkungszahlen und Rauheitsfaktoren für eine Kerbe */
export function notchFactors(notch: Notch, ctx: NotchContext): NotchResult {
  const { d } = ctx;
  const notes: Note[] = [];
  switch (notch.kind) {
    case 'none':
      return {
        factors: {
          zd: { beta: 1, KF: KF(ctx.Rz, ctx.sigmaBd, 'zd') },
          b: { beta: 1, KF: KF(ctx.Rz, ctx.sigmaBd, 'b') },
          t: { beta: 1, KF: KF(ctx.Rz, ctx.sigmaBd, 't') },
        },
        umlaufend: false,
        notes,
      };
    case 'absatz':
    case 'freistich':
    case 'rundnut': {
      const form = notch.kind === 'rundnut' ? 'rundnut' : 'absatz';
      const { D, r } = notch;
      const t = (D - d) / 2;
      if (r / t < 0.03) notes.push({ level: 'warn', text: `r/t = ${(r / t).toFixed(3)} < 0,03: Gl. (9) aus DIN 743-2 ist hier nicht gültig.`, ausserhalb: true });
      if (d / D > 0.98) notes.push({ level: 'warn', text: `d/D = ${(d / D).toFixed(3)} > 0,98: Gl. (9) aus DIN 743-2 ist hier nicht gültig.`, ausserhalb: true });
      const alpha = map((l) => formzahlGl9(form, l, d, D, r));
      if (Object.values(alpha).some((a) => a > 6)) notes.push({ level: 'warn', text: 'Formzahl α > 6 außerhalb des Gültigkeitsbereichs von Gl. (9).', ausserhalb: true });
      if (form === 'rundnut' && r / t > 1) notes.push({ level: 'info', text: 'Für Rundnuten mit r/t > 1 liefert Gl. (9) etwas zu große Formzahlen (sichere Seite).' });
      const G = map((l) => spannungsgefaelle(form, l, d, D, r));
      return { factors: fromAlphaG(alpha, G, ctx), umlaufend: true, notes };
    }
    case 'querbohrung': {
      const x = notch.dL / d;
      if (x > 0.3) notes.push({ level: 'warn', text: `2r/d = ${x.toFixed(2)} > 0,3: außerhalb des Diagrammbereichs von DIN 743-2, Bild 12.`, ausserhalb: true });
      const alpha = map((l) => formzahlQuerbohrung(l, d, notch.dL));
      const G = map((l) => spannungsgefaelleQuerbohrung(l, d, notch.dL));
      return { factors: fromAlphaG(alpha, G, ctx), umlaufend: false, notes };
    }
    case 'formzahl':
      return { factors: fromAlphaG(notch.alpha, notch.G, ctx), umlaufend: notch.umlaufend, notes };
    case 'kerbwirkungszahl': {
      const factors = {} as Record<LoadType, NotchFactors>;
      for (const l of LOADS) factors[l] = { beta: notch.beta[l], KF: KF(ctx.Rz, ctx.sigmaBd, l) };
      return { factors, umlaufend: notch.umlaufend, notes };
    }
    case 'passfeder':
      notes.push({ level: 'info', text: 'Kerbwirkungszahlen der Passfedernut sind Richtwerte (DIN 743-2, Tabelle 1, Fußnote a). Bei reiner Umlaufbiegung sind Tragfähigkeitsminderungen bis Faktor 1,3 möglich.' });
      return {
        factors: fromExperiment(betaPassfeder(ctx.sigmaBd, notch.anzahl), 40, { mode: 'eins' }, ctx),
        umlaufend: false,
        notes,
      };
    case 'pressverband':
      notes.push({ level: 'info', text: 'Kerbwirkungszahlen des Pressverbands sind Richtwerte (DIN 743-2, Tabelle 1). Ein angrenzender Wellenabsatz ist als eigener Querschnitt nachzuweisen.' });
      return {
        factors: fromExperiment(betaPressverband(ctx.sigmaBd), 40, { mode: 'eins' }, ctx),
        umlaufend: false,
        notes,
      };
    case 'keilwelle':
      if (ctx.hardLayer && (ctx.group === 'einsatzstahl' || ctx.group === 'einsatzstahl-crnimo')) {
        notes.push({ level: 'info', text: 'Einsatzgehärtete Profilwelle: β = 1,0 und KV = 1 nach DIN 743-2, Bild 1.' });
        return {
          factors: fromExperiment({ zd: 1, b: 1, t: 1 }, 29, { mode: 'eins' }, ctx),
          umlaufend: false,
          kvEins: true,
          notes,
        };
      }
      return {
        factors: fromExperiment(betaKeilwelle(ctx.sigmaBd, notch.profil), 29, { mode: 'eins' }, ctx),
        umlaufend: false,
        notes,
      };
    case 'spitzkerbe':
      notes.push({ level: 'info', text: 'Spitzkerbe: Werte gelten für r = 0,1 mm und t/d = 0,05 bis 0,20 (DIN 743-2, 4.2.3).' });
      return {
        factors: fromExperiment(betaSpitzkerbe(ctx.sigmaBd), 15, { mode: 'verhaeltnis', RzB: 20 }, ctx),
        umlaufend: true,
        notes,
      };
    case 'rechtecknut': {
      const { beta, rho } = betaRechtecknut(d, notch.D, notch.r, notch.m, ctx.sigmaSd);
      const cap = { zd: 4, b: 4, t: 2.5 };
      if (beta.b > 4 || beta.zd > 4 || beta.t > 2.5) notes.push({ level: 'info', text: 'Kerbwirkungszahl auf βσ = 4 bzw. βτ = 2,5 begrenzt (DIN 743-2, Anmerkung zu Bild 3).' });
      return {
        factors: fromExperiment(beta, 30, { mode: 'verhaeltnis', RzB: 20 }, ctx, cap),
        umlaufend: true,
        rho,
        notes,
      };
    }
  }
}

/** Querschnittswerte (Nennspannungsbezug) */
export interface SectionProperties {
  /** Fläche in mm² */
  A: number;
  /** Biegewiderstandsmoment in mm³ */
  Wb: number;
  /** Torsionswiderstandsmoment in mm³ */
  Wt: number;
}

/** Querschnittswerte nach DIN 743-1, Tabelle 1; bei Querbohrung nach DIN 743-2, Bild 12 */
export function sectionProperties(d: number, di: number, notch: Notch): SectionProperties {
  if (notch.kind === 'querbohrung') {
    const r = notch.dL / 2;
    return {
      A: (Math.PI * d ** 2) / 4 - 2 * r * d,
      Wb: (Math.PI * d ** 3) / 32 - (r * d ** 2) / 3,
      Wt: (Math.PI * d ** 3) / 16 - (r * d ** 2) / 3,
    };
  }
  return {
    A: (Math.PI / 4) * (d ** 2 - di ** 2),
    Wb: (Math.PI / 32) * ((d ** 4 - di ** 4) / d),
    Wt: (Math.PI / 16) * ((d ** 4 - di ** 4) / d),
  };
}
