/**
 * Prüfstellen aller Module nach einem Muster: Kennung, Name, Status und Auslastung (maßgebende Sicherheit
 * bezogen auf ihren Sollwert, 1 = gerade erfüllt). Modulkarten, Modulseiten und Bericht lesen nur diese Liste.
 */
import { kontur, pruefeRwdr } from '../core';
import { massgebendesKriterium, rwdrKriterien, type Kriterium } from './kriterien';
import { lagerErgebnis, lagerKriterien, lagerStandardPasst } from './lagerModel';
import { berechne, drehzahlNoetig, kerbstellenStatus, querschnittKriterien, querschnittListe, welleSichtbar, type Welle } from './model';
import type { Modul } from './navigation';
import { rechneVerbindung, verbindungen, verbindungStandardPasst } from './passfederModel';
import { offeneStandards } from './SectionEditor';
import { offeneStandardKeys } from './standard';
import type { PruefStatus } from './labels';
import { drehzahlKriterien, verformungKriterien, verformungsDaten, verformungStandardPasst } from './verformungModel';
export { STATUS_TEXT, type PruefStatus } from './labels';


export interface Pruefstelle {
  modul: Extract<Modul, 'grunddaten' | 'lagerung' | 'verbindungen' | 'gestaltung' | 'verformung' | 'nachweis'>;
  /** Kennung wie in der App (K1, Q1, Lager A, V1, D1, F1) */
  kennung: string;
  name: string;
  status: PruefStatus;
  /** maßgebende Auslastung (Soll / Ist), > 1 nicht erfüllt */
  auslastung?: number;
  /** maßgebendes Kriterium */
  kriterium?: string;
  offeneStandards: number;
  fehler?: string;
}

/** Auslastung und Kriterium des maßgebenden Kriteriums */
function ausKriterien(k: Kriterium[]): { auslastung?: number; kriterium?: string } {
  const m = massgebendesKriterium(k);
  return { auslastung: m?.auslastung, kriterium: m?.name };
}

function status(fehler: string | undefined, ok: boolean | undefined, offen: number): PruefStatus {
  if (fehler || ok === undefined) return 'unvollstaendig';
  if (!ok) return 'nicht';
  return offen > 0 ? 'standard' : 'erfuellt';
}

export function querschnittPruefstellen(p: Welle): Pruefstelle[] {
  return querschnittListe(p).map(({ q, w, kennung }) => {
    const { result, fehler, unbelastet } = berechne(p, q);
    const offen = offeneStandards(p, q).reduce((a, b) => a + b, 0);
    const basis = { modul: 'nachweis' as const, kennung, name: w.name, offeneStandards: offen };
    if (unbelastet) return { ...basis, status: 'unbelastet' as const, fehler: 'unbelastet, kein Nachweis nötig' };
    if (!result || fehler) return { ...basis, status: 'unvollstaendig' as const, fehler: fehler ?? 'unvollständig' };
    // rechnerisch erfüllt, aber außerhalb von DIN 743: kein grünes Licht
    const st = status(undefined, result.ok, offen);
    return { ...basis, ...ausKriterien(querschnittKriterien(result)), status: st !== 'nicht' && result.nichtAbgedeckt.length ? 'nichtAbgedeckt' : st };
  });
}

/**
 * Knappe Stellen der Gestaltung ohne Querschnitt (vorab S < 1,5·S_min): Solange sie fehlen, ist der Nachweis
 * unvollständig. Die Auslastung ist die der Vorprüfung, damit „maßgebend“ nicht auf eine weniger kritische Stelle zeigt.
 */
