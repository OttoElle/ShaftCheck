/**
 * Gestaltung einer Welle: Abschnitte von links nach rechts, daraus Kontur und Kerbstellen.
 *
 * Längen in mm, x vom linken Wellenende. Die Kerbstellen werden in die Kerbformen des Rechenkerns übersetzt
 * (DIN 743-2), damit ein Querschnitt sie direkt nachweisen kann.
 */
import { DIN471_REGEL, DIN471_SCHWER } from './din471';
import type { Kante } from './profil';
import type { RwdrEingabe } from './rwdr';
import type { Notch } from './types';

export type AbschnittArt = 'zylinder' | 'lagersitz' | 'nabensitz' | 'dichtung' | 'wellenende' | 'gewinde' | 'kegel';

/**
 * Kegel: verbindet den linken und rechten Nachbarn geradlinig; sein eigener Durchmesser ist der kleinere der beiden.
 * Bis zum halben Kegelwinkel KEGEL_STEIL gilt er als kerbfrei, steiler wird er wie ein Absatz mit dem Radius seines
 * Übergangs am kleinen Ende behandelt.
 */
export const KEGEL_STEIL = 30;
/** halber Kegelwinkel in Grad */
export const kegelWinkel = (dl: number, dr: number, l: number) => (l > 0 ? (Math.atan(Math.abs(dr - dl) / 2 / l) * 180) / Math.PI : 90);

const fmtR = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });

/**
 * Sinnvoller Übergangsradius an einem Absatz d → D (Gestaltungsregel Roloff/Matek: r ≥ d/20).
 * Der Radius muss in die Absatzhöhe t = (D − d)/2 passen. Ist der Absatz dafür zu flach, bleibt bis etwa t/2 eine Anlagefläche;
 * mehr bringt kaum etwas, weil ein flacher Absatz ohnehin schwach kerbt.
 */
export function radiusRichtwert(d: number, D: number) {
  const t = (D - d) / 2;
  const regel = d / 20;
  const flach = t < regel;
  return { t, regel, flach, ziel: flach ? t / 2 : regel };
}

/** Hinweis zum Übergangsradius, nur wenn ein größerer Radius tatsächlich möglich ist und hilft */
export function radiusHinweis(r: number, d: number, D: number): string | undefined {
  const { t, regel, flach, ziel } = radiusRichtwert(d, D);
  if (!(t > 0) || r >= ziel - 1e-9) return undefined;
  if (!flach) return `r = ${fmtR(r)} mm ist kleiner als d/20 = ${fmtR(regel)} mm. Größere Radien senken die Kerbwirkung.`;
  return `r = ${fmtR(r)} mm ist klein. Der Absatz ist mit t = ${fmtR(t)} mm zu flach für d/20 = ${fmtR(regel)} mm, bis etwa t/2 = ${fmtR(ziel)} mm bleibt aber eine Anlagefläche.`;
}

/** Was eine starke Kerbe entschärft, passend zur Kerbform (für den Befund im Nachweis) */
export function kerbeEntschaerfen(notch?: Notch, d = 0): string {
  if (notch?.kind === 'absatz') {
    const { ziel, flach } = radiusRichtwert(d, notch.D);
    if (notch.r < ziel - 1e-9) return `Größerer Übergangsradius, etwa r = ${fmtR(ziel)} mm${flach ? ' (mehr lässt der flache Absatz nicht zu)' : ''}; oder kleinerer Absatz D/d.`;
    return `Der Radius ist ausgeschöpft. Ohne Anlageschulter: schrägen Übergang (Kegel bis ${KEGEL_STEIL}°) statt Absatz; sonst kleinerer Absatz D/d.`;
  }
  if (notch?.kind === 'freistich') return 'Freistich mit größerem Radius und geringerer Tiefe (DIN 509) oder ohne Anlageschulter ein schräger Übergang (Kegel).';
  if (notch?.kind === 'rundnut' || notch?.kind === 'rechtecknut') return 'Größerer Radius im Nutgrund oder flachere Nut; Entlastungskerben neben der Nut.';
  return 'Kerbe entschärfen: größerer Übergangsradius, kleinerer Absatz (D/d) oder Entlastungskerbe.';
}

/** Metrisches ISO-Außengewinde (DIN 13): Nenndurchmesser = Abschnittsdurchmesser */
export interface Gewinde {
  /** Steigung P in mm */
  P: number;
  /** Längsnut für ein Sicherungsblech (Wellenmutter mit Sicherungsblech, DIN 70952) */
  laengsnut: boolean;
}

/** Kerndurchmesser d3 = d − 1,22687·P (DIN 13) */
export const kerndurchmesser = (d: number, P: number) => d - 1.22687 * P;
/** Radius im Gewindegrund R = 0,14434·P (DIN 13) */
export const gewindegrundRadius = (P: number) => 0.14434 * P;
/** übliche Steigung der Wellenmuttern (Feingewinde) */
export const wellenmutterSteigung = (d: number) => (d < 25 ? 1 : d < 60 ? 1.5 : 2);

/** Zeile aus DIN 471 für den Wellendurchmesser d (nur bei exakt genormtem Durchmesser) */
export function din471(d: number, ausfuehrung: 'regel' | 'schwer' = 'regel') {
  const z = (ausfuehrung === 'schwer' ? DIN471_SCHWER : DIN471_REGEL).find((r) => Math.abs(r[0] - d) < 1e-9);
  if (!z) return undefined;
  const [, s, d2, m, n] = z;
  // Ausrundung im Nutgrund höchstens 0,1·s (DIN 471, 11.3)
  return { s, d2, m, t: Math.round(((d - d2) / 2) * 1000) / 1000, r: Math.round(0.1 * s * 1000) / 1000, n };
}

/** genormte Wellendurchmesser einer Ausführung */
export const din471Durchmesser = (ausfuehrung: 'regel' | 'schwer' = 'regel') => (ausfuehrung === 'schwer' ? DIN471_SCHWER : DIN471_REGEL).map((r) => r[0]);

