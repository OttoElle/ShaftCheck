/**
 * CAD-Export der Gestaltung: Auftrag für den Worker (Profil und Bohrungen als reine Daten) und Aufruf des Workers.
 * OpenCascade (replicad) wird erst beim ersten Export nachgeladen, damit die App selbst klein bleibt.
 */
import { bohrungsKontur, kerndurchmesser, kontur, passfederFuer, wellenmutterSteigung, wellenprofil, type Bohrungen, type Abschnitt, type ProfilSegment, type Punkt } from '../../core';

export type CadFormat = 'step' | 'stl';

export interface CadAuftrag {
  format: CadFormat;
  /** Produktname in der STEP-Datei */
  name: string;
  /** äußeres Halbprofil von (0, 0) bis (L, 0); geschlossen wird entlang der Achse */
  profil: ProfilSegment[];
  /** Bohrungen als geschlossene Halbprofile (Polygone, an der Achse geschlossen), ragen 1 mm über die Stirnfläche hinaus */
  bohrungen: Punkt[][];
  /** Längsnuten (Passfedernut Form A mit runden Enden, Längsnut für das Sicherungsblech mit geraden Enden) */
  nuten: Laengsnut[];
  /** Querbohrungen durch die ganze Welle (senkrecht zur Zeichenebene) */
  querbohrungen: { x: number; dL: number; d: number }[];
  /** Was nicht exportiert wird (für den Hinweis) */
  fehlt: string[];
}

export interface Laengsnut {
  x0: number;
  x1: number;
  /** Nutbreite */
  b: number;
  /** Radius des Nutgrunds von der Achse */
  rGrund: number;
  /** Außenradius (bis wohin die Nut reicht) */
  rAussen: number;
  /** runde Enden (Passfedernut Form A, Fingerfräser) */
  rund: boolean;
  /** zweite Nut um 180° versetzt */
  doppelt: boolean;
}

const fmtZahl = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });

/** Längsnuten, Querbohrungen und nicht exportierte Elemente der Gestaltung */
export function cadElemente(abschnitte: Abschnitt[]): Pick<CadAuftrag, 'nuten' | 'querbohrungen' | 'fehlt'> {
  const k = kontur(abschnitte);
  const L = k.length ? k[k.length - 1].x1 : 0;
  const nuten: Laengsnut[] = [];
  const querbohrungen: CadAuftrag['querbohrungen'] = [];
  const fehlt = new Set<string>();
  for (const s of k) {
    const a = s.abschnitt;
    for (const e of a.elemente) {
      if (e.kind === 'passfeder') {
        const m = passfederFuer(a.d);
        if (!m) {
          fehlt.add(`Passfedernut in ${a.name} (keine Passfeder nach DIN 6885-1 für Ø${a.d})`);
          continue;
        }
        if (!(e.laenge > m.b)) {
          fehlt.add(`Passfedernut in ${a.name} (Nutlänge ${fmtZahl(e.laenge)} mm nicht größer als die Nutbreite b = ${m.b} mm)`);
          continue;
        }
        const x0 = s.x0 + Math.max(0, e.xRel);
        nuten.push({ x0, x1: Math.min(s.x1, x0 + e.laenge), b: m.b, rGrund: a.d / 2 - m.t1, rAussen: a.d / 2, rund: true, doppelt: e.anzahl === 2 });
      } else if (e.kind === 'querbohrung') {
        if (e.dL > 0) querbohrungen.push({ x: s.x0 + e.xRel, dL: e.dL, d: a.d });
      } else if (e.kind === 'keilwelle') fehlt.add(`Profilwelle in ${a.name}`);
    }
    if (a.art === 'gewinde' && a.gewinde?.laengsnut) {
      // vereinfacht: Breite wie die Passfeder nach DIN 6885-1, Grund 1 mm unter dem Kerndurchmesser; offen zum nahen Wellenende
      const m = passfederFuer(a.d);
      const d3 = kerndurchmesser(a.d, a.gewinde.P ?? wellenmutterSteigung(a.d));
      if (m) {
        const links = s.x0 + a.l / 2 < L / 2;
        nuten.push({ x0: links ? s.x0 - 1 : s.x0, x1: links ? s.x1 : s.x1 + 1, b: m.b, rGrund: d3 / 2 - 1, rAussen: a.d / 2, rund: false, doppelt: false });
      }
    }
  }
  return { nuten, querbohrungen, fehlt: [...fehlt] };
}

export function cadAuftrag(format: CadFormat, name: string, abschnitte: Abschnitt[], bohrungen?: Bohrungen): CadAuftrag {
  const p = wellenprofil(abschnitte, { elemente: true, bohrungen });
  const L = p.laenge;
  const innen = (['links', 'rechts'] as const).flatMap((seite) => {
    const b = bohrungen?.[seite];
    if (!b?.stufen.length || !(b.stufen[0].di > 0)) return [];
    const pts = bohrungsKontur(b, L, seite);
    const aussen = seite === 'links' ? -1 : L + 1;
    // über die Stirnfläche hinaus verlängern, damit der Schnitt keine Fläche nur berührt
    return [[[aussen, 0], [aussen, pts[0][1]], ...pts] as Punkt[]];
  });
  return { format, name: name.trim() || 'Welle', profil: p.segmente, bohrungen: innen, ...cadElemente(abschnitte) };
}

/** Dateiname ohne Zeichen, die Betriebssysteme nicht mögen */
export function cadDateiname(name: string, format: CadFormat): string {
  const basis = (name.trim() || 'Welle').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_');
  return `${basis}.${format === 'step' ? 'step' : 'stl'}`;
}

let worker: Worker | undefined;
let zaehler = 0;
const offen = new Map<number, { ok: (b: Blob) => void; fehler: (e: Error) => void }>();

/** Volumenkörper im Worker erzeugen und als STEP oder STL zurückgeben */
export function cadExportieren(auftrag: CadAuftrag): Promise<Blob> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<{ id: number; blob?: Blob; fehler?: string }>) => {
      const o = offen.get(ev.data.id);
      if (!o) return;
      offen.delete(ev.data.id);
      if (ev.data.blob) o.ok(ev.data.blob);
      else o.fehler(new Error(ev.data.fehler ?? 'Unbekannter Fehler'));
    };
    worker.onerror = (ev) => {
      for (const o of offen.values()) o.fehler(new Error(ev.message || 'CAD-Kern konnte nicht geladen werden'));
      offen.clear();
      worker = undefined;
    };
  }
  const id = ++zaehler;
  return new Promise((ok, fehler) => {
    offen.set(id, { ok, fehler });
    worker!.postMessage({ id, auftrag });
  });
}

/** Blob als Datei herunterladen */
export function herunterladen(blob: Blob, dateiname: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
