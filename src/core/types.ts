import type { Betrieb } from './kollektiv';
/**
 * Gemeinsame Typen des Rechenkerns nach DIN 743-1 bis -3.
 *
 * Einheiten: Längen in mm, Spannungen in N/mm², Kräfte in N, Momente in Nm.
 */

/** Beanspruchungsart: Zug/Druck, Biegung, Torsion */
export type LoadType = 'zd' | 'b' | 't';

/** Werkstoffgruppe; bestimmt die Gleichung für K1(deff) nach DIN 743-2, 6.2 */
export type MaterialGroup =
  | 'baustahl' // unlegierte Baustähle, Feinkornbaustähle (nicht vergütet)
  | 'verguetungsstahl' // Vergütungsstähle im vergüteten Zustand
  | 'einsatzstahl' // Einsatzstähle (außer Cr-Ni-Mo)
  | 'einsatzstahl-crnimo' // Cr-Ni-Mo-Einsatzstähle
  | 'nitrierstahl';

export interface Material {
  /** Kurzname, z. B. "42CrMo4" */
  name: string;
  group: MaterialGroup;
  /** Zugfestigkeit σB(dB) in N/mm² */
  sigmaB: number;
  /** Streckgrenze σS(dB) in N/mm² */
  sigmaS: number;
  /** Optional: experimentell bekannte Wechselfestigkeiten für dB (sonst DIN 743-3, Gl. (1) bis (3)) */
  sigmaZdW?: number;
  sigmaBW?: number;
  tauTW?: number;
}

/** Oberflächenzustand */
export interface Surface {
  /** gemittelte Rautiefe Rz in µm */
  Rz: number;
  /** Einflussfaktor der Oberflächenverfestigung KV (DIN 743-2, Tabelle 4); 1 = keine Verfestigung */
  KV: number;
  /** harte Randschicht (Einsatzhärten, Nitrieren, Induktiv-/Flammhärten) */
  hardLayer: boolean;
  /** Zugfestigkeit der harten Randschicht σBRand in N/mm² (nur für Anrissnachweis, DIN 743-1, 5.3) */
  sigmaBRand?: number;
}

/** Kerbformen, die der Rechenkern kennt */
export type Notch =
  | { kind: 'none' }
  /** Wellenabsatz: D großer Durchmesser, r Übergangsradius; d = Querschnittsdurchmesser */
  | { kind: 'absatz'; D: number; r: number }
  /** Absatz mit Freistich (DIN 743-2, Bild 11): D, r, d = Durchmesser im Freistichgrund */
  | { kind: 'freistich'; D: number; r: number }
  /** umlaufende Rundnut: D Wellendurchmesser, r Kerbradius; d = Kerbgrunddurchmesser */
  | { kind: 'rundnut'; D: number; r: number }
  /** Querbohrung mit Bohrungsdurchmesser dL */
  | { kind: 'querbohrung'; dL: number }
  /** Passfedernut (DIN 743-2, Tabelle 1) */
  | { kind: 'passfeder'; anzahl: 1 | 2 }
  /** Pressverband / Nabensitz (DIN 743-2, Tabelle 1) */
  | { kind: 'pressverband' }
  /** Keilwelle, Kerbzahnwelle, Zahnwelle mit Evolventenverzahnung (DIN 743-2, Bild 1) */
  | { kind: 'keilwelle'; profil: 'keilwelle' | 'kerbzahnwelle' | 'zahnwelle' }
  /** umlaufende Spitzkerbe (DIN 743-2, Bild 2) */
  | { kind: 'spitzkerbe' }
  /** umlaufende Rechtecknut, z. B. Sicherungsringnut (DIN 743-2, Bild 3): D, Nutgrund d, Radius r, Nutbreite m */
  | { kind: 'rechtecknut'; D: number; r: number; m: number }
  /** eigene Formzahlen und bezogene Spannungsgefälle (z. B. aus FEM) */
  | {
      kind: 'formzahl';
      alpha: Record<LoadType, number>;
      G: Record<LoadType, number>;
      /** Umdrehungskerbe? (für γF nach DIN 743-1, Tabelle 2) */
      umlaufend: boolean;
    }
  /** eigene Kerbwirkungszahlen für den Bauteildurchmesser d */
  | { kind: 'kerbwirkungszahl'; beta: Record<LoadType, number>; umlaufend: boolean };

export type NotchKind = Notch['kind'];

/** Belastung eines Querschnitts: Mittelwert, Amplitude und Maximalwert je Beanspruchungsart */
export interface LoadComponent {
  /** Mittelwert (Druck negativ) */
  m: number;
  /** Amplitude (≥ 0) */
  a: number;
  /** Maximalwert für den statischen Nachweis (Betrag) */
  max: number;
}

export interface Loads {
  /** Längskraft Fzd in N */
  F: LoadComponent;
  /** Biegemoment Mb in Nm */
  Mb: LoadComponent;
  /** Torsionsmoment Mt in Nm */
  Mt: LoadComponent;
}

/** Beanspruchungsfall nach DIN 743-1, 4.3 */
export type LoadCase = 1 | 2;

export interface CrossSectionInput {
  /** Bauteildurchmesser im Kerbquerschnitt in mm */
  d: number;
  /** Innendurchmesser (Hohlwelle) in mm, 0 = Vollwelle */
  di: number;
  /** für die Wärmebehandlung maßgebender Durchmesser in mm (meist größter Durchmesser D) */
  deff: number;
  notch: Notch;
  material: Material;
  surface: Surface;
  loads: Loads;
  loadCase: LoadCase;
  /** erforderliche Mindestsicherheit (Standard 1,2) */
  Smin?: number;
  /** optional: Zeitfestigkeit oder Lastkollektiv nach DIN 743-4 */
  betrieb?: Betrieb;
  /** von außen bekannte Fälle, die DIN 743 nicht abdeckt (z. B. Gewinde, innere Kerbe) */
  grenzen?: string[];
}

/** Hinweis oder Warnung zur Berechnung */
export interface Note {
  level: 'info' | 'warn';
  text: string;
  /** Fall außerhalb des Geltungsbereichs der Norm: Ergebnis nur Anhalt, genauer z. B. mit FEM */
  ausserhalb?: boolean;
}
