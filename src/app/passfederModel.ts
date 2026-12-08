/**
 * Modul Verbindungen: Welle-Nabe-Verbindungen (Passfeder nach DIN 6892, Pressverband nach DIN 7190-1, Profilwelle).
 * Eine Verbindung sitzt an einer Last des Entwurfs oder ist mit einem Element der Gestaltung verknüpft; die Drehmomente
 * kommen aus dem Entwurf oder werden selbst eingegeben.
 */
import {
  bohrungH,
  keilwelleFuer,
  KEILWELLEN,
  uebermassFenster,
  passungenImFenster,
  kontur,
  profilAuslaufLinks,
  profilBeginn,
  passung,
  pressverband,
  profilwelle,
  PV_WERKSTOFFE,
  wellenfeld,
  feldZerlegen,
  zahnwelle,
  type Abschnitt,
  type Element,
  type Fuegeart,
  type PressverbandEingabe,
  type PressverbandErgebnis,
  type ProfilArt,
  type ProfilEingabe,
  type ProfilErgebnis,
  PASSFEDER_LAENGEN,
  ohneNutVorschlag,
  passfeder,
  passfederFuer,
  stuetzfaktoren,
  type PassfederEingabe,
  type PassfederErgebnis,
  type PassfederForm,
  type PassfederWerkstoffGruppe,
} from '../core';
import { dStrichFunktion, innendurchmesser, lastspiele, loeseEntwurf, rauheitAbschnitt, uid, werkstoff, type EntwurfLast, type Gestaltung, type Welle, type Zeitverlauf } from './model';
import { eintraege, type Standardwerte } from './standard';
import { hoechstens, massgebendesKriterium, mindestens, pruefung, type Kriterium } from './kriterien';

export interface PfWerkstoffEingabe {
  gruppe: PassfederWerkstoffGruppe;
  name: string;
  /** Re bzw. Rp0,2 (duktil) oder Rm (Gusseisen mit Lamellengraphit) in N/mm² */
  R: number;
  fS: number;
}

/** Nabenwerkstoff, gemeinsam für alle Verbindungsarten; pv: Werkstoffart nach DIN 7190-1, Tabelle 7 (E, ν, α) */
export interface NabenWerkstoffEingabe extends PfWerkstoffEingabe {
  pv: string;
}

/** Werkstoffart nach DIN 7190-1 zur Werkstoffgruppe (GJL nach der Zugfestigkeit) */
export function pvArtFuer(gruppe: PassfederWerkstoffGruppe, R: number): string {
  if (gruppe === 'gjl') return R >= 225 ? 'gjl250' : 'gjl200';
  if (gruppe === 'gjs') return 'gjs';
  return 'stahl';
}

export type VerbindungsArt = 'passfeder' | 'pressverband' | 'profil';
export const ART_NAME: Record<VerbindungsArt, string> = { passfeder: 'Passfeder', pressverband: 'Pressverband', profil: 'Profilwelle' };
/** Element der Gestaltung je Verbindungsart */
const ART_KIND: Record<VerbindungsArt, 'passfeder' | 'pressverband' | 'keilwelle'> = { passfeder: 'passfeder', pressverband: 'pressverband', profil: 'keilwelle' };

/** Eingaben eines Pressverbands (Geometrie d, l, D der Verbindung) */
export interface PvDaten {
  /** Passung nach ISO 286 (Einheitsbohrung) oder eigene Übermaße */
  passung: 'iso' | 'eigen';
  bohrungGrad: number;
  wellenfeld: string;
  /** eigene Übermaße in µm */
  Ug: number;
  Uk: number;
  RzA: number;
  RzI: number;
  /** Bohrung der Welle (0 = Vollwelle) */
  DiI: number;
  SPA: number;
  SPI: number;
  plastisch: boolean;
  nu: number;
  Sr: number;
  /** zusätzliche Axialkraft in N */
  Fax: number;
  fuegeart: Fuegeart;
  tI: number;
  tAzul: number;
  nuLoes: number;
}

/** Eingaben einer Profilwelle; die Nabe nutzt den Nabenwerkstoff der Verbindung */
export interface PwDaten {
  profil: ProfilArt;
  reihe: 'leicht' | 'mittel';
  m: number;
  /** Zähnezahl; 0 = nach DIN 5480 aus dB und m */
  z: number;
  /** Sicherheit für die zulässige Pressung pzul = R/S */
  S: number;
}

/** gespeicherte Eingaben einer Welle-Nabe-Verbindung */
export interface Verbindung {
  id: string;
  /** vorbelegte, noch nicht geprüfte Werte (Pfade relativ zu diesem Objekt) */
  standard?: Standardwerte;
  name: string;
  art: VerbindungsArt;
  /** höchster erledigter Schritt der geführten Eingabe; nach „Fertig“ öffnet die Verbindung kompakt */
  fortschritt?: number;
  /** Last des Entwurfs, an der die Nabe sitzt (Lage und Drehmoment) */
  lastId?: string;
  /** Abschnitt der Gestaltung, in den die Verbindung übernommen wird (ohne Last; mit Last gilt deren Lage) */
  abschnittId?: string;
  /** verknüpftes Passfeder-Element der Gestaltung (Kennung des Elements); dann gelten dessen Maße */
  elementId?: string;
  /** Maße der Verbindung; bei Verknüpfung mit der Gestaltung deren letzter Stand */
  d: number;
  l: number;
  anzahl: 1 | 2;
  form: PassfederForm;
  /** Fasen an Wellen- und Nabennut */
  s1: number;
  s2: number;
  /** Nabe: Länge (0 = so lang wie die Passfeder), Außen- bzw. Ersatzdurchmesser, Lage der Lastein-/ableitung */
  nabenlaenge: number;
  D: number;
  a0Rel: number;
  /** Drehmoment aus dem Entwurf oder eigene Eingabe */
  lastQuelle: 'entwurf' | 'eigen';
  Mtnenn: number;
  KA: number;
  /** Faktor Spitzenmoment / (KA · Nennmoment) bei eigener Eingabe */
  stossfaktor: number;
  /** zeitlicher Verlauf des Moments bei eigener Eingabe; „wechselnd“ heißt Lastrichtungswechsel */
  zeit: Zeitverlauf;
  /** minimales Reibschlussmoment einer Übermaßpassung in Nm */
  MtRmin: number;
  /** Lastrichtungswechsel: aus den Grunddaten (zwei je Umdrehung, 2·60·n·Lh) oder eigene Eingabe */
  NWQuelle: 'grunddaten' | 'eigen';
  NW: number;
  NL: number;
  /** Wellenwerkstoff aus den Grunddaten; nur fS wird hier gewählt */
  fSWelle: number;
  nabe: NabenWerkstoffEingabe;
  feder: PfWerkstoffEingabe;
  pv: PvDaten;
  pw: PwDaten;
}

