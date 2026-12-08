/**
 * Geometrische Produktspezifikation der Welle (Modul Spezifikation): Allgemeintoleranzen nach DIN ISO 2768-1 und die
 * Liste aller Eigenschaften der Welle mit ihrer zulässigen Abweichung, wenn sie nicht einzeln toleriert werden.
 *
 * Grundsatz: Unabhängigkeitsprinzip (ISO 8015). Ein Größenmaß begrenzt nur das örtliche Zweipunktmaß (ISO 14405-1), nicht
 * Form oder Lage. Werte der Tabellen: DIN ISO 2768-1:1991-06, Tabellen 1 bis 3 (Grenzabmaße in mm bzw. Grad).
 */
import { kontur, ringnut, type Abschnitt, type Bohrungen } from './contour';
import { grundtoleranz } from './iso286';
import type { LagerBauart } from './lager';
import { passfederFuer } from './passfeder';
import { din2769Groesse, type Din2769Klasse } from './din2769';
import { aussenkanten } from './profil';

/** Toleranzklassen für Längen- und Winkelmaße (ISO 2768-1): fein, mittel, grob, sehr grob */
export type LaengenKlasse = 'f' | 'm' | 'c' | 'v';
/** Toleranzklassen für Form und Lage (ISO 2768-2), 'keine' = nur Teil 1 auf der Zeichnung */
export type GeoKlasse = 'H' | 'K' | 'L' | 'keine';

export const LAENGEN_KLASSE_NAME: Record<LaengenKlasse, string> = { f: 'fein', m: 'mittel', c: 'grob', v: 'sehr grob' };

/** Obergrenzen der Nennmaßbereiche von Tabelle 1 (ab 0,5 mm) */
const T1_BIS = [3, 6, 30, 120, 400, 1000, 2000, 4000];
const T1: Record<LaengenKlasse, (number | undefined)[]> = {
  f: [0.05, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, undefined],
  m: [0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 2],
  c: [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 4],
  v: [undefined, 0.5, 1, 1.5, 2.5, 4, 6, 8],
};

/** Tabelle 2 (Rundungshalbmesser, Fasenhöhen): bis 3, über 3 bis 6, über 6 */
const T2: Record<LaengenKlasse, number[]> = { f: [0.2, 0.5, 1], m: [0.2, 0.5, 1], c: [0.4, 1, 2], v: [0.4, 1, 2] };

/** Tabelle 3 (Winkel) nach der Länge des kürzeren Schenkels: bis 10, bis 50, bis 120, bis 400, darüber; Werte in Grad */
const T3_BIS = [10, 50, 120, 400, Infinity];
const T3: Record<LaengenKlasse, number[]> = {
  f: [1, 30 / 60, 20 / 60, 10 / 60, 5 / 60],
  m: [1, 30 / 60, 20 / 60, 10 / 60, 5 / 60],
  c: [1.5, 1, 30 / 60, 15 / 60, 10 / 60],
  v: [3, 2, 1, 30 / 60, 20 / 60],
};

const EPS = 1e-9;

/** Grenzabmaß ± in mm für ein Längenmaß (Tabelle 1); undefined unter 0,5 mm, über 4000 mm oder ohne Tabellenwert */
export function allgemeinLaenge(nenn: number, k: LaengenKlasse): number | undefined {
  if (!(nenn >= 0.5 - EPS)) return undefined;
  const i = T1_BIS.findIndex((b) => nenn <= b + EPS);
  return i < 0 ? undefined : T1[k][i];
}

/** Grenzabmaß ± in mm für Rundungshalbmesser und Fasenhöhen (Tabelle 2); undefined unter 0,5 mm */
export function allgemeinKante(nenn: number, k: LaengenKlasse): number | undefined {
  if (!(nenn >= 0.5 - EPS)) return undefined;
  return T2[k][nenn <= 3 + EPS ? 0 : nenn <= 6 + EPS ? 1 : 2];
}

/** Grenzabmaß ± in Grad für einen Winkel nach der Länge des kürzeren Schenkels in mm (Tabelle 3) */
export function allgemeinWinkel(schenkel: number, k: LaengenKlasse): number {
  return T3[k][T3_BIS.findIndex((b) => schenkel <= b + EPS)];
}

/** Abweichung in mm, die eine Winkelabweichung über die Länge l zulässt (z. B. Schiefe einer Schulter über ihre Höhe) */
export const winkelAlsLaenge = (grad: number, l: number) => Math.tan((grad * Math.PI) / 180) * l;

/** Winkel in Grad als „±1°“ bzw. „±0° 30′“ */
export function winkelText(grad: number): string {
  const min = Math.round(grad * 60);
  const g = Math.floor(min / 60);
  const m = min % 60;
  return m ? `±${g}° ${m}′` : `±${g}°`;
}

// ---------- Eigenschaften der Welle ----------

