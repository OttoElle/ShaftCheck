/**
 * Beispielwelle für die Startseite: Ritzelwelle mit Entwurf, Gestaltung, Lagern, einer Passfeder, Verformung und einem Querschnitt,
 * damit jedes Modul einmal gefüllt zu sehen ist. Die Lagerdaten sind Katalogwerte gängiger Lager (Rillenkugellager als Festlager, Zylinderrollenlager als Loslager).
 */
import { beispielBasis, type Welle } from './model';
import { lagerungAnlegen } from './lagerModel';
import { verformungAnlegen } from './verformungModel';
import { momentLasten, verbindungAnLast, verbindungStandard } from './passfederModel';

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
  const ritzel = momentLasten(p).find((x) => x.art === 'zahnrad');
  if (ritzel) {
    const v = verbindungAnLast(p, ritzel);
    p = { ...p, verbindungen: [{ ...v, standard: verbindungStandard(v), fortschritt: 3 }] };
  }
  return { ...p, ...verformungAnlegen(p) };
}