/** wirksame Nutmaße eines Sicherungsrings: aus DIN 471, falls gewählt und genormt, sonst die eingegebenen */
export function ringnut(e: { m: number; t: number; r: number; norm?: 'regel' | 'schwer' }, d: number): { m: number; t: number; r: number; n?: number; norm: boolean } {
  const z = e.norm ? din471(d, e.norm) : undefined;
  return z ? { m: z.m, t: z.t, r: z.r, n: z.n, norm: true } : { m: e.m, t: e.t, r: e.r, norm: false };
}

/** Element innerhalb eines Abschnitts; xRel ist der Abstand vom linken Abschnittsrand */
/** Element eines Abschnitts (Nut, Bohrung, Nabe …); `id` bleibt beim Verschieben und Löschen anderer Elemente gleich */
export type Element = { id: string } & (
  /** vorschlag: beim Wechsel zum Nabensitz automatisch angelegt und noch nicht bearbeitet */
  | { kind: 'passfeder'; anzahl: 1 | 2; xRel: number; laenge: number; vorschlag?: true }
  /** Pressverband: Nabe (oder Lagerring) mit Übermaß von xRel über die Länge; beide Nabenkanten sind Kerbstellen */
  | { kind: 'pressverband'; xRel: number; laenge: number }
  /** umlaufende Rundnut mit Tiefe t und Radius r im Nutgrund */
  | { kind: 'rundnut'; xRel: number; t: number; r: number }
  /** umlaufende Spitzkerbe mit Tiefe t */
  | { kind: 'spitzkerbe'; xRel: number; t: number }
  /** norm: Nutmaße aus DIN 471 für den Abschnittsdurchmesser; sonst gelten m, t, r */
  | { kind: 'sicherungsring'; xRel: number; m: number; t: number; r: number; norm?: 'regel' | 'schwer' }
  | { kind: 'querbohrung'; xRel: number; dL: number }
  /** Profilwelle: Profil von xRel über die Länge; der Auslauf (Fräserauslauf) bis auf den Außendurchmesser liegt auf der zur Wellenmitte gewandten Seite (siehe profilBereich); df = Fußkreisdurchmesser */
  | { kind: 'keilwelle'; profil: 'keilwelle' | 'kerbzahnwelle' | 'zahnwelle'; xRel: number; laenge: number; df: number; auslauf: number }
);

/** Übergang zum rechten Nachbarabschnitt */
export type Uebergang =
  | { kind: 'absatz'; r: number }
  /** Freistich (DIN 509) im kleineren der beiden Durchmesser: Radius r, Tiefe t */
  | { kind: 'freistich'; r: number; t: number };

export interface Abschnitt {
  id: string;
  art: AbschnittArt;
  name: string;
  d: number;
  l: number;
  elemente: Element[];
  uebergang: Uebergang;
  /** nur bei art 'lagersitz': Lagerstelle A oder B (fehlt = nach Lage im Entwurf bzw. Reihenfolge) */
  lagerstelle?: 'A' | 'B';
  /** nur bei art 'lagersitz': Innenring mit Übermaß, Kerbe wie Pressverband an beiden Ringkanten (fehlt = ja) */
  presssitz?: boolean;
  /** gemittelte Rautiefe Rz in µm laut Zeichnung (fehlt = übliche Rauheit nach Art des Abschnitts) */
  Rz?: number;
  /** nur bei art 'gewinde' */
  gewinde?: Gewinde;
  /** nur bei art 'dichtung': Radial-Wellendichtring nach DIN 3760 */
  rwdr?: RwdrEingabe;
  /** Fase oder Radius an den Außenkanten (nur wirksam an Wellenenden und wo der Nachbar dünner ist); fehlt = scharfkantig */
  kanten?: { links?: Kante; rechts?: Kante };
}

/** Bohrungsstufe von einem Wellenende aus: Innendurchmesser di über die Tiefe (gemessen vom Ende) */
export interface Bohrungsstufe {
  di: number;
  tiefe: number;
}

/**
 * Bohrung von einem Wellenende aus. Die Stufen folgen von außen nach innen aufeinander; der Grund und die Absätze
 * zwischen den Stufen sind eben oder kegelig mit dem Spitzenwinkel des Bohrers. Hohle Abschnitte entstehen so nur von den Enden her.
 */
export interface Bohrung {
  stufen: Bohrungsstufe[];
  grund: 'flach' | 'spitze';
  /** Spitzenwinkel des Bohrers in Grad (bei grund 'spitze'), Standard 118° */
  winkel?: number;
}

/** Spitzenwinkel der Bohrung in Grad, undefined bei ebenem Grund */
export function bohrerwinkel(b: Bohrung): number | undefined {
  if (b.grund === 'flach') return undefined;
  return b.winkel ?? 118;
}

export interface Bohrungen {
  links?: Bohrung;
  rechts?: Bohrung;
}

/** Innendurchmesser an der Stelle x (größter wirksamer Wert, an Stufen der größere) */
export function innendurchmesserBei(bohrungen: Bohrungen | undefined, laenge: number, x: number): number {
  let di = 0;
  const pruefe = (b: Bohrung | undefined, abstand: number) => {
    if (!b) return;
    let t = 0;
    for (const st of b.stufen) {
      if (abstand >= t - 1e-9 && abstand <= t + st.tiefe + 1e-9) di = Math.max(di, st.di);
      t += st.tiefe;
    }
  };
  pruefe(bohrungen?.links, x);
  pruefe(bohrungen?.rechts, laenge - x);
  return di;
}