/**
 * funktion: Funktion verlangt eine Einzelangabe, die noch fehlt; einzeln: Einzelangabe vorhanden; norm: eigene Norm
 * (Gewinde, Profil); allgemein: Allgemeintoleranz genügt
 */
export type SpezStatus = 'funktion' | 'einzeln' | 'norm' | 'allgemein';

export type EigenschaftArt =
  | 'durchmesser'
  | 'laenge'
  | 'lage'
  | 'abstand'
  | 'radius'
  | 'fase'
  | 'winkel'
  | 'nut'
  | 'form'
  | 'lauf'
  | 'richtung'
  | 'symmetrie'
  | 'oberflaeche';

/** Form- und Lageeigenschaften, deren Allgemeintoleranz aus ISO 2768-2 käme */
export type GeoEigenschaft = 'rundheit' | 'geradheit' | 'rundlauf' | 'planlauf' | 'symmetrie';

export interface Eigenschaft {
  id: string;
  /** Abschnitt, zu dem die Eigenschaft gehört (fehlt bei Gesamtmaßen) */
  abschnittId?: string;
  /** Formelement, z. B. „Mantel“, „Schulter rechts“, „Passfedernut“ */
  element: string;
  /** Eigenschaft, z. B. „Durchmesser“, „Länge“, „Rundlauf zu A–B“ */
  name: string;
  art: EigenschaftArt;
  /** Nennmaß in mm bzw. Grad */
  nenn?: number;
  einheit: 'mm' | '°';
  /** zulässige Abweichung ± in mm bzw. Grad nach der Allgemeintoleranz; undefined = durch die Allgemeintoleranz nicht begrenzt */
  tol?: number;
  /** Winkeltoleranz als Länge über das Formelement (Schulter, Kegel) in mm */
  tolLaenge?: number;
  /** Eigenschaft ist Form oder Lage: Wert aus ISO 2768-2 */
  geo?: GeoEigenschaft;
  /** Bezugslänge für die Tabelle von ISO 2768-2 (Länge des Formelements) */
  geoLaenge?: number;
  /** Tabelle oder Norm, aus der die zulässige Abweichung stammt */
  quelle: string;
  status: SpezStatus;
  /** warum die Allgemeintoleranz hier nicht genügt oder worauf zu achten ist */
  grund?: string;
  /** Hinweis ohne Handlungsbedarf (z. B. Kerbradius im Nachweis) */
  hinweis?: string;
  /** tol ist die Breite einer Toleranzzone (Flächenprofil), symmetrisch zur Nenngeometrie */
  zone?: boolean;
  /** durch die Allgemeintoleranz ausdrücklich nicht begrenzt */
  unbegrenzt?: boolean;
}

/** Allgemeine Größenmaßspezifikation nach ISO 22081: Tabelle von ISO 2768-1 oder DIN 2769, fester Wert ±t oder Grad js n (ISO 286) */
export type Groessenmass = { art: 'tabelle' } | { art: 'din2769'; klasse: Din2769Klasse } | { art: 'fest'; t: number } | { art: 'js'; grad: number };

export interface SpezEingabe {
  /** System der Allgemeintoleranzen: ISO 2768 (Teil 1 und 2) oder ISO 22081 (Flächenprofil + allgemeines Größenmaß) */
  system?: '2768' | '22081';
  /** nur ISO 22081: Flächenprofiltoleranz t in mm (Zonenbreite) zum Bezugssystem A–B, C */
  profil?: number;
  /** nur ISO 22081: allgemeine Größenmaßspezifikation */
  groesse?: Groessenmass;
  /** nur ISO 22081: Schulter des Festlagers als Bezug C */
  bezugC?: { abschnittId: string; seite: 'links' | 'rechts' };
  laenge: LaengenKlasse;
  geo: GeoKlasse;
  /** Längsmaße als Kette (Abschnittslängen) oder als Lagen ab dem linken Wellenende */
  bemassung: 'kette' | 'bezug';
  /** Lagersitze A und B (gemeinsamer Bezug A–B), id des Abschnitts */
  lagerA?: string;
  lagerB?: string;
  bohrungen?: Bohrungen;
}

const ZAHL = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 2 });