/** Element einer Welle-Nabe-Verbindung in der Gestaltung (Passfeder, Pressverband, Profilwelle) mit Lage */
export interface WnvElement {
  id: string;
  kind: 'passfeder' | 'pressverband' | 'keilwelle';
  profil?: 'keilwelle' | 'kerbzahnwelle' | 'zahnwelle';
  name: string;
  d: number;
  l: number;
  anzahl: 1 | 2;
  x0: number;
  x1: number;
  /** Länge des Abschnitts (Vorschlag für die Nabenlänge) */
  abschnittL: number;
}

const KIND_NAME = { passfeder: 'Passfeder', pressverband: 'Pressverband', keilwelle: 'Profilwelle' };

/** Elemente der Gestaltung, die eine Welle-Nabe-Verbindung bilden */
export function wnvElemente(p: Welle): WnvElement[] {
  const g = p.gestaltung;
  if (!g) return [];
  const out: WnvElement[] = [];
  for (const s of kontur(g.abschnitte)) {
    const a = s.abschnitt;
    a.elemente.forEach((e) => {
      if (e.kind !== 'passfeder' && e.kind !== 'pressverband' && e.kind !== 'keilwelle') return;
      out.push({
        id: e.id,
        kind: e.kind,
        profil: e.kind === 'keilwelle' ? e.profil : undefined,
        name: `${a.name}: ${KIND_NAME[e.kind]}`,
        d: a.d,
        l: e.laenge,
        anzahl: e.kind === 'passfeder' ? e.anzahl : 1,
        x0: s.x0 + e.xRel,
        x1: s.x0 + e.xRel + e.laenge,
        abschnittL: a.l,
      });
    });
  }
  return out;
}

const artVonElement = (el: WnvElement): VerbindungsArt => (el.kind === 'passfeder' ? 'passfeder' : el.kind === 'pressverband' ? 'pressverband' : 'profil');

export function neueVerbindung(p: Welle, el?: WnvElement, last?: EntwurfLast, art?: VerbindungsArt): Verbindung {
  const x = last?.x ?? (el ? (el.x0 + el.x1) / 2 : undefined);
  const sitz = x !== undefined && !el ? abschnittBei(p.gestaltung, x) : undefined;
  const ds = x !== undefined && !el && !sitz ? dStrichFunktion(p) : undefined;
  const d = el?.d ?? sitz?.d ?? (ds ? Math.max(10, Math.ceil(ds(x!) / 5) * 5) : 40);
  return {
    id: uid(),
    name: last ? `Nabe ${last.name}` : (el?.name ?? 'Verbindung'),
    art: el ? artVonElement(el) : (art ?? 'passfeder'),
    lastId: last?.id ?? (el ? lastImBereich(p, el)?.id : undefined),
    elementId: el?.id,
    d,
    l: el?.l ?? 50,
    anzahl: el?.anzahl ?? 1,
    form: 'A',
    s1: 0,
    s2: 0,
    nabenlaenge: el ? el.abschnittL : 0,
    D: Math.round(d * 1.8),
    a0Rel: 0.5,
    lastQuelle: p.entwurf && (last || el) ? 'entwurf' : 'eigen',
    Mtnenn: 0,
    KA: 1,
    stossfaktor: 1,
    zeit: 'statisch',
    MtRmin: 0,
    NWQuelle: 'grunddaten',
    NW: 1e7,
    NL: 1e8,
    fSWelle: 1.3,
    nabe: { gruppe: 'verguetungsstahl', name: 'C45+QT', R: 430, fS: 1.5, pv: 'stahl' },
    feder: { gruppe: 'blankstahl', name: 'C45+C', R: 430, fS: 1.1 },
    pv: {
      passung: 'iso',
      bohrungGrad: 7,
      wellenfeld: 's6',
      Ug: 0,
      Uk: 0,
      RzA: 6.3,
      RzI: 4,
      DiI: 0,
      SPA: 1.1,
      SPI: 1.1,
      plastisch: false,
      nu: 0.14,
      Sr: 1.5,
      Fax: 0,
      fuegeart: 'quer',
      tI: 20,
      tAzul: 300,
      nuLoes: 0.14,
    },
    pw: { profil: el?.profil === 'keilwelle' ? 'keilwelle' : 'zahnwelle', reihe: 'mittel', m: 2, z: 0, S: 1.3 },
  };
}

/** Vorbelegte Werte einer neuen Verbindung, die als Standardwerte gekennzeichnet werden */
const V_STANDARD_PFADE = ['D', 'a0Rel', 'NL', 'fSWelle', 'nabe.R', 'nabe.fS', 'feder.R', 'feder.fS', 'pv.RzA', 'pv.RzI', 'pv.SPA', 'pv.SPI', 'pv.nu', 'pv.Sr', 'pv.tAzul', 'pw.S'];

export function verbindungStandard(v: Verbindung): Standardwerte {
  return eintraege(v, V_STANDARD_PFADE);
}

/** Neue Verbindung an einer Last des Entwurfs, mit der kleinsten ausreichenden Normlänge */
export function verbindungAnLast(p: Welle, last: EntwurfLast, art: VerbindungsArt = 'passfeder'): Verbindung {
  // steht an der Last schon ein passendes Element in der Gestaltung, wird es verknüpft
  const el = passfederAnLast(p, last);
  if (el) return neueVerbindung(p, el, last);
  const v = neueVerbindung(p, undefined, last, art);
  const l = erforderlicheLaenge(p, v);
  return l ? { ...v, l } : { ...v, l: Math.round(v.d * 1.2) };
}

/** Verbindung zu einer Passfeder der Gestaltung */
export function verbindungAusElement(p: Welle, el: WnvElement): Verbindung {
  return neueVerbindung(p, el);
}

