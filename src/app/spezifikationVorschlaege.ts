/**
 * Vorschläge für Einzelangaben im Modul Spezifikation, aus der Funktion der Fläche und aus den anderen Modulen:
 * Lagersitze aus der Lagerung (Roloff/Matek TB 14-8), Pressverband und Passfeder aus den Welle-Nabe-Verbindungen,
 * Dichtungslaufflächen aus DIN 3760, Rauheit aus dem Festigkeitsnachweis. Werte ohne Normquelle sind Richtwerte.
 */
import {
  bohrungsfeld,
  feldZerlegen,
  grundtoleranz,
  lagersitzKlasse,
  passfederFuer,
  passfederT1Abmass,
  rwdrRundlauf,
  wellenfeld,
  type Abschnitt,
  type Eigenschaft,
  type LagerBauart,
} from '../core';
import { fmt } from './format';
import { rauheitAbschnitt, type Welle } from './model';
import { verbindungen } from './passfederModel';

/** Wie eine Angabe eingegeben und gelesen wird */
export type EingabeArt = 'wellenfeld' | 'nutfeld' | 'zahl' | 'rz' | 'text';

export interface Vorschlag {
  /** Eingabewert, z. B. „k5“, „P9“, „0,006“, „3,2“ */
  wert: string;
  eingabe: EingabeArt;
  /** Symbol und Zusatz der Zeichnungsangabe (Toleranzrahmen), z. B. „↗“ und „A–B“ */
  symbol?: string;
  bezug?: string;
  /** Hüllbedingung Ⓔ (nur Größenmaße) */
  huelle?: boolean;
  quelle: string;
  /** Richtwert ohne Normquelle: vor Übernahme prüfen */
  richtwert?: boolean;
}

/** gelesene Angabe: Text für die Zeichnung, Toleranz in mm (Zonenbreite bzw. Feldbreite), Abmaße in mm */
export interface Angabe {
  text: string;
  tol?: number;
  abmasse?: [number, number];
  fehler?: string;
}

