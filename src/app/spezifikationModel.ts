/**
 * Optionales Modul Spezifikation: Allgemeintoleranzen, Bezugssystem und die Liste aller Eigenschaften der Welle mit der
 * Abweichung, die ohne Einzelangabe zulässig ist (Toleranzlandkarte). Die Geometrie kommt aus der Gestaltung, die
 * Lagerstellen aus Lagersitzen und Entwurf.
 */
import { eigenschaften, groesseText, kontur, type Eigenschaft, type GeoKlasse, type Groessenmass, type LaengenKlasse, type MantelSpez, type Abschnitt } from '../core';
import { pruefung, type Kriterium } from './kriterien';
import { lagersitz } from './lagerModel';
import { liesAngabe, vorschlaege, type Angabe, type Vorschlag } from './spezifikationVorschlaege';
import type { Welle } from './model';
import { eintraege, type Standardwerte } from './standard';

export interface SpezifikationEinstellungen {
  /** vorbelegte, noch nicht geprüfte Werte (Pfade relativ zu diesem Objekt) */
  standard?: Standardwerte;
  /** System der Allgemeintoleranzen: ISO 2768 (Teil 1 und 2) oder ISO 22081 */
  system: '2768' | '22081';
  /** ISO 22081: Flächenprofiltoleranz in mm zum Bezugssystem A–B, C */
  profil: number;
  /** ISO 22081: allgemeine Größenmaßspezifikation */
  groesse: Groessenmass;
  /** Allgemeintoleranz für Längen und Winkel (ISO 2768-1); bei ISO 22081 Tabelle für die Größenmaße */
  laenge: LaengenKlasse;
  /** Allgemeintoleranz für Form und Lage (ISO 2768-2), 'keine' = nur Teil 1 */
  geo: GeoKlasse;
  /** Längsmaße als Kette der Abschnittslängen oder als Lagen ab dem linken Wellenende */
  bemassung: 'kette' | 'bezug';
  /** Entscheidungen zu den Einzelangaben je Eigenschaft: Vorschlag bestätigt, eigener Wert, bewusst allgemein */
  angaben?: Record<string, AngabeWahl>;
}

export type AngabeWahl = { art: 'bestaetigt' } | { art: 'eigen'; wert: string } | { art: 'allgemein' };

/** Eigenschaft mit Einzelangabe (Vorschlag oder eigener Wert) */
export interface SpezEigenschaft extends Eigenschaft {
  vorschlag?: Vorschlag;
  angabe?: Angabe & { herkunft: 'vorschlag' | 'bestaetigt' | 'eigen'; quelle: string; richtwert?: boolean };
  /** Nutzer hat die Fläche bewusst der Allgemeintoleranz überlassen */
  bewusstAllgemein?: boolean;
}

const STANDARD_PFADE = ['system', 'profil', 'groesse', 'laenge', 'geo', 'bemassung'];

export function neueSpezifikation(): SpezifikationEinstellungen {
  return { system: '22081', profil: 0.5, groesse: { art: 'tabelle' }, laenge: 'm', geo: 'K', bemassung: 'kette' };
}

export function spezifikationAnlegen(): Partial<Welle> {
  const s = neueSpezifikation();
  return { spezifikation: { ...s, standard: eintraege(s, STANDARD_PFADE) } };
}

/** Kurzschreibweise der Allgemeintoleranz wie im Schriftfeld, z. B. „ISO 2768-mK“ */
export const allgemeinText = (s: Pick<SpezifikationEinstellungen, 'system' | 'profil' | 'groesse' | 'laenge' | 'geo'>) =>
  s.system === '22081'
    ? `ISO 22081 ⌓${s.profil.toLocaleString('de-DE')} A–B C, Größenmaße ${groesseText(s.groesse, s.laenge)}`
    : `ISO 2768-${s.laenge}${s.geo === 'keine' ? '' : s.geo}`;

