/**
 * Modul Spezifikation (Etappe 1): Allgemeintoleranz, Bemaßung und Bezüge wählen; die Toleranzlandkarte zeigt für jede
 * Eigenschaft der Welle, ob sie eine Einzelangabe braucht oder welche Abweichung die Allgemeintoleranz zulässt.
 */
import { useState, type ReactNode } from 'react';
import { GEO_TABELLEN, kontur, LAENGEN_KLASSE_NAME, winkelText, type Abschnitt, type Eigenschaft, type GeoKlasse, type Groessenmass, type LaengenKlasse, type SpezStatus } from '../core';
import { Bereiche, Kopf } from './bereiche';
import { Ergebnis } from './ergebnis';
import { Icon } from './Icons';
import { RealgestaltAnsicht } from './RealgestaltView';
import { fmt } from './format';
import { Explain, Hilfe } from './help';
import type { Welle } from './model';
import { href } from './navigation';
import { allgemeinText, offeneVorschlaege, spezifikationPruefung, spezifikationsDaten, spezifikationZahlen, type AngabeWahl, type SpezEigenschaft, type SpezifikationEinstellungen, type SpezifikationsDaten } from './spezifikationModel';
import { markierer } from './standard';
import { NumberField, SelectField, StandardLeiste, Uebernommen, type Hinweis } from './ui';
import { Mittellinie, WellenKontur } from './wellenZeichnung';

export const STATUS_NAME: Record<SpezStatus, string> = { funktion: 'Angabe fehlt', einzeln: 'einzeln', norm: 'eigene Norm', allgemein: 'allgemein' };
const STATUS_FUELLUNG: Record<SpezStatus, string> = { funktion: '#fbe3cf', einzeln: 'var(--ok-soft)', norm: 'var(--na-soft)', allgemein: 'var(--surface-2)' };
const STATUS_TEXT: Record<SpezStatus, string> = { funktion: '#b4400a', einzeln: 'var(--ok)', norm: 'var(--na)', allgemein: 'var(--muted)' };
const RANG: Record<SpezStatus, number> = { allgemein: 0, einzeln: 1, norm: 2, funktion: 3 };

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

function nennText(x: Eigenschaft): string {
  if (x.nenn === undefined) return '';
  if (x.einheit === '°') return `${fmt(x.nenn, 1)}°`;
  return x.art === 'durchmesser' ? `Ø${fmt(x.nenn, 2)}` : fmt(x.nenn, 2);
}

/** Status eines Abschnitts: der höchste seiner Eigenschaften */
function abschnittStatus(liste: Eigenschaft[], id: string): SpezStatus {
  return liste.filter((x) => x.abschnittId === id).reduce<SpezStatus>((s, x) => (RANG[x.status] > RANG[s] ? x.status : s), 'allgemein');
}

const VB = 900;
const RAND = 40;