/** Funktion einer Abschnittsart für die Fläche (Mantel) und ihre Anlageschulter */
const FUNKTION: Partial<Record<Abschnitt['art'], { durchmesser: string; form: string; lauf: string; schulter?: string }>> = {
  lagersitz: {
    durchmesser: 'Lagersitz: Toleranzklasse nach Lastfall (z. B. k6, m6) mit Hüllbedingung',
    form: 'Lagersitz: Zylinderform, sonst verformt sich der Lagerring',
    lauf: 'Lagersitz: Gesamtrundlauf zu A–B',
    schulter: 'Anlageschulter des Lagers: Planlauf zu A–B, sonst steht der Lagerring schief',
  },
  nabensitz: {
    durchmesser: 'Nabensitz: Passung aus der Welle-Nabe-Verbindung mit Hüllbedingung',
    form: 'Nabensitz: Zylinderform für gleichmäßige Fugenpressung',
    lauf: 'Nabensitz: Rundlauf zu A–B (Zahnrad, Riemenscheibe)',
    schulter: 'Anlageschulter der Nabe: Planlauf zu A–B',
  },
  dichtung: {
    durchmesser: 'Dichtungslauffläche: h11 (DIN 3760)',
    form: 'Dichtungslauffläche: Rundheit, sonst Leckage',
    lauf: 'Dichtungslauffläche: Rundlauf nach Drehzahl (DIN 3760, Bild 8)',
  },
  wellenende: {
    durchmesser: 'Wellenende: Passung für Kupplung oder Nabe (z. B. k6) mit Hüllbedingung',
    form: 'Wellenende: Zylinderform',
    lauf: 'Wellenende: Rundlauf zu A–B',
    schulter: 'Anlageschulter: Planlauf zu A–B',
  },
};

/**
 * Alle Eigenschaften der Welle mit der Abweichung, die die Allgemeintoleranz zulässt. Form und Lage (geo) haben hier noch
 * keinen Wert: die Tabellen von ISO 2768-2 ergänzt `allgemeinGeo`; mit Klasse 'keine' bleiben sie unbegrenzt.
 */
