/**
 * Datenmodell der App: Eine Welle (oder Achse) hat Grunddaten, optionale Module und beliebig viele Querschnitte im Nachweis.
 */
import {
  balken,
  berechneQuerschnitt,
  K1,
  innendurchmesserBei,
  kontur,
  mindestdurchmesser,
  vergleichsmoment,
  wechselfestigkeiten,
  zahnkraefte,
  type Balkenergebnis,
  type Bohrungen,
  type Einzellast,
  type Schnittgroessen,
  type Abschnitt,
  type Kerbstelle,
  type Beanspruchung,
  kerbstellen,
  glatteStellen,
  aussendurchmesserBei,
  groessterDurchmesser,
  findMaterial,
  WOEHLER_STANDARD,
  type Betrieb,
  type Woehlerparameter,
  type CrossSectionInput,
  type CrossSectionResult,
  type LoadCase,
  type Material,
  type Notch,
} from '../core';
import { neueLagerauslegung, type Lagerauslegung } from './lagerModel';
import { neueVerbindung, type Verbindung } from './passfederModel';
import { neueVerformung, type VerformungEinstellungen } from './verformungModel';
import { neueSpezifikation, type SpezifikationEinstellungen } from './spezifikationModel';
import { bereinigeStandard, eintraege, ohne, type Standardwerte } from './standard';
import { mindestens, pruefung, type Kriterium } from './kriterien';

export type BauteilArt = 'welle' | 'achse';

/** Art des zeitlichen Lastverlaufs; legt Mittelwert und Amplitude fest */
export type Verlauf = 'keine' | 'statisch' | 'wechselnd' | 'schwellend' | 'umlaufend' | 'allgemein';

export interface LastEingabe {
  verlauf: Verlauf;
  /** Nennwert (statisch, wechselnd, schwellend: Maximalwert; umlaufend: Betrag des Moments) */
  wert: number;
  /** nur für "allgemein" */
  mittel: number;
  amplitude: number;
}

export interface Oberflaeche {
  Rz: number;
}

export interface Querschnitt {
  id: string;
  name: string;
  /** Lage x entlang der Welle in mm, gemessen vom linken Wellenende */
  x?: number;
  /** Herkunft der Lasten: aus dem Entwurf der Welle oder eigene Eingabe */
  lastQuelle: 'entwurf' | 'eigen';
  /** Herkunft von Durchmesser und Kerbe: aus der Gestaltung der Welle oder eigene Eingabe */
  geoQuelle: 'gestaltung' | 'eigen';
  /** verknüpfte Kerbstelle der Gestaltung (bei geoQuelle 'gestaltung') */
  kerbstelle?: string;
  /** true, wenn der Name selbst vergeben wurde; sonst folgt ein verknüpfter Querschnitt dem Namen der Kerbstelle */
  eigenerName?: boolean;
  /** Innendurchmesser aus der Gestaltung (nur im wirksamen Querschnitt gesetzt, sonst gilt der der Welle) */
  di?: number;
  /** Fälle außerhalb von DIN 743 aus der Gestaltung (nur im wirksamen Querschnitt gesetzt) */
  grenzen?: string[];
  d: number;
  notch: Notch;
  oberflaeche: Oberflaeche;
  /** Nennlasten (ohne K_A) */
  lasten: { F: LastEingabe; Mb: LastEingabe; Mt: LastEingabe };
  /** Anwendungsfaktor K_A: gerechnet wird mit K_A · Nennlast */
  KA: number;
  /** Faktor für Maximalbelastung (Anfahr-/Stoßfaktor), Maximalwert = Faktor · (|Mittelwert| + Amplitude) */
  stossfaktor: number;
  lastfall: LoadCase;
  /** Index des höchsten Schritts, über den der Nutzer bereits hinausgegangen ist (−1: keiner) */
  fortschritt?: number;
  /** noch nicht geänderte Standardwerte (Pfad → vorbelegter Wert), siehe standard.ts */
  standard?: Standardwerte;
}

// ---------- Entwurf ----------

/** Zeitlicher Verlauf einer Last; der eingegebene Wert ist immer der Höchstwert */
export type Zeitverlauf = 'statisch' | 'schwellend' | 'wechselnd';

/** Anteile von Mittelwert und Amplitude am Höchstwert */
export const ZEITANTEILE: Record<Zeitverlauf, { m: number; a: number }> = {
  statisch: { m: 1, a: 0 },
  schwellend: { m: 0.5, a: 0.5 },
  wechselnd: { m: 0, a: 1 },
};

/** Last im Entwurf; Positionen in mm ab linkem Wellenende */
export type EntwurfLast = (
  | {
      id: string;
      art: 'zahnrad';
      name: string;
      x: number;
      /** Teilkreisdurchmesser in mm */
      d: number;
      beta: number;
      alphaN: number;
      flanke: 'rechts' | 'links';
      /** Lage des Eingriffspunkts in Grad (0° = +y, 90° = +z) */
      phi: number;
      /** eingeleitetes Drehmoment in Nm (abgegeben: negativ) */
      T: number;
    }
  | {
      id: string;
      art: 'kraft';
      name: string;
      x: number;
      Fy: number;
      Fz: number;
      Fa: number;
      /** Hebelarm der Axialkraft in mm und seine Lage in Grad */
      r: number;
      phi: number;
    }
  | { id: string; art: 'moment'; name: string; x: number; T: number }
) & {
  /** zeitlicher Verlauf (Standard: statisch) */
  zeit?: Zeitverlauf;
};

export interface Entwurf {
  xA: number;
  xB: number;
  festlager: 'A' | 'B';
  lasten: EntwurfLast[];
  /** Anwendungsfaktor KA; Lasten im Nachweis = KA · Nennlast */
  KA: number;
  /** Faktor für die Maximalbelastung im statischen Nachweis */
  stossfaktor: number;
  /** Welle dreht sich unter raumfesten Querkräften: Biegung ist Umlaufbiegung */
  umlaufend: boolean;
  /** Mindestsicherheit für den Richtdurchmesser (Roloff/Matek: 4) */
  SD: number;
  /** vorbelegte, noch nicht geprüfte Werte (Pfade relativ zu diesem Objekt) */
  standard?: Standardwerte;
}

export function neuerEntwurf(): Entwurf {
  return {
    xA: 60,
    xB: 260,
    festlager: 'A',
    lasten: [],
    KA: 1,
    stossfaktor: 1,
    umlaufend: true,
    SD: 4,
  };
}

/**
 * Einzellasten des Balkenmodells aus den Entwurfslasten. Ohne `zustand` gilt der eingegebene Höchstwert.
 * Zustand '+' bzw. '−' ist der Augenblick, in dem jede Last bei Mittelwert + bzw. − Amplitude steht
 * (alle Lasten phasengleich). Bei Zahnrädern folgen Umfangs- und Axialkraft dem Drehmoment, die Radialkraft
 * zeigt unabhängig von der Drehmomentrichtung immer zur Radmitte.
 */
export function einzellasten(e: Entwurf, zustand?: '+' | '-'): Einzellast[] {
  return e.lasten.map((l) => {
    const { m, a } = ZEITANTEILE[l.zeit ?? 'statisch'];
    const f = zustand === '-' ? m - a : m + a;
    if (l.art === 'zahnrad') return zahnkraefte({ ...l, T: f * l.T }).last;
    if (l.art === 'kraft') return { x: l.x, Fy: f * l.Fy, Fz: f * l.Fz, Fa: f * l.Fa, r: l.r, phi: l.phi, T: 0 };
    return { x: l.x, Fy: 0, Fz: 0, Fa: 0, r: 0, phi: 0, T: f * l.T };
  });
}

/** Schnittgrößen an einer Stelle (für Mittelwert- und Amplitudenanteil) */
export type Stellenwerte = Pick<Balkenergebnis, 'links' | 'rechts' | 'amStelle'>;

const FELDER = ['Qy', 'Qz', 'Mby', 'Mbz', 'Mb', 'T', 'N'] as const;

/** fa·A + fb·B feldweise; Mb wird aus den Ebenen neu gebildet */
function kombiniere(A: Balkenergebnis, B: Balkenergebnis, fa: number, fb: number): Stellenwerte {
  const komb = (u: Schnittgroessen, v: Schnittgroessen): Schnittgroessen => {
    const r = {} as Schnittgroessen;
    for (const k of FELDER) r[k] = fa * u[k] + fb * v[k];
    r.Mb = Math.hypot(r.Mby, r.Mbz);
    return r;
  };
  const links = (x: number) => komb(A.links(x), B.links(x));
  const rechts = (x: number) => komb(A.rechts(x), B.rechts(x));
  const amStelle = (x: number) => {
    const l = links(x);
    const r = rechts(x);
    const out = {} as Schnittgroessen;
    for (const k of FELDER) out[k] = Math.abs(l[k]) >= Math.abs(r[k]) ? l[k] : r[k];
    return out;
  };
  return { links, rechts, amStelle };
}

