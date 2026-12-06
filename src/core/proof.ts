/**
 * Festigkeitsnachweis eines Querschnitts nach DIN 743-1
 * (Dauerfestigkeit Abschnitt 4, bleibende Verformung und Anriss Abschnitt 5).
 */
import { K1, K2, k1Equation } from './factors';
import { notchFactors, sectionProperties, type NotchFactors, type SectionProperties } from './notch';
import { nachweisTeil4, type Teil4Ergebnis } from './kollektiv';
import type { CrossSectionInput, LoadType, Note } from './types';

const LOADS: LoadType[] = ['zd', 'b', 't'];

/** Werkstoff-Wechselfestigkeiten für dB nach DIN 743-3, Gl. (1) bis (3) */
export function wechselfestigkeiten(input: CrossSectionInput['material']): Record<LoadType, number> {
  return {
    zd: input.sigmaZdW ?? 0.4 * input.sigmaB,
    b: input.sigmaBW ?? 0.5 * input.sigmaB,
    t: input.tauTW ?? 0.3 * input.sigmaB,
  };
}

/** Erhöhungsfaktor der Fließgrenze γF, DIN 743-1, Tabelle 2 */
export function gammaF(load: LoadType, alphaOrBeta: number, umlaufend: boolean, hardLayer: boolean): number {
  if (load === 't' || !umlaufend || hardLayer) return 1;
  if (alphaOrBeta <= 1.5) return 1;
  if (alphaOrBeta <= 2) return 1.05;
  if (alphaOrBeta <= 3) return 1.1;
  return 1.15;
}

/** Statische Stützwirkung K2F, DIN 743-1, Tabelle 3 */
export function K2F(load: LoadType, hollow: boolean, hardLayer: boolean): number {
  if (hardLayer) return 1;
  if (load === 'zd') return 1;
  if (load === 'b') return hollow ? 1.1 : 1.2;
  return hollow ? 1 : 1.2;
}

/** Gesamteinflussfaktor Kσ bzw. Kτ, DIN 743-1, Gl. (8), (9) */
export function gesamteinflussfaktor(beta: number, K2d: number, KF: number, KV: number): number {
  return (beta / K2d + 1 / KF - 1) / KV;
}

/** Vergleichsmittelspannungen σmv, τmv nach DIN 743-1, Gl. (23), (24) bzw. mit Hilfsgröße H */
export function vergleichsmittelspannung(sigmaZdm: number, sigmaBm: number, tauTm: number) {
  const s = sigmaZdm + sigmaBm;
  let sigmaMv: number;
  let H: number | undefined;
  if (s >= 0) {
    sigmaMv = Math.sqrt(s ** 2 + 3 * tauTm ** 2);
  } else {
    H = s ** 3 / Math.abs(s) + 3 * tauTm ** 2;
    sigmaMv = H === 0 ? 0 : (H / Math.abs(H)) * Math.sqrt(Math.abs(H));
  }
  const tauMv = sigmaMv < 0 ? 0 : sigmaMv / Math.sqrt(3);
  return { sigmaMv, tauMv, H };
}

export interface AdkResult {
  /** ertragbare Amplitude σADK bzw. τtADK */
  ADK: number;
  /** angewendete Gleichung aus DIN 743-1 */
  gleichung: string;
}

/**
 * Ertragbare Amplitude σADK nach DIN 743-1, 4.3 (Fall 1 und Fall 2) einschließlich
 * Druckbereich nach Anhang A, Tabelle A.1.
 *
 * @param mv Vergleichsmittelspannung (σmv bzw. τmv)
 * @param a vorhandene Amplitude (nur Fall 2)
 * @param sigmaDFK Druckfließgrenze (σzdFK), nur für Normalspannungen
 * @param sigmaBd Zugfestigkeit σB(d)
 */