/** Konturpunkte der Bohrung als Liste [x, ri] (Polylinie im oberen Halbschnitt), von außen nach innen */
export function bohrungsKontur(b: Bohrung, laenge: number, seite: 'links' | 'rechts'): [number, number][] {
  const pts: [number, number][] = [];
  const X = (t: number) => (seite === 'links' ? t : laenge - t);
  const w = bohrerwinkel(b);
  // axiale Länge eines Kegels, der den Radius um dr verringert
  const kegel = (dr: number) => (w ? dr / Math.tan((w / 2) * (Math.PI / 180)) : 0);
  let t = 0;
  let kegelig = false;
  b.stufen.forEach((st, i) => {
    // Nach einem kegeligen Absatz beginnt die Stufe am Kegelende, ihre Tiefe zählt ab dem Absatz
    if (!kegelig) pts.push([X(t), st.di / 2]);
    pts.push([X(t + st.tiefe), st.di / 2]);
    t += st.tiefe;
    // Absatz zur nächsten (kleineren) Stufe: mit Bohrerspitze kegelig
    const n = b.stufen[i + 1];
    kegelig = !!(n && n.di < st.di && w);
    if (n && kegelig) pts.push([X(t + Math.min(kegel((st.di - n.di) / 2), n.tiefe)), n.di / 2]);
  });
  const letzte = b.stufen[b.stufen.length - 1];
  if (letzte && w) pts.push([X(t + kegel(letzte.di / 2)), 0]);
  else pts.push([X(t), 0]);
  return pts;
}

export interface Konturstueck {
  abschnitt: Abschnitt;
  x0: number;
  x1: number;
  /** Durchmesser am linken und rechten Ende (verschieden nur beim Kegel) */
  dl: number;
  dr: number;
}

export interface Kerbstelle {
  /** stabile Kennung: Abschnitts-id plus Art */
  id: string;
  name: string;
  abschnittId: string;
  x: number;
  /** Bereich, über den sich die Kerbe erstreckt (Passfedernut, Nabensitz) */
  bereich?: [number, number];
  /** Nachweisdurchmesser */
  d: number;
  /** Innendurchmesser an der Kerbstelle (Hohlwelle), 0 bei Vollwelle */
  di: number;
  notch: Notch;
  /** Grund, warum DIN 743 diese Stelle nicht abdeckt (Gewinde, innere Kerbe); das Ergebnis ist dann nur ein Anhalt */
  grenze?: string;
  /** Art der Stelle: Kerbe (Standard), glatte Stelle oder innere Kerbe der Bohrung */
  art?: 'kerbe' | 'glatt' | 'bohrung';
}

export interface Gestaltungshinweis {
  abschnittId: string;
  text: string;
}

/** Außendurchmesser an der Stelle x (beim Kegel linear zwischen seinen Enden) */
export function aussendurchmesserBei(k: Konturstueck[], x: number): number {
  const s = k.find((st) => x >= st.x0 - 1e-9 && x <= st.x1 + 1e-9);
  if (!s) return 0;
  const l = s.x1 - s.x0;
  return l > 0 ? s.dl + ((s.dr - s.dl) * (x - s.x0)) / l : s.dl;
}

/**
 * Prüfkandidaten ohne Kerbe: je Abschnitt die glatte Stelle mit der größten Beanspruchung (außerhalb der Bereiche und Orte
 * der Kerbstellen, die dort ohnehin ungünstiger sind) und die inneren Kerben der Bohrungen (Grund, Absätze).
 * `beanspruchung(x, d, di)` bewertet eine Stelle (z. B. Nennvergleichsspannung); ohne Wert > 0 entsteht keine glatte Stelle.
 */
export function glatteStellen(
  abschnitte: Abschnitt[],
  beanspruchung: (x: number, d: number, di: number) => number,
  bohrungen?: Bohrungen,
  kerben: Kerbstelle[] = [],
): Kerbstelle[] {
  const k = kontur(abschnitte);
  const laenge = k.length ? k[k.length - 1].x1 : 0;
  const out: Kerbstelle[] = [];
  // belegt: im Bereich einer Kerbe oder so nah an einer Kerbe mit gleichem oder kleinerem Durchmesser (bis d/2), dass
  // diese bei praktisch gleichem Moment ohnehin ungünstiger ist
  const belegt = (x: number, d: number) =>
    kerben.some((ks) => {
      const nah = ks.d <= d + 1e-9 ? Math.max(0.5, d / 2) : 0.5;
      return ks.bereich ? x >= ks.bereich[0] - nah && x <= ks.bereich[1] + nah : Math.abs(x - ks.x) < nah;
    });
  for (const s of k) {
    const a = s.abschnitt;
    if (a.art === 'gewinde') continue;
    let best: { x: number; v: number } | undefined;
    for (let i = 0; i <= 40; i++) {
      const x = s.x0 + ((s.x1 - s.x0) * i) / 40;
      const d = aussendurchmesserBei(k, x);
      if (belegt(x, d)) continue;
      const di = innendurchmesserBei(bohrungen, laenge, x);
      if (!(d > di)) continue;
      const v = beanspruchung(x, d, di);
      if (v > 1e-12 && (!best || v > best.v + 1e-12)) best = { x, v };
    }
    if (!best) continue;
    out.push({
      id: `${a.id}:glatt`,
      name: `${a.name}: glatte Stelle`,
      abschnittId: a.id,
      x: best.x,
      d: aussendurchmesserBei(k, best.x),
      di: innendurchmesserBei(bohrungen, laenge, best.x),
      notch: { kind: 'none' },
      art: 'glatt',
    });
  }
  // innere Kerben: Grund und Absätze der Bohrungen (nicht am anderen Wellenende einer Durchgangsbohrung)
  for (const [seite, b] of [['links', bohrungen?.links], ['rechts', bohrungen?.rechts]] as const) {
    if (!b) continue;
    let t = 0;
    b.stufen.forEach((st, i) => {
      t += st.tiefe;
      if (!(st.di > 0) || t >= laenge - 1e-6) return;
      const x = seite === 'links' ? t : laenge - t;
      const st2 = k.find((q) => x >= q.x0 - 1e-9 && x <= q.x1 + 1e-9);
      const d = aussendurchmesserBei(k, x);
      if (!st2 || !(d > st.di)) return;
      const grund = i === b.stufen.length - 1;
      out.push({
        id: `bohrung:${seite}:${i}`,
        name: `Bohrung ${seite}: ${grund ? 'Bohrungsgrund' : `Absatz in der Bohrung (d_i ${fmtZ(st.di)})`}`,
        abschnittId: st2.abschnitt.id,
        x,
        d,
        di: st.di,
        notch: { kind: 'none' },
        art: 'bohrung',
        grenze: 'Innere Kerbe (Bohrungsgrund oder Absatz in der Bohrung): DIN 743 deckt sie nicht ab. Gerechnet ist nur die glatte Hohlwelle.',
      });
    });
  }
  return out.sort((u, v) => u.x - v.x);
}

