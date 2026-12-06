/**
 * CAD-Export der Gestaltung: Auftrag für den Worker (Profil und Bohrungen als reine Daten) und Aufruf des Workers.
 * OpenCascade (replicad) wird erst beim ersten Export nachgeladen, damit die App selbst klein bleibt.
 */
import { bohrungsKontur, wellenprofil, type Bohrungen, type Abschnitt, type ProfilSegment, type Punkt } from '../../core';

export type CadFormat = 'step' | 'stl';

export interface CadAuftrag {
  format: CadFormat;
  /** Produktname in der STEP-Datei */
  name: string;
  /** äußeres Halbprofil von (0, 0) bis (L, 0); geschlossen wird entlang der Achse */
  profil: ProfilSegment[];
  /** Bohrungen als geschlossene Halbprofile (Polygone, an der Achse geschlossen), ragen 1 mm über die Stirnfläche hinaus */
  bohrungen: Punkt[][];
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
  return { format, name: name.trim() || 'Welle', profil: p.segmente, bohrungen: innen };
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