/** Lasten des Entwurfs, die ein Drehmoment über eine Nabe einleiten */
export function momentLasten(p: Welle): EntwurfLast[] {
  return (p.entwurf?.lasten ?? []).filter((l) => (l.art === 'zahnrad' || l.art === 'moment') && l.T !== 0);
}

function lastImBereich(p: Welle, el: WnvElement): EntwurfLast | undefined {
  return momentLasten(p).find((l) => l.x >= el.x0 - 1e-6 && l.x <= el.x1 + 1e-6);
}

function abschnittBei(g: Gestaltung | undefined, x: number) {
  if (!g) return undefined;
  const stuecke = kontur(g.abschnitte).filter((s) => x >= s.x0 - 1e-6 && x <= s.x1 + 1e-6);
  const s = stuecke.find((s) => s.abschnitt.art === 'nabensitz') ?? stuecke[0];
  return s ? { ...s.abschnitt, x0: s.x0, x1: s.x1 } : undefined;
}

/** gespeicherte Verbindungen mit dem verknüpften Gestaltungselement (falls vorhanden) */
export function verbindungen(p: Welle): { v: Verbindung; el?: WnvElement }[] {
  const els = wnvElemente(p);
  return (p.verbindungen ?? []).map((v) => ({ v, el: v.elementId ? els.find((e) => e.id === v.elementId && artVonElement(e) === v.art) : undefined }));
}

/** Passfedern der Gestaltung, die noch zu keiner Verbindung gehören */
export function freiePassfedern(p: Welle): WnvElement[] {
  const belegt = new Set((p.verbindungen ?? []).map((v) => v.elementId));
  return wnvElemente(p).filter((e) => !belegt.has(e.id));
}

/** freie Passfeder der Gestaltung an der Lage einer Last */
export function passfederAnLast(p: Welle, last: EntwurfLast): WnvElement | undefined {
  return freiePassfedern(p).find((e) => last.x >= e.x0 - 1e-6 && last.x <= e.x1 + 1e-6);
}

/** Lasten mit Drehmoment, an denen noch keine Verbindung sitzt */
export function freieLasten(p: Welle): EntwurfLast[] {
  const belegt = new Set((p.verbindungen ?? []).map((v) => v.lastId));
  return momentLasten(p).filter((l) => !belegt.has(l.id));
}

/** Drehmoment, das die Nabe über die Passfeder einleitet, aus dem Entwurf (Nennwert in Nm) */
export function entwurfsMoment(p: Welle, el: WnvElement | undefined, lastId?: string): { T: number; wechselnd: boolean; KA: number; stossfaktor: number; quelle: string } | undefined {
  const e = p.entwurf;
  if (!e) return undefined;
  const tol = 1e-6;
  const lasten = lastId
    ? e.lasten.filter((l) => l.id === lastId && (l.art === 'zahnrad' || l.art === 'moment'))
    : el
      ? e.lasten.filter((l) => (l.art === 'zahnrad' || l.art === 'moment') && l.x >= el.x0 - tol && l.x <= el.x1 + tol)
      : [];
  if (!lasten.length && !el) return undefined;
  if (lasten.length) {
    return {
      T: lasten.reduce((s, l) => s + Math.abs((l as { T: number }).T), 0),
      wechselnd: lasten.some((l) => l.zeit === 'wechselnd'),
      KA: e.KA,
      stossfaktor: e.stossfaktor,
      quelle: lasten.map((l) => l.name).join(', '),
    };
  }
  // ohne Last im Passfederbereich: größtes Torsionsmoment der Welle im Bereich
  const { ergebnis } = loeseEntwurf(e);
  if (!ergebnis || !el) return undefined;
  const T = Math.max(...[el.x0, (el.x0 + el.x1) / 2, el.x1].map((x) => Math.max(Math.abs(ergebnis.spitze.amStelle(x).T), Math.abs(ergebnis.minus.amStelle(x).T))));
  const wechselnd = Math.sign(ergebnis.spitze.amStelle((el.x0 + el.x1) / 2).T) * Math.sign(ergebnis.minus.amStelle((el.x0 + el.x1) / 2).T) < 0;
  return { T, wechselnd, KA: e.KA, stossfaktor: e.stossfaktor, quelle: 'Torsionsmoment der Welle im Bereich der Verbindung' };
}

const GRUPPE_WELLE: Record<string, PassfederWerkstoffGruppe> = {
  baustahl: 'baustahl',
  verguetungsstahl: 'verguetungsstahl',
  einsatzstahl: 'einsatzstahl',
  'einsatzstahl-crnimo': 'einsatzstahl',
  nitrierstahl: 'verguetungsstahl',
};

export interface VerbindungsErgebnis {
  /** Passfeder */
  eingabe?: PassfederEingabe;
  r?: PassfederErgebnis;
  /** Pressverband */
  pv?: { eingabe: PressverbandEingabe; r: PressverbandErgebnis; passung?: string };
  /** Profilwelle */
  pw?: { eingabe: ProfilEingabe; r: ProfilErgebnis; bezeichnung: string };
  fehler?: string;
  /** Herkunft des Moments */
  momentQuelle?: string;
  /** Verwendetes Nennmoment und ob es die Richtung wechselt (alle Arten, auch aus dem Entwurf) */
  moment?: { Mtnenn: number; wechselnd: boolean };
  /** Nachweiskriterien (Ist, Soll, Auslastung) */
  kriterien?: Kriterium[];
  /** Nachweis erfüllt; höchste Auslastung der Kriterien (≤ 1 erfüllt) */
  ok?: boolean;
  auslastung?: number;
}

/** Ergebnis mit Kriterien: erfüllt, wenn alle erfüllt; Auslastung des maßgebenden Kriteriums */
function mitKriterien<T extends VerbindungsErgebnis>(e: T, kriterien: Kriterium[]): T {
  return { ...e, kriterien, ok: kriterien.every((k) => k.ok), auslastung: massgebendesKriterium(kriterien)?.auslastung };
}

interface Moment {
  Mtnenn: number;
  KA: number;
  stoss: number;
  wechselnd: boolean;
  momentQuelle?: string;
}

