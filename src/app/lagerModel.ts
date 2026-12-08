/**
 * Modul Lager: Datenmodell und Auswertung der Wälzlagerung (Lagerstellen A und B aus dem Entwurf).
 * Der Rechenkern liegt in core/lager.ts; hier werden die Lagerkräfte aus Entwurf oder eigener Eingabe
 * zu Laststufen aufbereitet und je Lager ausgewertet.
 */
import {
  aequivalenteBelastung,
  axialkraefte,
  istAnstellbar,
  KATALOGWERTE,
  a1Beiwert,
  kontur,
  lebensdauerExponent,
  lebensdauer,
  oelViskositaet,
  pruefeLager,
  s0Richtwert,
  statischeBelastung,
  type Aequivalent,
  type Anordnung,
  type Axialverteilung,
  type LagerDaten,
  type Lebensdauer,
  type S0Betrieb,
  type Sauberkeit,
  type StatischAequivalent,
} from '../core';
import { kollektivAnteile, loeseEntwurf, type Welle } from './model';
import { mindestens, type Kriterium } from './kriterien';
import { eintraege, type Standardwerte } from './standard';

export interface LagerSchmierung {
  /** Viskosität aus Ölsorte und Temperatur oder direkt eingegeben */
  eingabe: 'vg' | 'nu';
  /** ISO-Viskositätsklasse (ν bei 40 °C) */
  vg: number;
  /** Betriebstemperatur in °C */
  t: number;
  /** Betriebsviskosität in mm²/s (eingabe 'nu') */
  nu: number;
  sauberkeit: Sauberkeit;
  /** Verunreinigungsbeiwert */
  eC: number;
  ep: boolean;
}

export interface EigeneLagerlasten {
  /** Radialkräfte und äußere Axialkraft (in +x, von A nach B) als Nennwerte in N */
  FrA: number;
  FrB: number;
  Ka: number;
}

export interface Lagerauslegung {
  /** vorbelegte, noch nicht geprüfte Werte (Pfade relativ zu diesem Objekt) */
  standard?: Standardwerte;
  /** höchster erledigter Schritt der geführten Eingabe; nach „Fertig“ öffnet die Lagerung kompakt */
  fortschritt?: number;
  anordnung: Anordnung;
  /** Festlager bei Fest-/Loslagerung ohne Entwurf */
  festlager: 'A' | 'B';
  A: LagerDaten;
  B: LagerDaten;
  /** Lasten aus dem Entwurf oder eigene Eingabe */
  lastQuelle: 'entwurf' | 'eigen';
  eigen: EigeneLagerlasten;
  /** Anwendungsfaktor und Faktor für die Maximalbelastung (nur bei eigenen Lasten; sonst aus dem Entwurf) */
  KA: number;
  stossfaktor: number;
  /** Zuverlässigkeit in % (90 = L10) */
  zuverlaessigkeit: number;
  /** nominell: nur L10h; erweitert: Lnmh mit Schmierung und Cu (DIN ISO 281) */
  rechnung: 'nominell' | 'erweitert';
  schmierung: LagerSchmierung;
  s0Betrieb: S0Betrieb;
  /** Lastkollektiv der Grunddaten auch für die Lager verwenden */
  kollektiv: boolean;
}

export function neuesLager(d = 40): LagerDaten {
  return { bauart: 'rillenkugel', bezeichnung: '', d, D: 0, B: 0, C: 0, C0: 0, Cu: 0, f0: 14 };
}

/**
 * Lagersitz einer Lagerstelle in der Gestaltung: ausdrücklich zugeordnet (Abschnitt.lagerstelle), sonst der Lagersitz an der
 * Lage im Entwurf, ohne Entwurf der erste (A) bzw. letzte (B) freie Lagersitz.
 */