/** Lösung des Entwurfs: Höchstwerte (alle Lasten gleichzeitig maximal) sowie Mittelwert- und Amplitudenanteil */
export interface EntwurfLoesung {
  /** Zustand +: alle Lasten auf Mittelwert + Amplitude (= eingegebener Höchstwert) */
  spitze: Balkenergebnis;
  /** Zustand −: alle Lasten auf Mittelwert − Amplitude */
  minus: Balkenergebnis;
  mittel: Stellenwerte;
  ampl: Stellenwerte;
  hinweise: string[];
}

/**
 * Zwischenspeicher je Objekt: Projekte werden in der App nie verändert, sondern bei jeder Eingabe neu angelegt.
 * Ein unverändertes Entwurfs- bzw. Gestaltungsobjekt liefert deshalb immer dasselbe Ergebnis.
 */
const entwurfCache = new WeakMap<Entwurf, { ergebnis?: EntwurfLoesung; fehler?: string }>();
const kerbstellenCache = new WeakMap<Gestaltung, { entwurf?: Entwurf; art: Welle['art']; kerbstellen: Kerbstelle[] }>();
const glattCache = new WeakMap<Gestaltung, { entwurf?: Entwurf; art: BauteilArt; stellen: Kerbstelle[] }>();
const vorabCache = new WeakMap<Welle, VorabStelle[]>();

/** Löst den Entwurf; liefert bei ungültigen Eingaben eine Fehlermeldung */
export function loeseEntwurf(e: Entwurf): { ergebnis?: EntwurfLoesung; fehler?: string } {
  let r = entwurfCache.get(e);
  if (!r) {
    r = loeseEntwurfNeu(e);
    entwurfCache.set(e, r);
  }
  return r;
}

function loeseEntwurfNeu(e: Entwurf): { ergebnis?: EntwurfLoesung; fehler?: string } {
  if (e.xA === e.xB) return { fehler: 'Die beiden Lager müssen an verschiedenen Stellen liegen.' };
  for (const l of e.lasten) {
    if (l.art === 'zahnrad' && !(l.d > 0)) return { fehler: `${l.name}: Der Teilkreisdurchmesser muss größer als 0 sein.` };
  }
  try {
    const lagerung = { xA: e.xA, xB: e.xB, festlager: e.festlager };
    const spitze = balken(lagerung, einzellasten(e, '+'));
    const minus = balken(lagerung, einzellasten(e, '-'));
    const hinweise = [...spitze.hinweise];
    if (!spitze.hinweise.length && minus.hinweise.length) {
      hinweise.push(
        'Die Drehmomente heben sich nur bei den Höchstwerten auf, nicht über die ganze Periode. ' +
          'Lasten, die sich das Gleichgewicht halten, sollten denselben zeitlichen Verlauf haben.',
      );
    }
    return {
      ergebnis: { spitze, minus, mittel: kombiniere(spitze, minus, 0.5, 0.5), ampl: kombiniere(spitze, minus, 0.5, -0.5), hinweise },
    };
  } catch (err) {
    return { fehler: err instanceof Error ? err.message : String(err) };
  }
}

/** Bereich der Welle für Darstellungen: alle Lager und Lasten mit etwas Rand */
export function entwurfBereich(e: Entwurf): [number, number] {
  const xs = [e.xA, e.xB, ...e.lasten.map((l) => l.x)];
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const rand = Math.max(10, (hi - lo) * 0.05);
  return [lo - rand, hi + rand];
}

/**
 * Anstrengungsverhältnis α0 nach Roloff/Matek zu Gl. 11.7 an der Stelle x: 1,0 wenn Torsion und Biegung im
 * gleichen Belastungsfall auftreten (beide wechselnd), sonst 0,7 (Torsion ruhend oder schwellend, Biegung wechselnd).
 */
export function alpha0An(e: Entwurf, l: EntwurfLoesung, x: number): number {
  const Tm = Math.abs(l.mittel.amStelle(x).T);
  const Ta = Math.abs(l.ampl.amStelle(x).T);
  const biegungWechselnd = e.umlaufend;
  const torsionWechselnd = Ta > 1e-9 && Ta > Tm + 1e-9;
  return biegungWechselnd === torsionWechselnd ? 1 : 0.7;
}

/** zulässige Biegespannung für den Richtdurchmesser: σbW(deff) / SD */
export function sigmaZulEntwurf(p: Welle, e: Entwurf): { sigmaBW: number; sigmaZul: number } {
  const w = werkstoff(p);
  const sigmaBW = wechselfestigkeiten(w).b * K1(deffWirksam(p), w.group, 'B');
  return { sigmaBW, sigmaZul: sigmaBW / e.SD };
}

/** Richtdurchmesser d' in mm aus den Schnittgrößen einer Stelle (mit KA-fachen Momenten) */
export function richtdurchmesser(p: Welle, e: Entwurf, s: Schnittgroessen, a0: number, di = p.di): number {
  const Mv = entwurfVergleichsmoment(p, e, s, a0);
  const { sigmaZul } = sigmaZulEntwurf(p, e);
  let da = mindestdurchmesser(Mv, sigmaZul);
  // Hohlwelle: k = di/da hängt von da ab, daher kurz iterieren
  for (let i = 0; i < 30 && di > 0 && da > di; i++) da = mindestdurchmesser(Mv, sigmaZul, di / da) || da;
  return da;
}

/** Vergleichsmoment des Entwurfs an einer Stelle in Nm (mit K_A) */
function entwurfVergleichsmoment(p: Welle, e: Entwurf, s: Schnittgroessen, a0: number): number {
  const T = p.art === 'achse' ? 0 : s.T;
  return vergleichsmoment(e.KA * s.Mb, e.KA * T, a0);
}

/**
 * Größter zulässiger Innendurchmesser di′max bei gegebenem Außendurchmesser d (Gegenstück zu d′, gleiche Überschlagsrechnung):
 * σv = 32·Mv·d / (π·(d⁴ − di⁴)) ≤ σzul. 0, wenn schon die Vollwelle die Grenze erreicht.
 */
export function maxInnendurchmesser(Mv: number, sigmaZul: number, d: number): number {
  if (!(sigmaZul > 0) || !(d > 0)) return 0;
  const r = d ** 4 - (32 * Math.abs(Mv) * 1000 * d) / (Math.PI * sigmaZul);
  return r > 0 ? r ** 0.25 : 0;
}

// ---------- Gestaltung ----------

export interface Gestaltung {
  abschnitte: Abschnitt[];
  /** Bohrungen von den Wellenenden aus (Hohlwelle) */
  bohrungen?: Bohrungen;
}

/** Übergangsradius am Lagersitz: kleiner als die übliche Kantenabrundung r_s,min von Wälzlagern dieser Bohrung */
export const lagerRadius = (d: number) => (d <= 40 ? 1 : d <= 100 ? 1.5 : 2);

/** Grundname eines Abschnitts nach seiner Art */
export const ART_NAME: Record<Abschnitt['art'], string> = {
  zylinder: 'Bund',
  lagersitz: 'Lagersitz',
  nabensitz: 'Nabensitz',
  dichtung: 'Dichtfläche',
  wellenende: 'Wellenende',
  gewinde: 'Gewinde',
  kegel: 'Kegel',
};

/** nächster freier Name „<Art> A“, „<Art> B“ … */
export function abschnittName(art: Abschnitt['art'], abschnitte: Abschnitt[], ohneId?: string): string {
  const belegt = new Set(abschnitte.filter((a) => a.id !== ohneId).map((a) => a.name));
  for (let i = 0; i < 26; i++) {
    const n = `${ART_NAME[art]} ${String.fromCharCode(65 + i)}`;
    if (!belegt.has(n)) return n;
  }
  return ART_NAME[art];
}

/** true, wenn der Name noch der automatisch vergebene ist (dann darf er beim Wechsel der Art folgen) */
export function istAutoName(name: string): boolean {
  return /^Abschnitt \d+$/.test(name) || Object.values(ART_NAME).some((b) => name === b || new RegExp(`^${b} [A-Z]$`).test(name));
}