function momentVon(p: Welle, v: Verbindung, el?: WnvElement): Moment | { fehler: string; momentQuelle?: string } {
  let m: Moment = { Mtnenn: v.Mtnenn, KA: v.KA, stoss: v.stossfaktor, wechselnd: v.zeit === 'wechselnd' };
  if (v.lastQuelle === 'entwurf' && (el || v.lastId)) {
    const em = entwurfsMoment(p, el, v.lastId);
    if (!em) return { fehler: v.lastId && !momentLasten(p).some((l) => l.id === v.lastId) ? 'Die Last im Entwurf gibt es nicht mehr.' : 'Der Entwurf ist unvollständig.' };
    m = { Mtnenn: em.T, KA: em.KA, stoss: em.stossfaktor, wechselnd: em.wechselnd, momentQuelle: em.quelle };
  }
  if (!(m.Mtnenn > 0)) return { fehler: 'Das Drehmoment fehlt.', momentQuelle: m.momentQuelle };
  return m;
}

/** Welche Standardwerte einer Verbindung gerade sichtbar sind (für Standardleiste und Status) */
export function verbindungStandardPasst(p: Welle, v: Verbindung, el?: WnvElement) {
  const ausEntwurf = v.lastQuelle === 'entwurf' && !!p.entwurf && (!!el || !!v.lastId);
  return (pfad: string) => {
    if (pfad.startsWith('pv.')) return v.art === 'pressverband';
    if (pfad.startsWith('pw.')) return v.art === 'profil';
    if (pfad === 'nabe.R') return v.art !== 'pressverband';
    if ((pfad === 'KA' || pfad === 'stossfaktor') && ausEntwurf) return false;
    if (pfad.startsWith('feder.') || ['a0Rel', 'NL', 'fSWelle', 'nabe.fS'].includes(pfad)) return v.art === 'passfeder';
    return true;
  };
}

/** Zahl der Lastrichtungswechsel über die Lebensdauer */
export function lastwechsel(p: Welle, v: Verbindung): number | undefined {
  if (v.NWQuelle === 'eigen') return v.NW;
  const n = lastspiele(p);
  return n === undefined ? undefined : 2 * n;
}

/** Rechnet eine Verbindung */
export function rechneVerbindung(p: Welle, v: Verbindung, el?: WnvElement): VerbindungsErgebnis {
  const mo = momentVon(p, v, el);
  if ('fehler' in mo) return mo;
  const moment = { Mtnenn: mo.Mtnenn, wechselnd: mo.wechselnd };
  if (v.art === 'pressverband') return { ...rechnePressverband(p, v, el, mo), moment };
  if (v.art === 'profil') return { ...rechneProfil(p, v, el, mo), moment };
  return { ...rechnePassfeder(p, v, el, mo), moment };
}

function rechnePassfeder(p: Welle, v: Verbindung, el: WnvElement | undefined, mo: Moment): VerbindungsErgebnis {
  const d = el?.d ?? v.d;
  const l = el?.l ?? v.l;
  const anzahl = el?.anzahl ?? v.anzahl;
  const m = passfederFuer(d);
  const { momentQuelle, Mtnenn, KA } = mo;
  if (!m) return { fehler: `Für d = ${d} mm gibt es keine Passfeder nach DIN 6885-1 (6 bis 500 mm).`, momentQuelle };
  if (!(l > m.b)) return { fehler: 'Die Passfeder ist kürzer als ihre Breite.', momentQuelle };
  const w = werkstoff(p);
  const gW = GRUPPE_WELLE[w.group] ?? 'verguetungsstahl';
  const fHW = stuetzfaktoren('welle', gW)?.fH ?? 1;
  const pf = (x: PfWerkstoffEingabe, teil: 'nabe' | 'feder') => ({
    name: x.name,
    R: x.R,
    sproede: x.gruppe === 'gjl',
    fS: x.fS,
    fH: stuetzfaktoren(teil, x.gruppe)?.fH ?? 1,
  });
  const Mtmax = mo.stoss * KA * Mtnenn;
  const NW = lastwechsel(p, v);
  if (mo.wechselnd && NW === undefined) return { fehler: 'Für die Lastrichtungswechsel N_W fehlen Drehzahl und Lebensdauer in den Grunddaten.', momentQuelle };
  const eingabe: PassfederEingabe = {
    d,
    b: m.b,
    h: m.h,
    t1: m.t1,
    r: (m.r1[0] + m.r1[1]) / 2,
    s1: v.s1,
    s2: v.s2,
    l,
    form: v.form,
    anzahl,
    nabenlaenge: v.nabenlaenge,
    D: v.D,
    a0Rel: v.a0Rel,
    Mtnenn,
    KA,
    Mtmax,
    MtmaxRueck: mo.wechselnd ? Mtmax : 0,
    MtRmin: v.MtRmin,
    NW: NW ?? v.NW,
    NL: v.NL,
    welle: { name: w.name, R: w.sigmaS, sproede: false, fS: v.fSWelle, fH: fHW },
    nabe: pf(v.nabe, 'nabe'),
    feder: pf(v.feder, 'feder'),
  };
  if (!(v.D > d)) return { fehler: 'Der Nabenaußendurchmesser muss größer als d sein.', momentQuelle };
  const r = passfeder(eingabe);
  const teile: [string, typeof r.welle][] = [['Welle', r.welle], ['Nabe', r.nabe], ['Passfeder', r.feder]];
  const o = { einheit: 'N/mm²', digits: 0 };
  const kriterien = teile.flatMap(([name, t]) => [
    ...(r.ohneEq ? [] : [hoechstens(`${name}: Flächenpressung p_eq ≤ f_W·p_zul`, t.p_eq, t.fW * t.pzul, { ...o, quelle: 'DIN 6892, Gl. (19)' })]),
    ...(r.ohneMax ? [] : [hoechstens(`${name}: Flächenpressung p_max ≤ f_L·p_zul`, t.p_max, t.fL * t.pzul, { ...o, quelle: 'DIN 6892, Gl. (20)' })]),
  ]);
  return mitKriterien({ eingabe, r, momentQuelle }, kriterien);
}

/** Übermaße der Passung in µm */
export function pvUebermass(pv: PvDaten, d: number): { Ug: number; Uk: number; text?: string } | undefined {
  if (pv.passung === 'eigen') return { Ug: pv.Ug, Uk: pv.Uk };
  const f = feldZerlegen(pv.wellenfeld);
  const b = bohrungH(pv.bohrungGrad, d);
  const w = f ? wellenfeld(f.abmass, f.grad, d) : undefined;
  if (!b || !w) return undefined;
  return { ...passung(b, w), text: `H${pv.bohrungGrad}/${pv.wellenfeld}` };
}