export function lagersitz(p: Welle, k: 'A' | 'B') {
  const g = p.gestaltung;
  if (!g) return undefined;
  const sitze = kontur(g.abschnitte).filter((s) => s.abschnitt.art === 'lagersitz');
  let stueck = sitze.find((s) => s.abschnitt.lagerstelle === k);
  if (!stueck) {
    const frei = sitze.filter((s) => !s.abschnitt.lagerstelle);
    const x = k === 'A' ? p.entwurf?.xA : p.entwurf?.xB;
    const andere = sitze.some((s) => s.abschnitt.lagerstelle === (k === 'A' ? 'B' : 'A'));
    if (x !== undefined) stueck = frei.find((s) => x >= s.x0 - 1e-6 && x <= s.x1 + 1e-6);
    else if (frei.length >= 2 || (frei.length === 1 && andere)) stueck = k === 'A' ? frei[0] : frei[frei.length - 1];
  }
  return stueck ? { id: stueck.abschnitt.id, d: stueck.abschnitt.d, l: stueck.abschnitt.l, name: stueck.abschnitt.name, x0: stueck.x0, x1: stueck.x1 } : undefined;
}

/** Welche Standardwerte der Lagerung gerade sichtbar sind (für Standardleiste und Status) */
export function lagerStandardPasst(p: Welle, l: Lagerauslegung) {
  const ausEntwurf = l.lastQuelle === 'entwurf' && !!p.entwurf;
  return (k: string) => {
    if (k === 'schmierung.sauberkeit') return false;
    if ((k === 'KA' || k === 'stossfaktor') && ausEntwurf) return false;
    const f0 = /^([AB])\.f0$/.exec(k);
    if (f0) return KATALOGWERTE[l[f0[1] as 'A' | 'B'].bauart].includes('f0');
    if (k.startsWith('schmierung.') && l.rechnung !== 'erweitert') return false;
    if (k === 'schmierung.vg' || k === 'schmierung.t') return l.schmierung.eingabe === 'vg';
    return true;
  };
}

/** Nachweiskriterien einer Lagerstelle: Lebensdauer und statische Tragsicherheit */
export function lagerKriterien(r: LagerErgebnis, k: 'A' | 'B'): Kriterium[] {
  const s = r[k];
  return [
    mindestens(`Lager ${k}: Lebensdauer L${s.leben?.Lnmh !== undefined ? 'nmh' : '10h'}`, s.Lh, r.LhSoll, { einheit: 'h', digits: 0, quelle: 'DIN ISO 281', ok: s.okLeben }),
    mindestens(`Lager ${k}: statische Tragsicherheit S0`, s.statisch.S0, s.statisch.S0min, { sicherheit: true, quelle: 'DIN ISO 76', ok: s.okStatisch }),
  ];
}

export function neueLagerauslegung(p: Welle): Lagerauslegung {
  const dA = lagersitz(p, 'A')?.d ?? 40;
  const dB = lagersitz(p, 'B')?.d ?? 40;
  return {
    anordnung: 'festlos',
    festlager: p.entwurf?.festlager ?? 'A',
    A: neuesLager(dA),
    B: neuesLager(dB),
    lastQuelle: p.entwurf ? 'entwurf' : 'eigen',
    eigen: { FrA: 0, FrB: 0, Ka: 0 },
    KA: 1,
    stossfaktor: 1,
    zuverlaessigkeit: 90,
    rechnung: 'nominell',
    schmierung: { eingabe: 'vg', vg: 220, t: 70, nu: 50, sauberkeit: 'normal', eC: 0.5, ep: false },
    s0Betrieb: 'normal',
    kollektiv: true,
  };
}

/** Pfade der vorbelegten Werte, die als Standardwerte gekennzeichnet werden */
const STANDARD_PFADE = [
  'anordnung',
  'A.f0',
  'B.f0',
  'KA',
  'stossfaktor',
  'zuverlaessigkeit',
  'rechnung',
  'schmierung.vg',
  'schmierung.t',
  'schmierung.sauberkeit',
  'schmierung.eC',
  's0Betrieb',
];

export function lagerStandard(l: Lagerauslegung): Standardwerte {
  return eintraege(l, STANDARD_PFADE);
}

