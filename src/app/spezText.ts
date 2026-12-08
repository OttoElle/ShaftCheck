/** Texte der Spezifikation: zulässige Abweichung und Nennmaß einer Eigenschaft */
import { GEO_TABELLEN, winkelText, type Eigenschaft, type GeoKlasse } from '../core';
import { fmt } from './format';

/** Zulässige Abweichung als Text */
export function zulaessigText(x: Eigenschaft, geo: GeoKlasse): string {
  if (x.tol !== undefined) {
    if (x.zone) return `Zone ${fmt(x.tol, 3)} mm (±${fmt(x.tol / 2, 3)})`;
    if (x.einheit === '°') return `${winkelText(x.tol)}${x.tolLaenge !== undefined ? ` (≙ ${fmt(x.tolLaenge, 3)} mm)` : ''}`;
    return x.geo ? `${fmt(x.tol, 3)} mm` : `±${fmt(x.tol, 3)} mm`;
  }
  if (x.unbegrenzt) return 'nicht begrenzt';
  if (x.geo) return GEO_TABELLEN ? 'nicht begrenzt' : `nach ISO 2768-${geo}`;
  if (x.status !== 'allgemein') return 'nach Norm, siehe Quelle';
  if (x.nenn !== undefined && x.nenn < 0.5) return 'unter 0,5 mm: einzeln angeben';
  return '–';
}

export function nennText(x: Eigenschaft): string {
  if (x.nenn === undefined) return '';
  if (x.einheit === '°') return `${fmt(x.nenn, 1)}°`;
  return x.art === 'durchmesser' ? `Ø${fmt(x.nenn, 2)}` : fmt(x.nenn, 2);
}