export function eigenschaften(abschnitte: Abschnitt[], e: SpezEingabe): Eigenschaft[] {
  const k = kontur(abschnitte);
  if (!k.length) return [];
  if (e.system === '22081') return nach22081(eigenschaften(abschnitte, { ...e, system: '2768', bemassung: 'kette', geo: 'keine' }), k, e);
  const kl = e.laenge;
  const T1q = `ISO 2768-1, Tab. 1 (${kl})`;
  const T2q = `ISO 2768-1, Tab. 2 (${kl})`;
  const T3q = `ISO 2768-1, Tab. 3 (${kl})`;
  const kanten = aussenkanten(abschnitte);
  const L = k[k.length - 1].x1;
  const out: Eigenschaft[] = [];
  const add = (x: Omit<Eigenschaft, 'einheit'> & { einheit?: Eigenschaft['einheit'] }) => out.push({ einheit: 'mm', ...x });
  const laenge = (nenn: number) => allgemeinLaenge(nenn, kl);

  k.forEach((s, i) => {
    const a = s.abschnitt;
    const id = a.id;
    const f = FUNKTION[a.art];
    const v = k[i - 1];
    const n = k[i + 1];
    const kegel = a.art === 'kegel';
    const lager = id === e.lagerA ? 'A' : id === e.lagerB ? 'B' : undefined;

    if (kegel) {
      // Kegelwinkel zur Achse; kürzerer Schenkel = Mantellinie
      const h = Math.abs(s.dr - s.dl) / 2;
      const winkel = (Math.atan2(h, a.l) * 180) / Math.PI;
      const ml = Math.hypot(h, a.l);
      const t = allgemeinWinkel(ml, kl);
      add({ id: `${id}:winkel`, abschnittId: id, element: 'Kegel', name: 'Kegelwinkel zur Achse', art: 'winkel', nenn: winkel, einheit: '°', tol: t, tolLaenge: winkelAlsLaenge(t, ml), quelle: T3q, status: 'allgemein' });
    } else if (a.art === 'gewinde') {
      add({ id: `${id}:d`, abschnittId: id, element: 'Gewinde', name: `Gewinde M${ZAHL(a.d)}×${ZAHL(a.gewinde?.P ?? 1.5)}`, art: 'durchmesser', nenn: a.d, quelle: 'ISO 965-1 (z. B. 6g)', status: 'norm', grund: 'Gewinde haben ein eigenes Toleranzsystem (Toleranzklasse 6g); ISO 2768 gilt hier nicht.' });
    } else {
      add({
        id: `${id}:d`,
        abschnittId: id,
        element: 'Mantel',
        name: 'Durchmesser',
        art: 'durchmesser',
        nenn: a.d,
        tol: laenge(a.d),
        quelle: T1q,
        status: f ? 'funktion' : 'allgemein',
        grund: f?.durchmesser,
      });
      // Form und Lage des Mantels
      add({ id: `${id}:rundheit`, abschnittId: id, element: 'Mantel', name: 'Rundheit', art: 'form', geo: 'rundheit', geoLaenge: a.d, quelle: '', status: f ? 'funktion' : 'allgemein', grund: f?.form });
      add({ id: `${id}:geradheit`, abschnittId: id, element: 'Mantel', name: 'Geradheit der Mantellinie', art: 'form', geo: 'geradheit', geoLaenge: a.l, quelle: '', status: f ? 'funktion' : 'allgemein', grund: f?.form });
      add({ id: `${id}:rz`, abschnittId: id, element: 'Mantel', name: 'Rauheit', art: 'oberflaeche', quelle: 'Sammelangabe der Rauheit (ISO 21920-1)', status: f ? 'funktion' : 'allgemein', grund: f ? `${f.durchmesser.split(':')[0]}: Rauheit wie im Festigkeitsnachweis und nach Funktion` : undefined });
      if (e.lagerA && e.lagerB)
        add({
          id: `${id}:rundlauf`,
          abschnittId: id,
          element: 'Mantel',
          name: lager ? `Rundlauf zu A–B (Sitz ${lager} selbst)` : 'Rundlauf zu A–B',
          art: 'lauf',
          geo: 'rundlauf',
          geoLaenge: a.d,
          quelle: '',
          status: f ? 'funktion' : 'allgemein',
          grund: f?.lauf,
        });
    }

    // Länge bzw. Lage in Längsrichtung
    if (e.bemassung === 'kette') add({ id: `${id}:l`, abschnittId: id, element: kegel ? 'Kegel' : 'Mantel', name: 'Länge', art: 'laenge', nenn: a.l, tol: laenge(a.l), quelle: T1q, status: 'allgemein' });
    else if (i < k.length - 1) add({ id: `${id}:x`, abschnittId: id, element: 'Absatz rechts', name: 'Lage ab linkem Wellenende', art: 'lage', nenn: s.x1, tol: laenge(s.x1), quelle: T1q, status: 'allgemein' });

    // Schultern (Planflächen) zum dünneren Nachbarn: Richtung über die Schulterhöhe nach Tab. 3, Planlauf aus ISO 2768-2
    const schulter = (seite: 'links' | 'rechts', nb: typeof v) => {
      if (kegel || !nb || nb.abschnitt.art === 'kegel') return;
      const dn = seite === 'links' ? nb.dr : nb.dl;
      if (!(dn < a.d - EPS)) return;
      const h = (a.d - dn) / 2;
      const t = allgemeinWinkel(h, kl);
      // Anlageschulter: grenzt an einen Sitz, dessen Bauteil an dieser Schulter anliegt
      const fn = FUNKTION[nb.abschnitt.art]?.schulter;
      const el = `Schulter ${seite}`;
      add({
        id: `${id}:schulter-${seite}`,
        abschnittId: id,
        element: el,
        name: 'Rechtwinkligkeit zur Achse (90°)',
        art: 'richtung',
        nenn: 90,
        einheit: '°',
        tol: t,
        tolLaenge: winkelAlsLaenge(t, h),
        geo: e.lagerA && e.lagerB ? 'planlauf' : undefined,
        geoLaenge: a.d,
        quelle: T3q,
        status: fn ? 'funktion' : 'allgemein',
        grund: fn,
      });
    };
    schulter('links', v);
    schulter('rechts', n);

    // Übergang zum rechten Nachbarn: Radius bzw. Freistich im dünneren Abschnitt
    if (n && !kegel && n.abschnitt.art !== 'kegel' && Math.abs(n.dl - a.d) > EPS) {
      const u = a.uebergang;
      const dk = Math.min(a.d, n.dl);
      const rmin = (r: number) => {
        const t = allgemeinKante(r, kl);
        return t !== undefined ? `Der Nachweis rechnet mit r = ${ZAHL(r)} mm; die Allgemeintoleranz lässt ${ZAHL(Math.max(r - t, 0))} mm zu. Bei knapper Sicherheit den Radius mit unterem Abmaß 0 tolerieren.` : undefined;
      };
      if (u.kind === 'freistich') {
        add({ id: `${id}:freistich-r`, abschnittId: id, element: 'Freistich', name: 'Radius', art: 'radius', nenn: u.r, tol: allgemeinKante(u.r, kl), quelle: 'DIN 509 (Freistichform), sonst ' + T2q, status: 'allgemein', hinweis: rmin(u.r) });
        add({ id: `${id}:freistich-t`, abschnittId: id, element: 'Freistich', name: 'Tiefe', art: 'laenge', nenn: u.t, tol: laenge(u.t), quelle: 'DIN 509 (Freistichform), sonst ' + T1q, status: 'allgemein' });
      } else if (u.r > 0) {
        add({ id: `${id}:radius`, abschnittId: id, element: `Übergang Ø${ZAHL(dk)}`, name: 'Übergangsradius', art: 'radius', nenn: u.r, tol: allgemeinKante(u.r, kl), quelle: T2q, status: 'allgemein', hinweis: rmin(u.r) });
      }
    }

    // Außenkanten (Fasen, Radien)
    const ak = kanten.get(id);
    for (const seite of ['links', 'rechts'] as const) {
      const ke = a.kanten?.[seite];
      if (!ke || !ak?.[seite]) continue;
      const el = `Kante ${seite}`;
      if (ke.kind === 'radius') add({ id: `${id}:kante-${seite}`, abschnittId: id, element: el, name: 'Rundung', art: 'radius', nenn: ke.r, tol: allgemeinKante(ke.r, kl), quelle: T2q, status: 'allgemein' });
      else {
        add({ id: `${id}:kante-${seite}`, abschnittId: id, element: el, name: 'Fasenhöhe', art: 'fase', nenn: ke.b, tol: allgemeinKante(ke.b, kl), quelle: T2q, status: 'allgemein' });
        add({ id: `${id}:kante-${seite}-w`, abschnittId: id, element: el, name: 'Fasenwinkel', art: 'winkel', nenn: ke.winkel ?? 45, einheit: '°', tol: allgemeinWinkel(ke.b, kl), quelle: T3q, status: 'allgemein' });
      }
    }

    // Elemente
    for (const el of a.elemente) {
      const eid = `${id}:${el.id}`;
      const lageX = (xRel: number) => add({ id: `${eid}:lage`, abschnittId: id, element: elementName(el.kind), name: 'Lage im Abschnitt', art: 'lage', nenn: xRel, tol: laenge(xRel), quelle: T1q, status: 'allgemein' });
      if (el.kind === 'passfeder') {
        const pm = passfederFuer(a.d);
        const nut = 'Passfedernut';
        add({ id: `${eid}:b`, abschnittId: id, element: nut, name: 'Nutbreite', art: 'nut', nenn: pm?.b, quelle: 'DIN 6885-1 (P9 fester, N9 leichter Sitz)', status: 'funktion', grund: 'Nutbreite: Toleranzfeld nach Sitz der Passfeder (P9 oder N9)' });
        add({ id: `${eid}:t1`, abschnittId: id, element: nut, name: 'Nuttiefe t1', art: 'nut', nenn: pm?.t1, quelle: 'DIN 6885-1 (Abmaß von t1)', status: 'funktion', grund: 'Nuttiefe: Abmaß nach DIN 6885-1, sonst trägt die Passfeder nicht oder sitzt zu hoch' });
        add({ id: `${eid}:l`, abschnittId: id, element: nut, name: 'Nutlänge', art: 'laenge', nenn: el.laenge, tol: laenge(el.laenge), quelle: T1q, status: 'allgemein' });
        add({ id: `${eid}:sym`, abschnittId: id, element: nut, name: 'Symmetrie zur Achse', art: 'symmetrie', geo: 'symmetrie', geoLaenge: el.laenge, quelle: '', status: 'funktion', grund: 'Passfedernut: Symmetrie zur Achse, sonst klemmt die Nabe beim Fügen' });
        lageX(el.xRel);
      } else if (el.kind === 'sicherungsring') {
        const rn = ringnut(el, a.d);
        const quelle = rn.norm ? 'DIN 471 (Nutmaße mit Toleranz)' : T1q;
        add({ id: `${eid}:d2`, abschnittId: id, element: 'Sicherungsringnut', name: 'Nutdurchmesser', art: 'nut', nenn: a.d - 2 * rn.t, tol: rn.norm ? undefined : laenge(a.d - 2 * rn.t), quelle, status: 'funktion', grund: 'Sicherungsringnut: Nutdurchmesser mit Toleranz nach DIN 471' });
        add({ id: `${eid}:m`, abschnittId: id, element: 'Sicherungsringnut', name: 'Nutbreite m', art: 'nut', nenn: rn.m, tol: rn.norm ? undefined : laenge(rn.m), quelle, status: 'funktion', grund: 'Sicherungsringnut: Nutbreite m (H13) nach DIN 471' });
        lageX(el.xRel);
      } else if (el.kind === 'querbohrung') {
        add({ id: `${eid}:d`, abschnittId: id, element: 'Querbohrung', name: 'Durchmesser', art: 'durchmesser', nenn: el.dL, tol: laenge(el.dL), quelle: T1q, status: 'allgemein' });
        lageX(el.xRel);
      } else if (el.kind === 'rundnut') {
        add({ id: `${eid}:t`, abschnittId: id, element: 'Rundnut', name: 'Tiefe', art: 'laenge', nenn: el.t, tol: laenge(el.t), quelle: T1q, status: 'allgemein' });
        add({ id: `${eid}:r`, abschnittId: id, element: 'Rundnut', name: 'Radius im Nutgrund', art: 'radius', nenn: el.r, tol: allgemeinKante(el.r, kl), quelle: T2q, status: 'allgemein' });
        lageX(el.xRel);
      } else if (el.kind === 'spitzkerbe') {
        add({ id: `${eid}:t`, abschnittId: id, element: 'Spitzkerbe', name: 'Tiefe', art: 'laenge', nenn: el.t, tol: laenge(el.t), quelle: T1q, status: 'allgemein' });
        lageX(el.xRel);
      } else if (el.kind === 'keilwelle') {
        add({ id: `${eid}:profil`, abschnittId: id, element: 'Profilwelle', name: 'Profil', art: 'nut', quelle: el.profil === 'keilwelle' ? 'ISO 14 (Toleranzen der Keilwelle)' : el.profil === 'zahnwelle' ? 'DIN 5480 (Toleranzen der Zahnwelle)' : 'DIN 5481', status: 'norm', grund: 'Profile haben eigene Toleranzen in ihrer Norm' });
        add({ id: `${eid}:l`, abschnittId: id, element: 'Profilwelle', name: 'Profillänge', art: 'laenge', nenn: el.laenge, tol: laenge(el.laenge), quelle: T1q, status: 'allgemein' });
      } else if (el.kind === 'pressverband') {
        // Nabensitz eines Pressverbands: Durchmesser gilt als Funktionsfläche, auch wenn der Abschnitt nicht als Nabensitz markiert ist
        const d = out.find((x) => x.id === `${id}:d`);
        if (d && d.status === 'allgemein') {
          d.status = 'funktion';
          d.grund = FUNKTION.nabensitz!.durchmesser;
        }
      }
    }
  });

  // Bohrungen von den Enden
  for (const seite of ['links', 'rechts'] as const) {
    const b = e.bohrungen?.[seite];
    if (!b) continue;
    b.stufen.forEach((st, j) => {
      add({ id: `bohrung-${seite}-${j}:d`, element: `Bohrung von ${seite}`, name: `Durchmesser Stufe ${j + 1}`, art: 'durchmesser', nenn: st.di, tol: laenge(st.di), quelle: T1q, status: 'allgemein' });
      add({ id: `bohrung-${seite}-${j}:t`, element: `Bohrung von ${seite}`, name: `Tiefe Stufe ${j + 1}`, art: 'laenge', nenn: st.tiefe, tol: laenge(st.tiefe), quelle: T1q, status: 'allgemein' });
    });
  }

  // Gesamtlänge und Abstand der Lagersitze
  add({ id: 'gesamt:l', element: 'Welle', name: 'Gesamtlänge', art: 'laenge', nenn: L, tol: laenge(L), quelle: T1q, status: 'allgemein' });
  const a = k.find((s) => s.abschnitt.id === e.lagerA);
  const b = k.find((s) => s.abschnitt.id === e.lagerB);
  if (a && b) {
    const [l, r] = a.x0 <= b.x0 ? [a, b] : [b, a];
    const kette = laengenKette(k, l.x0, r.x1, e);
    if (kette)
      add({
        id: 'gesamt:lagerabstand',
        element: 'Welle',
        name: 'Abstand der Lagersitz-Außenkanten',
        art: 'abstand',
        nenn: r.x1 - l.x0,
        tol: kette.tol,
        quelle: `${T1q}, ${kette.text}`,
        status: 'allgemein',
        hinweis: 'Wichtig für das Axialspiel der Lagerung; bei angestellter Lagerung als Funktionsmaß einzeln tolerieren.',
      });
  }
  return out.map((x) => mitGeo(x, e.geo));
}

