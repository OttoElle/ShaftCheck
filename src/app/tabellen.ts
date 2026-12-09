/**
 * Auswahltabellen für Faktoren, die man sonst aus Tabellenbüchern abliest.
 */
import type { Wertetabelle } from './ui';

/** Anwendungsfaktor KA, Richtwerte wie in DIN 3990-6 bzw. ISO 6336-6 (Anhang) */
export const KA_TABELLE: Wertetabelle = {
  titel: 'Anwendungsfaktor KA',
  ecke: 'Antriebsmaschine ↓ / Arbeitsmaschine →',
  spalten: [
    { label: 'gleichmäßig', sub: 'Generator, Lüfter, gleichmäßig beschickter Förderer' },
    { label: 'mäßige Stöße', sub: 'ungleichmäßig beschickter Förderer, Hubwerk, Werkzeugmaschine' },
    { label: 'mittlere Stöße', sub: 'Mehrzylinder-Kolbenpumpe, Mischer, Rührwerk' },
    { label: 'starke Stöße', sub: 'Einzylinder-Kolbenpumpe, Presse, Brecher, Walzwerk' },
  ],
  zeilen: [
    { label: 'gleichmäßig', sub: 'Elektromotor, Dampf- oder Gasturbine', werte: [1.0, 1.25, 1.5, 1.75] },
    { label: 'leichte Stöße', sub: 'Hydro- oder Elektromotor mit häufigem Anlauf', werte: [1.1, 1.35, 1.6, 1.85] },
    { label: 'mäßige Stöße', sub: 'Mehrzylinder-Verbrennungsmotor', werte: [1.25, 1.5, 1.75, 2.0] },
    { label: 'starke Stöße', sub: 'Einzylinder-Verbrennungsmotor', werte: [1.5, 1.75, 2.0, 2.25] },
  ],
  hinweis: 'Richtwerte. Bei starken Stößen auch höhere Werte, wenn Erfahrungen oder Messungen dafür sprechen.',
  quelle: 'Richtwerte nach DIN 3990-6 / ISO 6336-6; vgl. Roloff/Matek TB 3-4.',
};

/** Einflussfaktor der Oberflächenverfestigung KV, Richtwerte nach DIN 743-2, Tabelle 4 */
export const KV_TABELLE: Wertetabelle = {
  titel: 'Oberflächenverfestigung KV (Richtwerte)',
  ecke: 'Verfahren',
  spalten: [
    { label: 'd = 8 … 25 mm', sub: 'Zeile a' },
    { label: 'd = 25 … 40 mm', sub: 'Zeile a' },
    { label: 'd = 8 … 25 mm', sub: 'Zeile b' },
    { label: 'd = 25 … 40 mm', sub: 'Zeile b' },
  ],
  zeilen: [
    { label: 'ohne Behandlung', werte: [1, 1, 1, 1] },
    { label: 'Nitrieren', sub: 'Nht 0,1 … 0,4 mm, 700 … 1000 HV10', werte: [[1.15, 1.25], [1.1, 1.15], [1.5, 2.5], [1.2, 2.0]] },
    { label: 'Einsatzhärten', sub: 'Eht 0,2 … 0,8 mm, 670 … 750 HV', werte: [[1.2, 2.1], [1.1, 1.5], [1.5, 2.5], [1.2, 2.0]] },
    { label: 'Karbonitrierhärten', sub: 'Ht 0,2 … 0,4 mm, ≥ 670 HV10', werte: [[1.1, 1.9], [1.0, 1.4], [1.4, 2.25], [1.1, 1.8]] },
    { label: 'Rollen', werte: [[1.2, 1.4], [1.1, 1.25], [1.5, 2.2], [1.3, 1.8]] },
    { label: 'Kugelstrahlen', werte: [[1.1, 1.3], [1.1, 1.2], [1.4, 2.5], [1.1, 1.5]] },
    { label: 'Induktiv-/Flammhärten', sub: 'Eht 0,9 … 1,5 mm, 51 … 64 HRC', werte: [[1.2, 1.6], [1.1, 1.4], [1.4, 2.0], [1.2, 1.8]] },
  ],
  hinweis:
    'Zeile a: Kerbwirkungszahl aus Formzahl und Stützzahl berechnet (der Normalfall in diesem Tool). Zeile b: Kerbwirkungszahl aus Versuchen an nicht verfestigten Proben. ' +
    'Beim Anklicken wird der untere, sichere Wert des Bereichs übernommen. Ohne Verfestigung gilt KV = 1; bei Zug/Druck ungekerbter Wellen ist KV = 1.',
  quelle: 'DIN 743-2:2012-12, Tabelle 4 (Richtwerte, für d > 40 mm abnehmend).',
};

/** Gemittelte Rautiefe nach Bearbeitung; für Kerbgrund (DIN 743) und Passflächen (DIN 7190-1) */
export const RZ_TABELLE: Wertetabelle = {
  titel: 'Gemittelte Rautiefe Rz',
  quelle: 'Übliche Werte nach Bearbeitung; Vergleich Ra – Rz nach DIN 7190-1, Tabelle 1',
  ecke: 'Bearbeitung',
  spalten: [{ label: 'Rz', sub: 'µm' }],
  zeilen: [
    { label: 'fein geschliffen (Ra 0,4)', werte: [[1.6, 2.5]] },
    { label: 'geschliffen (Ra 0,8)', werte: [[3.2, 4]] },
    { label: 'fein gedreht, gerieben (Ra 1,6)', werte: [[6.3, 10]] },
    { label: 'geschlichtet (Ra 3,2)', werte: [16] },
    { label: 'gedreht (Ra 6,3)', werte: [25] },
    { label: 'Walzhaut, unbearbeitet', werte: [200] },
  ],
  hinweis: 'Steht auf der Zeichnung Ra, gilt etwa Rz ≈ 4 bis 7·Ra.',
};