/** Lage der Abschnitte entlang der Welle */
export function kontur(abschnitte: Abschnitt[]): Konturstueck[] {
  let x = 0;
  return normiereKegel(abschnitte).map((a, i, alle) => {
    const kegel = a.art === 'kegel';
    const dl = kegel ? (alle[i - 1]?.d ?? a.d) : a.d;
    const dr = kegel ? (alle[i + 1]?.d ?? a.d) : a.d;
    const s = { abschnitt: a, x0: x, x1: x + a.l, dl, dr };
    x += a.l;
    return s;
  });
}

/** Kegel übernehmen als Durchmesser den kleineren ihrer Nachbarn (unverändertes Array, wenn nichts zu tun ist) */
export function normiereKegel(abschnitte: Abschnitt[]): Abschnitt[] {
  if (!abschnitte.some((a) => a.art === 'kegel')) return abschnitte;
  let geaendert = false;
  const out = abschnitte.map((a, i) => {
    if (a.art !== 'kegel') return a;
    const nb = [abschnitte[i - 1], abschnitte[i + 1]].filter((b) => b && b.art !== 'kegel').map((b) => b.d);
    const d = nb.length ? Math.min(...nb) : a.d;
    if (d === a.d && !a.elemente.length) return a;
    geaendert = true;
    return { ...a, d, elemente: [] };
  });
  return geaendert ? out : abschnitte;
}

/** Elemente ohne die automatisch vorgeschlagene, unbearbeitete Passfedernut */
export function ohneNutVorschlag(elemente: Element[]): Element[] {
  return elemente.filter((e) => !(e.kind === 'passfeder' && e.vorschlag));
}

/** größter Durchmesser, Vorschlag für deff */
export function groessterDurchmesser(abschnitte: Abschnitt[]): number {
  return Math.max(0, ...abschnitte.map((a) => a.d));
}

/**
 * Beanspruchung entlang der Welle zur Wahl der ungünstigsten Stelle ausgedehnter Kerben (z. B. Vergleichsmoment aus M_b und T).
 * `stellen` sind die Lastangriffspunkte: Dort springen T und der Momentenverlauf, deshalb werden sie zusätzlich zum Raster geprüft.
 */
export type Beanspruchung = ((x: number) => number) & { stellen?: readonly number[] };

/**
 * Kerbstellen der Gestaltung. `mb` liefert die Beanspruchung an der Stelle x und dient nur dazu, bei ausgedehnten
 * Kerben (Passfedernut, Nabensitz) die ungünstigste Stelle zu wählen; ohne `mb` wird das rechte Ende genommen.
 */
const fmtZ = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });

export function kerbstellen(abschnitte: Abschnitt[], mb?: Beanspruchung, bohrungen?: Bohrungen): Kerbstelle[] {
  const k = kontur(abschnitte);
  const laenge = k.length ? k[k.length - 1].x1 : 0;
  const out: Omit<Kerbstelle, 'di'>[] = [];
  // bei gleichem Wert gewinnt die zuerst geprüfte Stelle; vonRechts: vom rechten Ende her prüfen.
  // Lastangriffspunkte im Bereich werden zusätzlich geprüft, damit kein Sprung von M_b oder T zwischen zwei Rasterpunkte fällt.
  const ungunst = (x0: number, x1: number, vonRechts = false) => {
    if (!mb) return x1;
    let best = x1;
    let bv = -Infinity;
    const pruefe = (x: number) => {
      const v = Math.abs(mb(x));
      if (v > bv + 1e-9) {
        bv = v;
        best = x;
      }
    };
    for (let j = 0; j <= 40; j++) {
      const i = vonRechts ? 40 - j : j;
      pruefe(x0 + ((x1 - x0) * i) / 40);
    }
    for (const x of mb.stellen ?? []) if (x > x0 && x < x1) pruefe(x);
    return best;
  };

  k.forEach((s, i) => {
    const a = s.abschnitt;
    // Wälzlager-Innenring mit Übermaß: Kerbe wie ein Pressverband über den ganzen Sitz (außer es ist schon einer angelegt)
    if (a.art === 'lagersitz' && a.presssitz !== false && !a.elemente.some((e) => e.kind === 'pressverband')) {
      out.push({ id: `${a.id}:lager:links`, name: `${a.name}: Innenring, linke Kante`, abschnittId: a.id, x: s.x0, bereich: [s.x0, s.x1], d: a.d, notch: { kind: 'pressverband' } });
      out.push({ id: `${a.id}:lager:rechts`, name: `${a.name}: Innenring, rechte Kante`, abschnittId: a.id, x: s.x1, bereich: [s.x0, s.x1], d: a.d, notch: { kind: 'pressverband' } });
    }
    for (const e of a.elemente) {
      const id = e.id;
      if (e.kind === 'passfeder') {
        const b0 = s.x0 + Math.max(0, e.xRel);
        const b1 = Math.min(s.x1, b0 + e.laenge);
        out.push({ id, name: `${a.name}: Passfedernut`, abschnittId: a.id, x: ungunst(b0, b1), bereich: [b0, b1], d: a.d, notch: { kind: 'passfeder', anzahl: e.anzahl } });
      } else if (e.kind === 'sicherungsring') {
        const n = ringnut(e, a.d);
        out.push({
          id,
          name: `${a.name}: Sicherungsringnut`,
          abschnittId: a.id,
          x: s.x0 + e.xRel,
          d: a.d - 2 * n.t,
          notch: { kind: 'rechtecknut', D: a.d, r: n.r, m: n.m },
        });
      } else if (e.kind === 'querbohrung') {
        out.push({ id, name: `${a.name}: Querbohrung`, abschnittId: a.id, x: s.x0 + e.xRel, d: a.d, notch: { kind: 'querbohrung', dL: e.dL } });
      } else if (e.kind === 'pressverband') {
        // beide Nabenkanten; die Kerbwirkung des Pressverbands tritt an den Kanten auf
        const b0 = s.x0 + Math.max(0, e.xRel);
        const b1 = Math.min(s.x1, b0 + e.laenge);
        out.push({ id: `${id}:links`, name: `${a.name}: Pressverband, linke Nabenkante`, abschnittId: a.id, x: b0, bereich: [b0, b1], d: a.d, notch: { kind: 'pressverband' } });
        out.push({ id: `${id}:rechts`, name: `${a.name}: Pressverband, rechte Nabenkante`, abschnittId: a.id, x: b1, bereich: [b0, b1], d: a.d, notch: { kind: 'pressverband' } });
      } else if (e.kind === 'rundnut') {
        out.push({ id, name: `${a.name}: Rundnut`, abschnittId: a.id, x: s.x0 + e.xRel, d: a.d - 2 * e.t, notch: { kind: 'rundnut', D: a.d, r: e.r } });
      } else if (e.kind === 'spitzkerbe') {
        out.push({ id, name: `${a.name}: Spitzkerbe`, abschnittId: a.id, x: s.x0 + e.xRel, d: a.d - 2 * e.t, notch: { kind: 'spitzkerbe' } });
      } else if (e.kind === 'keilwelle') {
        const b0 = s.x0 + Math.max(0, e.xRel);
        const b1 = Math.min(s.x1, b0 + e.laenge);
        // ohne Momentenverlauf und bei gleichem Moment: Profilende am Auslauf (zur Wellenmitte hin), nicht am Wellenende
        const links = profilAuslaufLinks(s.x0, a.l, laenge);
        const x = mb ? ungunst(b0, b1, !links) : links ? b0 : b1;
        out.push({ id, name: `${a.name}: Profilwelle`, abschnittId: a.id, x, bereich: [b0, b1], d: e.df, notch: { kind: 'keilwelle', profil: e.profil } });
      }
    }

    if (a.art === 'gewinde') {
      // DIN 743 enthält keine Kerbzahlen für Gewinde. Ersatzweise Umdrehungskerbe (Rundnut) mit d = Kerndurchmesser,
      // D = Nenndurchmesser und r = Radius im Gewindegrund; die Längsnut für das Sicherungsblech als Nut im Kerndurchmesser.
      const P = a.gewinde?.P ?? wellenmutterSteigung(a.d);
      const d3 = kerndurchmesser(a.d, P);
      const grenze = 'Gewinde: DIN 743 enthält keine Kerbwirkungszahlen für Gewinde; ersatzweise als Rundnut im Kerndurchmesser gerechnet.';
      // bei gleichem Moment (oder ohne Verlauf) am Gewindeauslauf zur Wellenmitte hin, nicht am Wellenende
      const auslaufLinks = profilAuslaufLinks(s.x0, a.l, laenge);
      const xg = mb ? ungunst(s.x0, s.x1, !auslaufLinks) : auslaufLinks ? s.x0 : s.x1;
      out.push({ id: `${a.id}:gewinde`, name: `${a.name}: Gewindegrund M${fmtZ(a.d)}×${fmtZ(P)}`, abschnittId: a.id, x: xg, bereich: [s.x0, s.x1], d: d3, notch: { kind: 'rundnut', D: a.d, r: gewindegrundRadius(P) }, grenze });
      if (a.gewinde?.laengsnut) {
        out.push({ id: `${a.id}:sicherungsnut`, name: `${a.name}: Längsnut Sicherungsblech`, abschnittId: a.id, x: xg, bereich: [s.x0, s.x1], d: d3, notch: { kind: 'passfeder', anzahl: 1 }, grenze: 'Längsnut im Gewinde: DIN 743 deckt sie nicht ab; ersatzweise als Passfedernut im Kerndurchmesser gerechnet.' });
      }
    }
    if (a.art === 'kegel' && i > 0 && i < k.length - 1 && s.dl !== s.dr && kegelWinkel(s.dl, s.dr, a.l) > KEGEL_STEIL) {
      const d = Math.min(s.dl, s.dr);
      const D = Math.max(s.dl, s.dr);
      const x = s.dl < s.dr ? s.x0 : s.x1;
      out.push({ id: `${a.id}:kegel`, name: `${a.name}: steiler Kegel (als Absatz)`, abschnittId: a.id, x, d, notch: { kind: 'absatz', D, r: a.uebergang.r } });
    }
    const n = k[i + 1];
    if (!n) return;
    const b = n.abschnitt;
    if (s.dr === n.dl) return;
    const d = Math.min(a.d, b.d);
    const D = Math.max(a.d, b.d);
    const name = `Übergang ${a.name} / ${b.name}`;
    const u = a.uebergang;
    if (u.kind === 'freistich') {
      out.push({ id: `${a.id}:uebergang`, name: `${name} (Freistich)`, abschnittId: a.id, x: s.x1, d: d - 2 * u.t, notch: { kind: 'freistich', D, r: u.r } });
    } else {
      out.push({ id: `${a.id}:uebergang`, name: `${name} (Absatz)`, abschnittId: a.id, x: s.x1, d, notch: { kind: 'absatz', D, r: u.r } });
    }
  });
  return out.map((ks) => ({ ...ks, di: innendurchmesserBei(bohrungen, laenge, ks.x) })).sort((u, v) => u.x - v.x);
}