/** Tabellen von ISO 2768-2 (Form und Lage); bis sie hinterlegt sind, liefern sie keinen Wert */
export const GEO_TABELLEN = false;

/** Allgemeintoleranz für Form und Lage nach ISO 2768-2 in mm (undefined = nicht hinterlegt bzw. nicht begrenzt) */
export function allgemeinGeo(_g: GeoEigenschaft, _laenge: number, klasse: GeoKlasse): number | undefined {
  if (klasse === 'keine' || !GEO_TABELLEN) return undefined;
  return undefined;
}

/**
 * Form und Lage nach der gewählten Klasse: ohne ISO 2768-2 sind Rundheit, Geradheit, Rundlauf und Symmetrie nicht begrenzt
 * (Unabhängigkeitsprinzip), Schultern nur in ihrer Richtung nach Tab. 3. Mit ISO 2768-2 gilt für Schultern der Planlauf
 * (Teil 1 erfasst dann keine rechten Winkel).
 */
function mitGeo(x: Eigenschaft, klasse: GeoKlasse): Eigenschaft {
  if (!x.geo) return x;
  if (klasse === 'keine') {
    if (x.art === 'richtung') return { ...x, geo: undefined };
    return { ...x, tol: undefined, unbegrenzt: true, quelle: 'nicht begrenzt (nur ISO 2768-1, Unabhängigkeitsprinzip)' };
  }
  const tol = allgemeinGeo(x.geo, x.geoLaenge ?? 0, klasse);
  const quelle = GEO_TABELLEN ? `ISO 2768-2 (${klasse})` : `ISO 2768-2 (${klasse}), Tabelle noch nicht hinterlegt`;
  if (x.art === 'richtung') return { ...x, name: 'Planlauf zu A–B', art: 'lauf', nenn: undefined, einheit: 'mm', tol, tolLaenge: undefined, quelle };
  return { ...x, tol, quelle };
}