/**
 * Wellenseite einer Verbindung, die mit einem Element der Gestaltung verknüpft ist: Rautiefe des Abschnitts und größte
 * Bohrung im Bereich der Fuge. Ohne Verknüpfung gelten die eigenen Eingaben.
 */
export function wellenseite(p: Welle, v: Verbindung, el: WnvElement | undefined): { RzI: number; DiI: number; aus: boolean } {
  const g = p.gestaltung;
  const a = el && g?.abschnitte.find((x) => x.elemente.some((e) => e.id === el.id));
  if (!el || !g || !a) return { RzI: v.pv.RzI, DiI: v.pv.DiI, aus: false };
  let DiI = 0;
  for (let i = 0; i <= 10; i++) DiI = Math.max(DiI, innendurchmesser(p, el.x0 + ((el.x1 - el.x0) * i) / 10));
  return { RzI: rauheitAbschnitt(a), DiI, aus: true };
}

function rechnePressverband(p: Welle, v: Verbindung, el: WnvElement | undefined, mo: Moment): VerbindungsErgebnis {
  const d = el?.d ?? v.d;
  const l = el?.l ?? v.l;
  const ws = wellenseite(p, v, el);
  const pv = { ...v.pv, RzI: ws.RzI, DiI: ws.DiI };
  const { momentQuelle } = mo;
  const U = pvUebermass(pv, d);
  if (!U) return { fehler: `Die Passung H${pv.bohrungGrad}/${pv.wellenfeld} gibt es für d = ${d} mm nicht (ISO 286-1, bis 500 mm).`, momentQuelle };
  if (!(v.D > d)) return { fehler: 'Der Nabenaußendurchmesser muss größer als d sein.', momentQuelle };
  if (!(l > 0)) return { fehler: 'Die Fugenlänge fehlt.', momentQuelle };
  if (!(pv.DiI < d)) return { fehler: 'Die Wellenbohrung muss kleiner als d sein.', momentQuelle };
  const w = werkstoff(p);
  const nabeArt = PV_WERKSTOFFE[v.nabe.pv] ?? PV_WERKSTOFFE.stahl;
  const T = mo.KA * mo.Mtnenn;
  const eingabe: PressverbandEingabe = {
    DF: d,
    lF: l,
    DaA: v.D,
    DiI: pv.DiI,
    Ug: U.Ug,
    Uk: U.Uk,
    RzA: pv.RzA,
    RzI: pv.RzI,
    nabe: { ...nabeArt, name: v.nabe.name, Re: v.nabe.R },
    welle: { ...PV_WERKSTOFFE.stahl, name: w.name, Re: w.sigmaS },
    SPA: pv.SPA,
    SPI: pv.SPI,
    plastisch: pv.plastisch,
    nu: pv.nu,
    Sr: pv.Sr,
    Teq: T,
    Tmax: mo.stoss * T,
    Fax: pv.Fax,
    fuegeart: pv.fuegeart,
    tR: 20,
    tI: pv.tI,
    tAzul: pv.tAzul,
    nuLoes: pv.nuLoes,
    n: p.drehzahl ?? 0,
  };
  const r = pressverband(eingabe);
  const pzul = Math.min(r.pzulA, r.pzulI);
  const festigkeit =
    r.max.zustand === 'elastisch-plastisch'
      ? { ...hoechstens('Festigkeit: plastischer Anteil der Nabe', r.max.qPA!, 0.3, { digits: 2, quelle: 'DIN 7190-1, Gl. (35) bis (41)' }), ok: r.okFestigkeit }
      : { ...hoechstens('Festigkeit: Fugendruck p_max ≤ p_zul', r.max.p, pzul, { einheit: 'N/mm²', digits: 1, quelle: 'DIN 7190-1, Gl. (15) bis (17)' }), ok: r.okFestigkeit };
  const kriterien = [
    festigkeit,
    mindestens('Rutschen mit K_A·T: Sicherheit S_r', r.SrEq, eingabe.Sr, { sicherheit: true, quelle: 'DIN 7190-1, Gl. (1), (2)' }),
    mindestens('Rutschen mit T_max: Sicherheit', r.SrMax, 1, { sicherheit: true, quelle: 'DIN 7190-1, Gl. (1)' }),
    ...(r.min.zustand === 'spiel' ? [pruefung('Mindestübermaß', false, 'nach der Glättung kein wirksames Übermaß')] : []),
    ...(eingabe.fuegeart === 'quer' ? [hoechstens('Fügen: Fügetemperatur der Nabe', r.tAerf, eingabe.tAzul, { einheit: '°C', digits: 0, quelle: 'DIN 7190-1, Gl. (50) bis (53), Tabelle 8' })] : []),
  ];
  return mitKriterien({ pv: { eingabe, r, passung: U.text }, momentQuelle }, kriterien);
}