/** Toleranzlandkarte: Welle eingefärbt nach Status, Durchmesser mit Allgemeintoleranz, Bezüge A, B, C */
export function Toleranzlandkarte(props: { p: Welle; d: SpezifikationsDaten; auswahl?: string; onWahl?: (id?: string) => void }) {
  const { p, d } = props;
  const g = p.gestaltung;
  if (!g) return null;
  const k = kontur(g.abschnitte);
  if (!k.length) return null;
  const L = k[k.length - 1].x1;
  const dmax = Math.max(...k.map((s) => Math.max(s.dl, s.dr)));
  const s = Math.min((VB - 2 * RAND) / L, 110 / dmax);
  const x0 = (VB - L * s) / 2;
  const X = (x: number) => x0 + x * s;
  // Beschriftungen über der Welle, in Ebenen gestaffelt, damit sie sich nicht überdecken
  const EBENE = 15;
  const ebenen: number[] = [];
  const labels = k.map((st) => {
    const a = st.abschnitt;
    const dx = d.eigenschaften.find((x) => x.id === `${a.id}:d`);
    const feld = dx?.angabe && dx.vorschlag?.eingabe === 'wellenfeld' ? dx.angabe.text.replace(/\s*\(.*\)$/, '') : undefined;
    const text = a.art === 'kegel' ? 'Kegel' : a.art === 'gewinde' ? `M${fmt(a.d)}` : `Ø${fmt(a.d)}${feld ? ` ${feld}` : dx?.tol !== undefined ? ` ±${fmt(dx.tol)}` : ''}`;
    const xm = X((st.x0 + st.x1) / 2);
    const w = text.length * 6.4 + 6;
    let e = 0;
    while (ebenen[e] !== undefined && ebenen[e] > xm - w / 2) e++;
    ebenen[e] = xm + w / 2;
    return { a, text, xm, e, status: dx?.status ?? abschnittStatus(d.eigenschaften, a.id) };
  });
  const nEbenen = Math.max(1, ebenen.length);
  const yM = 18 + nEbenen * EBENE + 14 + (dmax / 2) * s;
  const yU = yM + (dmax / 2) * s;
  const hoehe = yU + 58;
  // Füllung nach dem Mantel (Durchmesser); Schultern und Elemente zeigen ihren Status eigens
  const status = (a: Abschnitt) => d.eigenschaften.find((x) => x.id === `${a.id}:d`)?.status ?? abschnittStatus(d.eigenschaften, a.id);
  const schultern = d.eigenschaften.filter((x) => (x.status === 'funktion' || x.status === 'einzeln') && /:schulter-(links|rechts)$/.test(x.id));
  const bezug = (x: number, y: number, name: string) => (
    <g key={name}>
      <path d={`M${x - 6} ${y} h12 l-6 -8 z`} fill="var(--text)" />
      <line x1={x} x2={x} y1={y} y2={y + 12} stroke="var(--text)" strokeWidth={1} />
      <rect x={x - 9} y={y + 12} width={18} height={18} fill="var(--surface)" stroke="var(--text)" strokeWidth={1} />
      <text x={x} y={y + 25.5} textAnchor="middle" className="verlauf-name">
        {name}
      </text>
    </g>
  );
  const sitz = (l: SpezifikationsDaten['lagerA']) => l && X((l.x0 + l.x1) / 2);
  return (
    <figure className="verlaeufe spez-karte">
      <svg className="chart" viewBox={`0 0 ${VB} ${hoehe}`} role="img" aria-label="Toleranzlandkarte der Welle">
        <WellenKontur k={k} X={X} yM={yM} s={s} strich={1.2} fuellung={(a) => STATUS_FUELLUNG[status(a)]} />
        <Mittellinie x1={X(0) - 8} x2={X(L) + 8} y={yM} />
        {k.map((st) => {
          const aktiv = props.auswahl === st.abschnitt.id;
          const r = Math.max(st.dl, st.dr) / 2;
          return (
            <rect
              key={st.abschnitt.id}
              x={X(st.x0)}
              y={yM - r * s}
              width={(st.x1 - st.x0) * s}
              height={2 * r * s}
              fill="transparent"
              stroke={aktiv ? 'var(--accent)' : 'none'}
              strokeWidth={2}
              style={{ cursor: 'pointer' }}
              onClick={() => props.onWahl?.(aktiv ? undefined : st.abschnitt.id)}
            >
              <title>{`${st.abschnitt.name}: ${STATUS_NAME[status(st.abschnitt)]}`}</title>
            </rect>
          );
        })}
        {schultern.map((x) => {
          const st = k.find((y) => y.abschnitt.id === x.abschnittId);
          if (!st) return null;
          const links = x.id.endsWith('links');
          const xs = X(links ? st.x0 : st.x1);
          const nb = k[k.indexOf(st) + (links ? -1 : 1)];
          const r0 = ((links ? nb?.dr : nb?.dl) ?? 0) / 2;
          const r1 = st.abschnitt.d / 2;
          return (
            <g key={x.id} stroke={STATUS_TEXT[x.status]} strokeWidth={3}>
              <title>{`${st.abschnitt.name}, ${x.element}: ${x.grund ?? ''}`}</title>
              <line x1={xs} x2={xs} y1={yM - r0 * s} y2={yM - r1 * s} />
              <line x1={xs} x2={xs} y1={yM + r0 * s} y2={yM + r1 * s} />
            </g>
          );
        })}
        {labels.map((l) => {
          const y = yM - (dmax / 2) * s - 10 - l.e * EBENE;
          const st = k.find((x) => x.abschnitt.id === l.a.id)!;
          const yK = yM - (Math.max(st.dl, st.dr) / 2) * s;
          return (
            <g key={l.a.id} style={{ cursor: 'pointer' }} onClick={() => props.onWahl?.(props.auswahl === l.a.id ? undefined : l.a.id)}>
              <line x1={l.xm} x2={l.xm} y1={y + 3} y2={yK - 2} stroke="var(--border-strong)" strokeWidth={0.7} />
              <text x={l.xm} y={y} textAnchor="middle" className="verlauf-name" fill={STATUS_TEXT[l.status]} style={{ fontWeight: props.auswahl === l.a.id ? 700 : undefined }}>
                {l.text}
              </text>
            </g>
          );
        })}
        {d.lagerA && d.lagerB && (
          <>
            {bezug(sitz(d.lagerA)!, yU + 10, 'A')}
            {bezug(sitz(d.lagerB)!, yU + 10, 'B')}
          </>
        )}
        {d.bezugC && (() => {
          // Bezugsdreieck an der Schulterfläche (untere Hälfte), Rahmen zur Seite des Bundes versetzt
          const x = X(d.bezugC.x);
          const st = k.find((y) => y.abschnitt.id === d.bezugC!.abschnittId)!;
          const nb = k[k.indexOf(st) + (d.bezugC.seite === 'links' ? -1 : 1)];
          const rIn = ((d.bezugC.seite === 'links' ? nb?.dr : nb?.dl) ?? 0) / 2;
          const yS = yM + ((rIn + d.bezugC.d / 2) / 2) * s;
          const dir = d.bezugC.seite === 'links' ? -1 : 1;
          const xt = x - dir * 44;
          return (
            <g>
              <path d={`M${x} ${yS - 6} v12 l${dir * 8} -6 z`} fill="var(--text)" />
              <polyline points={`${x + dir * 8},${yS} ${xt},${yS} ${xt},${yU + 22}`} fill="none" stroke="var(--text)" strokeWidth={1} />
              <rect x={xt - 9} y={yU + 22} width={18} height={18} fill="var(--surface)" stroke="var(--text)" strokeWidth={1} />
              <text x={xt} y={yU + 35.5} textAnchor="middle" className="verlauf-name">
                C
              </text>
            </g>
          );
        })()}
      </svg>
      <figcaption className="muted">
        <span className="spez-legende" style={{ background: STATUS_FUELLUNG.funktion }} /> Funktionsfläche ohne Einzelangabe{' '}
        <span className="spez-legende" style={{ background: STATUS_FUELLUNG.einzeln }} /> einzeln spezifiziert (kräftige Linie: Anlageschulter){' '}
        <span className="spez-legende" style={{ background: STATUS_FUELLUNG.norm }} /> eigene Norm (Gewinde, Profil){' '}
        <span className="spez-legende" style={{ background: STATUS_FUELLUNG.allgemein }} /> Allgemeintoleranz genügt. Maße mit der Abweichung nach Allgemeintoleranz; A, B, C sind die Bezüge. Klick auf einen Abschnitt filtert die Tabelle.
      </figcaption>
    </figure>
  );
}