/** Neue Gestaltung: ein Wellenende links, so dick wie der größte Richtdurchmesser aus dem Entwurf (auf 5 mm gerundet) */
export function neueGestaltung(p: Welle): Gestaltung {
  const ds = dStrichFunktion(p);
  let dS = 0;
  if (ds && p.entwurf) {
    const [lo, hi] = entwurfBereich(p.entwurf);
    for (let i = 0; i <= 100; i++) dS = Math.max(dS, ds(lo + ((hi - lo) * i) / 100));
  }
  const d0 = dS > 0 ? Math.max(5, Math.ceil(dS / 5 - 1e-9) * 5) : 30;
  return {
    abschnitte: [{ id: uid(), art: 'wellenende', name: 'Wellenende links', d: d0, l: 50, elemente: [], uebergang: { kind: 'absatz', r: Math.max(0.5, Math.ceil(d0 / 10) / 2) } }],
  };
}


/** Biegemoment (größter Wert im Lastzyklus) aus dem Entwurf, falls vorhanden */
export function mbFunktion(p: Welle): ((x: number) => number) | undefined {
  const l = p.entwurf ? loeseEntwurf(p.entwurf).ergebnis : undefined;
  if (!l) return undefined;
  return (x) => Math.max(l.spitze.amStelle(x).Mb, l.minus.amStelle(x).Mb);
}

/**
 * Beanspruchung zur Wahl der ungünstigsten Stelle ausgedehnter Kerben: Vergleichsmoment √(M_b² + 0,75·T²) (Achse: M_b),
 * größter Wert im Lastzyklus, mit den Lastangriffspunkten des Entwurfs als zusätzliche Prüfstellen.
 */
export function beanspruchungFunktion(p: Welle): Beanspruchung | undefined {
  const l = p.entwurf ? loeseEntwurf(p.entwurf).ergebnis : undefined;
  if (!l) return undefined;
  const mv = (q: Schnittgroessen) => (p.art === 'achse' ? q.Mb : Math.sqrt(q.Mb ** 2 + 0.75 * q.T ** 2));
  const f: Beanspruchung = (x) => Math.max(mv(l.spitze.amStelle(x)), mv(l.minus.amStelle(x)));
  f.stellen = l.spitze.stellen;
  return f;
}

/** Kerbstellen der Gestaltung, bei vorhandenem Entwurf an der ungünstigsten Stelle ausgedehnter Kerben */
export function gestaltungKerbstellen(p: Welle): Kerbstelle[] {
  const g = p.gestaltung;
  if (!g) return [];
  const c = kerbstellenCache.get(g);
  if (c && c.entwurf === p.entwurf && c.art === p.art) return c.kerbstellen;
  const ks = kerbstellen(g.abschnitte, beanspruchungFunktion(p), g.bohrungen);
  kerbstellenCache.set(g, { entwurf: p.entwurf, art: p.art, kerbstellen: ks });
  return ks;
}

/**
 * Glatte Stellen (je Abschnitt die am höchsten beanspruchte Stelle ohne Kerbe) und innere Kerben der Bohrungen.
 * Nur mit Entwurf, denn ohne Lasten lässt sich die ungünstigste Stelle nicht finden.
 */
export function gestaltungGlatteStellen(p: Welle): Kerbstelle[] {
  const g = p.gestaltung;
  const e = p.entwurf;
  if (!g || !e) return [];
  const c = glattCache.get(g);
  if (c && c.entwurf === e && c.art === p.art) return c.stellen;
  const l = loeseEntwurf(e).ergebnis;
  let stellen: Kerbstelle[] = [];
  if (l) {
    // Nennvergleichsspannung (GEH) als Maß der Beanspruchung, größter Wert im Lastzyklus
    const sv = (x: number, d: number, di: number) => {
      const A = (Math.PI / 4) * (d ** 2 - di ** 2);
      const Wb = (Math.PI / 32) * ((d ** 4 - di ** 4) / d);
      return Math.max(
        ...[l.spitze.amStelle(x), l.minus.amStelle(x)].map((q) => {
          const sig = Math.abs(q.N) / A + (Math.abs(q.Mb) * 1000) / Wb;
          const tau = p.art === 'achse' ? 0 : (Math.abs(q.T) * 1000) / (2 * Wb);
          return Math.sqrt(sig ** 2 + 3 * tau ** 2);
        }),
      );
    };
    stellen = glatteStellen(g.abschnitte, sv, g.bohrungen, gestaltungKerbstellen(p));
  }
  glattCache.set(g, { entwurf: e, art: p.art, stellen });
  return stellen;
}

/** alle Stellen der Gestaltung, an die sich ein Querschnitt hängen kann, mit ihrer Kennung (K… Kerbe, G… ohne Kerbe) */
export function gestaltungStellen(p: Welle): { k: Kerbstelle; kennung: string }[] {
  return [
    ...gestaltungKerbstellen(p).map((k, i) => ({ k, kennung: `K${i + 1}` })),
    ...gestaltungGlatteStellen(p).map((k, i) => ({ k, kennung: `G${i + 1}` })),
  ];
}

export function deffAusGestaltung(g: Gestaltung): number {
  return groessterDurchmesser(g.abschnitte);
}

export interface Welle {
  id: string;
  name: string;
  art: BauteilArt;
  /** Werkstoffname aus der Liste oder "eigener" */
  werkstoffName: string;
  eigenerWerkstoff: Material;
  /** für die Wärmebehandlung maßgebender Durchmesser in mm (meist größter Wellendurchmesser) */
  deff: number;
  /** Innendurchmesser bei Hohlwelle (0 = Vollwelle) */
  di: number;
  /** Randschichtbehandlung */
  KV: number;
  hardLayer: boolean;
  sigmaBRand?: number;
  /** Angaben für den Bericht */
  bearbeiter?: string;
  /** Teile, die nicht in den Bericht sollen: Modulschlüssel oder `q:<id>` für Querschnitte */
  berichtAus?: string[];
  bemerkung?: string;
  /** optionaler Entwurf (Lager, Lasten, Schnittgrößen) */
  entwurf?: Entwurf;
  /** optionale Gestaltung (Wellenabschnitte) */
  gestaltung?: Gestaltung;
  /** optionale Wälzlagerauslegung (Lagerstellen A und B) */
  lagerung?: Lagerauslegung;
  /** optionales Modul Verbindungen: Eingaben der Passfederverbindungen (angelegt = vorhanden) */
  verbindungen?: Verbindung[];
  /** optionales Modul Verformung: Grenzwerte und Zusatzmassen (angelegt = vorhanden) */
  verformung?: VerformungEinstellungen;
  /** optionales Modul Spezifikation: Allgemeintoleranzen und Bemaßung (angelegt = vorhanden) */
  spezifikation?: SpezifikationEinstellungen;
  /** Betrieb: Drehzahl in 1/min, geforderte Lebensdauer in h und Lastkollektiv (fehlt = gleichbleibende Last) */
  drehzahl?: number;
  Lh: number;
  lastkollektiv?: KollektivAnteil[];
  /** Einstellungen des Nachweises (Mindestsicherheit, Ermüdung nach Teil 1 oder Teil 4) */
  nachweis: NachweisEinstellungen;
  /** deff aus der Gestaltung (größter Durchmesser, Vorgabe sobald es eine Gestaltung gibt) oder eigene Eingabe */
  deffQuelle: 'gestaltung' | 'eigen';
  querschnitte: Querschnitt[];
  geaendert: string;
  /** noch nicht geänderte Standardwerte der Grunddaten (Pfad → vorbelegter Wert), siehe standard.ts */
  standard?: Standardwerte;
}

/** Stufe des Lastkollektivs: Lastfaktor relativ zu den eingegebenen Lasten, Anteil an allen Lastspielen in % */
export interface KollektivAnteil {
  faktor: number;
  anteil: number;
}