function rechneProfil(p: Welle, v: Verbindung, el: WnvElement | undefined, mo: Moment): VerbindungsErgebnis {
  const d = el?.d ?? v.d;
  const l = el?.l ?? v.l;
  const pw = v.pw;
  const { momentQuelle } = mo;
  const w = werkstoff(p);
  const R = Math.min(w.sigmaS, v.nabe.R);
  const pzul = R / pw.S;
  const T = mo.KA * mo.Mtnenn;
  let eingabe: ProfilEingabe;
  let bezeichnung: string;
  if (pw.profil === 'keilwelle') {
    const k = keilwelleFuer(pw.reihe, d);
    const reiheText = pw.reihe === 'leicht' ? 'leichten' : 'mittleren';
    const groesste = Math.max(...KEILWELLEN.filter((x) => x.reihe === pw.reihe).map((x) => x.D));
    if (d > groesste + 1e-9) return { fehler: `DIN ISO 14 reicht in der ${reiheText} Reihe nur bis D = ${groesste} mm. Für d = ${d} mm eine Zahnwelle nach DIN 5480 wählen.`, momentQuelle };
    if (!k) return { fehler: `Für d = ${d} mm gibt es keine Keilwelle der ${reiheText} Reihe (DIN ISO 14).`, momentQuelle };
    eingabe = { art: 'keilwelle', n: k.n, d: k.d, D: k.D, m: 0, dB: 0, L: l, Teq: T, Tmax: mo.stoss * T, pzul };
    bezeichnung = `Keilwelle ISO 14 – ${k.n} × ${k.d} × ${k.D}`;
  } else {
    const z = zahnwelle(d, pw.m, pw.z || undefined);
    if (!(z.z >= 6)) return { fehler: 'Der Modul ist für diesen Durchmesser zu groß.', momentQuelle };
    eingabe = { art: 'zahnwelle', n: z.z, d: 0, D: 0, m: pw.m, dB: d, L: l, Teq: T, Tmax: mo.stoss * T, pzul };
    bezeichnung = `Zahnwelle DIN 5480 – W ${d} × ${String(pw.m).replace('.', ',')} × ${z.z}`;
  }
  if (!(l > 0)) return { fehler: 'Die Länge fehlt.', momentQuelle };
  const r = profilwelle(eingabe);
  const o = { einheit: 'N/mm²', digits: 0, quelle: 'Roloff/Matek Gl. 12.3' };
  const kriterien = [hoechstens('Flankenpressung p_eq ≤ p_zul', r.pEq, eingabe.pzul, o), hoechstens('Flankenpressung p_max ≤ p_zul', r.pMax, eingabe.pzul, o)];
  return mitKriterien({ pw: { eingabe, r, bezeichnung }, momentQuelle }, kriterien);
}

export function verbindungenAnlegen(): Partial<Welle> {
  return { verbindungen: [] };
}

/** Übersicht aller Verbindungen für die Modulkarte; Smin ist die kleinste Sicherheit bezogen auf ihren Sollwert */
export function verbindungenStatus(p: Welle): { n: number; offen: number; ok: boolean; Smin: number } {
  const liste = verbindungen(p);
  let offen = 0;
  let ok = true;
  let Smin = Infinity;
  for (const { v, el } of liste) {
    const e = rechneVerbindung(p, v, el);
    if (e.ok === undefined) {
      offen++;
      continue;
    }
    ok &&= e.ok;
    Smin = Math.min(Smin, 1 / e.auslastung!);
  }
  return { n: liste.length, offen, ok, Smin };
}

/** Kleinste Normlänge nach DIN 6885-1, mit der alle Nachweise erfüllt sind (Verbindung ohne Verknüpfung) */
export function erforderlicheLaenge(p: Welle, v: Verbindung, el?: WnvElement): number | undefined {
  const d = el?.d ?? v.d;
  if (v.art !== 'passfeder') {
    // Pressverband und Profilwelle: kleinste Länge in 5-mm-Schritten bis 2·d
    // nur Zahnwellen (DIN 5480): gemeinsame Breite mindestens 0,6·dB (Roloff/Matek), sonst steigt die Flankenpressung stark an
    const l0 = v.art === 'profil' && v.pw.profil === 'zahnwelle' ? Math.max(5, Math.ceil((0.6 * d) / 5) * 5) : 5;
    for (let l = l0; l <= 2 * d + 1e-9; l += 5) {
      const e = variante(p, v, el, { l });
      if (e.ok === undefined) return undefined;
      if (e.ok) return l;
      // beim Pressverband hängen nur Rutschen und Fügen von der Länge ab
      if (e.pv && !e.pv.r.okFestigkeit) return undefined;
    }
    return undefined;
  }
  const m = passfederFuer(d);
  if (!m) return undefined;
  // Diagramme für Kλ reichen bis ltr/d = 2
  const lMax = 2 * d + m.b;
  for (const l of PASSFEDER_LAENGEN) {
    if (l <= m.b) continue;
    if (l > lMax) break;
    const nabe = v.nabenlaenge > 0 ? Math.max(v.nabenlaenge, l) : 0;
    const e = variante(p, v, el, { l, nabenlaenge: nabe });
    if (!e.r) return undefined;
    if (e.r.ok) return l;
  }
  return undefined;
}

/** Element der Gestaltung zur Verbindung; ein vorhandenes Element behält seine Kennung */
function elementFuer(v: Verbindung, laenge: number, xRel: number, alt?: Element): Element {
  const id = alt?.id ?? uid();
  if (v.art === 'passfeder') return { id, kind: 'passfeder', anzahl: v.anzahl, xRel, laenge };
  if (v.art === 'pressverband') return { id, kind: 'pressverband', xRel, laenge };
  const k = v.pw.profil === 'keilwelle' ? keilwelleFuer(v.pw.reihe, v.d) : undefined;
  const df = v.pw.profil === 'keilwelle' ? (k?.d ?? v.d * 0.88) : zahnwelle(v.d, v.pw.m, v.pw.z || undefined).df1;
  const auslauf = alt?.kind === 'keilwelle' ? alt.auslauf : 0;
  return { id, kind: 'keilwelle', profil: v.pw.profil, xRel, laenge, df: Math.round(df * 100) / 100, auslauf };
}

/**
 * Überträgt die Verbindung in den Nabensitz der Gestaltung an der Lage der Last (oder ändert das verknüpfte Element)
 * und verknüpft sie damit.
 */
