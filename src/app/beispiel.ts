/**
 * Beispielwelle für die Startseite als Musterlösung: Ritzelwelle mit Entwurf, Gestaltung, Lagern, Passfedern an Kupplung
 * und Ritzel, Verformung und Querschnitten an den Stellen mit der kleinsten vorläufigen Sicherheit. Alle Standardwerte
 * sind bestätigt, damit das Beispiel zeigt, wie eine abgeschlossene Welle aussieht. Die Lagerdaten sind Katalogwerte
 * gängiger Lager (Rillenkugellager als Festlager, Zylinderrollenlager als Loslager).
 */
import { beispielBasis, kerbstellenStatus, querschnittAusKerbstelle, type Welle } from './model';
import { lagerungAnlegen } from './lagerModel';
import { verformungAnlegen } from './verformungModel';
import { momentLasten, verbindungAnLast, verbindungStandard } from './passfederModel';
import { ohne, type Standardwerte } from './standard';

/** Anzahl der nachgewiesenen Kerbstellen: die mit der kleinsten vorläufigen Sicherheit */
const NACHWEISE = 3;

/** alle Standardwerte als geprüft markieren */
function bestaetigt<T extends { standard?: Standardwerte }>(o: T): T {
  return { ...o, standard: ohne(o.standard, Object.keys(o.standard ?? {}).filter((k) => !k.startsWith('~'))) };
}

export function beispielWelle(): Welle {
  let p: Welle = { ...beispielBasis(), drehzahl: 500 };
  const lp = lagerungAnlegen(p);
  const l = lp.lagerung!;
  p = {
    ...p,
    ...lp,
    lagerung: {
      ...l,
      rechnung: 'erweitert',
      A: { ...l.A, bezeichnung: '6207', D: 72, B: 17, C: 27000, C0: 15300, Cu: 655 },
      B: { ...l.B, bauart: 'zylinderrollen', bezeichnung: 'NU 205', D: 52, B: 15, C: 28600, C0: 27000, Cu: 3350 },
      fortschritt: 4,
    },
  };
  // Passfedern an Ritzel und Kupplung
  p = {
    ...p,
    verbindungen: momentLasten(p).map((last) => {
      const v = verbindungAnLast(p, last);
      return { ...v, standard: verbindungStandard(v), fortschritt: 3 };
    }),
  };
  p = { ...p, ...verformungAnlegen(p) };
  // Querschnitte an den kritischsten Kerbstellen (statt des einen Querschnitts der Basis)
  const ohneQ = { ...p, querschnitte: [] };
  const kritisch = kerbstellenStatus(ohneQ)
    .filter((st) => st.k.art !== 'glatt' && st.s !== undefined)
    .sort((a, b) => a.s! - b.s!)
    .slice(0, NACHWEISE)
    .sort((a, b) => a.k.x - b.k.x);
  const querschnitte = kritisch.map((st, i) => ({ ...querschnittAusKerbstelle(ohneQ, st.k, i + 1), fortschritt: 3 }));
  p = { ...p, querschnitte };
  return bestaetigt({
    ...p,
    nachweis: bestaetigt(p.nachweis),
    entwurf: p.entwurf && bestaetigt(p.entwurf),
    lagerung: p.lagerung && bestaetigt(p.lagerung),
    verbindungen: p.verbindungen?.map(bestaetigt),
    verformung: p.verformung && bestaetigt(p.verformung),
    querschnitte: p.querschnitte.map(bestaetigt),
  });
}