export interface NachweisEinstellungen {
  Smin: number;
  /** Ermüdung: Dauerfestigkeit nach DIN 743-1 oder Zeit- bzw. Betriebsfestigkeit nach DIN 743-4 */
  ermuedung: 'teil1' | 'teil4';
  /** Lastspielzahl für Teil 4: aus Drehzahl und Lebensdauer der Grunddaten oder eigene Eingabe */
  NLQuelle: 'grunddaten' | 'eigen';
  NL: number;
  parameter: Woehlerparameter;
  standard?: Standardwerte;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

const keineLast = (): LastEingabe => ({ verlauf: 'keine', wert: 0, mittel: 0, amplitude: 0 });

export function neuerQuerschnitt(nr: number, d = 40): Querschnitt {
  const q: Querschnitt = {
    id: uid(),
    name: `Querschnitt ${nr}`,
    d,
    notch: { kind: 'absatz', D: Math.round(d * 1.2), r: 2 },
    oberflaeche: { Rz: 6.3 },
    lasten: {
      F: keineLast(),
      Mb: { verlauf: 'umlaufend', wert: 0, mittel: 0, amplitude: 0 },
      Mt: { verlauf: 'statisch', wert: 0, mittel: 0, amplitude: 0 },
    },
    KA: 1,
    stossfaktor: 1,
    lastfall: 2,
    lastQuelle: 'eigen',
    geoQuelle: 'eigen',
  };
  return { ...q, standard: querschnittStandard(q) };
}

export function neueWelle(name = 'Neue Welle'): Welle {
  const p: Welle = {
    id: uid(),
    name,
    art: 'welle',
    werkstoffName: '42CrMo4',
    eigenerWerkstoff: { name: 'eigener Werkstoff', group: 'verguetungsstahl', sigmaB: 700, sigmaS: 500 },
    deff: 50,
    di: 0,
    KV: 1,
    hardLayer: false,
    deffQuelle: 'gestaltung',
    Lh: 10000,
    nachweis: neueNachweisEinstellungen(),
    querschnitte: [],
    geaendert: new Date().toISOString(),
  };
  return { ...p, standard: eintraege(p, PROJEKT_STD) };
}

/** Beispielkollektiv beim Umschalten auf „Lastkollektiv“ */
export const KOLLEKTIV_VORGABE: KollektivAnteil[] = [
  { faktor: 1, anteil: 1 },
  { faktor: 0.5, anteil: 99 },
];

export function neueNachweisEinstellungen(): NachweisEinstellungen {
  const n: NachweisEinstellungen = { Smin: 1.2, ermuedung: 'teil1', NLQuelle: 'grunddaten', NL: 1e7, parameter: { ...WOEHLER_STANDARD } };
  return { ...n, standard: eintraege(n, NACHWEIS_STD) };
}

/** Lastspiele über die Lebensdauer aus den Grunddaten: N = 60 · n · Lh (ein Lastspiel je Umdrehung) */
export function lastspiele(p: Welle): number | undefined {
  return p.drehzahl && p.drehzahl > 0 && p.Lh > 0 ? 60 * p.drehzahl * p.Lh : undefined;
}

/** Lastspielzahl für den Nachweis nach Teil 4 */
export function teil4Lastspiele(p: Welle): number | undefined {
  return p.nachweis.NLQuelle === 'grunddaten' ? lastspiele(p) : p.nachweis.NL;
}

/** Angaben für DIN 743-4 aus Grunddaten und Nachweis-Einstellungen; ohne Teil 4 undefined */
export function betriebTeil4(p: Welle): Betrieb | undefined {
  const e = p.nachweis;
  if (e.ermuedung !== 'teil4') return undefined;
  const NL = teil4Lastspiele(p) ?? 0;
  if (!p.lastkollektiv) return { art: 'zeit', NL, stufen: [], parameter: e.parameter };
  const summe = p.lastkollektiv.reduce((s, x) => s + Math.max(0, x.anteil), 0);
  const stufen = p.lastkollektiv.map((s) => ({ faktor: s.faktor, n: summe > 0 ? (NL * Math.max(0, s.anteil)) / summe : 0 }));
  return { art: 'kollektiv', NL, stufen, parameter: e.parameter };
}

/** Kollektivstufen mit Lastfaktor und Anteil (0…1) für Lager und Diagramme; ohne Kollektiv eine Stufe mit Faktor 1 */
export function kollektivAnteile(p: Welle): { f: number; q: number }[] {
  const k = (p.lastkollektiv ?? []).filter((s) => s.faktor > 0 && s.anteil > 0);
  const summe = k.reduce((s, x) => s + x.anteil, 0);
  return k.length ? k.map((s) => ({ f: s.faktor, q: s.anteil / summe })) : [{ f: 1, q: 1 }];
}

/** übliche Rautiefe Rz in µm je Art des Abschnitts (Vorschlag für neue Querschnitte) */
export const RZ_ART: Record<Abschnitt['art'], number> = {
  lagersitz: 3.2,
  dichtung: 3.2,
  nabensitz: 6.3,
  wellenende: 6.3,
  gewinde: 16,
  zylinder: 16,
  kegel: 16,
};

/**
 * Vorgeschlagene Rautiefe für eine Kerbstelle: Art des Abschnitts; an einem Übergang zählt der Abschnitt mit dem kleineren
 * Durchmesser, denn dort liegt der Kerbgrund (Radius oder Freistich).
 */
export function rauheitFuer(abschnitte: Abschnitt[], k: Kerbstelle): number {
  const i = abschnitte.findIndex((a) => a.id === k.abschnittId);
  if (i < 0) return 6.3;
  const a = abschnitte[i];
  const n = abschnitte[i + 1];
  return rauheitAbschnitt(k.id === `${a.id}:uebergang` && n && n.d < a.d ? n : a);
}

/** Rautiefe eines Abschnitts: Zeichnungsangabe, sonst übliche Rauheit nach Art */
export const rauheitAbschnitt = (a: Abschnitt) => a.Rz ?? RZ_ART[a.art];

/** wirksamer Wärmebehandlungsdurchmesser: größter Durchmesser der Gestaltung oder eigene Eingabe */
export function deffWirksam(p: Welle): number {
  return p.deffQuelle !== 'eigen' && p.gestaltung?.abschnitte.length ? deffAusGestaltung(p.gestaltung) : p.deff;
}

/** Innendurchmesser an der Stelle x: aus den Bohrungen der Gestaltung, ohne Gestaltung aus den Grunddaten */
export function innendurchmesser(p: Welle, x?: number): number {
  const g = p.gestaltung;
  if (!g?.abschnitte.length) return p.di;
  if (x === undefined) return 0;
  return innendurchmesserBei(g.bohrungen, kontur(g.abschnitte).reduce((s, k) => Math.max(s, k.x1), 0), x);
}

/** Kontur der Beispielwelle (Ritzelwelle, Lager bei 60 und 260 mm) */
function beispielAbschnitte(): Abschnitt[] {
  const ab = (art: Abschnitt['art'], name: string, d: number, l: number, r: number, passfeder = false): Abschnitt => ({
    id: uid(),
    art,
    name,
    d,
    l,
    elemente: passfeder ? [{ id: uid(), kind: 'passfeder', anzahl: 1, xRel: 5, laenge: 30 }] : [],
    uebergang: { kind: 'absatz', r },
  });
  return [
    ab('nabensitz', 'Nabensitz Kupplung', 25, 40, 1.5, true),
    ab('zylinder', 'Zwischenstück', 30, 10, 1),
    ab('lagersitz', 'Lagersitz A', 35, 20, 1),
    ab('zylinder', 'Bund', 40, 110, 2),
    ab('nabensitz', 'Nabensitz Ritzel', 35, 40, 1.5, true),
    ab('zylinder', 'Zwischenstück', 30, 30, 1),
    ab('lagersitz', 'Lagersitz B', 25, 22, 1.5),
  ];
}

/** Beispielprojekt: Zwischenwelle mit Kupplungsmoment und Ritzel, Entwurf, Gestaltung und ein verknüpfter Querschnitt */
export function beispielBasis(): Welle {
  const p0: Welle = {
    ...neueWelle('Beispiel: Ritzelwelle'),
    entwurf: {
      ...neuerEntwurf(),
      lasten: [
        { id: uid(), art: 'moment', name: 'Kupplung', x: 20, T: 200 },
        { id: uid(), art: 'zahnrad', name: 'Ritzel', x: 200, d: 60, beta: 0, alphaN: 20, flanke: 'rechts', phi: 0, T: -200 },
      ],
    },
  };
  const p: Welle = { ...p0, entwurf: { ...p0.entwurf!, standard: entwurfStandard(p0.entwurf!) }, gestaltung: { abschnitte: beispielAbschnitte() } };
  const mb = mbFunktion(p);
  const ks = kerbstellen(p.gestaltung!.abschnitte, beanspruchungFunktion(p), p.gestaltung!.bohrungen);
  // Querschnitt an der Kerbstelle mit dem größten Biegemoment
  const k = ks.reduce<(typeof ks)[number] | undefined>((m, x) => (!m || (mb ? mb(x.x) / x.d ** 3 > mb(m.x) / m.d ** 3 : false) ? x : m), undefined);
  if (!k) return p;
  const q: Querschnitt = { ...neuerQuerschnitt(1, k.d), name: k.name, x: k.x, geoQuelle: 'gestaltung', kerbstelle: k.id, lastQuelle: 'entwurf', oberflaeche: { Rz: rauheitFuer(p.gestaltung!.abschnitte, k) }, eigenerName: false };
  return { ...p, querschnitte: [{ ...q, standard: querschnittStandard(q), fortschritt: 3 }] };
}

/** Mittelwert und Amplitude aus dem gewählten Lastverlauf */
export function mittelAmplitude(l: LastEingabe): { m: number; a: number } {
  switch (l.verlauf) {
    case 'keine':
      return { m: 0, a: 0 };
    case 'statisch':
      return { m: l.wert, a: 0 };
    case 'wechselnd':
    case 'umlaufend':
      return { m: 0, a: Math.abs(l.wert) };
    case 'schwellend':
      return { m: l.wert / 2, a: Math.abs(l.wert) / 2 };
    case 'allgemein':
      return { m: l.mittel, a: Math.abs(l.amplitude) };
  }
}

export function werkstoff(p: Welle): Material {
  if (p.werkstoffName === 'eigener') return p.eigenerWerkstoff;
  return findMaterial(p.werkstoffName) ?? p.eigenerWerkstoff;
}

// ---------- Lasten aus dem Entwurf ----------

/** Nennlasten eines Querschnitts an der Stelle x aus dem Entwurf (ohne K_A) mit den Faktoren des Entwurfs, sofern möglich */
export function entwurfsLasten(
  p: Welle,
  x: number | undefined,
): { lasten: Querschnitt['lasten']; KA: number; stossfaktor: number; schnitt: Schnittgroessen } | { fehler: string } {
  const e = p.entwurf;
  if (!e) return { fehler: 'Für diese Welle ist kein Entwurf angelegt.' };
  if (x === undefined || !Number.isFinite(x)) return { fehler: 'Für Lasten aus dem Entwurf fehlt die Lage x des Querschnitts (Schritt „Geometrie und Kerbe“).' };
  const { ergebnis, fehler } = loeseEntwurf(e);
  if (!ergebnis) return { fehler: `Der Entwurf ist nicht berechenbar: ${fehler}` };
  const s = ergebnis.spitze.amStelle(x);
  const m = ergebnis.mittel.amStelle(x);
  const a = ergebnis.ampl.amStelle(x);
  // Mittelwert und Amplitude in eine Lasteingabe übersetzen (alle Anteile phasengleich)
  const last = (mittel: number, amplitude: number): LastEingabe => {
    const mw = mittel;
    const am = Math.abs(amplitude);
    const eps = 1e-9 * Math.max(1, Math.abs(mw), am);
    if (Math.abs(mw) < eps && am < eps) return { verlauf: 'keine', wert: 0, mittel: 0, amplitude: 0 };
    if (am < eps) return { verlauf: 'statisch', wert: mw, mittel: 0, amplitude: 0 };
    if (Math.abs(mw) < eps) return { verlauf: 'wechselnd', wert: am, mittel: 0, amplitude: 0 };
    if (Math.abs(Math.abs(mw) - am) < eps) return { verlauf: 'schwellend', wert: Math.sign(mw) * 2 * am, mittel: 0, amplitude: 0 };
    return { verlauf: 'allgemein', wert: 0, mittel: mw, amplitude: am };
  };
  // Biegung: bei drehender Welle Umlaufbiegung mit dem größten Moment im Lastzyklus
  const MbMax = Math.max(ergebnis.spitze.amStelle(x).Mb, ergebnis.minus.amStelle(x).Mb);
  const Mb: LastEingabe = e.umlaufend
    ? MbMax < 1e-9
      ? { verlauf: 'keine', wert: 0, mittel: 0, amplitude: 0 }
      : { verlauf: 'umlaufend', wert: MbMax, mittel: 0, amplitude: 0 }
    : last(m.Mb, Math.hypot(a.Mby, a.Mbz));
  // Torsion: Vorzeichen so, dass der Mittelwert positiv ist
  const sT = Math.sign(m.T) || 1;
  return {
    lasten: { Mb, Mt: last(sT * m.T, a.T), F: last(m.N, a.N) },
    KA: e.KA,
    stossfaktor: e.stossfaktor,
    schnitt: s,
  };
}

/** verknüpfte Kerbstelle eines Querschnitts, falls Geometrie aus der Gestaltung gewählt ist */
export function verknuepfteKerbstelle(p: Welle, q: Querschnitt): Kerbstelle | undefined {
  if (q.geoQuelle !== 'gestaltung' || !p.gestaltung || !q.kerbstelle) return undefined;
  return gestaltungKerbstellen(p).find((k) => k.id === q.kerbstelle) ?? gestaltungGlatteStellen(p).find((k) => k.id === q.kerbstelle);
}

/** Querschnitt mit der tatsächlich wirksamen Geometrie (Gestaltung) und den wirksamen Lasten (Entwurf) */
export function wirksam(p: Welle, q: Querschnitt): Querschnitt {
  let r = q;
  const k = verknuepfteKerbstelle(p, q);
  if (k) r = { ...r, d: k.d, di: k.di, notch: k.notch, x: k.x, grenzen: k.grenze ? [k.grenze] : undefined, oberflaeche: { Rz: rauheitFuer(p.gestaltung!.abschnitte, k) }, ...(q.eigenerName ? {} : { name: k.name }) };
  if (r.lastQuelle !== 'entwurf') return r;
  const l = entwurfsLasten(p, r.x);
  if ('fehler' in l) return r;
  return { ...r, lasten: l.lasten, KA: l.KA, stossfaktor: l.stossfaktor };
}

/**
 * Querschnitte in der Reihenfolge entlang der Welle mit Kennung: verknüpfte Querschnitte tragen die Nummer ihrer Kerbstelle
 * (K1, K2 … wie in der Gestaltung), freie Querschnitte Q1, Q2 …
 */
export function querschnittListe(p: Welle): { q: Querschnitt; w: Querschnitt; kennung: string }[] {
  const kennungen = new Map(gestaltungStellen(p).map(({ k, kennung }) => [k.id, kennung]));
  let frei = 0;
  const liste = p.querschnitte.map((q, i) => {
    const w = wirksam(p, q);
    const kk = verknuepfteKerbstelle(p, q) ? kennungen.get(q.kerbstelle!) : undefined;
    return { q, w, kk, i };
  });
  liste.sort((a, b) => (a.w.x ?? Infinity) - (b.w.x ?? Infinity) || a.i - b.i);
  return liste.map(({ q, w, kk }) => ({ q, w, kennung: kk ?? `Q${++frei}` }));
}

/** Kennung (K… oder Q…) je Querschnitts-id */
export function querschnittKennungen(p: Welle): Map<string, string> {
  return new Map(querschnittListe(p).map(({ q, kennung }) => [q.id, kennung]));
}

/** neuer Querschnitt, verknüpft mit einer Kerbstelle der Gestaltung */
export function querschnittAusKerbstelle(p: Welle, k: Kerbstelle, nr: number): Querschnitt {
  const q: Querschnitt = {
    ...neuerQuerschnitt(nr, k.d),
    name: k.name,
    d: k.d,
    notch: k.notch,
    x: k.x,
    geoQuelle: 'gestaltung',
    kerbstelle: k.id,
    lastQuelle: p.entwurf ? 'entwurf' : 'eigen',
    oberflaeche: { Rz: rauheitFuer(p.gestaltung?.abschnitte ?? [], k) },
    eigenerName: false,
  };
  return { ...q, standard: querschnittStandard(q) };
}

/** Vorprüfung: knapp unter diesem Vielfachen von S_min, glatte Stellen erscheinen erst darunter */
export const VORAB_KNAPP = 1.5;
/** innere Kerben (Bohrung) erscheinen schon unter diesem Vielfachen, weil ihre Kerbwirkung nicht gerechnet wird */
export const VORAB_BOHRUNG = 2;

export type KerbStatus = 'angelegt' | 'nicht' | 'kritisch' | 'offen';

export interface VorabStelle {
  k: Kerbstelle;
  /** K… (Kerbe) oder G… (glatte Stelle, innere Kerbe) */
  kennung: string;
  /** Nummer der Kerbstelle (nur K) */
  nr: number;
  status: KerbStatus;
  /** vorläufige Sicherheit min(S_Erm, S_F) mit Entwurfslasten und Standardwerten */
  s?: number;
  SD?: number;
  SF?: number;
  /** maßgebend: Ermüdung oder Fließen */
  massgebend?: 'D' | 'F';
  /** Gründe, warum DIN 743 die Stelle nicht abdeckt */
  nichtAbgedeckt: string[];
  q?: Querschnitt;
}

/** unverknüpfter Probequerschnitt an einer Stelle der Gestaltung, optional mit geändertem d bzw. r */
function probeQuerschnitt(p: Welle, k: Kerbstelle, d = k.d, r?: number): Querschnitt {
  const dd = d - k.d;
  const n = k.notch;
  const notch: Notch = 'D' in n ? { ...n, D: n.D + dd, ...(r !== undefined && 'r' in n ? { r } : {}) } : n;
  return { ...querschnittAusKerbstelle(p, k, 0), geoQuelle: 'eigen', kerbstelle: undefined, d, di: k.di, notch, grenzen: k.grenze ? [k.grenze] : undefined };
}

/** vorläufige Sicherheiten einer Stelle (ohne Entwurf keine) */
function vorabRechnung(p: Welle, k: Kerbstelle, d?: number, r?: number): { s: number; SD: number; SF: number; nichtAbgedeckt: string[] } | undefined {
  if (!p.entwurf) return undefined;
  const { result } = berechne(p, probeQuerschnitt(p, k, d, r));
  if (!result) return undefined;
  const SD = ermuedung(result).S;
  const s = Math.min(SD, result.SF, result.SA ?? Infinity);
  return Number.isFinite(s) ? { s, SD, SF: result.SF, nichtAbgedeckt: result.nichtAbgedeckt } : undefined;
}

/**
 * Vorprüfung aller Stellen der Gestaltung mit den Lasten aus dem Entwurf und den Standardwerten: Kerbstellen immer,
 * glatte Stellen und innere Kerben nur, wenn sie knapp werden oder schon einen Querschnitt haben. Sortiert nach x.
 * Status: angelegt (Querschnitt vorhanden), nicht (S < S_min), kritisch (knapp, S < 1,5·S_min) oder offen.
 */
export function kerbstellenStatus(p: Welle): VorabStelle[] {
  const c = vorabCache.get(p);
  if (c) return c;
  const Smin = p.nachweis.Smin;
  const out: VorabStelle[] = [];
  gestaltungStellen(p).forEach(({ k, kennung }, i) => {
    const q = p.querschnitte.find((x) => x.geoQuelle === 'gestaltung' && x.kerbstelle === k.id);
    const v = vorabRechnung(p, k);
    const status: KerbStatus = q ? 'angelegt' : v && v.s < Smin ? 'nicht' : v && v.s < VORAB_KNAPP * Smin ? 'kritisch' : 'offen';
    if (!q && k.art === 'glatt' && status === 'offen') return;
    if (!q && k.art === 'bohrung' && !(v && v.s < VORAB_BOHRUNG * Smin)) return;
    out.push({
      k,
      kennung,
      nr: i + 1,
      status: status === 'offen' && k.art === 'bohrung' ? 'kritisch' : status,
      s: v?.s,
      SD: v?.SD,
      SF: v?.SF,
      massgebend: v ? (v.SD <= v.SF ? 'D' : 'F') : undefined,
      nichtAbgedeckt: v?.nichtAbgedeckt ?? (k.grenze ? [k.grenze] : []),
      q,
    });
  });
  out.sort((u, v) => u.k.x - v.k.x);
  vorabCache.set(p, out);
  return out;
}

/**
 * Was hilft an einer Stelle mit zu kleiner vorläufiger Sicherheit: nötiger Durchmesser (Absatzhöhe bleibt) und, bei
 * Absatz, Freistich und Rundnut, nötiger Radius bei gleichem Durchmesser. undefined, wenn auch das Dreifache nicht reicht.
 */
export function vorabAbhilfe(p: Welle, st: VorabStelle): { d?: number; r?: number } {
  const ziel = p.nachweis.Smin;
  const k = st.k;
  const S = (d: number, r?: number) => vorabRechnung(p, k, d, r)?.s ?? 0;
  const suche = (f: (x: number) => number, lo: number, hi: number) => {
    if (f(hi) < ziel) return undefined;
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2;
      if (f(m) >= ziel) hi = m;
      else lo = m;
    }
    return hi;
  };
  const d = suche((x) => S(x), k.d, 3 * k.d);
  const n = k.notch;
  let r: number | undefined;
  if ((n.kind === 'absatz' || n.kind === 'freistich' || n.kind === 'rundnut') && n.D > k.d) r = suche((x) => S(k.d, x), n.r, (n.D - k.d) / 2);
  return { d: d !== undefined ? Math.ceil(d * 2 - 1e-9) / 2 : undefined, r: r !== undefined ? Math.ceil(r * 10 - 1e-9) / 10 : undefined };
}