export function lagerungAnlegen(p: Welle): Partial<Welle> {
  const lagerung = neueLagerauslegung(p);
  return { lagerung: { ...lagerung, standard: lagerStandard(lagerung) } };
}

/** Betriebsviskosität ν in mm²/s */
export function betriebsviskositaet(s: LagerSchmierung): number {
  return s.eingabe === 'nu' ? s.nu : oelViskositaet(s.vg, s.t);
}

/** Lastzustand: Nennwerte (ohne KA) der Radialkräfte und der äußeren Axialkraft */
export interface Lastzustand {
  FrA: number;
  FrB: number;
  Ka: number;
}

/** Zahl der Stützstellen über eine Lastperiode bei zeitlich veränderlichen Entwurfslasten */
const STUETZSTELLEN = 24;

/**
 * Lastzustände über eine Periode. Im Entwurf sind alle veränderlichen Lasten phasengleich; die Lagerkräfte laufen daher
 * sinusförmig zwischen den beiden Extremlagen: F(t) = Fm + Fa·sin t mit Fm, Fa aus den Lagen 1 und 2.
 */
export function lastzustaende(p: Welle, l: Lagerauslegung): { zustaende: Lastzustand[]; KA: number; stossfaktor: number; fehler?: string } {
  if (l.lastQuelle === 'eigen' || !p.entwurf) return { zustaende: [{ ...l.eigen }], KA: l.KA, stossfaktor: l.stossfaktor };
  const e = p.entwurf;
  const { ergebnis, fehler } = loeseEntwurf(e);
  if (!ergebnis) return { zustaende: [], KA: e.KA, stossfaktor: e.stossfaktor, fehler: fehler ?? 'Der Entwurf ist unvollständig.' };
  const [s, m] = [ergebnis.spitze.lager, ergebnis.minus.lager];
  const gleich = (['A', 'B'] as const).every((k) => (['y', 'z', 'axial'] as const).every((f) => Math.abs(s[k][f] - m[k][f]) < 1e-9));
  const zustand = (w: number): Lastzustand => {
    const f = (k: 'A' | 'B', g: 'y' | 'z' | 'axial') => (s[k][g] + m[k][g]) / 2 + w * ((s[k][g] - m[k][g]) / 2);
    return {
      FrA: Math.hypot(f('A', 'y'), f('A', 'z')),
      FrB: Math.hypot(f('B', 'y'), f('B', 'z')),
      // Lagerreaktionen entgegen der äußeren Axialkraft
      Ka: -(f('A', 'axial') + f('B', 'axial')),
    };
  };
  const zustaende = gleich ? [zustand(1)] : Array.from({ length: STUETZSTELLEN }, (_, i) => zustand(Math.sin((2 * Math.PI * (i + 0.5)) / STUETZSTELLEN)));
  return { zustaende, KA: e.KA, stossfaktor: e.stossfaktor };
}

export interface LagerstellenErgebnis {
  lager: LagerDaten;
  fehler: string[];
  /** maßgebender Zustand (größtes P) mit Kräften inkl. KA */
  Fr: number;
  Fa: number;
  aequivalent: Aequivalent;
  /** Lebensdauer über alle Zustände und Kollektivstufen */
  leben?: Lebensdauer;
  /** statischer Nachweis mit Höchstlast */
  statisch: StatischAequivalent & { Fr: number; Fa: number; S0: number; S0min: number };
  /** erreichte Lebensdauer (Lnmh, sonst L10h) und Nachweis */
  Lh: number;
  okLeben: boolean;
  okStatisch: boolean;
  hinweise: string[];
}

export interface LagerErgebnis {
  fehler?: string;
  n: number;
  /** geforderte Lebensdauer in h (Grunddaten) */
  LhSoll: number;
  KA: number;
  stossfaktor: number;
  nu: number;
  zustaende: number;
  kollektivStufen: number;
  /** Axialverteilung im maßgebenden Zustand (größtes Ka) */
  axial: Axialverteilung;
  A: LagerstellenErgebnis;
  B: LagerstellenErgebnis;
  ok: boolean;
}