export function inGestaltung(p: Welle, v: Verbindung): { patch?: Partial<Welle>; fehler?: string; text?: string } {
  const g = p.gestaltung;
  if (!g) return { fehler: 'Es gibt noch keine Gestaltung.' };
  const kind = ART_KIND[v.art];
  const el = v.elementId ? wnvElemente(p).find((e) => e.id === v.elementId && e.kind === kind) : undefined;
  let a: Abschnitt | undefined;
  if (el) a = g.abschnitte.find((x) => x.elemente.some((e) => e.id === el.id));
  else if (v.abschnittId) {
    a = g.abschnitte.find((x) => x.id === v.abschnittId);
    if (!a) return { fehler: 'Den gewählten Abschnitt gibt es in der Gestaltung nicht mehr.' };
  } else {
    const last = momentLasten(p).find((l) => l.id === v.lastId);
    if (!last) return { fehler: 'Für die Übernahme einen Abschnitt der Gestaltung wählen.' };
    a = abschnittBei(g, last.x);
    if (!a) return { fehler: `An der Stelle x = ${last.x} mm hat die Gestaltung keinen Abschnitt.` };
  }
  if (!a) return { fehler: 'Das verknüpfte Element gibt es in der Gestaltung nicht mehr.' };
  const abschnitt = a;
  const belegt = new Set((p.verbindungen ?? []).filter((x) => x.id !== v.id).map((x) => x.elementId));
  const alt = el ? abschnitt.elemente.find((e) => e.id === el.id) : abschnitt.elemente.find((e) => e.kind === kind && !belegt.has(e.id));
  if (!el && !alt && abschnitt.elemente.some((e) => e.kind === kind))
    return { fehler: `${KIND_NAME[kind]} in „${abschnitt.name}“ gehört schon zu einer anderen Verbindung.` };
  const laenge = Math.min(v.l, abschnitt.l);
  let neuesEl: Element;
  let elemente: Element[];
  // Profil: Lage vom wellenendseitigen Rand aus, so bleibt es bei geänderter Länge am Wellenende
  const k = kontur(g.abschnitte);
  const s = k.find((x) => x.abschnitt.id === abschnitt.id);
  const links = v.art === 'profil' && !!s && profilAuslaufLinks(s.x0, abschnitt.l, k[k.length - 1].x1);
  if (alt) {
    const xAlt = links ? profilBeginn(alt as { xRel: number; laenge: number }, abschnitt.l, true) : (alt as { xRel: number }).xRel;
    const xNeu = Math.max(0, Math.min(xAlt, abschnitt.l - laenge));
    const xRel = links ? profilBeginn({ xRel: xNeu, laenge }, abschnitt.l, true) : xNeu;
    neuesEl = elementFuer(v, laenge, xRel, alt);
    elemente = abschnitt.elemente.map((e) => (e.id === alt.id ? neuesEl : e));
  } else {
    // Pressverband und Profil beginnen am Abschnittsrand, die Passfeder sitzt mittig
    neuesEl = elementFuer(v, laenge, v.art === 'passfeder' ? Math.max(0, (abschnitt.l - laenge) / 2) : links ? abschnitt.l - laenge : 0);
    // ein Pressverband oder Profil ersetzt die beim Nabensitz vorgeschlagene Passfedernut
    elemente = [...(v.art === 'passfeder' ? abschnitt.elemente : ohneNutVorschlag(abschnitt.elemente)), neuesEl];
  }
  const gestaltung = { ...g, abschnitte: g.abschnitte.map((x) => (x.id === abschnitt.id ? { ...x, elemente } : x)) };
  const neu: Verbindung = { ...v, elementId: neuesEl.id, d: abschnitt.d, l: laenge, nabenlaenge: v.nabenlaenge > 0 ? v.nabenlaenge : abschnitt.l };
  const verbindungen = (p.verbindungen ?? []).map((x) => (x.id === v.id ? neu : x));
  const text = `${abschnitt.name}: ${ART_NAME[v.art]} ${laenge} mm${laenge < v.l ? ` (gekürzt auf die Abschnittslänge ${abschnitt.l} mm)` : ''}`;
  return { patch: { gestaltung, verbindungen }, text };
}

/* ---------------------------------------------------------------------------------------------
 * Mindestwerte: Für jede Größe der nötige Wert, wenn alle anderen Eingaben bleiben, wie sie sind.
 * Eine gemeinsame Suche (kleinster ausreichender Kandidat) für alle Arten.
 * ------------------------------------------------------------------------------------------- */

/** Erster Kandidat, mit dem die Prüfung erfüllt ist; Abbruch, sobald `pruefe` undefined liefert */
export function kleinsterWert<T>(kandidaten: readonly T[], pruefe: (x: T) => boolean | undefined): T | undefined {
  for (const x of kandidaten) {
    const ok = pruefe(x);
    if (ok === undefined) return undefined;
    if (ok) return x;
  }
  return undefined;
}

/** Verbindung mit geänderten Maßen; bei Verknüpfung wird das Element mitgeändert, damit Moment und Wellenseite bleiben */
function variante(p: Welle, v: Verbindung, el: WnvElement | undefined, patch: Partial<Verbindung>): VerbindungsErgebnis {
  const neu = { ...v, ...patch };
  const e2 = el ? { ...el, d: patch.d ?? el.d, l: patch.l ?? el.l, anzahl: patch.anzahl ?? el.anzahl } : undefined;
  return rechneVerbindung(p, neu, e2);
}

export type MindestKey = 'l' | 'd' | 'D' | 'U' | 'anzahl' | 'reihe';

export interface Mindestwert {
  key: MindestKey;
  /** vorhandener Wert (Zahl in mm/µm oder Text) */
  vorhanden: string;
  /** nötiger Wert; undefined, wenn mit dieser Größe allein nicht erreichbar */
  noetig?: string;
  /** reicht der vorhandene Wert */
  ok: boolean;
  /** Übernahme des nötigen Werts; `geo`: Länge/Anzahl gehen bei Verknüpfung in die Gestaltung */
  patch?: Partial<Verbindung>;
  geo?: boolean;
  /** nur in der Gestaltung änderbar */
  gestaltung?: boolean;
  hinweis?: string;
}

const fmtMm = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');

/** Kandidaten für den Durchmesser: bis 30 mm in 1-mm-, darüber in 5-mm-Schritten, von d/2 bis 2·d */
function durchmesserKandidaten(v: Verbindung, d: number): number[] {
  if (v.art === 'profil' && v.pw.profil === 'keilwelle') return KEILWELLEN.filter((k) => k.reihe === v.pw.reihe).map((k) => k.D);
  const out: number[] = [];
  let x = Math.max(6, Math.floor(d / 2));
  while (x <= 2 * d + 1e-9) {
    out.push(x);
    x = x < 30 ? x + 1 : Math.floor(x / 5) * 5 + 5;
  }
  return out;
}

const mwCache = new WeakMap<Welle, WeakMap<Verbindung, Mindestwert[]>>();

/** Nötige Werte je Größe (übrige Eingaben fest); leer, solange die Verbindung nicht rechenbar ist */
export function mindestwerte(p: Welle, v: Verbindung, el?: WnvElement): Mindestwert[] {
  let m = mwCache.get(p);
  if (!m) mwCache.set(p, (m = new WeakMap()));
  const alt = m.get(v);
  if (alt) return alt;
  const neu = berechneMindestwerte(p, v, el);
  m.set(v, neu);
  return neu;
}