/** Fehler der Geometrieübernahme aus der Gestaltung */
export function geoFehler(p: Welle, q: Querschnitt): string | undefined {
  if (q.geoQuelle !== 'gestaltung' || !p.gestaltung) return undefined;
  if (!q.kerbstelle) return 'Bitte eine Kerbstelle der Gestaltung auswählen.';
  if (!verknuepfteKerbstelle(p, q)) return 'Die verknüpfte Kerbstelle gibt es in der Gestaltung nicht mehr. Bitte neu auswählen.';
  return undefined;
}

export function rechenEingabe(p: Welle, qEingabe: Querschnitt): CrossSectionInput {
  const q = wirksam(p, qEingabe);
  const comp = (l: LastEingabe) => {
    const n = mittelAmplitude(l);
    const m = q.KA * n.m;
    const a = q.KA * n.a;
    return { m, a, max: q.stossfaktor * (Math.abs(m) + a) * (m < 0 ? -1 : 1) };
  };
  const Mt = p.art === 'achse' ? { m: 0, a: 0, max: 0 } : comp(q.lasten.Mt);
  return {
    d: q.d,
    di: q.di ?? innendurchmesser(p, q.x),
    deff: deffWirksam(p),
    notch: q.notch,
    material: werkstoff(p),
    surface: { Rz: q.oberflaeche.Rz, KV: p.KV, hardLayer: p.hardLayer, sigmaBRand: p.sigmaBRand },
    loads: { F: comp(q.lasten.F), Mb: comp(q.lasten.Mb), Mt },
    loadCase: q.lastfall,
    Smin: p.nachweis.Smin,
    betrieb: betriebTeil4(p),
    grenzen: q.grenzen,
  };
}