const cache = new WeakMap<Welle, LagerErgebnis | undefined>();

/** Auswertung beider Lagerstellen; undefined ohne angelegte Lagerung */
export function lagerErgebnis(p: Welle): LagerErgebnis | undefined {
  if (cache.has(p)) return cache.get(p);
  const r = p.lagerung ? berechneLager(p, p.lagerung) : undefined;
  cache.set(p, r);
  return r;
}

function berechneLager(p: Welle, l: Lagerauslegung): LagerErgebnis {
  const n = p.drehzahl ?? 0;
  const lz = lastzustaende(p, l);
  const festlager = l.lastQuelle === 'entwurf' && p.entwurf ? p.entwurf.festlager : l.festlager;
  const nu = betriebsviskositaet(l.schmierung);
  // Kollektivstufen der Grunddaten: Faktor relativ zur eingegebenen Last, Anteil an den Lastspielen
  const stufenK = l.kollektiv ? kollektivAnteile(p) : [{ f: 1, q: 1 }];
  const kol = p.lastkollektiv && l.kollektiv ? stufenK : [];
  const fMax = Math.max(1, ...stufenK.map((s) => s.f));

  const erweitert = l.rechnung === 'erweitert';
  const leer = (lager: LagerDaten): LagerstellenErgebnis => ({
    lager,
    fehler: [...pruefeLager(lager), ...(erweitert && !(lager.Cu > 0) ? ['Die Ermüdungsgrenzbelastung Cu fehlt.'] : [])],
    Fr: 0,
    Fa: 0,
    aequivalent: { X: 1, Y: 0, e: 0, P: 0 },
    statisch: { X0: 1, Y0: 0, P0: 0, Fr: 0, Fa: 0, S0: Infinity, S0min: s0Richtwert(lager.bauart, l.s0Betrieb) },
    Lh: 0,
    okLeben: false,
    okStatisch: false,
    hinweise: [],
  });
  const basis: LagerErgebnis = {
    n,
    LhSoll: p.Lh,
    KA: lz.KA,
    stossfaktor: lz.stossfaktor,
    nu,
    zustaende: lz.zustaende.length,
    kollektivStufen: kol.length,
    axial: { A: 0, B: 0, I: festlager, innenA: 0, innenB: 0, fall: 1 },
    A: leer(l.A),
    B: leer(l.B),
    ok: false,
  };
  if (lz.fehler) return { ...basis, fehler: lz.fehler };
  if (!(n > 0)) return { ...basis, fehler: 'Die Drehzahl n fehlt.' };
  if (basis.A.fehler.length || basis.B.fehler.length) return { ...basis, fehler: 'Die Lagerdaten sind unvollständig.' };

  // alle Zustände mit KA, für Lebensdauer (Stufen) und den statischen Nachweis (Höchstlast)
  const stufen = { A: [] as { P: number; q: number }[], B: [] as { P: number; q: number }[] };
  const mass = { A: { P: -1, Fr: 0, Fa: 0, a: basis.A.aequivalent }, B: { P: -1, Fr: 0, Fa: 0, a: basis.B.aequivalent } };
  const stat = { A: { P0: -1, Fr: 0, Fa: 0, s: { X0: 1, Y0: 0, P0: 0 } }, B: { P0: -1, Fr: 0, Fa: 0, s: { X0: 1, Y0: 0, P0: 0 } } };
  let axial = basis.axial;
  let KaMax = -1;
  const qZ = 1 / lz.zustaende.length;
  for (const z of lz.zustaende) {
    for (const sk of stufenK) {
      const f = lz.KA * sk.f;
      const FrA = f * z.FrA;
      const FrB = f * z.FrB;
      const Ka = f * z.Ka;
      const ax = axialkraefte(l.anordnung, festlager, l.A, l.B, FrA, FrB, Ka);
      if (Math.abs(Ka) > KaMax) {
        KaMax = Math.abs(Ka);
        axial = ax;
      }
      for (const k of ['A', 'B'] as const) {
        const Fr = k === 'A' ? FrA : FrB;
        const a = aequivalenteBelastung(l[k], Fr, ax[k]);
        stufen[k].push({ P: a.P, q: qZ * sk.q });
        if (a.P > mass[k].P) mass[k] = { P: a.P, Fr, Fa: ax[k], a };
      }
    }
    // statisch: Höchstlast = Faktor · KA · Nennlast (größte Kollektivstufe)
    const g = lz.stossfaktor * lz.KA * fMax;
    const ax = axialkraefte(l.anordnung, festlager, l.A, l.B, g * z.FrA, g * z.FrB, g * z.Ka);
    for (const k of ['A', 'B'] as const) {
      const Fr = g * (k === 'A' ? z.FrA : z.FrB);
      const s = statischeBelastung(l[k], Fr, ax[k]);
      if (s.P0 > stat[k].P0) stat[k] = { P0: s.P0, Fr, Fa: ax[k], s };
    }
  }

  const stelle = (k: 'A' | 'B'): LagerstellenErgebnis => {
    const lager = l[k];
    const hinweise: string[] = [];
    const leben = lebensdauer(lager, stufen[k], n, l.zuverlaessigkeit, erweitert ? { nu, eC: l.schmierung.eC, ep: l.schmierung.ep } : undefined);
    hinweise.push(...leben.hinweise);
    if (lager.bauart === 'zylinderrollen' && mass[k].Fa > 1e-6)
      hinweise.push('Zylinderrollenlager: Die Axialkraft ist in P nicht berücksichtigt. Ob die Bauform (z. B. NUP, NJ) sie aufnehmen kann, ist nach Herstellerangaben zu prüfen.');
    if (l.anordnung !== 'festlos' && !istAnstellbar(lager.bauart))
      hinweise.push('Angestellt werden üblicherweise Schrägkugel- oder Kegelrollenlager; diese Bauart erzeugt keine innere Axialkraft.');
    if (l.anordnung === 'festlos' && istAnstellbar(lager.bauart) && mass[k].Fa > 0)
      hinweise.push('Einreihige Schrägkugel- und Kegelrollenlager nehmen Axialkräfte nur in einer Richtung auf und werden meist paarweise angestellt.');
    const sitz = lagersitz(p, k);
    if (sitz && Math.abs(sitz.d - lager.d) > 1e-6) hinweise.push(`Die Lagerbohrung d = ${lager.d} mm passt nicht zum Lagersitz „${sitz.name}“ (d = ${sitz.d} mm).`);
    if (sitz && lager.B > sitz.l + 1e-6) hinweise.push(`Das Lager ist breiter als der Lagersitz „${sitz.name}“ (l = ${sitz.l} mm).`);
    const S0min = s0Richtwert(lager.bauart, l.s0Betrieb);
    const S0 = stat[k].P0 > 0 ? lager.C0 / stat[k].P0 : Infinity;
    const Lh = leben.Lnmh ?? leben.L10h;
    return {
      lager,
      fehler: [],
      Fr: mass[k].Fr,
      Fa: mass[k].Fa,
      aequivalent: mass[k].a,
      leben,
      statisch: { ...stat[k].s, Fr: stat[k].Fr, Fa: stat[k].Fa, S0, S0min },
      Lh,
      // κ < 0,1: a_ISO ist nicht bestimmbar, die Lebensdauer also nicht nachgewiesen (DIN ISO 281, 9.3.3.4)
      okLeben: Lh >= p.Lh && !(erweitert && leben.kappaRechnung < 0.1),
      okStatisch: S0 >= S0min,
      hinweise,
    };
  };
  const A = stelle('A');
  const B = stelle('B');
  return { ...basis, axial, A, B, ok: A.okLeben && A.okStatisch && B.okLeben && B.okStatisch };
}