/** Name eines Elements für Tabellen */
export function elementName(kind: Abschnitt['elemente'][number]['kind']): string {
  return { passfeder: 'Passfedernut', pressverband: 'Pressverband', rundnut: 'Rundnut', spitzkerbe: 'Spitzkerbe', sicherungsring: 'Sicherungsringnut', querbohrung: 'Querbohrung', keilwelle: 'Profilwelle' }[kind];
}

/**
 * Toleranz eines Abstands zwischen zwei Absatzlagen x1 < x2 aus der Bemaßung: bei Kettenbemaßung Summe der Abmaße der
 * Abschnittslängen dazwischen, bei Bemaßung ab dem linken Ende Summe der Abmaße beider Lagen (ein Ende bei 0 ist exakt).
 */
export function laengenKette(k: ReturnType<typeof kontur>, x1: number, x2: number, e: Pick<SpezEingabe, 'laenge' | 'bemassung'>): { tol: number; text: string } | undefined {
  if (e.bemassung === 'kette') {
    const teile = k.filter((s) => s.x0 >= x1 - EPS && s.x1 <= x2 + EPS);
    const t = teile.map((s) => allgemeinLaenge(s.abschnitt.l, e.laenge));
    if (t.some((x) => x === undefined)) return undefined;
    return { tol: t.reduce<number>((summe, x) => summe + (x ?? 0), 0), text: `Summe aus ${teile.length} Kettenmaßen` };
  }
  const t = [x1, x2].map((x) => (x < EPS ? 0 : allgemeinLaenge(x, e.laenge)));
  if (t.some((x) => x === undefined)) return undefined;
  return { tol: t[0]! + t[1]!, text: x1 < EPS ? 'ein Maß ab linkem Ende' : 'Summe aus zwei Lagen ab linkem Ende' };
}