export function offenePruefstellen(p: Welle): Pruefstelle[] {
  const Smin = p.nachweis.Smin;
  return kerbstellenStatus(p)
    .filter((st) => !st.q && (st.status === 'nicht' || st.status === 'kritisch'))
    .map((st) => ({
      modul: 'nachweis' as const,
      kennung: st.kennung,
      name: st.k.name,
      status: 'unvollstaendig' as const,
      auslastung: st.s !== undefined ? Smin / st.s : undefined,
      kriterium: st.s !== undefined ? 'vorab S' : undefined,
      offeneStandards: 0,
      fehler: st.s !== undefined ? `kein Querschnitt, vorab S = ${st.s.toLocaleString('de-DE', { maximumFractionDigits: 2 })}` : 'kein Querschnitt',
    }));
}

/**
 * Grunddaten als Prüfstelle, nur wenn etwas offen ist: fehlende Drehzahl (wenn ein Modul sie braucht) oder ungeprüfte
 * Standardwerte. Werkstoff, K_V usw. gelten für alle Querschnitte, deshalb zählen sie zum Gesamtstatus.
 */
export function grunddatenPruefstellen(p: Welle): Pruefstelle[] {
  const offen = offeneStandardKeys(p.standard, p, (k) => welleSichtbar(p, k)).length;
  const basis = { modul: 'grunddaten' as const, kennung: 'W', name: 'Grunddaten', offeneStandards: offen };
  if (!p.drehzahl && drehzahlNoetig(p)) return [{ ...basis, status: 'unvollstaendig', fehler: 'Drehzahl fehlt' }];
  return offen ? [{ ...basis, status: 'standard', fehler: `${offen} Standardwert${offen === 1 ? '' : 'e'} offen` }] : [];
}

export function lagerPruefstellen(p: Welle): Pruefstelle[] {
  const l = p.lagerung;
  if (!l) return [];
  const r = lagerErgebnis(p);
  const offen = offeneStandardKeys(l.standard, l, lagerStandardPasst(p, l)).length;
  return (['A', 'B'] as const).map((k) => {
    const basis = { modul: 'lagerung' as const, kennung: `Lager ${k}`, name: l[k].bezeichnung || `Lager ${k}`, offeneStandards: offen };
    if (!r || r.fehler) return { ...basis, status: 'unvollstaendig' as const, fehler: r?.fehler ?? 'unvollständig' };
    const s = r[k];
    return { ...basis, ...ausKriterien(lagerKriterien(r, k)), status: status(undefined, s.okLeben && s.okStatisch, offen) };
  });
}

export function verbindungPruefstellen(p: Welle): Pruefstelle[] {
  return verbindungen(p).map(({ v, el }, i) => {
    const r = rechneVerbindung(p, v, el);
    const offen = offeneStandardKeys(v.standard, v, verbindungStandardPasst(p, v, el)).length;
    return {
      modul: 'verbindungen' as const,
      kennung: `V${i + 1}`,
      name: v.name,
      offeneStandards: offen,
      status: status(r.fehler, r.ok, offen),
      ...ausKriterien(r.kriterien ?? []),
      fehler: r.fehler,
    };
  });
}

export function rwdrPruefstellen(p: Welle): Pruefstelle[] {
  const g = p.gestaltung;
  if (!g) return [];
  const n = p.drehzahl;
  return kontur(g.abschnitte)
    .filter((s) => s.abschnitt.art === 'dichtung' && s.abschnitt.rwdr)
    .map(({ abschnitt: a }, i) => {
      const basis = { modul: 'gestaltung' as const, kennung: `D${i + 1}`, name: a.name, offeneStandards: 0 };
      if (!n) return { ...basis, status: 'unvollstaendig' as const, fehler: 'Drehzahl fehlt in den Grunddaten' };
      const k = rwdrKriterien(pruefeRwdr(a.rwdr!, a.d, n, a.l));
      return { ...basis, ...ausKriterien(k), status: status(undefined, k.every((x) => x.ok), 0) };
    });
}