function berechneMindestwerte(p: Welle, v: Verbindung, el?: WnvElement): Mindestwert[] {
  const e = rechneVerbindung(p, v, el);
  if (e.ok === undefined) return [];
  const d = el?.d ?? v.d;
  const l = el?.l ?? v.l;
  const anzahl = el?.anzahl ?? v.anzahl;
  const out: Mindestwert[] = [];

  // Länge
  const lErf = erforderlicheLaenge(p, v, el);
  out.push({
    key: 'l',
    vorhanden: fmtMm(l),
    noetig: lErf !== undefined ? fmtMm(lErf) : undefined,
    ok: lErf !== undefined ? lErf <= l : !!e.ok,
    patch: lErf !== undefined && lErf !== l ? { l: lErf } : undefined,
    geo: true,
    hinweis:
      lErf === undefined
        ? v.art === 'pressverband' && e.pv && !e.pv.r.okFestigkeit
          ? 'hilft nicht: die Festigkeit hängt nicht von der Länge ab'
          : 'auch mit 2·d nicht erreichbar'
        : v.art === 'passfeder'
          ? 'Normlänge DIN 6885-1'
          : v.art === 'profil' && v.pw.profil === 'zahnwelle'
            ? '5-mm-Schritte, mindestens 0,6·d'
            : '5-mm-Schritte',
  });

  // Durchmesser
  const kand = durchmesserKandidaten(v, d);
  const dErf = kleinsterWert(kand, (x) => {
    if (v.art !== 'profil' && x >= v.D) return false;
    return !!variante(p, v, el, { d: x }).ok;
  });
  const dName = v.art === 'profil' && v.pw.profil === 'keilwelle' ? 'Keilwellen nach DIN ISO 14' : v.art === 'profil' ? 'Modul und Länge fest' : `bei D = ${fmtMm(v.D)} mm`;
  out.push({
    key: 'd',
    vorhanden: fmtMm(d),
    noetig: dErf !== undefined ? fmtMm(dErf) : undefined,
    ok: dErf !== undefined ? dErf <= d : !!e.ok,
    patch: !el && dErf !== undefined && dErf !== d ? { d: dErf } : undefined,
    gestaltung: !!el,
    hinweis: dErf === undefined ? `bis 2·d nicht erreichbar (${dName})` : dName,
  });

  // Pressverband: Übermaß und Nabenaußendurchmesser
  if (e.pv) {
    const x = e.pv.eingabe;
    const f = uebermassFenster(x);
    const Ukerf = Math.max(0, f.Ukerf);
    const passt = f.Ukerf <= f.Ugzul ? passungenImFenster(d, f.Ukerf, f.Ugzul)[0] : undefined;
    const okU = x.Uk >= f.Ukerf && x.Ug <= f.Ugzul;
    out.push({
      key: 'U',
      vorhanden: `${fmtMm(x.Uk)} … ${fmtMm(x.Ug)}${e.pv.passung ? ` (${e.pv.passung})` : ''}`,
      noetig: f.Ukerf <= f.Ugzul ? `${fmtMm(Math.round(Ukerf))} … ${fmtMm(Math.round(f.Ugzul))}` : undefined,
      ok: okU,
      patch: !okU && passt ? { pv: { ...v.pv, passung: 'iso', bohrungGrad: passt.bohrungGrad, wellenfeld: passt.wellenfeld } } : undefined,
      hinweis:
        f.Ukerf > f.Ugzul
          ? `kein Übermaß erfüllt beides: nötig ≥ ${fmtMm(Math.round(Ukerf))}, zulässig ≤ ${fmtMm(Math.round(f.Ugzul))} µm`
          : `${passt && !okU ? `z. B. ${passt.text}; ` : ''}höchstens begrenzt durch ${f.UgFuegen < f.UgFest ? 'die Fügetemperatur' : 'die Festigkeit'}`,
    });
    const Dk: number[] = [];
    for (let x2 = Math.ceil((d * 1.1) / 5) * 5; x2 <= 4 * d + 1e-9; x2 += 5) Dk.push(x2);
    const DErf = kleinsterWert(Dk, (x2) => !!variante(p, v, el, { D: x2 }).ok);
    out.push({
      key: 'D',
      vorhanden: fmtMm(v.D),
      noetig: DErf !== undefined ? fmtMm(DErf) : undefined,
      ok: DErf !== undefined ? DErf <= v.D : !!e.ok,
      patch: DErf !== undefined && DErf !== v.D ? { D: DErf } : undefined,
      hinweis: DErf === undefined ? 'hilft allein nicht' : 'dickere Nabe: mehr Fugendruck je µm Übermaß und höherer zulässiger Druck',
    });
  }

  // Passfeder: zweite Passfeder
  if (v.art === 'passfeder') {
    const n = kleinsterWert([1, 2] as const, (a) => (a === anzahl ? !!e.ok : !!variante(p, v, el, { anzahl: a }).ok));
    out.push({
      key: 'anzahl',
      vorhanden: String(anzahl),
      noetig: n !== undefined ? String(n) : undefined,
      ok: n !== undefined ? n <= anzahl : !!e.ok,
      patch: n !== undefined && n !== anzahl ? { anzahl: n } : undefined,
      geo: true,
      hinweis: n === undefined ? 'auch zwei Passfedern reichen bei dieser Länge nicht' : n === 2 ? 'zweite Passfeder um 180° versetzt, trägt mit 75 %' : undefined,
    });
  }

  // Keilwelle: Reihe
  if (v.art === 'profil' && v.pw.profil === 'keilwelle') {
    const reihen = ['leicht', 'mittel'] as const;
    const r = kleinsterWert(reihen, (x) => (x === v.pw.reihe ? !!e.ok : !!variante(p, { ...v, pw: { ...v.pw, reihe: x } }, el, {}).ok));
    const name = { leicht: 'leicht', mittel: 'mittel' };
    out.push({
      key: 'reihe',
      vorhanden: name[v.pw.reihe],
      noetig: r ? name[r] : undefined,
      ok: r !== undefined ? reihen.indexOf(r) <= reihen.indexOf(v.pw.reihe) : !!e.ok,
      patch: r && r !== v.pw.reihe ? { pw: { ...v.pw, reihe: r } } : undefined,
      hinweis: r === undefined ? 'auch die mittlere Reihe reicht nicht' : 'mittlere Reihe: höhere Flanken',
    });
  }
  return out;
}
