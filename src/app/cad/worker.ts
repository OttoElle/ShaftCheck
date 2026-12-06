/// <reference lib="webworker" />
/**
 * Worker für den CAD-Export: lädt OpenCascade (replicad) beim ersten Auftrag, dreht das Halbprofil um die x-Achse,
 * zieht die Bohrungen ab und schreibt STEP (AP214, mm) oder STL.
 */
import opencascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';
import { draw, exportSTEP, setOC, type Shape3D } from 'replicad';
import type { CadAuftrag } from './auftrag';
import type { Punkt } from '../../core';

let bereit: Promise<void> | undefined;
function laden() {
  bereit ??= (async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const OC = await (opencascade as any)({ locateFile: () => wasmUrl });
    setOC(OC);
  })();
  return bereit;
}

function polygon(pts: Punkt[]) {
  let pen = draw(pts[0]);
  for (const p of pts.slice(1)) pen = pen.lineTo(p);
  return pen.close();
}

function koerper(a: CadAuftrag): Shape3D {
  const [s0] = a.profil;
  let pen = draw(s0.a);
  for (const s of a.profil) pen = s.typ === 'linie' ? pen.lineTo(s.b) : pen.threePointsArcTo(s.b, s.durch);
  let welle = pen.close().sketchOnPlane('XY').revolve([1, 0, 0], { origin: [0, 0, 0] }) as Shape3D;
  for (const b of a.bohrungen) {
    const bohrung = polygon(b).sketchOnPlane('XY').revolve([1, 0, 0], { origin: [0, 0, 0] }) as Shape3D;
    welle = welle.cut(bohrung);
  }
  return welle;
}

self.onmessage = async (ev: MessageEvent<{ id: number; auftrag: CadAuftrag }>) => {
  const { id, auftrag } = ev.data;
  try {
    await laden();
    if (!auftrag.profil.length) throw new Error('Die Gestaltung hat noch keine Kontur.');
    const welle = koerper(auftrag);
    const blob = auftrag.format === 'step' ? exportSTEP([{ shape: welle, name: auftrag.name }], { unit: 'mm' }) : welle.blobSTL({ tolerance: 0.02, angularTolerance: 0.2, binary: true });
    welle.delete();
    self.postMessage({ id, blob });
  } catch (e) {
    self.postMessage({ id, fehler: e instanceof Error ? e.message : String(e) });
  }
};