/** Festlager der Welle: aus der Lagerung, sonst aus dem Entwurf */
export function festlagerStelle(p: Welle): 'A' | 'B' {
  const l = p.lagerung;
  if (l) return l.lastQuelle === 'entwurf' && p.entwurf ? p.entwurf.festlager : l.festlager;
  return p.entwurf?.festlager ?? 'A';
}

export interface SpezifikationsDaten {
  eigenschaften: SpezEigenschaft[];
  /** Lagersitze A und B (gemeinsamer Bezug A–B) */
  lagerA?: ReturnType<typeof lagersitz>;
  lagerB?: ReturnType<typeof lagersitz>;
  /** Schulter, an der das Festlager anliegt (Bezug C): Abschnitt und Seite */
  bezugC?: { abschnittId: string; seite: 'links' | 'rechts'; x: number; d: number };
  festlager: 'A' | 'B';
  fehler?: string;
}

const cache = new WeakMap<object, { s: SpezifikationEinstellungen; e: Welle['entwurf']; l: Welle['lagerung']; v: Welle['verbindungen']; n?: number; d: SpezifikationsDaten }>();

export function spezifikationsDaten(p: Welle): SpezifikationsDaten {
  const g = p.gestaltung;
  const s = p.spezifikation ?? neueSpezifikation();
  const festlager = festlagerStelle(p);
  if (!g || !g.abschnitte.length) return { eigenschaften: [], festlager, fehler: 'Die Spezifikation braucht die Kontur aus der Gestaltung.' };
  const c = cache.get(g);
  if (c && c.s === s && c.e === p.entwurf && c.l === p.lagerung && c.v === p.verbindungen && c.n === p.drehzahl) return c.d;
  const lagerA = lagersitz(p, 'A');
  const lagerB = lagersitz(p, 'B');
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
  const liste = eigenschaften(g.abschnitte, {
    system: s.system,
    profil: s.profil,
    groesse: s.groesse,
    bezugC,
    laenge: s.laenge,
    geo: s.geo,
    bemassung: s.bemassung,
    lagerA: lagerA?.id,
    lagerB: lagerB?.id,
    bohrungen: g.bohrungen,
  });
  const fehler = !lagerA || !lagerB ? 'Für den gemeinsamen Bezug A–B braucht die Gestaltung zwei Lagersitze; ohne sie fehlen die Lauftoleranzen.' : undefined;
  const vs = vorschlaege(p, liste, { A: lagerA?.id, B: lagerB?.id });
  const mit = liste.map((x) => mitAngabe(x, vs.get(x.id), s.angaben?.[x.id]));
  const d: SpezifikationsDaten = { eigenschaften: mit, lagerA, lagerB, bezugC, festlager, fehler };
  cache.set(g, { s, e: p.entwurf, l: p.lagerung, v: p.verbindungen, n: p.drehzahl, d });
  return d;
}

/** Eigenschaft mit Vorschlag und Entscheidung des Nutzers zusammenführen */
function mitAngabe(x: Eigenschaft, v: Vorschlag | undefined, w: AngabeWahl | undefined): SpezEigenschaft {
  if (w?.art === 'allgemein') return { ...x, vorschlag: v, status: x.status === 'funktion' ? 'allgemein' : x.status, bewusstAllgemein: true };
  const nenn = x.nenn;
  // Rauheit: Wert steht in der Gestaltung (Abschnitt.Rz), bestätigt ist er, sobald er dort gesetzt ist
  if (v?.eingabe === 'rz') {
    const ang = liesAngabe(v.wert, v);
    const bestaetigt = /Gestaltung/.test(v.quelle);
    // an Flächen ohne Funktion gilt die allgemeine Oberflächenangabe; ein Vorschlag wird dort nicht aufgedrängt
    if (x.status === 'allgemein' && !bestaetigt) return { ...x, vorschlag: v };
    return { ...x, vorschlag: v, status: x.status === 'funktion' ? 'einzeln' : x.status, angabe: { ...ang, herkunft: bestaetigt ? 'bestaetigt' : 'vorschlag', quelle: v.quelle } };
  }
  if (w?.art === 'eigen') {
    const ang = liesAngabe(w.wert, v ?? { eingabe: x.art === 'durchmesser' ? 'wellenfeld' : 'zahl' }, nenn);
    return { ...x, vorschlag: v, status: 'einzeln', angabe: { ...ang, herkunft: 'eigen', quelle: 'eigene Angabe' } };
  }
  if (!v) return x;
  const ang = liesAngabe(v.wert, v, nenn);
  return {
    ...x,
    vorschlag: v,
    status: x.status === 'funktion' || x.status === 'norm' ? 'einzeln' : x.status,
    // reine Texthinweise (z. B. Geradheit in der Zylinderform enthalten) brauchen keine Bestätigung
    angabe: { ...ang, herkunft: w?.art === 'bestaetigt' || v.eingabe === 'text' ? 'bestaetigt' : 'vorschlag', quelle: v.quelle, richtwert: v.richtwert },
  };
}