export function ertragbareAmplitude(params: {
  loadCase: 1 | 2;
  load: LoadType;
  WK: number;
  FK: number;
  psi: number;
  mv: number;
  a: number;
  sigmaDFK: number;
  sigmaBd: number;
}): AdkResult {
  const { loadCase, load, WK, FK, psi, mv, a, sigmaDFK, sigmaBd } = params;
  const tor = load === 't';
  if (loadCase === 1) {
    if (!tor && mv < 0) {
      const grenz = (WK - sigmaDFK) * (1 - WK / (2 * sigmaBd));
      if (mv < grenz) return { ADK: mv + sigmaDFK, gleichung: 'Tabelle A.1, Fall 1' };
    }
    if (mv <= (FK - WK) / (1 - psi)) {
      return { ADK: WK - psi * mv, gleichung: tor ? '(12)' : load === 'b' ? '(11)' : '(10)' };
    }
    return { ADK: FK - mv, gleichung: tor ? '(14)' : '(13)' };
  }
  // Fall 2
  const q = mv / a;
  if (!tor && q < 0) {
    const grenz = (WK - sigmaDFK) / (psi * sigmaDFK + WK);
    if (q < grenz) return { ADK: (sigmaDFK * a) / (a - mv), gleichung: 'Tabelle A.1, Fall 2' };
  }
  const denom = WK - FK * psi;
  const limit = denom > 0 ? (FK - WK) / denom : Infinity;
  if (q <= limit) {
    return { ADK: WK / (1 + psi * q), gleichung: tor ? '(17)' : load === 'b' ? '(16)' : '(15)' };
  }
  return { ADK: FK / (1 + q), gleichung: tor ? '(19)' : '(18)' };
}

export interface ComponentResult {
  notch: NotchFactors;
  /** geometrischer Größeneinflussfaktor K2(d) */
  K2: number;
  KV: number;
  /** Gesamteinflussfaktor */
  K: number;
  /** Werkstoff-Wechselfestigkeit für dB */
  W: number;
  /** Bauteil-Wechselfestigkeit */
  WK: number;
  /** Einflussfaktor der Mittelspannungsempfindlichkeit */
  psi: number;
  K2F: number;
  gammaF: number;
  /** Bauteilfließgrenze */
  FK: number;
  /** Nennspannungen: Mittelwert, Amplitude, Maximalwert */
  m: number;
  a: number;
  max: number;
  /** ertragbare Amplitude (null, wenn keine Amplitude vorliegt) */
  adk: AdkResult | null;
}

export interface CrossSectionResult {
  section: SectionProperties;
  K1B: number;
  K1S: number;
  k1GleichungB: number;
  k1GleichungS: number;
  sigmaBd: number;
  sigmaSd: number;
  rho?: number;
  components: Record<LoadType, ComponentResult>;
  sigmaMv: number;
  tauMv: number;
  H?: number;
  /** Sicherheit gegen Dauerbruch, DIN 743-1, Gl. (2) */
  SD: number;
  /** Sicherheit gegen bleibende Verformung, DIN 743-1, Gl. (25) */
  SF: number;
  /** Sicherheit gegen Anriss bei harter Randschicht, DIN 743-1, Gl. (28) */
  SA?: number;
  /** Nachweis nach DIN 743-4 (nur bei Zeitfestigkeit oder Lastkollektiv) */
  teil4?: Teil4Ergebnis;
  Smin: number;
  ok: boolean;
  notes: Note[];
  /** Gründe, warum DIN 743 diesen Querschnitt nicht abdeckt (leer: abgedeckt). Dann gibt es kein „erfüllt“, nur einen Anhalt. */
  nichtAbgedeckt: string[];
}

