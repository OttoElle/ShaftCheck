/**
 * Gemeinsame Bausteine aller Wellenzeichnungen (Wellenseite, Entwurf, Gestaltung, Nachweis): x-Bereich, Kontur mit
 * Übergangsradien, Mittellinie, Lagerzeichen und Kerbstellen-Tags. Jedes Modul setzt daraus seine Ebenen zusammen.
 */
import { useId, type ReactNode } from 'react';
import { kontur, wellenprofil, type Abschnitt, type ProfilSegment } from '../core';
import { entwurfBereich, type Welle } from './model';

export type KonturStueck = ReturnType<typeof kontur>[number];

/** x-Bereich einer Zeichnung: Kontur der Gestaltung, Lager und Lasten des Entwurfs und weitere Stellen */
export function wellenBereich(p: Welle, weitere: number[] = []): [number, number] {
  const k = p.gestaltung ? kontur(p.gestaltung.abschnitte) : [];
  let lo = 0;
  let hi = Math.max(k.length ? k[k.length - 1].x1 : 0, 1);
  if (p.entwurf) {
    const [a, b] = entwurfBereich(p.entwurf);
    lo = Math.min(lo, a);
    hi = Math.max(hi, b);
  }
  for (const x of weitere) {
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return [lo, hi];
}

/** SVG-Pfad eines Profils (Linien und Bögen) in Zeichenkoordinaten */
export function profilPfad(segmente: ProfilSegment[], X: (x: number) => number, Y: (r: number) => number): string {
  if (!segmente.length) return '';
  const P = ([x, r]: [number, number]) => `${X(x).toFixed(2)} ${Y(r).toFixed(2)}`;
  let d = `M${P(segmente[0].a)}`;
  for (const sg of segmente) {
    if (sg.typ === 'linie') {
      d += ` L${P(sg.b)}`;
      continue;
    }
    // Drehsinn aus den drei Punkten in Zeichenkoordinaten (y nach unten: Kreuzprodukt > 0 = im Uhrzeigersinn)
    const ax = X(sg.a[0]), ay = Y(sg.a[1]), dx = X(sg.durch[0]), dy = Y(sg.durch[1]), bx = X(sg.b[0]), by = Y(sg.b[1]);
    const sweep = (dx - ax) * (by - dy) - (dy - ay) * (bx - dx) > 0 ? 1 : 0;
    const rr = Math.abs(X(sg.r) - X(0));
    d += ` A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 ${sweep} ${P(sg.b)}`;
  }
  return d;
}

/** Umriss der oberen Konturhälfte mit Übergangsradien und Außenkanten, von der Mittellinie links bis zur Mittellinie rechts */
export function konturPfad(k: KonturStueck[], X: (x: number) => number, Y: (r: number) => number): string {
  return profilPfad(wellenprofil(k.map((s) => s.abschnitt)).segmente, X, Y);
}

/** Geschlossene Fläche der Kontur (zum Beschneiden der Füllungen an Fasen und Radien); halb = nur obere Hälfte */
export function konturFlaeche(k: KonturStueck[], X: (x: number) => number, yM: number, s: number, halb?: boolean): string {
  const seg = wellenprofil(k.map((st) => st.abschnitt)).segmente;
  const oben = profilPfad(seg, X, (r) => yM - r * s);
  if (halb) return `${oben} Z`;
  const unten = profilPfad(seg, X, (r) => yM + r * s);
  return `${oben} Z ${unten} Z`;
}

/**
 * Wellenkontur: gefüllte Abschnitte und Umriss. Halbschnitt (nur obere Hälfte bis zur Mittellinie) oder ganze Welle.
 * füllung je Abschnitt erlaubt Hervorhebungen (z. B. zu dünne Abschnitte).
 */
export function WellenKontur(props: {
  k: KonturStueck[];
  X: (x: number) => number;
  yM: number;
  /** Maßstab in Einheiten je mm (radial wie axial) */
  s: number;
  halb?: boolean;
  fuellung?: (a: Abschnitt) => string;
  strich?: number;
  children?: ReactNode;
}) {
  const { k, X, yM, s, halb } = props;
  const Yo = (r: number) => yM - r * s;
  const Yu = (r: number) => yM + r * s;
  const fill = props.fuellung ?? (() => 'var(--surface-2)');
  const w = props.strich ?? 1.2;
  const clip = `kontur-${useId().replace(/:/g, '')}`;
  return (
    <g className="wellen-kontur">
      <clipPath id={clip}>
        <path d={konturFlaeche(k, X, yM, s, halb)} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
      {k.map(({ abschnitt: a, x0, x1, dl, dr }) => (
        <path key={a.id} d={`M${X(x0)} ${Yo(dl / 2)} L${X(x1)} ${Yo(dr / 2)} V${halb ? yM : Yu(dr / 2)} L${X(x0)} ${halb ? yM : Yu(dl / 2)} Z`} fill={fill(a)} stroke="none" />
      ))}
      </g>
      {props.children}
      <path d={konturPfad(k, X, Yo)} fill="none" stroke="var(--text)" strokeWidth={w} />
      {!halb && <path d={konturPfad(k, X, Yu)} fill="none" stroke="var(--text)" strokeWidth={w} />}
    </g>
  );
}

/** Mittellinie (Strich-Punkt) */
export function Mittellinie({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return <line x1={x1} x2={x2} y1={y} y2={y} stroke="var(--muted)" strokeDasharray="14 3 2 3" strokeWidth={0.8} />;
}

/** Lagerzeichen: Dreieck, Festlager gefüllt, Loslager offen mit Strich */
export function LagerZeichen({ x, y, fest, name, nameRechts }: { x: number; y: number; fest: boolean; name: string; nameRechts?: boolean }) {
  return (
    <g>
      <path d={`M${x} ${y} l-7 13 h14 z`} fill={fest ? 'var(--text)' : 'var(--surface)'} stroke="var(--text)" strokeWidth={1.2} />
      {!fest && <line x1={x - 9} x2={x + 9} y1={y + 17} y2={y + 17} stroke="var(--text)" strokeWidth={1.2} />}
      <text x={nameRechts ? x + 11 : x} y={nameRechts ? y + 12 : y + 32} textAnchor={nameRechts ? 'start' : 'middle'} className="verlauf-name">
        {name}
      </text>
    </g>
  );
}

/** Kerbstellen-Tag mit Linie bis zur Welle; status färbt den Rahmen (angelegt, kritisch, offen) */
/** Linienfarbe der K-Tags je Status, passend zu den Status-Etiketten (siehe kerbTagStatus) */
const TAG_FARBE: Record<string, string> = { erfuellt: 'var(--ok)', unbelastet: 'var(--ok)', standard: 'var(--warn)', nicht: 'var(--fail)', kritisch: '#c2410c', nichtAbgedeckt: 'var(--na)', 'vorab-nicht': 'var(--fail)', 'vorab-na': 'var(--na)' };

/** Erklärung der Tag-Farben, gleich in Gestaltung und Nachweis */
export function TagLegende() {
  return (
    <>
      K = Kerbstellen der Gestaltung, G = glatte Stellen und innere Kerben (nur wenn knapp), Q = Querschnitte ohne Gestaltung.
      Mit Querschnitt zeigt die Farbe das Ergebnis: grün erfüllt, gelb erfüllt mit noch ungeprüften Standardwerten, rot nicht
      erfüllt, violett von DIN 743 nicht abgedeckt (nur Anhalt, z. B. FEM), grau unvollständig. Gestrichelt: noch kein Querschnitt,
      Farbe nach der vorläufigen Sicherheit (Lasten aus dem Entwurf, Standardwerte): rot unter S<sub>min</sub>, orange unter
      1,5·S<sub>min</sub>, violett nicht abgedeckt.
    </>
  );
}

export function KerbTag({ x, y, yBis, text, status, linie }: { x: number; y: number; yBis: number; text: string; status?: string; linie?: string }) {
  return (
    <>
      <line x1={x} x2={x} y1={y + 15} y2={yBis} stroke={linie ?? TAG_FARBE[status ?? ''] ?? 'var(--muted)'} strokeDasharray="3 3" strokeWidth={0.9} />
      <rect className={`marker-tag ${status ?? ''}`} x={x - 14} y={y} width={28} height={15} rx={2} />
      <text className="marker-label" x={x} y={y + 11} textAnchor="middle">
        {text}
      </text>
    </>
  );
}