/** maßgebende Sicherheit gegen Ermüdungsbruch: Teil 4, sofern gewählt, sonst S_D nach Teil 1 */
export function ermuedung(r: CrossSectionResult): { S: number; name: string; ref: string; teil4: boolean } {
  if (r.teil4) {
    const zeit = Object.values(r.teil4.komponenten).some((c) => c?.zeit);
    return { S: r.teil4.S, name: 'Ermüdungsbruch', ref: `DIN 743-4, Gl. (${zeit ? 15 : 16})`, teil4: true };
  }
  return { S: r.SD, name: 'Dauerbruch', ref: 'DIN 743-1, Gl. (2)', teil4: false };
}

/** Nachweiskriterien eines Querschnitts: Sicherheiten gegen Ermüdung, Fließen und ggf. Anriss der Randschicht */
export function querschnittKriterien(r: CrossSectionResult): Kriterium[] {
  const e = ermuedung(r);
  const o = { sicherheit: true };
  return [
    mindestens(`Sicherheit gegen ${e.name}`, e.S, r.Smin, { ...o, quelle: e.ref }),
    mindestens('Sicherheit gegen bleibende Verformung', r.SF, r.Smin, { ...o, quelle: 'DIN 743-1, Gl. (25)' }),
    ...(r.SA !== undefined ? [mindestens('Sicherheit gegen Anriss der Randschicht', r.SA, r.Smin, { ...o, quelle: 'DIN 743-1, Gl. (28)' })] : []),
    ...(r.nichtAbgedeckt.length ? [pruefung('Geltungsbereich DIN 743', true, `nicht abgedeckt: ${r.nichtAbgedeckt.join(' ')} Ergebnis nur als Anhalt, genauer z. B. mit FEM.`, true)] : []),
  ];
}

