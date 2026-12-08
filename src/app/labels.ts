import type { LoadType, Notch, NotchKind } from '../core';
import type { Verlauf, Zeitverlauf } from './model';

export interface KerbInfo {
  kind: NotchKind;
  label: string;
  beschreibung: string;
  quelle: string;
}

export const KERBEN: KerbInfo[] = [
  { kind: 'absatz', label: 'Wellenabsatz', beschreibung: 'Übergang von D auf d mit Radius r, z. B. an Lagersitzen und Zahnradschultern.', quelle: 'DIN 743-2, 5.2.1' },
  { kind: 'freistich', label: 'Absatz mit Freistich', beschreibung: 'Absatz mit Freistich nach DIN 509; d ist der Durchmesser im Freistichgrund.', quelle: 'DIN 743-2, 5.2.2' },
  { kind: 'rundnut', label: 'Umlaufende Rundnut', beschreibung: 'Ringförmige Nut mit Kerbradius r; d ist der Kerbgrunddurchmesser.', quelle: 'DIN 743-2, 5.2.1' },
  { kind: 'rechtecknut', label: 'Sicherungsringnut', beschreibung: 'Umlaufende Rechtecknut, z. B. für Sicherungsringe nach DIN 471; d ist der Nutgrunddurchmesser.', quelle: 'DIN 743-2, 4.2.4' },
  { kind: 'passfeder', label: 'Passfedernut', beschreibung: 'Passfederverbindung, Nachweis am Ende des Nabensitzes.', quelle: 'DIN 743-2, Tabelle 1' },
  { kind: 'pressverband', label: 'Pressverband', beschreibung: 'Nabensitz mit Übermaß, Nachweis am Ende des Nabensitzes.', quelle: 'DIN 743-2, Tabelle 1' },
  { kind: 'keilwelle', label: 'Keil-/Zahnwelle', beschreibung: 'Keilwelle, Kerbzahnwelle oder Zahnwelle mit Evolventenverzahnung; d ist der Fußkreisdurchmesser.', quelle: 'DIN 743-2, 4.2.2' },
  { kind: 'querbohrung', label: 'Querbohrung', beschreibung: 'Radiale Bohrung durch die Welle, z. B. für Stifte oder Schmierung.', quelle: 'DIN 743-2, 5.2.3' },
  { kind: 'spitzkerbe', label: 'Spitzkerbe', beschreibung: 'Umlaufende V-Kerbe (60°), z. B. Gewindeauslauf.', quelle: 'DIN 743-2, 4.2.3' },
  { kind: 'none', label: 'Glatte Welle', beschreibung: 'Ungekerbter Querschnitt, nur Größen- und Oberflächeneinfluss.', quelle: 'DIN 743-1' },
  { kind: 'formzahl', label: 'Eigene Formzahlen', beschreibung: 'Formzahlen α und Spannungsgefälle G′ aus anderer Quelle (z. B. FEM).', quelle: 'DIN 743-2, 4.3.2' },
  { kind: 'kerbwirkungszahl', label: 'Eigene Kerbwirkungszahlen', beschreibung: 'Kerbwirkungszahlen β für den Bauteildurchmesser aus anderer Quelle.', quelle: 'DIN 743-2, 4.1' },
];

export const kerbLabel = (k: NotchKind) => KERBEN.find((x) => x.kind === k)?.label ?? k;

export function standardKerbe(kind: NotchKind, d: number, alt: Notch): Notch {
  const D = 'D' in alt ? alt.D : Math.round(d * 1.2);
  switch (kind) {
    case 'none':
    case 'pressverband':
    case 'spitzkerbe':
      return { kind };
    case 'absatz':
    case 'freistich':
    case 'rundnut':
      return { kind, D, r: 'r' in alt ? alt.r : 2 };
    case 'rechtecknut':
      return { kind, D: 'D' in alt ? alt.D : d + 2, r: 0.2, m: 1.6 };
    case 'querbohrung':
      return { kind, dL: Math.round(d * 0.15) };
    case 'passfeder':
      return { kind, anzahl: 1 };
    case 'keilwelle':
      return { kind, profil: 'zahnwelle' };
    case 'formzahl':
      return { kind, alpha: { zd: 2, b: 2, t: 1.6 }, G: { zd: 1, b: 1, t: 0.5 }, umlaufend: true };
    case 'kerbwirkungszahl':
      return { kind, beta: { zd: 1.8, b: 1.8, t: 1.4 }, umlaufend: false };
  }
}

export const BEANSPRUCHUNG: Record<LoadType, string> = { zd: 'Zug/Druck', b: 'Biegung', t: 'Torsion' };

/** zeitlicher Verlauf einer Last über eine Periode; gleiche Begriffe in Entwurf, Verbindungen und Nachweis */
export const ZEIT_LABEL: Record<Zeitverlauf, string> = {
  statisch: 'statisch',
  schwellend: 'schwellend 0 … max',
  wechselnd: 'wechselnd ±max',
};

export const VERLAEUFE: { v: Verlauf; label: string; hilfe: string }[] = [
  { v: 'keine', label: 'keine', hilfe: 'Diese Belastung tritt nicht auf.' },
  { v: 'statisch', label: 'statisch', hilfe: 'Konstante Last (nur Mittelwert), z. B. Torsion bei konstantem Drehmoment.' },
  { v: 'umlaufend', label: 'Umlaufbiegung', hilfe: 'Ruhende Kraft an drehender Welle: das Moment wirkt als reine Wechselbelastung.' },
  { v: 'wechselnd', label: ZEIT_LABEL.wechselnd, hilfe: 'Last schwankt zwischen −Wert und +Wert (Mittelwert 0).' },
  { v: 'schwellend', label: ZEIT_LABEL.schwellend, hilfe: 'Last schwankt zwischen 0 und Wert.' },
  { v: 'allgemein', label: 'Mittelwert ± Amplitude', hilfe: 'Allgemeiner Verlauf, Mittelwert und Amplitude getrennt eingeben.' },
];

/** Status einer Prüfstelle, in allen Modulen gleich */
export type PruefStatus = 'unvollstaendig' | 'nicht' | 'nichtAbgedeckt' | 'standard' | 'erfuellt' | 'unbelastet';

export const STATUS_TEXT: Record<PruefStatus, string> = {
  unvollstaendig: 'unvollständig',
  nicht: 'nicht erfüllt',
  nichtAbgedeckt: 'nicht abgedeckt',
  standard: 'Standardwerte offen',
  erfuellt: 'erfüllt',
  unbelastet: 'unbelastet',
};