/** Vorauswahl einer Lagerstelle ohne Katalogwerte: erforderliche Tragzahlen aus der Radialkraft */
export interface LagerVorauswahl {
  /** äquivalente Radialkraft über Zustände und Stufen (inkl. KA) */
  FrEq: number;
  /** größte Axialkraft, die die Lagerstelle aufnimmt (grob, ohne innere Axialkräfte) */
  FaMax: number;
  /** größte Radialkraft für den statischen Nachweis (Höchstlast) */
  Fr0: number;
  L10req: number;
  a1: number;
  p: number;
  Cerf: number;
  C0erf: number;
  S0min: number;
}

/** Erforderliche Tragzahlen beider Lagerstellen für die Katalogauswahl; undefined, wenn Lasten oder Drehzahl fehlen */
export function lagerVorauswahl(p: Welle): { A: LagerVorauswahl; B: LagerVorauswahl } | undefined {
  const l = p.lagerung;
  const n = p.drehzahl ?? 0;
  if (!l || !(n > 0)) return undefined;
  const lz = lastzustaende(p, l);
  if (lz.fehler || !lz.zustaende.length) return undefined;
  const festlager = l.lastQuelle === 'entwurf' && p.entwurf ? p.entwurf.festlager : l.festlager;
  const stufenK = l.kollektiv ? kollektivAnteile(p) : [{ f: 1, q: 1 }];
  const fMax = Math.max(1, ...stufenK.map((s) => s.f));
  const L10req = (p.Lh * 60 * n) / 1e6;
  const a1 = a1Beiwert(l.zuverlaessigkeit);
  // Lagerstelle, die die äußere Axialkraft aufnimmt
  const axialBei = (Ka: number): 'A' | 'B' => (l.anordnung === 'festlos' ? festlager : (l.anordnung === 'O') === Ka >= 0 ? 'A' : 'B');
  const stelle = (k: 'A' | 'B'): LagerVorauswahl => {
    const pe = lebensdauerExponent(l[k].bauart);
    let summe = 0;
    let FaMax = 0;
    let Fr0 = 0;
    for (const z of lz.zustaende) {
      const Fr = k === 'A' ? z.FrA : z.FrB;
      for (const sk of stufenK) summe += (sk.q / lz.zustaende.length) * (lz.KA * sk.f * Fr) ** pe;
      if (axialBei(z.Ka) === k) FaMax = Math.max(FaMax, lz.KA * fMax * Math.abs(z.Ka));
      Fr0 = Math.max(Fr0, lz.stossfaktor * lz.KA * fMax * Fr);
    }
    const FrEq = summe ** (1 / pe);
    const S0min = s0Richtwert(l[k].bauart, l.s0Betrieb);
    return { FrEq, FaMax, Fr0, L10req, a1, p: pe, Cerf: FrEq * (L10req / a1) ** (1 / pe), C0erf: S0min * Fr0, S0min };
  };
  return { A: stelle('A'), B: stelle('B') };
}