/** Gestaltungsregeln (Roloff/Matek 11.2.1) und Plausibilitätsprüfungen als Hinweise */
export function gestaltungshinweise(abschnitte: Abschnitt[], bohrungen?: Bohrungen): Gestaltungshinweis[] {
  const k = kontur(abschnitte);
  const laenge = k.length ? k[k.length - 1].x1 : 0;
  const out: Gestaltungshinweis[] = [];
  const fmt = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  k.forEach((s, i) => {
    const a = s.abschnitt;
    if (!(a.d > 0) || !(a.l > 0)) out.push({ abschnittId: a.id, text: `${a.name}: Durchmesser und Länge müssen größer als 0 sein.` });
    if (a.art === 'wellenende' && i > 0 && i < k.length - 1) out.push({ abschnittId: a.id, text: `${a.name}: Ein Wellenende muss der erste oder letzte Abschnitt sein.` });
    if (a.art === 'kegel') {
      if (i === 0 || i === k.length - 1) out.push({ abschnittId: a.id, text: `${a.name}: Ein Kegel braucht links und rechts einen Nachbarabschnitt.` });
      else if (k[i - 1].abschnitt.art === 'kegel' || k[i + 1].abschnitt.art === 'kegel') out.push({ abschnittId: a.id, text: `${a.name}: Zwei Kegel direkt hintereinander lassen sich nicht verbinden.` });
      else if (s.dl === s.dr) out.push({ abschnittId: a.id, text: `${a.name}: Beide Nachbarn haben denselben Durchmesser, der Kegel ist ein Zylinder.` });
      else if (kegelWinkel(s.dl, s.dr, a.l) > KEGEL_STEIL) {
        const d = Math.min(s.dl, s.dr);
        const h = radiusHinweis(a.uebergang.r, d, Math.max(s.dl, s.dr));
        if (h) out.push({ abschnittId: a.id, text: `${a.name}: Steiler Kegel (${fmt(kegelWinkel(s.dl, s.dr, a.l))}° > ${KEGEL_STEIL}°) zählt als Absatz mit dem Radius am kleinen Ende. ${h}` });
      }
    }
    for (const e of a.elemente) {
      if (e.kind === 'passfeder' && (e.xRel < 0 || e.xRel + e.laenge > a.l + 1e-9)) {
        out.push({ abschnittId: a.id, text: `${a.name}: Die Passfedernut ragt über den Abschnitt hinaus.` });
      }
      if (e.kind === 'pressverband' && (e.xRel < 0 || e.xRel + e.laenge > a.l + 1e-9)) out.push({ abschnittId: a.id, text: `${a.name}: Die Nabe ragt über den Abschnitt hinaus.` });
      if ((e.kind === 'rundnut' || e.kind === 'spitzkerbe') && (e.xRel < 0 || e.xRel > a.l)) out.push({ abschnittId: a.id, text: `${a.name}: Die Lage der Nut liegt außerhalb des Abschnitts.` });
      if ((e.kind === 'rundnut' || e.kind === 'spitzkerbe') && !(e.t > 0 && 2 * e.t < a.d)) out.push({ abschnittId: a.id, text: `${a.name}: Die Nuttiefe muss größer als 0 und kleiner als d/2 sein.` });
      if (e.kind === 'rundnut' && !(e.r > 0)) out.push({ abschnittId: a.id, text: `${a.name}: Der Radius der Rundnut muss größer als 0 sein.` });
      if (e.kind === 'keilwelle') {
        const pb = profilBereich(e, s.x0, a.l, laenge);
        const ueber = Math.max(s.x0 - Math.min(pb.p0, pb.a0), Math.max(pb.p1, pb.a1) - s.x1);
        if (ueber > 1e-9) {
          const seite = pb.links ? 'links' : 'rechts';
          out.push({
            abschnittId: a.id,
            text: `${a.name}: Das Profil ragt mit${e.auslauf > 0 ? ' Auslauf' : ''} ${fmt(ueber)} mm über den Abschnitt hinaus${e.auslauf > 0 ? ` (der Auslauf liegt zur Wellenmitte hin, hier ${seite})` : ''}. Profilbeginn, Profillänge${e.auslauf > 0 ? ' oder Auslauf' : ''} zusammen um ${fmt(ueber)} mm verringern.`,
          });
        }
        if (!(e.df > 0) || e.df >= a.d) out.push({ abschnittId: a.id, text: `${a.name}: Der Fußkreisdurchmesser muss kleiner als der Außendurchmesser sein.` });
      }
      if ((e.kind === 'sicherungsring' || e.kind === 'querbohrung') && (e.xRel < 0 || e.xRel > a.l)) {
        out.push({ abschnittId: a.id, text: `${a.name}: Die Lage des Elements liegt außerhalb des Abschnitts.` });
      }
      if (e.kind === 'sicherungsring') {
        const n = ringnut(e, a.d);
        if (e.norm && !n.norm) {
          const ds = din471Durchmesser(e.norm);
          const nah = [...ds].sort((u, v) => Math.abs(u - a.d) - Math.abs(v - a.d)).slice(0, 2).sort((u, v) => u - v);
          out.push({ abschnittId: a.id, text: `${a.name}: Für Ø${fmt(a.d)} gibt es keinen Sicherungsring nach DIN 471 (${e.norm === 'schwer' ? 'schwere Ausführung' : 'Regelausführung'}), genormt sind z. B. Ø${nah.map(fmt).join(' und Ø')}. Es gelten die eingegebenen Nutmaße.` });
        }
        if (n.n !== undefined) {
          const xl = s.x0 + e.xRel - n.m / 2;
          const xr = s.x0 + e.xRel + n.m / 2;
          const rand = Math.min(xl, laenge - xr);
          if (rand < n.n - 1e-9) out.push({ abschnittId: a.id, text: `${a.name}: Zwischen Sicherungsringnut und Wellenende bleiben ${fmt(rand)} mm, DIN 471 verlangt mindestens n = ${fmt(n.n)} mm.` });
        }
      }
      if (e.kind === 'passfeder') {
        // Nut läuft bis an einen Absatz heran: Kerben fallen in eine Ebene (Gestaltungsregel 3)
        const linksAbsatz = i > 0 && k[i - 1].dr !== a.d && e.xRel < 1e-9;
        const rechtsAbsatz = i < k.length - 1 && k[i + 1].dl !== a.d && e.xRel + e.laenge > a.l - 1e-9;
        if (linksAbsatz || rechtsAbsatz) {
          out.push({
            abschnittId: a.id,
            text: `${a.name}: Die Passfedernut reicht bis an den Absatz. Kerbwirkungen von Nut und Absatz überlagern sich; DIN 743 deckt das nicht ab. Nut etwas vom Absatz abrücken.`,
          });
        }
      }
    }
    const n = k[i + 1];
    if (n && n.dl !== s.dr) {
      const d = Math.min(a.d, n.abschnitt.d);
      const D = Math.max(a.d, n.abschnitt.d);
      if (D / d > 1.4) out.push({ abschnittId: a.id, text: `Übergang ${a.name} / ${n.abschnitt.name}: D/d = ${fmt(D / d)} ist größer als 1,4 (Gestaltungsregel).` });
      const r = a.uebergang.r;
      // Am Lagersitz begrenzt die Kantenabrundung des Lagers den Radius, dort gilt die Regel nicht
      const amLager = a.art === 'lagersitz' || n.abschnitt.art === 'lagersitz';
      const rh = amLager ? undefined : radiusHinweis(r, d, D);
      if (rh) out.push({ abschnittId: a.id, text: `Übergang ${a.name} / ${n.abschnitt.name}: ${rh}` });
      if (a.uebergang.kind === 'freistich' && !(a.uebergang.t > 0)) out.push({ abschnittId: a.id, text: `${a.name}: Die Freistichtiefe muss größer als 0 sein.` });
      // Der Radius muss in die Absatzhöhe passen: t = (D − d)/2 ≥ r
      const h = (D - d) / 2;
      if (r > h + 1e-9) {
        out.push({
          abschnittId: a.id,
          text: `Übergang ${a.name} / ${n.abschnitt.name}: Der Radius r = ${fmt(r)} mm passt nicht in die Absatzhöhe (D − d)/2 = ${fmt(h)} mm. Der größere Durchmesser muss mindestens d + 2r = ${fmt(d + 2 * r)} mm sein.`,
        });
      }
      // Kerbe durch Bohrung beeinflusst? DIN 743-2: (D − di)/(2t) ≥ 3 als Orientierung
      const di = innendurchmesserBei(bohrungen, laenge, s.x1);
      if (di > 0 && h > 0 && (D - di) / (2 * h) < 3) {
        out.push({ abschnittId: a.id, text: `Übergang ${a.name} / ${n.abschnitt.name}: Die Wand ist dünn, (D − di)/(2t) = ${fmt((D - di) / (2 * h))} < 3. Die Kerbformzahlen der DIN 743-2 gelten dann nicht mehr sicher.` });
      }
      if (di >= d) out.push({ abschnittId: a.id, text: `Übergang ${a.name} / ${n.abschnitt.name}: Die Bohrung ist größer als der Außendurchmesser.` });
    }
  });
  // Lager und Naben müssen sich von den Enden her montieren lassen: außerhalb des äußersten Lagersitzes keine größeren Durchmesser
  const lager = k.map((s, i) => ({ s, i })).filter(({ s }) => s.abschnitt.art === 'lagersitz');
  if (lager.length) {
    const erstes = lager[0];
    const letztes = lager[lager.length - 1];
    for (let i = 0; i < erstes.i; i++) {
      const a = k[i].abschnitt;
      if (a.d > erstes.s.abschnitt.d) out.push({ abschnittId: a.id, text: `${a.name}: Ø${fmt(a.d)} ist größer als der Lagersitz ${erstes.s.abschnitt.name} (Ø${fmt(erstes.s.abschnitt.d)}). Das Lager lässt sich vom Wellenende her nicht aufschieben.` });
    }
    for (let i = letztes.i + 1; i < k.length; i++) {
      const a = k[i].abschnitt;
      if (a.d > letztes.s.abschnitt.d) out.push({ abschnittId: a.id, text: `${a.name}: Ø${fmt(a.d)} ist größer als der Lagersitz ${letztes.s.abschnitt.name} (Ø${fmt(letztes.s.abschnitt.d)}). Das Lager lässt sich vom Wellenende her nicht aufschieben.` });
    }
  }
  // Bohrungen
  let tiefeL = 0;
  let tiefeR = 0;
  for (const [seite, b] of [['links', bohrungen?.links], ['rechts', bohrungen?.rechts]] as const) {
    if (!b) continue;
    let t = 0;
    for (const st of b.stufen) {
      if (!(st.di > 0) || !(st.tiefe > 0)) out.push({ abschnittId: '', text: `Bohrung ${seite}: Durchmesser und Tiefe jeder Stufe müssen größer als 0 sein.` });
      t += st.tiefe;
    }
    if (seite === 'links') tiefeL = t;
    else tiefeR = t;
    // Bohrung darf nicht durch die Wand laufen
    for (const s of k) {
      const di = innendurchmesserBei({ [seite]: b }, laenge, (s.x0 + s.x1) / 2);
      if (di >= s.abschnitt.d) out.push({ abschnittId: s.abschnitt.id, text: `${s.abschnitt.name}: Die Bohrung ${seite} ist größer als der Außendurchmesser.` });
    }
    if (b.stufen.length > 1) out.push({ abschnittId: '', text: `Bohrung ${seite}: Absätze in der Bohrung sind innere Kerben, die DIN 743 nicht abdeckt. Liegen sie in einem hoch belasteten Bereich, gesondert prüfen.` });
  }
  if (bohrungen?.links && bohrungen?.rechts && tiefeL + tiefeR > laenge + 1e-9) out.push({ abschnittId: '', text: 'Die Bohrungen von links und rechts überschneiden sich. Für eine Durchgangsbohrung nur eine Seite mit der ganzen Länge anlegen.' });
  if (tiefeL > laenge + 1e-9 || tiefeR > laenge + 1e-9) out.push({ abschnittId: '', text: 'Eine Bohrung ist tiefer als die Welle lang ist.' });
  return out;
}