const zahl = (s: string) => Number(s.trim().replace(',', '.'));
const mm = (um: number) => um / 1000;
const ab = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${fmt(Math.abs(x), 3)}`;

/** Angabe aus Eingabewert und Art lesen; nenn ist das Nennmaß (Durchmesser bzw. Nutbreite) */
export function liesAngabe(wert: string, v: Pick<Vorschlag, 'eingabe' | 'symbol' | 'bezug' | 'huelle'>, nenn?: number): Angabe {
  const w = wert.trim();
  if (v.eingabe === 'wellenfeld' || v.eingabe === 'nutfeld') {
    if (!nenn) return { text: w };
    let f;
    if (v.eingabe === 'wellenfeld') {
      const z = feldZerlegen(w);
      f = z ? wellenfeld(z.abmass, z.grad, nenn) : undefined;
    } else {
      const m = /^(H|JS|N|P)(\d{1,2})$/.exec(w);
      f = m ? bohrungsfeld(m[1] as 'H' | 'JS' | 'N' | 'P', Number(m[2]), nenn) : undefined;
    }
    if (!f) return { text: w, fehler: `Toleranzfeld „${w}“ für ${fmt(nenn)} mm nicht bekannt` };
    const o = mm(f.oben);
    const u = mm(f.unten);
    return { text: `${w}${v.huelle ? ' Ⓔ' : ''} (${ab(o)}/${ab(u)})`, tol: o - u, abmasse: [o, u] };
  }
  if (v.eingabe === 'zahl' || v.eingabe === 'rz') {
    const t = zahl(w);
    if (!(t > 0)) return { text: w, fehler: 'Bitte eine Zahl größer 0 eingeben' };
    if (v.eingabe === 'rz') return { text: `Rz ${fmt(t, 2)}`, tol: t };
    return { text: `${v.symbol ?? ''} ${fmt(t, 3)}${v.bezug ? ` ${v.bezug}` : ''}`.trim(), tol: t };
  }
  return { text: w };
}

const it = (grad: number, d: number) => mm(grundtoleranz(grad, d));
const tz = (t: number) => String(Math.max(Math.round(t * 1000) / 1000, 0.001)).replace('.', ',');

/** Abschnitt, in dem ein Element der Gestaltung liegt */
const abschnittMit = (abschnitte: Abschnitt[], elementId?: string) => (elementId ? abschnitte.find((a) => a.elemente.some((e) => e.id === elementId)) : undefined);

/** Vorschläge je Eigenschaft (Schlüssel = Eigenschafts-id) */
export function vorschlaege(p: Welle, liste: Eigenschaft[], lager: { A?: string; B?: string }): Map<string, Vorschlag> {
  const out = new Map<string, Vorschlag>();
  const g = p.gestaltung;
  if (!g) return out;
  const abschnitt = new Map(g.abschnitte.map((a) => [a.id, a]));
  const bauart = (id: string): { b: LagerBauart; aus: string } | undefined => {
    const k = id === lager.A ? 'A' : id === lager.B ? 'B' : undefined;
    if (!k) return undefined;
    return p.lagerung ? { b: p.lagerung[k].bauart, aus: 'Lagerung' } : { b: 'rillenkugel', aus: 'angenommen: Rillenkugellager' };
  };
  // Welle-Nabe-Verbindungen je Abschnitt
  const pv = new Map<string, string>();
  const pf = new Set<string>();
  for (const { v } of verbindungen(p)) {
    const a = abschnittMit(g.abschnitte, v.elementId) ?? (v.abschnittId ? abschnitt.get(v.abschnittId) : undefined);
    if (!a) continue;
    if (v.art === 'pressverband' && v.pv.passung === 'iso') pv.set(a.id, v.pv.wellenfeld);
    if (v.art === 'passfeder') pf.add(a.id);
  }

  for (const x of liste) {
    const a = x.abschnittId ? abschnitt.get(x.abschnittId) : undefined;
    if (!a) continue;
    const id = x.id;
    const d = a.d;
    const lb = bauart(a.id);
    const art = a.art;
    // Durchmesser
    if (id === `${a.id}:d` && x.status === 'funktion') {
      if (art === 'lagersitz' && lb) {
        const k = lagersitzKlasse(lb.b, d);
        if (k) out.set(id, { wert: k, eingabe: 'wellenfeld', huelle: true, quelle: `Umfangslast, mittlere Belastung; Roloff/Matek TB 14-8 (${lb.aus})` });
      } else if (pv.has(a.id)) out.set(id, { wert: pv.get(a.id)!, eingabe: 'wellenfeld', huelle: true, quelle: 'Passung aus der Welle-Nabe-Verbindung (Pressverband)' });
      else if (art === 'dichtung') out.set(id, { wert: 'h11', eingabe: 'wellenfeld', quelle: 'DIN 3760, Lauffläche der Welle' });
      else if (art === 'nabensitz' || art === 'wellenende')
        out.set(id, { wert: d <= 50 ? 'k6' : 'm6', eingabe: 'wellenfeld', huelle: true, quelle: pf.has(a.id) ? 'Übergangspassung für Naben mit Passfeder (Richtwert)' : 'Übergangspassung für Naben (Richtwert)', richtwert: true });
    }
    // Form: Zylinderform, Geradheit darin enthalten
    else if (id === `${a.id}:rundheit` && x.status === 'funktion') {
      if (art === 'dichtung') out.set(id, { wert: tz(it(8, d) / 2), eingabe: 'zahl', symbol: '○', quelle: 'Richtwert IT8/2; DIN 3760 begrenzt den Rundlauf', richtwert: true });
      else out.set(id, { wert: tz(it(art === 'lagersitz' ? 5 : 6, d) / 2), eingabe: 'zahl', symbol: '⌭', quelle: art === 'lagersitz' ? 'Zylinderform IT5/2 für Lager der Normaltoleranz (Richtwert der Lagerhersteller)' : 'Zylinderform IT6/2 (Richtwert)', richtwert: true });
    } else if (id === `${a.id}:geradheit` && x.status === 'funktion') {
      out.set(id, { wert: 'in der Zylinderform enthalten', eingabe: 'text', quelle: 'Die Zylinderform begrenzt auch die Geradheit der Mantellinien' });
    }
    // Lauf zu A–B
    else if (id === `${a.id}:rundlauf` && x.status === 'funktion') {
      if (art === 'dichtung' && p.drehzahl) out.set(id, { wert: tz(rwdrRundlauf(p.drehzahl)), eingabe: 'zahl', symbol: '↗', bezug: 'A–B', quelle: `DIN 3760, Bild 8 bei n = ${fmt(p.drehzahl, 0)} 1/min` });
      else if (art === 'lagersitz') out.set(id, { wert: tz(it(5, d)), eingabe: 'zahl', symbol: '⌰', bezug: 'A–B', quelle: 'Gesamtrundlauf IT5 (Richtwert der Lagerhersteller)', richtwert: true });
      else out.set(id, { wert: tz(it(6, d)), eingabe: 'zahl', symbol: '↗', bezug: 'A–B', quelle: art === 'nabensitz' ? 'Rundlauf IT6 (Richtwert; bei Zahnrädern an die Verzahnungsqualität anpassen)' : 'Rundlauf IT6 (Richtwert)', richtwert: true });
    }
    // Anlageschultern: Planlauf
    else if (/:schulter-(links|rechts)$/.test(id) && x.status === 'funktion') {
      const links = id.endsWith('links');
      const i = g.abschnitte.indexOf(a);
      const nb = g.abschnitte[i + (links ? -1 : 1)];
      const lagerSchulter = nb && (nb.id === lager.A || nb.id === lager.B);
      const dn = nb?.d ?? d;
      out.set(id, { wert: tz(it(lagerSchulter ? 5 : 6, dn)), eingabe: 'zahl', symbol: '↗', bezug: 'A–B', quelle: lagerSchulter ? 'Planlauf IT5 der Anlageschulter (Richtwert der Lagerhersteller)' : 'Planlauf IT6 der Anlageschulter (Richtwert)', richtwert: true });
    }
    // Passfedernut
    else if (id.endsWith(':b') && x.element === 'Passfedernut') out.set(id, { wert: 'P9', eingabe: 'nutfeld', quelle: 'DIN 6885-1, fester Sitz (leichter Sitz: N9)' });
    else if (id.endsWith(':t1') && x.element === 'Passfedernut') {
      const pm = passfederFuer(d);
      if (pm) out.set(id, { wert: `+${tz(passfederT1Abmass(pm.b))}`, eingabe: 'text', quelle: 'DIN 6885-1, Tabelle 1' });
    } else if (id.endsWith(':sym') && x.element === 'Passfedernut') {
      const pm = passfederFuer(d);
      if (pm) out.set(id, { wert: tz(it(9, pm.b)), eingabe: 'zahl', symbol: '⌯', bezug: 'A–B', quelle: 'Symmetrie IT9 der Nutbreite (Richtwert)', richtwert: true });
    }
    // Sicherungsringnut
    else if (x.element === 'Sicherungsringnut' && (id.endsWith(':d2') || id.endsWith(':m')))
      out.set(id, { wert: id.endsWith(':m') ? 'H13' : 'nach DIN 471, Tabelle 1', eingabe: id.endsWith(':m') ? 'nutfeld' : 'text', quelle: 'DIN 471' });
    // Rauheit: gleicher Wert wie im Festigkeitsnachweis
    else if (id === `${a.id}:rz`) out.set(id, { wert: fmt(rauheitAbschnitt(a), 2), eingabe: 'rz', quelle: a.Rz !== undefined ? 'Rautiefe aus der Gestaltung, auch im Festigkeitsnachweis' : 'übliche Rautiefe für diese Abschnittsart, auch im Festigkeitsnachweis' });
  }
  return out;
}