/** Fehler in den Angaben nach DIN 743-4 */
export function betriebFehler(p: Welle): string | undefined {
  const b = betriebTeil4(p);
  if (b) {
    const w = b.parameter;
    if (!(w.qSigma > 0 && w.qTau > 0)) return 'Die Wöhlerlinienexponenten müssen größer als 0 sein.';
    if (!(w.ND > w.NS && w.NS > 0)) return 'Es muss 0 < NS < ND gelten.';
    if (b.art === 'kollektiv' && !(w.DM > 0)) return 'Die Minersumme DM muss größer als 0 sein.';
    if (!(b.NL > 0))
      return p.nachweis.NLQuelle === 'grunddaten' ? 'Für DIN 743-4 fehlen Drehzahl und Lebensdauer in den Grunddaten (oder eine eigene Lastspielzahl).' : 'Die Lastspielzahl NL muss größer als 0 sein.';
  }
  return kollektivFehler(p);
}

/** Fehler im Lastkollektiv der Grunddaten */
export function kollektivFehler(p: Welle): string | undefined {
  const k = p.lastkollektiv;
  if (!k) return undefined;
  if (k.some((s) => s.faktor < 0 || s.anteil < 0)) return 'Lastfaktoren und Anteile des Lastkollektivs dürfen nicht negativ sein.';
  if (!k.some((s) => s.faktor > 0 && s.anteil > 0)) return 'Das Lastkollektiv braucht mindestens eine Stufe mit Lastfaktor und Anteil größer als 0.';
  return undefined;
}

/** Berechnet einen Querschnitt; liefert bei ungültigen Eingaben eine Fehlermeldung */
export const UNBELASTET_TEXT = 'An dieser Stelle wirken laut Entwurf weder Momente noch Längskräfte. Ein Festigkeitsnachweis ist hier nicht nötig.';

export function berechne(p: Welle, q: Querschnitt): { result?: CrossSectionResult; fehler?: string; unbelastet?: boolean } {
  const qw = wirksam(p, q);
  const f = geoFehler(p, q) ?? pruefeEingaben(p, qw) ?? lastFehler(p, qw) ?? betriebFehler(p);
  if (f) return { fehler: f };
  try {
    const result = berechneQuerschnitt(rechenEingabe(p, q));
    if (!Number.isFinite(result.SF) && !Number.isFinite(result.SD)) {
      // Lasten aus dem Entwurf, aber hier ohne Moment und Kraft (z. B. Wellenende außerhalb der Lager): nichts nachzuweisen
      if (q.lastQuelle === 'entwurf' && p.entwurf) return { result, fehler: UNBELASTET_TEXT, unbelastet: true };
      return { result, fehler: 'Es sind noch keine Belastungen eingegeben.' };
    }
    return { result };
  } catch (e) {
    return { fehler: String(e) };
  }
}

export function pruefeEingaben(p: Welle, q: Querschnitt): string | undefined {
  const w = werkstoff(p);
  if (!(w.sigmaB > 0 && w.sigmaS > 0)) return 'Werkstoffkennwerte fehlen.';
  if (!(q.d > 0)) return 'Der Durchmesser d muss größer als 0 sein.';
  if ((q.di ?? innendurchmesser(p, q.x)) >= q.d) return 'Der Innendurchmesser muss kleiner als d sein.';
  if (!(deffWirksam(p) > 0)) return 'deff muss größer als 0 sein.';
  const n = q.notch;
  if ('D' in n && !(n.D > q.d)) return 'Der große Durchmesser D muss größer als d sein.';
  if ('r' in n && !(n.r > 0)) return 'Der Radius r muss größer als 0 sein.';
  if (n.kind === 'rechtecknut' && !(n.m > 0)) return 'Die Nutbreite m muss größer als 0 sein.';
  if (n.kind === 'querbohrung' && !(n.dL > 0 && n.dL < q.d)) return 'Der Bohrungsdurchmesser muss zwischen 0 und d liegen.';
  return undefined;
}

/** Fehler der Lastübernahme aus dem Entwurf; nur wenn der Entwurf existiert (sonst gelten die eigenen Werte) */
export function lastFehler(p: Welle, q: Querschnitt): string | undefined {
  if (q.lastQuelle !== 'entwurf' || !p.entwurf) return undefined;
  const r = entwurfsLasten(p, wirksam(p, q).x);
  return 'fehler' in r ? r.fehler : undefined;
}

// ---------- Standardwerte ----------

/** Felder der Welle mit Vorgabewert */
const PROJEKT_STD = ['art', 'werkstoffName', 'deff', 'di', 'KV', 'hardLayer', 'Lh', 'eigenerWerkstoff.group', 'eigenerWerkstoff.sigmaB', 'eigenerWerkstoff.sigmaS'];
const NACHWEIS_STD = ['Smin', 'ermuedung', 'NL', ...Object.keys(WOEHLER_STANDARD).map((k) => `parameter.${k}`)];
const ENTWURF_STD = ['xA', 'xB', 'festlager', 'KA', 'stossfaktor', 'umlaufend', 'SD'];

/** Felder einer Entwurfslast mit Vorgabewert; Kräfte einer Einzelkraft nicht, denn 0 ist dort eine übliche Eingabe */
const LAST_STD: Record<EntwurfLast['art'], string[]> = {
  zahnrad: ['x', 'd', 'T', 'beta', 'alphaN', 'flanke', 'phi', 'zeit'],
  kraft: ['x', 'zeit'],
  moment: ['x', 'T', 'zeit'],
};

export const Q_GEO_STD = ['d', 'notch.kind', 'notch.D', 'notch.r', 'notch.m', 'notch.dL', 'notch.anzahl', 'notch.profil', 'notch.umlaufend',
  ...['alpha', 'G', 'beta'].flatMap((g) => ['zd', 'b', 't'].map((l) => `notch.${g}.${l}`))];
export const Q_OFL_STD = ['oberflaeche.Rz'];
export const Q_LAST_STD = ['lasten.Mb.verlauf', 'lasten.Mb.wert', 'lasten.Mt.verlauf', 'lasten.Mt.wert', 'lasten.F.verlauf', 'lasten.F.wert', 'KA', 'stossfaktor'];

/** Einträge für die Standardwerte des Entwurfs (ohne Lasten; die werden beim Hinzufügen eingetragen) */
export function entwurfStandard(e: Entwurf): Standardwerte {
  return eintraege(e, ENTWURF_STD);
}

/** Einträge für eine Entwurfslast */
export function lastStandard(l: EntwurfLast): Standardwerte {
  return eintraege({ ...l, zeit: l.zeit ?? 'statisch' }, LAST_STD[l.art], undefined, `lasten#${l.id}.`);
}

/**
 * Standardwerte eines Querschnitts. Übernommene Werte zählen nicht: Geometrie aus der Gestaltung, Rauheit nach Art des
 * Abschnitts, Lasten aus dem Entwurf.
 */
export function querschnittStandard(q: Querschnitt): Standardwerte {
  const pfade = [
    ...(q.geoQuelle === 'eigen' ? Q_GEO_STD : []),
    ...(q.geoQuelle === 'eigen' && !q.kerbstelle ? Q_OFL_STD : []),
    ...(q.lastQuelle === 'eigen' ? Q_LAST_STD : []),
    'lastfall',
  ];
  return eintraege(q, pfade);
}

/** Patch zum Anlegen des Entwurfs */
export function entwurfAnlegen(): Partial<Welle> {
  const entwurf = neuerEntwurf();
  return { entwurf: { ...entwurf, standard: entwurfStandard(entwurf) } };
}

/** Objekt mit eigener Liste von Standardwerten */
type MitStandard = { standard?: Standardwerte };

/** Standardwerte eines Objekts nach einer Änderung bereinigen; unverändert bleibt dasselbe Objekt */
function pflege<T extends MitStandard>(alt: T | undefined, neu: T): T {
  if (!alt || alt === neu) return neu;
  const s = bereinigeStandard(alt.standard, neu.standard, alt, neu);
  return s === neu.standard ? neu : { ...neu, standard: s };
}

/** Listenelemente nach Kennung zuordnen und einzeln bereinigen */
function pflegeListe<T extends MitStandard & { id: string }>(alt: T[] | undefined, neu: T[]): T[] {
  let geaendert = false;
  const out = neu.map((x) => {
    const y = pflege(alt?.find((a) => a.id === x.id), x);
    if (y !== x) geaendert = true;
    return y;
  });
  return geaendert ? out : neu;
}