// ---------- ISO 22081 ----------

/** Toleranz ± in mm der allgemeinen Größenmaßspezifikation für ein Nennmaß */
export function allgemeinGroesse(nenn: number, g: Groessenmass, kl: LaengenKlasse): number | undefined {
  if (g.art === 'fest') return g.t;
  if (g.art === 'din2769') return din2769Groesse(g.klasse, nenn);
  if (g.art === 'js') {
    const it = grundtoleranz(g.grad, nenn);
    return Number.isFinite(it) ? it / 2000 : undefined;
  }
  return allgemeinLaenge(nenn, kl);
}

export function groesseText(g: Groessenmass, kl: LaengenKlasse): string {
  return g.art === 'fest' ? `±${ZAHL(g.t)}` : g.art === 'js' ? `js${g.grad}` : g.art === 'din2769' ? `DIN 2769-${g.klasse}` : `nach ISO 2768-${kl}`;
}

/**
 * Bedeutung der Eigenschaften unter ISO 22081: Größenmaßelemente (Zylinder, Nutbreiten, Bund- und Gesamtlänge) bekommen das
 * allgemeine Größenmaß und sind nach Regel D1 von der allgemeinen geometrischen Spezifikation ausgenommen: Form und Lage der
 * Zylinder sind damit nicht begrenzt. Alle übrigen Flächen (Schultern, Stirnflächen, Kegel, Radien, Fasen, Nutgründe) liegen
 * in der Flächenprofilzone t zum Bezugssystem A–B, C. Bezugselemente sind nach Regel D3 ausgenommen.
 */