/** Führt den vollständigen Nachweis für einen Querschnitt durch */
export function berechneQuerschnitt(input: CrossSectionInput): CrossSectionResult {
  const { d, di, deff, notch, material, surface, loads, loadCase } = input;
  const Smin = input.Smin ?? 1.2;
  const notes: Note[] = [];
  const hollow = di > 0;

  const K1B = K1(deff, material.group, 'B');
  const K1S = K1(deff, material.group, 'S');
  const sigmaBd = K1B * material.sigmaB;
  const sigmaSd = K1S * material.sigmaS;

  const nr = notchFactors(notch, { d, sigmaBd, sigmaSd, Rz: surface.Rz, hardLayer: surface.hardLayer, group: material.group });
  notes.push(...nr.notes);

  if (notch.kind === 'querbohrung' && hollow) {
    notes.push({ level: 'warn', ausserhalb: true, text: 'Querbohrung in einer Hohlwelle: DIN 743-2 gibt dafür keine Werte an; gerechnet ist ersatzweise die Vollwelle (Bild 12).' });
  }
  // Wanddicke: Kerbformzahlen gelten nur, solange die Bohrung die Kerbe nicht beeinflusst, (D − di)/(2t) ≥ 3 (DIN 743-2, 1)
  if (hollow && 'D' in notch && notch.D > d) {
    const v = (notch.D - di) / (notch.D - d);
    if (v < 3) notes.push({ level: 'warn', ausserhalb: true, text: `Dünne Wand an der Kerbe: (D − di)/(2t) = ${v.toFixed(2).replace('.', ',')} < 3. Die Kerbformzahlen der DIN 743-2 gelten hier nicht sicher.` });
  }
  const section = sectionProperties(d, notch.kind === 'querbohrung' ? 0 : di, notch);
  const W = wechselfestigkeiten(material);

  const nominal = (l: LoadType, v: number) =>
    l === 'zd' ? v / section.A : l === 'b' ? (v * 1000) / section.Wb : (v * 1000) / section.Wt;
  const loadOf = { zd: loads.F, b: loads.Mb, t: loads.Mt };

  const stress = {} as Record<LoadType, { m: number; a: number; max: number }>;
  for (const l of LOADS) {
    const c = loadOf[l];
    stress[l] = { m: nominal(l, c.m), a: Math.abs(nominal(l, c.a)), max: nominal(l, c.max) };
  }
  const { sigmaMv, tauMv, H } = vergleichsmittelspannung(stress.zd.m, stress.b.m, stress.t.m);

  const comps = {} as Record<LoadType, ComponentResult>;
  for (const l of LOADS) {
    const nf = nr.factors[l];
    const K2d = K2(d, l);
    // KV = 1: ungekerbt bei Zug/Druck (DIN 743-2, 8) und einsatzgehärtete Profilwellen (DIN 743-2, Bild 1)
    const KV = (notch.kind === 'none' && l === 'zd') || nr.kvEins ? 1 : surface.KV;
    const K = gesamteinflussfaktor(nf.beta, K2d, nf.KF, KV);
    const WK = (W[l] * K1B) / K;
    const psi = WK / (2 * K1B * material.sigmaB - WK);
    const k2f = K2F(l, hollow, surface.hardLayer);
    const gF = gammaF(l, nf.alpha ?? nf.beta, nr.umlaufend, surface.hardLayer);
    const FK = (K1S * k2f * gF * material.sigmaS) / (l === 't' ? Math.sqrt(3) : 1);
    comps[l] = { notch: nf, K2: K2d, KV, K, W: W[l], WK, psi, K2F: k2f, gammaF: gF, FK, ...stress[l], adk: null };
  }
  const sigmaDFK = comps.zd.FK;

  // DIN 743-1, Gl. (2): Zug/Druck- und Biegeanteil werden linear addiert, Torsion quadratisch überlagert
  const anteil = { zd: 0, b: 0, t: 0 } as Record<LoadType, number>;
  let ueberschritten = false;
  for (const l of LOADS) {
    const c = comps[l];
    if (c.a <= 0) continue;
    c.adk = ertragbareAmplitude({
      loadCase,
      load: l,
      WK: c.WK,
      FK: c.FK,
      psi: c.psi,
      mv: l === 't' ? tauMv : sigmaMv,
      a: c.a,
      sigmaDFK,
      sigmaBd,
    });
    if (c.adk.ADK <= 0) {
      notes.push({ level: 'warn', text: 'Die Mittelspannung übersteigt die Bauteilfließgrenze; keine ertragbare Amplitude vorhanden.' });
      ueberschritten = true;
    } else {
      anteil[l] = c.a / c.adk.ADK;
    }
  }
  const sum = (anteil.zd + anteil.b) ** 2 + anteil.t ** 2;
  const SD = ueberschritten ? 0 : sum === 0 ? Infinity : 1 / Math.sqrt(sum);

  const SFsum =
    (Math.abs(comps.zd.max) / comps.zd.FK + Math.abs(comps.b.max) / comps.b.FK) ** 2 +
    (Math.abs(comps.t.max) / comps.t.FK) ** 2;
  const SF = SFsum === 0 ? Infinity : 1 / Math.sqrt(SFsum);

  let SA: number | undefined;
  if (surface.hardLayer) {
    if (surface.sigmaBRand) {
      const R = surface.sigmaBRand;
      const al = (l: LoadType) => comps[l].notch.alpha ?? comps[l].notch.beta;
      const s = (al('zd') * Math.abs(comps.zd.max)) / R + (al('b') * Math.abs(comps.b.max)) / R;
      const tt = (2 * al('t') * Math.abs(comps.t.max)) / R;
      const denom = 0.5 * (s + Math.sqrt(s ** 2 + tt ** 2));
      SA = denom === 0 ? Infinity : 1 / denom;
      if (comps.zd.notch.alpha === undefined && notch.kind !== 'none') {
        notes.push({ level: 'info', text: 'Anrissnachweis: Formzahlen unbekannt, näherungsweise mit Kerbwirkungszahlen gerechnet (DIN 743-1, 5.1.2).' });
      }
    } else {
      notes.push({ level: 'warn', text: 'Harte Randschicht: Für den Anrissnachweis (DIN 743-1, 5.1.2) fehlt die Randschicht-Zugfestigkeit σBRand.' });
    }
  }
  if (material.sigmaB > 1300) {
    notes.push({ level: 'warn', text: 'σB > 1300 N/mm²: Duktilität prüfen; ggf. ist der Anrissnachweis nach DIN 743-1, 5.1.2 zu führen.' });
  }
  if (sigmaBd > 2000) notes.push({ level: 'warn', ausserhalb: true, text: 'σB(d) > 2000 N/mm²: KF nach DIN 743-2, Gl. (18) ist nur bis 2000 N/mm² gültig.' });
  if (d < 7.5) notes.push({ level: 'info', text: 'd < 7,5 mm: Größeneinflussfaktoren werden zu 1 gesetzt.' });
  if (deff > 500) notes.push({ level: 'warn', ausserhalb: true, text: 'deff > 500 mm: K1(deff) ist nur bis 500 mm angegeben (DIN 743-2, 6.2).' });

  let teil4: Teil4Ergebnis | undefined;
  if (input.betrieb && input.betrieb.art !== 'dauer' && !ueberschritten) {
    const b = input.betrieb;
    {
      const werte: Partial<Record<LoadType, { a: number; ADK: number }>> = {};
      for (const l of LOADS) if (comps[l].adk) werte[l] = { a: comps[l].a, ADK: comps[l].adk!.ADK };
      teil4 = nachweisTeil4(b, werte);
      const p = b.parameter;
      if (teil4.NL < p.NS) {
        notes.push({ level: 'warn', text: `Lastspielzahl unter NS = ${p.NS.toExponential(0)}: außerhalb von DIN 743-4, die Zeitfestigkeit wird bei NS begrenzt. Statischen Nachweis beachten.` });
      }
      if (teil4.kollektiv && Math.abs(teil4.kollektiv.faktorMax - 1) > 1e-9) {
        notes.push({ level: 'info', text: 'Die größte Kollektivstufe hat nicht den Lastfaktor 1; σa1 ist das entsprechende Vielfache der eingegebenen Amplitude.' });
      }
      if (p.DM < 0.3 || p.DM > 1) notes.push({ level: 'warn', text: 'Minersumme DM außerhalb 0,3 … 1 (DIN 743-4, 4.2.2.3).' });
    }
  }
  const SErm = teil4 ? teil4.S : SD;
  const ok = SErm >= Smin && SF >= Smin && (SA === undefined || SA >= Smin);

  return {
    section,
    K1B,
    K1S,
    k1GleichungB: k1Equation(material.group, 'B'),
    k1GleichungS: k1Equation(material.group, 'S'),
    sigmaBd,
    sigmaSd,
    rho: nr.rho,
    components: comps,
    sigmaMv,
    tauMv,
    H,
    SD,
    SF,
    SA,
    teil4,
    Smin,
    ok,
    notes,
    nichtAbgedeckt: [...(input.grenzen ?? []), ...notes.filter((n) => n.ausserhalb).map((n) => n.text)],
  };
}