/** Nach einer Änderung: Standardwerte entfernen, deren Wert sich geändert hat (Welle und jedes Modulobjekt für sich) */
export function pflegeStandard(alt: Welle, neu: Welle): Welle {
  const w = pflege(alt, neu);
  const entwurf = neu.entwurf && pflege(alt.entwurf, neu.entwurf);
  const lagerung = neu.lagerung && pflege(alt.lagerung, neu.lagerung);
  const nachweis = pflege(alt.nachweis, neu.nachweis);
  const verbindungen = neu.verbindungen && pflegeListe(alt.verbindungen, neu.verbindungen);
  const verformung = neu.verformung && pflege(alt.verformung, neu.verformung);
  const spezifikation = neu.spezifikation && pflege(alt.spezifikation, neu.spezifikation);
  const querschnitte = pflegeListe(alt.querschnitte, neu.querschnitte);
  if (w === neu && entwurf === neu.entwurf && lagerung === neu.lagerung && verbindungen === neu.verbindungen && verformung === neu.verformung && spezifikation === neu.spezifikation && querschnitte === neu.querschnitte && nachweis === neu.nachweis) return neu;
  return { ...w, entwurf, lagerung, nachweis, verbindungen, verformung, spezifikation, querschnitte };
}

/** Patch für den Querschnitt, wenn Werte aus einem anderen Schritt als eigene Werte übernommen werden */
export function ohneStandard(q: Querschnitt, pfade: string[]): Standardwerte {
  return ohne(q.standard, pfade);
}

// ---------- Speicherung ----------

/** Speicherschlüssel; ältere Stände (din743-projekte-v1/v2) werden bewusst nicht mehr gelesen */
const KEY = 'shaftcheck-wellen-v3';
const FORMAT = 'shaftcheck';
const VERSION = 3;

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Ergänzt fehlende Felder aus `vorgabe`: einfache Objekte rekursiv, Listen und Werte kommen unverändert aus `wert`.
 * Standardwerte (`standard`) werden nie ergänzt, ebenso wenig Varianten mit anderer Art (`kind`, z. B. eine andere Kerbform).
 * So bleiben gespeicherte Wellen gültig, wenn neue Felder hinzukommen.
 */
export function mitVorgaben<T>(vorgabe: T, wert: unknown): T {
  if (!istObjekt(vorgabe) || !istObjekt(wert)) return (wert === undefined ? vorgabe : wert) as T;
  if ('kind' in vorgabe && 'kind' in wert && vorgabe.kind !== wert.kind) return wert as T;
  const out: Record<string, unknown> = { ...wert };
  for (const [k, v] of Object.entries(vorgabe)) {
    if (k === 'standard') continue;
    out[k] = k in wert ? (istObjekt(v) && istObjekt(wert[k]) ? mitVorgaben(v, wert[k]) : wert[k]) : v;
  }
  return out as T;
}

/** Gespeicherte oder importierte Welle mit allen Feldern */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normiere(raw: any): Welle {
  const p = mitVorgaben(neueWelle(), raw);
  p.standard = raw?.standard ?? {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  p.querschnitte = (Array.isArray(raw?.querschnitte) ? raw.querschnitte : []).map((q: any) => mitVorgaben(neuerQuerschnitt(1), q));
  p.entwurf = raw?.entwurf ? mitVorgaben(neuerEntwurf(), raw.entwurf) : undefined;
  p.gestaltung = raw?.gestaltung ?? undefined;
  p.lagerung = raw?.lagerung ? mitVorgaben(neueLagerauslegung(p), raw.lagerung) : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  p.verbindungen = Array.isArray(raw?.verbindungen) ? raw.verbindungen.map((v: any) => mitVorgaben(neueVerbindung(p), v)) : undefined;
  p.verformung = raw?.verformung ? mitVorgaben(neueVerformung(p), raw.verformung) : undefined;
  p.spezifikation = raw?.spezifikation ? mitVorgaben(neueSpezifikation(), raw.spezifikation) : undefined;
  return p;
}

export function laden(): Welle[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data.map(normiere) : [];
  } catch {
    return [];
  }
}

export function speichern(projekte: Welle[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(projekte));
  } catch {
    /* Speicher nicht verfügbar */
  }
}

export interface ExportDatei {
  format: typeof FORMAT;
  version: typeof VERSION;
  projekt: Welle;
}

export function exportiere(p: Welle) {
  const data: ExportDatei = { format: FORMAT, version: VERSION, projekt: p };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${p.name.replace(/[^\wäöüÄÖÜß-]+/g, '_') || 'welle'}.shaftcheck.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importiere(text: string): Welle {
  const data = JSON.parse(text) as ExportDatei;
  if (data?.format !== FORMAT || !data.projekt) {
    if ((data as { format?: string })?.format === 'din743-rechner') throw new Error('Die Datei stammt aus einer älteren Version von ShaftCheck und lässt sich nicht mehr laden.');
    throw new Error('Keine gültige ShaftCheck-Datei.');
  }
  return { ...normiere(data.projekt), id: uid(), geaendert: new Date().toISOString() };
}

/** Richtdurchmesser d'(x) aus dem Entwurf (größter Wert im Lastzyklus) */
export function dStrichFunktion(p: Welle): ((x: number) => number) | undefined {
  const e = p.entwurf;
  const l = e ? loeseEntwurf(e).ergebnis : undefined;
  if (!e || !l) return undefined;
  return (x) => {
    const a0 = alpha0An(e, l, x);
    const di = innendurchmesser(p, x);
    return Math.max(richtdurchmesser(p, e, l.spitze.amStelle(x), a0, di), richtdurchmesser(p, e, l.minus.amStelle(x), a0, di));
  };
}

/** größter zulässiger Innendurchmesser di′max(x) aus Entwurf und Außenkontur der Gestaltung */
export function diMaxFunktion(p: Welle): ((x: number) => number) | undefined {
  const e = p.entwurf;
  const g = p.gestaltung;
  const l = e ? loeseEntwurf(e).ergebnis : undefined;
  if (!e || !l || !g?.abschnitte.length) return undefined;
  const k = kontur(g.abschnitte);
  const { sigmaZul } = sigmaZulEntwurf(p, e);
  return (x) => {
    const a0 = alpha0An(e, l, x);
    const Mv = Math.max(entwurfVergleichsmoment(p, e, l.spitze.amStelle(x), a0), entwurfVergleichsmoment(p, e, l.minus.amStelle(x), a0));
    return maxInnendurchmesser(Mv, sigmaZul, aussendurchmesserBei(k, x));
  };
}

/** true, wenn der Standardwert auf der Wellenseite gerade als Eingabe zu sehen ist */
export function welleSichtbar(p: Welle, k: string): boolean {
  if (k.startsWith('eigenerWerkstoff.')) return p.werkstoffName === 'eigener';
  if (k === 'lastkollektiv') return !!p.lastkollektiv;
  return true;
}

/** true, wenn der Standardwert der Nachweis-Einstellungen gerade als Eingabe zu sehen ist */
export function einstellungSichtbar(p: Welle, k: string): boolean {
  const e = p.nachweis;
  if (k === 'Smin' || k === 'ermuedung') return true;
  if (e.ermuedung !== 'teil4') return false;
  if (k === 'NL') return e.NLQuelle === 'eigen';
  if (k === 'parameter.DM') return !!p.lastkollektiv;
  return true;
}

/** Module, die die Drehzahl brauchen: Lagerung, Radial-Wellendichtringe, Verformung (biegekritische Drehzahl) */
export function drehzahlNoetig(p: Welle): boolean {
  return !!p.lagerung || !!p.verformung || !!p.gestaltung?.abschnitte.some((a) => a.art === 'dichtung' && a.rwdr);
}

/**
 * Drehmomente ausgleichen: Die Last `id` (Moment oder Zahnrad) übernimmt den Rest, sodass sich alle Drehmomente aufheben.
 * Der Rest wird mit den eingegebenen Höchstwerten gerechnet, so wie in der Warnung des Entwurfs.
 */
export function momentAusgleichen(e: Entwurf, id: string): Entwurf {
  let neu = e;
  // zwei Durchgänge genügen; beim Zahnrad ist das Moment um die Achse T selbst
  for (let i = 0; i < 2; i++) {
    const r = balken({ xA: neu.xA, xB: neu.xB, festlager: neu.festlager }, einzellasten(neu)).restmoment;
    if (Math.abs(r) < 1e-9) break;
    neu = { ...neu, lasten: neu.lasten.map((l) => (l.id === id && (l.art === 'moment' || l.art === 'zahnrad') ? { ...l, T: Math.round((l.T - r) * 1000) / 1000 } : l)) };
  }
  return neu;
}