function nach22081(liste: Eigenschaft[], k: ReturnType<typeof kontur>, e: SpezEingabe): Eigenschaft[] {
  const t = e.profil ?? 0;
  const g = e.groesse ?? { art: 'tabelle' };
  const bezug = e.lagerA && e.lagerB ? (e.bezugC ? 'A–B, C' : 'A–B') : 'Bezugssystem fehlt';
  const QG = `ISO 22081, allgemeines Größenmaß ${groesseText(g, e.laenge)}`;
  const QP = `ISO 22081, Flächenprofil ${ZAHL(t)} zu ${bezug}`;
  const D1 = 'nicht begrenzt: Größenmaßelement, ISO 22081 Regel D1';
  const groesse = (x: Eigenschaft): Eigenschaft => ({ ...x, tol: x.nenn !== undefined ? allgemeinGroesse(x.nenn, g, e.laenge) : undefined, quelle: QG, zone: undefined, tolLaenge: undefined });
  const profil = (x: Eigenschaft, name = x.name): Eigenschaft => ({ ...x, name, tol: t, zone: true, einheit: x.einheit, tolLaenge: undefined, quelle: QP });
  const offen = (x: Eigenschaft, quelle = D1): Eigenschaft => ({ ...x, tol: undefined, tolLaenge: undefined, unbegrenzt: true, quelle });
  // Abschnitte, deren Länge ein Größenmaß ist: beide Stirnseiten zeigen nach außen (Bund, Wellenende bis Wellenende)
  const aussen = new Set(
    k.filter((s, i) => {
      const v = k[i - 1];
      const n = k[i + 1];
      const links = !v || (v.abschnitt.art !== 'kegel' && v.dr < s.dl);
      const rechts = !n || (n.abschnitt.art !== 'kegel' && n.dl < s.dr);
      return s.abschnitt.art !== 'kegel' && links && rechts;
    }).map((s) => s.abschnitt.id),
  );
  const out: Eigenschaft[] = [];
  for (const x of liste) {
    const id = x.id;
    const aid = x.abschnittId;
    const datum = aid !== undefined && (aid === e.lagerA || aid === e.lagerB);
    if (id === 'gesamt:l') out.push(groesse(x));
    else if (id === 'gesamt:lagerabstand') out.push(e.bezugC ? { ...x, tol: t, zone: undefined, quelle: `${QP}: je Stirnfläche ±${ZAHL(t / 2)}` } : offen(x, 'nicht begrenzt: ohne axialen Bezug C'));
    else if (x.status === 'norm' || /:(b|t1|d2|m|profil)$/.test(id)) out.push(x.status === 'norm' || x.tol === undefined ? x : groesse(x));
    else if (id.endsWith(':sym')) out.push(offen(x, 'nicht begrenzt: abgeleitetes Element, ISO 22081 gilt nur für integrale Geometrieelemente'));
    else if (x.art === 'durchmesser') out.push(groesse(x));
    else if (/:(rundheit|geradheit|rundlauf)$/.test(id)) out.push(offen(x, datum ? 'nicht begrenzt: Bezugselement, ISO 22081 Regel D3' : D1));
    else if (/:schulter-(links|rechts)$/.test(id)) {
      const c = e.bezugC && aid === e.bezugC.abschnittId && id.endsWith(e.bezugC.seite);
      if (c) out.push({ ...x, name: 'Bezugselement C', art: 'lauf', nenn: undefined, einheit: 'mm', tol: undefined, tolLaenge: undefined, geo: 'planlauf', unbegrenzt: true, status: 'funktion', grund: 'Bezugselement C: braucht eine Einzelangabe (Planlauf zu A–B); die allgemeine Spezifikation gilt für Bezüge nicht (Regel D3)', quelle: 'nicht begrenzt: Bezugselement, ISO 22081 Regel D3' });
      else out.push({ ...profil(x, 'Flächenprofil (Lage und Richtung)'), art: 'lauf', nenn: undefined, einheit: 'mm', geo: undefined });
    } else if (/:l$/.test(id) && aid && x.element !== 'Passfedernut' && x.element !== 'Profilwelle') {
      if (aussen.has(aid)) out.push({ ...groesse(x), name: 'Länge (Bundbreite)' });
      // sonst: Lage der Stirnflächen über das Flächenprofil der Schultern
    } else if (id.endsWith(':lage')) {
      if (x.element === 'Rundnut' || x.element === 'Spitzkerbe') out.push(profil(x));
      else out.push(offen(x, 'nicht begrenzt: Lage eines Größenmaßelements, ISO 22081 Regel D1'));
    } else if (id.endsWith('-w')) continue; // Fasenwinkel: mit der Fase im Flächenprofil
    else if (x.art === 'radius' || x.art === 'fase' || x.art === 'winkel' || /:(t|l)$/.test(id)) {
      const p = profil(x);
      if (x.art === 'radius' && x.hinweis && x.nenn !== undefined)
        p.hinweis = `Der Nachweis rechnet mit r = ${ZAHL(x.nenn)} mm; das Flächenprofil lässt ${ZAHL(Math.max(x.nenn - t / 2, 0))} mm zu. Bei knapper Sicherheit den Radius einzeln tolerieren.`;
      out.push(p);
    } else out.push(x);
  }
  return out;
}

// ---------- Wellensitz von Wälzlagern ----------

/**
 * Toleranzklasse des Wellensitzes bei Umfangslast des Innenrings und mittlerer Belastung (allgemeiner Maschinenbau,
 * Zahnradgetriebe) nach den Richtlinien von DIN 5425 (Roloff/Matek TB 14-8). Kegelrollenlager: k6/m6 statt k5/m5
 * (Fußnote 4). undefined über 200 mm.
 */
export function lagersitzKlasse(bauart: LagerBauart, d: number): string | undefined {
  const kugel: [number, string][] = [[18, 'h5'], [100, 'k5'], [140, 'm5'], [200, 'm6']];
  const rollen: [number, string][] = [[40, 'k5'], [100, 'm5'], [140, 'm6'], [200, 'n6']];
  const pendel: [number, string][] = [[40, 'k5'], [65, 'm5'], [100, 'm6'], [140, 'n6'], [200, 'p6']];
  const t = bauart === 'pendelrollen' ? pendel : bauart === 'zylinderrollen' || bauart === 'kegelrollen' ? rollen : kugel;
  const k = t.find(([bis]) => d <= bis + EPS)?.[1];
  if (k && bauart === 'kegelrollen') return k.replace('k5', 'k6').replace('m5', 'm6');
  return k;
}

/** Tiefe t1 der Passfedernut: oberes Abmaß in mm nach Nutbreite (DIN 6885-1, Tabelle 1) */
export const passfederT1Abmass = (b: number) => (b <= 6 ? 0.1 : b <= 50 ? 0.2 : 0.3);