/** Vorschläge, die noch nicht bestätigt oder geändert sind */
export const offeneVorschlaege = (d: SpezifikationsDaten) => d.eigenschaften.filter((x) => x.angabe?.herkunft === 'vorschlag');

/** Zusammenfassung für Modulkarte und Ergebnis */
export function spezifikationZahlen(d: SpezifikationsDaten) {
  const e = d.eigenschaften;
  return {
    gesamt: e.length,
    funktion: e.filter((x) => x.status === 'funktion').length,
    einzeln: e.filter((x) => x.status === 'einzeln').length,
    vorschlaege: e.filter((x) => x.angabe?.herkunft === 'vorschlag').length,
    norm: e.filter((x) => x.status === 'norm').length,
    allgemein: e.filter((x) => x.status === 'allgemein').length,
    unbegrenzt: e.filter((x) => x.unbegrenzt).length,
  };
}

/**
 * Ergebnis der Spezifikation: offene Funktionsflächen, ungeprüfte Vorschläge und Widersprüche zwischen den Angaben
 * (wirkungslose Formtoleranz neben Ⓔ, Lauf kleiner als Form, abweichende Passung zur Welle-Nabe-Verbindung, RWDR-Rauheit).
 */
export function spezifikationPruefung(p: Welle, d: SpezifikationsDaten): { kriterien: Kriterium[]; widersprueche: string[] } {
  const e = d.eigenschaften;
  const offen = e.filter((x) => x.status === 'funktion');
  const vorschl = e.filter((x) => x.angabe?.herkunft === 'vorschlag');
  const w: string[] = [];
  const get = (id: string) => e.find((x) => x.id === id);
  const fmt = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 3 });
  for (const a of p.gestaltung?.abschnitte ?? []) {
    const dm = get(`${a.id}:d`)?.angabe;
    const form = get(`${a.id}:rundheit`)?.angabe;
    const lauf = get(`${a.id}:rundlauf`)?.angabe;
    if (dm?.fehler || form?.fehler || lauf?.fehler) w.push(`${a.name}: ${dm?.fehler ?? form?.fehler ?? lauf?.fehler}.`);
    if (dm?.tol !== undefined && dm.text.includes('Ⓔ') && form?.tol !== undefined && form.tol >= dm.tol - 1e-9)
      w.push(`${a.name}: Die Formtoleranz ${fmt(form.tol)} mm ist nicht kleiner als die Maßtoleranz ${fmt(dm.tol)} mm; mit Ⓔ ist sie wirkungslos. Kleiner wählen oder weglassen.`);
    if (form?.tol !== undefined && lauf?.tol !== undefined && lauf.tol < form.tol - 1e-9)
      w.push(`${a.name}: Der Rundlauf ${fmt(lauf.tol)} mm ist kleiner als die Formtoleranz ${fmt(form.tol)} mm. Der Rundlauf schließt die Rundheit ein; die Formtoleranz kleiner wählen.`);
    const dx = get(`${a.id}:d`);
    if (dx?.angabe?.herkunft === 'eigen' && dx.vorschlag && /Pressverband/.test(dx.vorschlag.quelle) && !dx.angabe.text.startsWith(dx.vorschlag.wert))
      w.push(`${a.name}: Die Passung weicht vom Pressverband ab (dort ${dx.vorschlag.wert}); die Rechnung der Welle-Nabe-Verbindung gilt dann nicht mehr.`);
    const rz = get(`${a.id}:rz`)?.angabe;
    if (a.art === 'dichtung' && rz?.tol !== undefined && rz.tol > 5) w.push(`${a.name}: DIN 3760 verlangt an der Lauffläche Rz 1 … 5 µm; angegeben ist Rz ${fmt(rz.tol)}.`);
  }
  const kriterien: Kriterium[] = [
    pruefung('Funktionsflächen einzeln spezifiziert', offen.length === 0, offen.length ? `${offen.length} Eigenschaften ohne Einzelangabe` : 'alle mit Einzelangabe'),
    pruefung('Angaben widerspruchsfrei', w.length === 0, w.length ? `${w.length} Widersprüche` : 'keine Widersprüche'),
  ];
  if (vorschl.length) kriterien.push(pruefung('Vorschläge geprüft', true, `${vorschl.length} Vorschläge noch nicht bestätigt`, true));
  return { kriterien, widersprueche: w };
}