/** Verformung (F1) und biegekritische Drehzahl (F2) */
export function verformungPruefstellen(p: Welle): Pruefstelle[] {
  const v = p.verformung;
  if (!v) return [];
  const d = verformungsDaten(p);
  const offen = offeneStandardKeys(v.standard, v, verformungStandardPasst(v)).length;
  const stelle = (kennung: string, name: string, k: Kriterium[], fehler: string | undefined): Pruefstelle => {
    const basis = { modul: 'verformung' as const, kennung, name, offeneStandards: offen };
    if (fehler) return { ...basis, status: 'unvollstaendig', fehler };
    return { ...basis, ...ausKriterien(k), status: status(undefined, k.every((x) => x.ok), offen) };
  };
  return [
    stelle('F1', 'Verformung', verformungKriterien(p, d), d.fehler ?? (d.mitLasten ? undefined : 'Lasten fehlen (Entwurf)')),
    stelle('F2', 'Biegekritische Drehzahl', drehzahlKriterien(p, d), d.fehler ?? (p.drehzahl ? undefined : 'Drehzahl fehlt in den Grunddaten')),
  ];
}

/** alle Prüfstellen der Welle in Modulreihenfolge */
export function pruefstellen(p: Welle): Pruefstelle[] {
  return [...grunddatenPruefstellen(p), ...lagerPruefstellen(p), ...verbindungPruefstellen(p), ...rwdrPruefstellen(p), ...verformungPruefstellen(p), ...querschnittPruefstellen(p), ...offenePruefstellen(p)];
}

/** Zusammenfassung mehrerer Prüfstellen: schlechtester Status und höchste Auslastung */
export function zusammenfassung(liste: Pruefstelle[]): { n: number; status?: PruefStatus; anzahl: number; auslastung?: number; massgebend?: Pruefstelle } {
  const rang: PruefStatus[] = ['unvollstaendig', 'nicht', 'nichtAbgedeckt', 'standard', 'erfuellt', 'unbelastet'];
  const st = rang.find((s) => liste.some((x) => x.status === s));
  const mitWert = liste.filter((x) => x.auslastung !== undefined && Number.isFinite(x.auslastung));
  const werte = mitWert.map((x) => x.auslastung!);
  const massgebend = mitWert.reduce<Pruefstelle | undefined>((m, x) => (!m || x.auslastung! > m.auslastung! ? x : m), undefined);
  return {
    n: liste.length,
    status: st,
    anzahl: st ? liste.filter((x) => x.status === st).length : 0,
    auslastung: werte.length ? Math.max(...werte) : undefined,
    massgebend,
  };
}

/**
 * Status der K- und G-Tags (Skizzen, Kerbstellentabelle): Stellen mit Querschnitt zeigen den Status ihrer Prüfstelle,
 * solche ohne Querschnitt den der Vorprüfung, gestrichelt: vorab-nicht (S < S_min), kritisch (knapp), vorab-na (DIN 743
 * deckt die Stelle nicht ab) oder offen. Gleiche Farben wie die Status-Etiketten.
 */
export type TagStatus = PruefStatus | 'vorab-nicht' | 'kritisch' | 'vorab-na' | 'offen';

export function kerbTagStatus(p: Welle): (ReturnType<typeof kerbstellenStatus>[number] & { tag: TagStatus; pruefstelle?: Pruefstelle })[] {
  const liste = querschnittListe(p);
  const stellen = querschnittPruefstellen(p);
  const jeQ = new Map(liste.map(({ q }, i) => [q.id, stellen[i]]));
  return kerbstellenStatus(p).map((st) => {
    const ps = st.q ? jeQ.get(st.q.id) : undefined;
    const vorab: TagStatus = st.status === 'nicht' ? 'vorab-nicht' : st.nichtAbgedeckt.length ? 'vorab-na' : st.status === 'kritisch' ? 'kritisch' : 'offen';
    return { ...st, tag: ps ? ps.status : st.status === 'angelegt' ? 'unvollstaendig' : vorab, pruefstelle: ps };
  });
}