/**
 * Schräger Übergang zwischen Abschnitt i und seinem rechten Nachbarn: fügt einen Kegel ein (an = true) oder entfernt ihn.
 * Der Kegel bekommt die Länge, bei der er gerade noch flach (α/2 ≤ KEGEL_STEIL) und damit kerbfrei ist. Die Länge geht
 * einem angrenzenden Zylinderabschnitt ab, soweit dessen Elemente noch hineinpassen; Sitze (Lager, Nabe, Dichtung) und
 * Wellenenden behalten ihre Länge. So bleiben die Lagen der übrigen Abschnitte erhalten. Beim Entfernen umgekehrt.
 */
/**
 * Profilwelle: Das Werkzeug fährt vom nahen Wellenende her ein und läuft zur Wellenmitte hin aus. Liegt der Abschnitt in
 * der rechten Wellenhälfte, ist der Auslauf links und der Profilbeginn wird vom rechten Abschnittsrand aus gemessen,
 * sonst umgekehrt. So bedeuten Eingaben an beiden Wellenenden dasselbe (0 = bündig am wellenendseitigen Rand).
 */
export function profilAuslaufLinks(x0: number, l: number, wellenLaenge: number): boolean {
  return x0 + l / 2 > wellenLaenge / 2 + 1e-9;
}