/** Spezifikation eines zylindrischen Mantels für die Realgestalt, mit den Angaben als Text */
export interface MantelAngaben {
  spez: MantelSpez;
  groesse: string;
  form?: string;
  lauf?: string;
}

export function mantelAngaben(d: SpezifikationsDaten, a: Abschnitt, huelle?: boolean): MantelAngaben | undefined {
  if (a.art === 'kegel') return undefined;
  const get = (s: string) => d.eigenschaften.find((x) => x.id === `${a.id}:${s}`);
  const dm = get('d');
  if (!dm) return undefined;
  const ab = dm.angabe?.abmasse;
  const es = ab ? ab[0] : (dm.tol ?? 0);
  const ei = ab ? ab[1] : -(dm.tol ?? 0);
  const mitE = huelle ?? !!dm.angabe?.text.includes('Ⓔ');
  const fx = get('rundheit');
  const lx = get('rundlauf');
  const tWert = (x?: SpezEigenschaft) => (x?.angabe && !x.angabe.fehler ? x.angabe.tol : x?.status === 'allgemein' && !x.unbegrenzt ? x.tol : undefined);
  const ft = tWert(fx);
  const lt = tWert(lx);
  const zyl = fx?.angabe ? fx.angabe.text.startsWith('⌭') : false;
  const gesamt = lx?.angabe ? lx.angabe.text.startsWith('⌰') : false;
  const feld = dm.angabe && !dm.angabe.fehler ? dm.angabe.text.replace(/\s*Ⓔ/, '').replace(/\s*\(.*\)$/, '') : `±${fmtZahl(dm.tol ?? 0)}`;
  return {
    spez: {
      d: a.d,
      es,
      ei,
      huelle: mitE,
      form: ft !== undefined ? { t: ft, art: zyl ? 'zylinder' : 'rund' } : undefined,
      lauf: lt !== undefined ? { t: lt, art: gesamt ? 'gesamt' : 'rund' } : undefined,
    },
    groesse: `Ø${fmtZahl(a.d)} ${feld}${mitE ? ' Ⓔ' : ''}`,
    form: ft !== undefined ? (fx?.angabe?.text ?? `${zyl ? '⌭' : '○'} ${fmtZahl(ft)}`) : undefined,
    lauf: lt !== undefined ? (lx?.angabe?.text ?? `↗ ${fmtZahl(lt)} A–B`) : undefined,
  };
}

const fmtZahl = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 3 });