/** Übernimmt Bohrung und Breite der gewählten Lager in die Lagersitze der Gestaltung */
export function lagerInGestaltung(p: Welle): { patch?: Partial<Welle>; geaendert: string[] } {
  const g = p.gestaltung;
  const l = p.lagerung;
  if (!g || !l) return { geaendert: [] };
  const neu = new Map<string, { d: number; l: number }>();
  const geaendert: string[] = [];
  for (const k of ['A', 'B'] as const) {
    const sitz = lagersitz(p, k);
    const x = l[k];
    if (!sitz || !(x.d > 0)) continue;
    const lNeu = x.B > sitz.l ? x.B : sitz.l;
    if (Math.abs(sitz.d - x.d) < 1e-9 && lNeu === sitz.l) continue;
    neu.set(sitz.id, { d: x.d, l: lNeu });
    geaendert.push(`${sitz.name}: d ${sitz.d} → ${x.d} mm${lNeu !== sitz.l ? `, l ${sitz.l} → ${lNeu} mm` : ''}`);
  }
  if (!neu.size) return { geaendert };
  return { patch: { gestaltung: { ...g, abschnitte: g.abschnitte.map((a) => (neu.has(a.id) ? { ...a, ...neu.get(a.id)! } : a)) } }, geaendert };
}