/** Abstand des Profilbeginns vom wellenendseitigen Abschnittsrand aus xRel (und umgekehrt, die Abbildung ist symmetrisch) */
export function profilBeginn(e: { xRel: number; laenge: number }, l: number, links: boolean): number {
  return links ? l - e.laenge - e.xRel : e.xRel;
}

/** Lage einer Profilwelle entlang der Welle: volles Profil p0…p1, Auslauf a0…a1 (siehe profilAuslaufLinks) */
export function profilBereich(e: { xRel: number; laenge: number; auslauf: number }, x0: number, l: number, wellenLaenge: number) {
  const p0 = x0 + e.xRel;
  const p1 = p0 + e.laenge;
  const links = profilAuslaufLinks(x0, l, wellenLaenge);
  return { p0, p1, links, a0: links ? p0 - e.auslauf : p1, a1: links ? p0 : p1 + e.auslauf };
}

/** Elemente nach einer Längenänderung des Abschnitts: eine Profilwelle bleibt am wellenendseitigen Rand */
export function abschnittsLaengeAendern(a: Abschnitt, l: number, x0: number, wellenLaenge: number): Abschnitt {
  if (!profilAuslaufLinks(x0, a.l, wellenLaenge)) return { ...a, l };
  return { ...a, l, elemente: a.elemente.map((e) => (e.kind === 'keilwelle' ? { ...e, xRel: e.xRel + l - a.l } : e)) };
}

export function kegelUebergang(abschnitte: Abschnitt[], i: number, an: boolean, neu: { id: string; name: string }): Abschnitt[] {
  const a = abschnitte[i];
  const n = abschnitte[i + 1];
  if (!a || !n) return abschnitte;
  const liste = [...abschnitte];
  if (!an) {
    if (n.art !== 'kegel') return abschnitte;
    const m = abschnitte[i + 2];
    if (a.art === 'zylinder') liste[i] = { ...a, l: a.l + n.l };
    else if (m?.art === 'zylinder') liste[i + 2] = { ...m, l: m.l + n.l, elemente: m.elemente.map((e) => ({ ...e, xRel: e.xRel + n.l })) };
    liste.splice(i + 1, 1);
    return liste;
  }
  if (n.art === 'kegel' || a.art === 'kegel' || n.d === a.d) return abschnitte;
  const t = Math.abs(n.d - a.d) / 2;
  const l = Math.max(1, Math.ceil(t / Math.tan((KEGEL_STEIL * Math.PI) / 180) - 1e-9));
  // belegte Länge vom linken (Nachbar rechts) bzw. rechten Ende (Nachbar links) her; den Auslauf einer Profilwelle vorsichtshalber auf beiden Seiten
  const ende = (e: Element) => ('laenge' in e ? e.xRel + e.laenge + ('auslauf' in e ? e.auslauf : 0) : 'm' in e ? e.xRel + e.m / 2 : e.xRel);
  const anfang = (e: Element) => ('m' in e ? e.xRel - e.m / 2 : 'auslauf' in e ? e.xRel - e.auslauf : e.xRel);
  if (a.art === 'zylinder' && a.l - l >= l && a.elemente.every((e) => ende(e) <= a.l - l + 1e-9)) liste[i] = { ...a, l: a.l - l };
  else if (n.art === 'zylinder' && n.l - l >= l && n.elemente.every((e) => anfang(e) >= l - 1e-9))
    liste[i + 1] = { ...n, l: n.l - l, elemente: n.elemente.map((e) => ({ ...e, xRel: e.xRel - l })) };
  const kegel: Abschnitt = { id: neu.id, art: 'kegel', name: neu.name, d: Math.min(a.d, n.d), l, elemente: [], uebergang: { kind: 'absatz', r: a.uebergang.r } };
  liste.splice(i + 1, 0, kegel);
  return liste;
}