/** Aktionen der Tabelle: Vorschlag bestätigen, eigenen Wert setzen, Wahl zurücknehmen, bewusst allgemein lassen */
export interface AngabeAktionen {
  bestaetigen: (x: SpezEigenschaft) => void;
  eigen: (x: SpezEigenschaft, wert: string) => void;
  zuruecknehmen: (x: SpezEigenschaft) => void;
  allgemein: (x: SpezEigenschaft) => void;
}

/** Tabelle aller Eigenschaften, nach Abschnitten gruppiert */
export function EigenschaftenTabelle(props: { p: Welle; d: SpezifikationsDaten; geo: GeoKlasse; filter?: (x: SpezEigenschaft) => boolean; aktionen?: AngabeAktionen }) {
  const { p, d } = props;
  const k = p.gestaltung ? kontur(p.gestaltung.abschnitte) : [];
  const liste = d.eigenschaften.filter(props.filter ?? (() => true));
  const gruppen: { titel: string; zeilen: SpezEigenschaft[] }[] = [];
  for (const st of k) {
    const z = liste.filter((x) => x.abschnittId === st.abschnitt.id);
    const a = st.abschnitt;
    const lager = a.id === d.lagerA?.id ? ' (Lager A)' : a.id === d.lagerB?.id ? ' (Lager B)' : '';
    if (z.length) gruppen.push({ titel: `${a.name}${lager}: ${a.art === 'kegel' ? 'Kegel' : `Ø${fmt(a.d)}`} × ${fmt(a.l)} mm`, zeilen: z });
  }
  const rest = liste.filter((x) => !x.abschnittId);
  if (rest.length) gruppen.push({ titel: 'Welle gesamt und Bohrungen', zeilen: rest });
  if (!gruppen.length) return <p className="hint">Keine Eigenschaften für diese Auswahl.</p>;
  const spalten = props.aktionen ? 6 : 5;
  return (
    <div className="table-wrap">
      <table className="values spez-tabelle">
        <thead>
          <tr>
            <th>Formelement</th>
            <th>Eigenschaft</th>
            <th className="num">Nennmaß</th>
            <th className="num">Zeichnungsangabe bzw. zulässige Abweichung</th>
            <th>Status</th>
            {props.aktionen && <th />}
          </tr>
        </thead>
        <tbody>
          {gruppen.map((gr) => (
            <SpezGruppe key={gr.titel} titel={gr.titel} zeilen={gr.zeilen} geo={props.geo} spalten={spalten} aktionen={props.aktionen} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SpezGruppe({ titel, zeilen, geo, spalten, aktionen }: { titel: string; zeilen: SpezEigenschaft[]; geo: GeoKlasse; spalten: number; aktionen?: AngabeAktionen }) {
  return (
    <>
      <tr className="spez-gruppe">
        <td colSpan={spalten}>{titel}</td>
      </tr>
      {zeilen.map((x) => (
        <SpezZeile key={x.id} x={x} geo={geo} aktionen={aktionen} />
      ))}
    </>
  );
}

function SpezZeile({ x, geo, aktionen }: { x: SpezEigenschaft; geo: GeoKlasse; aktionen?: AngabeAktionen }) {
  const [bearbeiten, setBearbeiten] = useState(false);
  const zul = zulaessigText(x, geo);
  const offen = x.status === 'funktion' && zul === 'nicht begrenzt';
  const ang = x.angabe;
  const quelleKurz = zul === 'nicht begrenzt' ? x.quelle.replace(/^nicht begrenzt:?\s*\(?/, '').replace(/\)$/, '') : x.quelle;
  const startwert = ang ? (x.angabe?.herkunft === 'eigen' ? ang.text.replace(/\s*Ⓔ?\s*\(.*\)$/, '').replace(/^[^\d+−-]*\s/, '') : x.vorschlag?.wert) : x.vorschlag?.wert;
  const einheit = x.vorschlag?.eingabe === 'rz' ? 'µm' : x.vorschlag?.eingabe === 'zahl' || (!x.vorschlag && x.art !== 'durchmesser') ? 'mm' : '';
  return (
    <tr className={ang?.herkunft === 'vorschlag' ? 'spez-vorschlag' : undefined}>
      <td>{x.element}</td>
      <td>
        {x.name}
        {(x.grund || x.hinweis) && <div className="hint">{x.status === 'funktion' || x.status === 'einzeln' ? (x.grund ?? x.hinweis) : (x.hinweis ?? x.grund)}</div>}
      </td>
      <td className="num">{nennText(x)}</td>
      <td className="num">
        {bearbeiten && aktionen ? (
          <form
            className="spez-eingabe"
            onSubmit={(ev) => {
              ev.preventDefault();
              const w = String(new FormData(ev.currentTarget).get('wert') ?? '').trim();
              if (w) aktionen.eigen(x, w);
              setBearbeiten(false);
            }}
          >
            {x.vorschlag?.symbol && <span>{x.vorschlag.symbol}</span>}
            <input name="wert" defaultValue={startwert} autoFocus aria-label="Angabe" placeholder={x.art === 'durchmesser' ? 'z. B. k6' : 'Wert'} />
            {einheit && <span className="unit">{einheit}</span>}
            {x.vorschlag?.bezug && <span>{x.vorschlag.bezug}</span>}
            <button type="submit" title="Übernehmen">
              <Icon name="check" />
            </button>
          </form>
        ) : ang ? (
          <>
            <strong className={ang.fehler ? 'error' : undefined}>{ang.text}</strong>
            {ang.fehler && <div className="hint error">{ang.fehler}</div>}
            <div className="hint">
              {ang.herkunft === 'vorschlag' ? 'Vorschlag: ' : ''}
              {x.angabe!.quelle}
            </div>
          </>
        ) : (
          <>
            <span className={offen ? 'error' : zul === 'nicht begrenzt' || zul.startsWith('nach') ? 'muted' : undefined}>{zul}</span>
            <div className="hint">{x.bewusstAllgemein ? `bewusst allgemein · ${quelleKurz}` : quelleKurz}</div>
          </>
        )}
      </td>
      <td>
        <span className={`spez-status ${x.status}`}>{ang?.herkunft === 'vorschlag' ? 'Vorschlag' : STATUS_NAME[x.status]}</span>
      </td>
      {aktionen && (
        <td className="spez-aktionen">
          {ang?.herkunft === 'vorschlag' && !bearbeiten && (
            <button className="icon-btn" title="Vorschlag übernehmen" onClick={() => aktionen.bestaetigen(x)}>
              <Icon name="check" />
            </button>
          )}
          {(ang || x.status === 'funktion' || x.bewusstAllgemein) && !bearbeiten && x.vorschlag?.eingabe !== 'text' && (
            <button className="icon-btn" title="Eigenen Wert angeben" onClick={() => setBearbeiten(true)}>
              <Icon name="edit" />
            </button>
          )}
          {(ang?.herkunft === 'eigen' || x.bewusstAllgemein || (ang?.herkunft === 'bestaetigt' && x.vorschlag?.eingabe !== 'rz' && x.vorschlag?.eingabe !== 'text')) && (
            <button className="icon-btn" title={x.bewusstAllgemein ? 'Doch einzeln angeben' : 'Zurück zum Vorschlag'} onClick={() => aktionen.zuruecknehmen(x)}>
              ↺
            </button>
          )}
          {(x.status === 'einzeln' || x.status === 'funktion') && x.vorschlag?.eingabe !== 'rz' && (
            <button className="icon-btn" title="Bewusst der Allgemeintoleranz überlassen" onClick={() => aktionen.allgemein(x)}>
              <Icon name="trash" />
            </button>
          )}
        </td>
      )}
    </tr>
  );
}

/** Hinweise: welche Funktionsflächen offen sind, was ohne ISO 2768-2 nicht begrenzt ist */
export function spezifikationHinweise(p: Welle, d: SpezifikationsDaten, s: SpezifikationEinstellungen): Hinweis[] {
  const h: Hinweis[] = [];
  if (d.fehler) h.push({ art: 'warn', text: d.fehler });
  const k = p.gestaltung ? kontur(p.gestaltung.abschnitte) : [];
  for (const st of k) {
    const a = st.abschnitt;
    const f = d.eigenschaften.filter((x) => x.abschnittId === a.id && x.status === 'funktion');
    if (!f.length) continue;
    const dx = d.eigenschaften.find((x) => x.id === `${a.id}:d`);
    const namen = [...new Set(f.map((x) => (x.element === 'Mantel' ? x.name : `${x.element} (${x.name})`)))].join(', ');
    const allgemein = dx?.tol !== undefined && dx.status === 'funktion' ? ` Die Allgemeintoleranz ließe Ø${fmt(a.d)} ±${fmt(dx.tol)} mm zu${s.geo === 'keine' || s.system === '22081' ? ' und begrenzt Form und Lage nicht' : ''}.` : '';
    h.push({ art: 'warn', text: <>{a.name}: {namen} brauchen Einzelangaben.{allgemein}</> });
  }
  if (s.system === '22081') {
    h.push({
      art: 'warn',
      text: 'ISO 22081: Durchmesser sind Größenmaße und deshalb von der Flächenprofilangabe ausgenommen (Regel D1). Rundheit, Geradheit und Rundlauf der Zylinder sind damit nicht begrenzt, ebenso die Lage von Querbohrungen und Nuten. Wo das stört, braucht es Einzelangaben.',
    });
    h.push('Die Bezugselemente A, B und C fallen nicht unter die allgemeine Spezifikation (Regel D3); sie brauchen eigene Form- bzw. Lagetoleranzen.');
  } else if (s.geo === 'keine')
    h.push({
      art: 'warn',
      text: 'Ohne ISO 2768-2 auf der Zeichnung sind Rundheit, Geradheit, Rundlauf und Symmetrie nirgends begrenzt: Nach dem Unabhängigkeitsprinzip begrenzt ein Durchmessermaß nur das Zweipunktmaß. Schultern sind nur in ihrer Richtung über die Winkeltoleranz begrenzt.',
    });
  else if (!GEO_TABELLEN) h.push(`Die Werte von ISO 2768-2 (Klasse ${s.geo}) sind noch nicht hinterlegt; Form und Lage zeigen deshalb noch keine Zahl.`);
  return h;
}

type Filter = 'alle' | 'funktion' | 'vorschlag' | 'allgemein';

export function SpezifikationSeite({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const s = p.spezifikation!;
  const setS = (patch: Partial<SpezifikationEinstellungen>) => set({ spezifikation: { ...s, ...patch } });
  const std = markierer(s, s.standard, (patch) => setS(patch as Partial<SpezifikationEinstellungen>));
  const d = spezifikationsDaten(p);
  const z = spezifikationZahlen(d);
  const [auswahl, setAuswahl] = useState<string>();
  const [filter, setFilter] = useState<Filter>('alle');
  const g = p.gestaltung;
  const konturText = g?.abschnitte.length ? `${g.abschnitte.length} Abschnitte, L = ${fmt(kontur(g.abschnitte).reduce((m, x) => Math.max(m, x.x1), 0), 1)} mm` : undefined;
  const offen = offeneVorschlaege(d);
  const pruef = spezifikationPruefung(p, d);
  const waehle = (id: string, w: AngabeWahl | undefined) => {
    const angaben = { ...(s.angaben ?? {}) };
    if (w) angaben[id] = w;
    else delete angaben[id];
    setS({ angaben });
  };
  const setzeRz = (x: SpezEigenschaft, wert: string) => {
    const rz = Number(wert.replace(',', '.').replace(/^Rz\s*/i, ''));
    if (!g || !x.abschnittId || !(rz > 0)) return;
    set({ gestaltung: { ...g, abschnitte: g.abschnitte.map((a) => (a.id === x.abschnittId ? { ...a, Rz: rz } : a)) } });
  };
  const aktionen: AngabeAktionen = {
    bestaetigen: (x) => (x.vorschlag?.eingabe === 'rz' ? setzeRz(x, x.vorschlag.wert) : waehle(x.id, { art: 'bestaetigt' })),
    eigen: (x, wert) => (x.vorschlag?.eingabe === 'rz' ? setzeRz(x, wert) : waehle(x.id, { art: 'eigen', wert })),
    zuruecknehmen: (x) => waehle(x.id, undefined),
    allgemein: (x) => waehle(x.id, { art: 'allgemein' }),
  };
  const alleUebernehmen = () => {
    const angaben = { ...(s.angaben ?? {}) };
    let ab = g?.abschnitte;
    for (const x of offen) {
      if (x.vorschlag?.eingabe === 'rz') {
        const rz = Number(x.vorschlag.wert.replace(',', '.'));
        if (ab && rz > 0) ab = ab.map((a) => (a.id === x.abschnittId ? { ...a, Rz: rz } : a));
      } else angaben[x.id] = { art: 'bestaetigt' };
    }
    set({ spezifikation: { ...s, angaben }, ...(g && ab ? { gestaltung: { ...g, abschnitte: ab } } : {}) });
  };
  const filterFn = (x: SpezEigenschaft) => (!auswahl || x.abschnittId === auswahl) && (filter === 'alle' || (filter === 'funktion' ? x.status !== 'allgemein' : filter === 'vorschlag' ? x.angabe?.herkunft === 'vorschlag' : x.status === 'allgemein'));
  const gewaehlt = auswahl ? g?.abschnitte.find((a) => a.id === auswahl) : undefined;
  const chip = (f: Filter, label: ReactNode) => (
    <button className={filter === f ? 'chip active' : 'chip'} onClick={() => setFilter(f)}>
      {label}
    </button>
  );

  return (
    <section className="card">
      <div className="card-body">
        <Bereiche schluessel="spezifikation">
          <Explain title="Was hier festgelegt wird">
            Die Gestaltung legt die ideale Geometrie fest. Die Zeichnung muss zusätzlich sagen, wie weit das reale Teil davon abweichen
            darf. Alles, was nicht einzeln toleriert ist, regelt die Allgemeintoleranz im Schriftfeld. Hier steht für jede Eigenschaft der
            Welle, welche Abweichung das konkret bedeutet und wo eine Funktion eine Einzelangabe verlangt. Es gilt das
            Unabhängigkeitsprinzip (ISO 8015): Ein Durchmessermaß begrenzt nur das Zweipunktmaß (ISO 14405-1), nicht Rundheit, Geradheit
            oder Lage. Passflächen brauchen deshalb die Hüllbedingung Ⓔ oder eigene Formtoleranzen.
          </Explain>
          <StandardLeiste std={s.standard} obj={s} setze={(standard) => setS({ standard })} patch={(x) => setS(x as Partial<SpezifikationEinstellungen>)} />

          <Kopf titel="Grundlagen" info={allgemeinText(s)} />
          <div className="grid three">
            <SelectField<SpezifikationEinstellungen['system']>
              label="Allgemeintoleranzen nach"
              value={s.system}
              options={[
                { value: '22081', label: 'ISO 22081 (Flächenprofil + Größenmaß)' },
                { value: '2768', label: 'ISO 2768-1 und -2 (z. B. mK)' },
              ]}
              onChange={(system) => setS({ system })}
              standard={std('system', s.system)}
              hint={
                <Hilfe
                  was="ISO 22081 (2021) regelt allgemeine Spezifikationen neu: eine Flächenprofiltoleranz zu einem Bezugssystem für alle Flächen und ein allgemeines Größenmaß für Durchmesser und Breiten. ISO 2768-2 gilt als zurückgezogen."
                  woher="Vorgabe der Hochschule oder Firma. Laut nationalem Vorwort der DIN EN ISO 22081 war der Ersatz von ISO 2768-2 nicht beabsichtigt; ältere Zeichnungen verweisen deshalb datiert auf „ISO 2768-2:1989“. Werte für ISO 22081 legt der Konstrukteur fest, Tabellen dafür bietet DIN 2769."
                  wofuer="Welche Abweichungen ohne Einzelangabe zulässig sind."
                />
              }
            />
            {s.system === '22081' ? (
              <>
                <NumberField
                  label="Flächenprofil t"
                  unit="mm"
                  value={s.profil}
                  min={0}
                  onChange={(profil) => setS({ profil })}
                  standard={std('profil', s.profil)}
                  hint={<Hilfe was="Breite der Toleranzzone um jede Fläche, die kein Größenmaß hat (Schultern, Stirnflächen, Kegel, Radien, Fasen), bezogen auf A–B und C. Jede Fläche darf also ±t/2 von ihrer Nennlage abweichen." woher="Frei wählbar; 0,5 mm ist das Beispiel der Norm. Tabellenwerte nach Größe bietet DIN 2769." />}
                />
                <SelectField<Groessenmass['art']>
                  label="Allgemeines Größenmaß"
                  value={s.groesse.art}
                  options={[
                    { value: 'tabelle', label: 'Tabelle ISO 2768-1' },
                    { value: 'js', label: 'Toleranzgrad js (ISO 286)' },
                    { value: 'fest', label: 'fester Wert ±t' },
                  ]}
                  onChange={(art) => setS({ groesse: art === 'fest' ? { art, t: 0.2 } : art === 'js' ? { art, grad: 13 } : { art } })}
                  standard={std('groesse', s.groesse)}
                  hint={<Hilfe was="Toleranz für alle Durchmesser, Bund- und Nutbreiten ohne eigene Toleranz." woher="ISO 22081, Tabelle 2: ±t, ein Toleranzgrad wie js13 oder eine Tabelle, auf die im Schriftfeld verwiesen wird." wofuer="Größenmaße; ihre Form und Lage begrenzt die allgemeine Spezifikation nicht (Regel D1)." />}
                />
                {s.groesse.art === 'tabelle' && (
                  <SelectField<LaengenKlasse>
                    label="Tabelle ISO 2768-1, Klasse"
                    value={s.laenge}
                    options={(['f', 'm', 'c', 'v'] as const).map((x) => ({ value: x, label: `${x} (${LAENGEN_KLASSE_NAME[x]})` }))}
                    onChange={(laenge) => setS({ laenge })}
                    standard={std('laenge', s.laenge)}
                  />
                )}
                {s.groesse.art === 'js' && (
                  <SelectField<number>
                    label="Toleranzgrad"
                    value={s.groesse.grad}
                    options={[11, 12, 13, 14, 15, 16].map((g) => ({ value: g, label: `js${g}` }))}
                    onChange={(grad) => setS({ groesse: { art: 'js', grad } })}
                  />
                )}
                {s.groesse.art === 'fest' && <NumberField label="Größenmaß ±t" unit="mm" value={s.groesse.t} min={0} onChange={(t) => setS({ groesse: { art: 'fest', t } })} />}
              </>
            ) : (
              <>
                <SelectField<LaengenKlasse>
                  label="Längen und Winkel (ISO 2768-1)"
                  value={s.laenge}
                  options={(['f', 'm', 'c', 'v'] as const).map((x) => ({ value: x, label: `ISO 2768-${x} (${LAENGEN_KLASSE_NAME[x]})` }))}
                  onChange={(laenge) => setS({ laenge })}
                  standard={std('laenge', s.laenge)}
                  hint={<Hilfe was="Grenzabmaße für alle Längen, Durchmesser, Radien, Fasen und Winkel ohne eigene Toleranz (ISO 2768-1)." woher="Steht im Schriftfeld, z. B. „ISO 2768-mK“; für gedrehte Wellen meist m." />}
                />
                <SelectField<GeoKlasse>
                  label="Form und Lage (ISO 2768-2)"
                  value={s.geo}
                  options={[
                    { value: 'H', label: 'H (fein)' },
                    { value: 'K', label: 'K (mittel)' },
                    { value: 'L', label: 'L (grob)' },
                    { value: 'keine', label: 'keine (nur ISO 2768-1)' },
                  ]}
                  onChange={(geo) => setS({ geo })}
                  standard={std('geo', s.geo)}
                  hint={<Hilfe was="Allgemeintoleranzen für Geradheit, Rundheit, Rundlauf, Planlauf, Symmetrie (ISO 2768-2:1989, zurückgezogen)." woher="Zweiter Buchstabe im Schriftfeld (H, K, L)." wofuer="Ohne sie begrenzt nichts die Form und Lage der nicht einzeln tolerierten Flächen." />}
                />
                <SelectField<SpezifikationEinstellungen['bemassung']>
                  label="Längsmaße"
                  value={s.bemassung}
                  options={[
                    { value: 'kette', label: 'als Kette (Abschnittslängen)' },
                    { value: 'bezug', label: 'ab linkem Wellenende' },
                  ]}
                  onChange={(bemassung) => setS({ bemassung })}
                  standard={std('bemassung', s.bemassung)}
                  hint={<Hilfe was="Wie die Längen auf der Zeichnung stehen." woher="Bei einer Kette addieren sich die Abmaße entlang der Welle; ab einem Ende hat jede Lage ihr eigenes Abmaß." />}
                />
              </>
            )}
          </div>
          <div className="grid three">
            <Uebernommen label="Kontur" wert={konturText} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={<Hilfe wofuer="Alle Formelemente der Welle und ihre Nennmaße." />} />
            <Uebernommen
              label="Bezug A–B"
              wert={d.lagerA && d.lagerB ? `${d.lagerA.name} und ${d.lagerB.name}` : undefined}
              quelle="Gestaltung"
              href={href(p.id, 'gestaltung')}
              hint={<Hilfe was="Gemeinsame Achse der beiden Lagersitze (ISO 5459). Um sie dreht sich die Welle im Betrieb; Rund- und Planlauf beziehen sich auf sie." woher="Abschnitte der Art Lagersitz, Zuordnung A/B wie in der Lagerung." />}
            />
            <Uebernommen
              label="Bezug C"
              wert={d.bezugC ? `Schulter am Festlager ${d.festlager}` : undefined}
              quelle={p.lagerung ? 'Lagerung' : 'Entwurf'}
              href={href(p.id, p.lagerung ? 'lagerung' : 'entwurf')}
              hint={<Hilfe was="Axialer Bezug: die Schulter, an der das Festlager anliegt. Funktionsmaße in Längsrichtung gehen von ihr aus." />}
            />
          </div>

          <Kopf titel="Toleranzlandkarte" info={`${z.einzeln} einzeln · ${z.funktion} offen · ${z.allgemein} allgemein`} />
          <Toleranzlandkarte p={p} d={d} auswahl={auswahl} onWahl={setAuswahl} />
          <div className="chips spez-filter">
            {chip('alle', `Alle (${z.gesamt})`)}
            {chip('funktion', `Einzelangabe oder Norm (${z.gesamt - z.allgemein})`)}
            {offen.length > 0 && chip('vorschlag', `Vorschlag ungeprüft (${offen.length})`)}
            {chip('allgemein', `Der Allgemeintoleranz überlassen (${z.allgemein})`)}
            {gewaehlt && (
              <button className="chip active" onClick={() => setAuswahl(undefined)} title="Auswahl aufheben">
                {gewaehlt.name} ×
              </button>
            )}
          </div>
          {offen.length > 0 && (
            <div className="spez-leiste">
              <span>
                {offen.length} {offen.length === 1 ? 'Vorschlag ist' : 'Vorschläge sind'} noch nicht geprüft. Jeder Vorschlag nennt seine Quelle; Richtwerte sind nicht aus einer Norm.
              </span>
              <button onClick={alleUebernehmen}>
                <Icon name="check" /> Alle übernehmen
              </button>
            </div>
          )}
          <EigenschaftenTabelle p={p} d={d} geo={s.geo} filter={filterFn} aktionen={aktionen} />

          <Kopf
            titel="Ideal und real"
            info={
              <Hilfe
                was="Eine mögliche reale Welle, die jede Angabe gerade noch einhält. So wird sichtbar, was eine Angabe tatsächlich begrenzt und was nicht: Ein Durchmessermaß allein prüft nur das Zweipunktmaß, ein Gleichdick mit großer Rundheitsabweichung besteht diese Prüfung."
                woher="Modell: örtliches Zweipunktmaß kegelig zwischen den Grenzmaßen, Querschnitt als Gleichdick mit drei Bögen, Achse gebogen und versetzt. Grenzen: Hülle Ⓔ (ISO 14405-1), Zylinderform bzw. Rundheit, Rund- oder Gesamtrundlauf (ISO 1101). Nicht begrenzte Abweichungen zeigt ein Beispielwert von 1,5 × Maßtoleranz."
                wofuer="Prüfen, ob die Zeichnung die Funktion sichert: Lagersitz, Pressverband und Dichtung brauchen begrenzte Form und Lage."
              />
            }
          />
          <RealgestaltAnsicht p={p} d={d} auswahl={auswahl} onWahl={setAuswahl} />

          <Kopf titel="Ergebnis" />
          <Ergebnis kriterien={pruef.kriterien} hinweise={[...pruef.widersprueche.map((text) => ({ art: 'warn' as const, text })), ...spezifikationHinweise(p, d, s)]} />
        </Bereiche>
      </div>
    </section>
  );
}
