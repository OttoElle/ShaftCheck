/**
 * Spezifikation je Abschnitt in Schritten (wie die Querschnitte im Nachweis): Maß, Form, Lage, Oberfläche, Elemente.
 * Jeder Schritt zeigt eine Skizze des Abschnitts mit seinen Nachbarn und genau den Angaben, um die es gerade geht.
 * Vorschläge sind Standardwerte: ein Klick auf „Std“ bestätigt sie, eine Eingabe ersetzt sie.
 */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { kontur, type Abschnitt, type GeoKlasse } from '../core';
import { fmt } from './format';
import { Collapsible, Hilfe, InfoPop } from './help';
import { Icon } from './Icons';
import { KompaktAnsicht, SchrittKarte, Schrittfolge, useKompakt, type Ansicht } from './schritte';
import type { Welle } from './model';
import { QuerschnittVergleich } from './RealgestaltView';
import { eingabeOhneVorschlag, istOffen, SPEZ_SCHRITTE, spezSchritt, type AngabeWahl, type SpezEigenschaft, type SpezifikationsDaten } from './spezifikationModel';
import { nennText, zulaessigText } from './spezText';
import { Mittellinie, WellenKontur } from './wellenZeichnung';

export interface SpezAktionen {
  /** Entscheidung zu einer Eigenschaft setzen (undefined = zurück zum Vorschlag) */
  wahl: (id: string, w: AngabeWahl | undefined) => void;
  /** mehrere Vorschläge auf einmal bestätigen */
  bestaetigeAlle: (liste: SpezEigenschaft[]) => void;
  /** Rauheit in der Gestaltung setzen */
  rz: (abschnittId: string, rz: number) => void;
}

/** Symbol einer Eigenschaft für Kopf, Zeile und Skizze */
export function symbolVon(x: SpezEigenschaft): string {
  const e = x.id.split(':').pop() ?? '';
  const s = x.angabe && x.vorschlag?.symbol ? (x.angabe.text.trim().split(' ')[0] ?? x.vorschlag.symbol) : x.vorschlag?.symbol;
  if (x.art === 'durchmesser') return 'Ø';
  if (e === 'rz') return '√';
  if (e === 'rundheit') return s ?? '○';
  if (e === 'geradheit') return '⏤';
  if (e === 'rundlauf' || e.startsWith('schulter-')) return s && s !== '±' ? s : x.unbegrenzt || x.geo ? '↗' : '∟';
  if (e === 'sym') return '⌯';
  if (x.art === 'radius') return 'R';
  if (x.art === 'fase') return '⊿';
  if (x.art === 'winkel') return '∠';
  if (x.art === 'nut') return '⊓';
  return '↔';
}

/** Kurztext der Angabe ohne Abmaße, für Kopf und Skizze */
export function kurzText(x: SpezEigenschaft, geo: GeoKlasse): string {
  if (x.angabe) return x.angabe.text.replace(/\s*\(.*\)$/, '');
  const z = zulaessigText(x, geo);
  return z.replace(/^Zone (\S+) mm.*/, '⌓ $1').replace(/ mm$/, '');
}

const FARBE = { einzeln: 'var(--accent)', offen: '#b4400a', allgemein: 'var(--muted)' };
const farbe = (x: SpezEigenschaft) => (x.status === 'funktion' ? FARBE.offen : x.angabe ? FARBE.einzeln : FARBE.allgemein);

// ---------- Skizze ----------

const SVB = 520;

/** Toleranzrahmen nach ISO 1101: Zellen nebeneinander */
function Rahmen({ x, y, zellen, f }: { x: number; y: number; zellen: string[]; f: string }) {
  let cx = x;
  return (
    <g>
      {zellen.map((z, i) => {
        const w = zellBreite(z);
        const g = (
          <g key={i}>
            <rect x={cx} y={y} width={w} height={18} fill="var(--surface)" stroke={f} strokeWidth={1} />
            <text x={cx + w / 2} y={y + 13} textAnchor="middle" className="spez-rahmen" style={{ fill: f }}>
              {z}
            </text>
          </g>
        );
        cx += w;
        return g;
      })}
    </g>
  );
}
const zellBreite = (z: string) => Math.max(18, z.length * 7 + 8);
const rahmenBreite = (zellen: string[]) => zellen.reduce((s, z) => s + zellBreite(z), 0);

/** Zellen des Toleranzrahmens bzw. Beschriftung einer Eigenschaft */
function zellen(x: SpezEigenschaft, geo: GeoKlasse): string[] {
  const t = kurzText(x, geo);
  const m = /^([⌭○↗⌰⌯⏤⌓])\s+(\S+)(?:\s+(.+))?$/.exec(t);
  if (m) return [m[1], m[2], ...(m[3] ? [m[3]] : [])];
  return [t];
}

interface Marke {
  x: SpezEigenschaft;
  /** Zielpunkt in der Skizze */
  tx: number;
  ty: number;
}

/** Skizze des Abschnitts mit Nachbarn und den Angaben des aktuellen Schritts */
export function AbschnittSkizze({ p, d, a, schritt, zeilen, geo }: { p: Welle; d: SpezifikationsDaten; a: Abschnitt; schritt: number; zeilen: SpezEigenschaft[]; geo: GeoKlasse }) {
  const k = kontur(p.gestaltung?.abschnitte ?? []);
  const i = k.findIndex((st) => st.abschnitt.id === a.id);
  if (i < 0) return null;
  const st = k[i];
  const L = k[k.length - 1].x1;
  const rand = Math.min(Math.max(st.x1 - st.x0, a.d, 20) * 0.8, 60);
  const xA = Math.max(0, st.x0 - rand);
  const xB = Math.min(L, st.x1 + rand);
  const sicht = k.filter((t) => t.x1 > xA && t.x0 < xB);
  const dmax = Math.max(...sicht.map((t) => Math.max(t.dl, t.dr)));
  const s = Math.min((SVB - 60) / (xB - xA), 130 / dmax);
  const off = (SVB - (xB - xA) * s) / 2;
  const X = (x: number) => off + (x - xA) * s;
  const OBEN = 74;
  const yM = OBEN + (dmax / 2) * s;
  const Yo = (r: number) => yM - r * s;
  const Yu = (r: number) => yM + r * s;
  const H = yM + (dmax / 2) * s + 58;
  const clip = `spez-clip-${a.id}`;
  const mitte = (f: number) => X(st.x0 + (st.x1 - st.x0) * f);
  const r = a.d / 2;
  const nb = (seite: 'links' | 'rechts') => (seite === 'links' ? k[i - 1]?.dr : k[i + 1]?.dl);
  const element = (x: SpezEigenschaft) => {
    const t = x.id.split(':');
    return t.length > 2 ? a.elemente.find((e) => e.id === t[1]) : undefined;
  };

  // Ziele der Angaben
  const marken: Marke[] = [];
  const masse: ReactNode[] = [];
  const BRUCH = [0.35, 0.6, 0.2, 0.8, 0.5];
  let n = 0;
  for (const x of zeilen) {
    const e = x.id.split(':').pop() ?? '';
    if (x.vorschlag?.eingabe === 'text') continue;
    if (x.art === 'durchmesser' && x.id === `${a.id}:d`) {
      const xd = mitte(0.28);
      const f = farbe(x);
      masse.push(
        <g key={x.id}>
          <line x1={xd} x2={xd} y1={Yo(r) + 1} y2={Yu(r) - 1} stroke={f} strokeWidth={1} markerStart="url(#spez-pfeil)" markerEnd="url(#spez-pfeil)" />
          <text x={xd - 5} y={yM} textAnchor="middle" transform={`rotate(-90 ${xd - 5} ${yM})`} className="spez-mass" style={{ fill: f }}>
            {`Ø${fmt(a.d)} ${kurzText(x, geo)}`}
          </text>
        </g>,
      );
      continue;
    }
    if ((e === 'l' || e === 'x') && x.id.split(':').length === 2) {
      const y = Yu(dmax / 2) + 24;
      const f = farbe(x);
      const x1 = e === 'x' ? X(Math.max(xA, 0)) : X(st.x0);
      masse.push(
        <g key={x.id}>
          <line x1={X(st.x0)} x2={X(st.x0)} y1={Yu(st.dl / 2) + 3} y2={y + 4} stroke="var(--muted)" strokeWidth={0.6} />
          <line x1={X(st.x1)} x2={X(st.x1)} y1={Yu(st.dr / 2) + 3} y2={y + 4} stroke="var(--muted)" strokeWidth={0.6} />
          <line x1={x1} x2={X(st.x1)} y1={y} y2={y} stroke={f} strokeWidth={1} markerStart="url(#spez-pfeil)" markerEnd="url(#spez-pfeil)" />
          <text x={(x1 + X(st.x1)) / 2} y={y - 4} textAnchor="middle" className="spez-mass" style={{ fill: f }}>
            {`${fmt(x.nenn ?? 0)} ${kurzText(x, geo)}`}
          </text>
        </g>,
      );
      continue;
    }
    let tx = mitte(BRUCH[n++ % BRUCH.length]);
    let ty = Yo(r);
    if (e.startsWith('schulter-')) {
      const seite = e.endsWith('links') ? 'links' : 'rechts';
      tx = seite === 'links' ? X(st.x0) : X(st.x1);
      ty = Yo(((nb(seite) ?? a.d) / 2 + r) / 2);
    } else if (e === 'radius' || e.startsWith('freistich')) {
      tx = X(st.x1);
      ty = Yo(Math.min(a.d, k[i + 1]?.dl ?? a.d) / 2);
    } else if (e.startsWith('kante-')) {
      tx = e.includes('links') ? X(st.x0) : X(st.x1);
    } else {
      const el = element(x);
      if (el && 'xRel' in el) tx = X(st.x0 + el.xRel + ('laenge' in el ? el.laenge / 2 : 0));
    }
    marken.push({ x, tx, ty });
  }
  // Rahmen oben nebeneinander, nach Zielpunkt sortiert, ohne Überlappung (bei Platzmangel zweite Reihe)
  marken.sort((m1, m2) => m1.tx - m2.tx);
  const reihen: number[] = [];
  const gesetzt = marken.map((m) => {
    const z = zellen(m.x, geo);
    const w = rahmenBreite(z);
    let x0 = Math.min(Math.max(m.tx - 8, 6), SVB - w - 6);
    let reihe = 0;
    while (reihen[reihe] !== undefined && reihen[reihe] > x0 - 6) reihe++;
    if (reihe > 2) {
      reihe = 0;
      x0 = Math.max(x0, reihen[0] + 6);
    }
    reihen[reihe] = x0 + w;
    return { ...m, z, x0, y: 8 + reihe * 22 };
  });

  // Bezüge A, B, C
  const bezug = (x: number, y: number, name: string, nachOben = false) => (
    <g key={name}>
      <path d={nachOben ? `M${x - 6} ${y} h12 l-6 8 z` : `M${x - 6} ${y} h12 l-6 -8 z`} fill="var(--text)" />
      <line x1={x} x2={x} y1={y} y2={y + 12} stroke="var(--text)" strokeWidth={1} />
      <rect x={x - 9} y={y + 12} width={18} height={18} fill="var(--surface)" stroke="var(--text)" strokeWidth={1} />
      <text x={x} y={y + 25.5} textAnchor="middle" className="verlauf-name">
        {name}
      </text>
    </g>
  );
  const bezuege: ReactNode[] = [];
  if (schritt === 2 || schritt === 1) {
    if (d.lagerA?.id === a.id) bezuege.push(bezug(mitte(0.5), Yu(r), 'A'));
    if (d.lagerB?.id === a.id) bezuege.push(bezug(mitte(0.5), Yu(r), 'B'));
    if (d.bezugC?.abschnittId === a.id) {
      const xc = d.bezugC.seite === 'links' ? X(st.x0) : X(st.x1);
      const yc = Yu(((nb(d.bezugC.seite) ?? a.d) / 2 + r) / 2);
      bezuege.push(
        <g key="C">
          <path d={d.bezugC.seite === 'links' ? `M${xc} ${yc - 6} v12 l-8 -6 z` : `M${xc} ${yc - 6} v12 l8 -6 z`} fill="var(--text)" />
          <line x1={xc} x2={d.bezugC.seite === 'links' ? xc - 22 : xc + 22} y1={yc} y2={yc} stroke="var(--text)" strokeWidth={1} />
          <line x1={d.bezugC.seite === 'links' ? xc - 22 : xc + 22} x2={d.bezugC.seite === 'links' ? xc - 22 : xc + 22} y1={yc} y2={Yu(dmax / 2) + 8} stroke="var(--text)" strokeWidth={1} />
          <rect x={(d.bezugC.seite === 'links' ? xc - 22 : xc + 22) - 9} y={Yu(dmax / 2) + 8} width={18} height={18} fill="var(--surface)" stroke="var(--text)" strokeWidth={1} />
          <text x={d.bezugC.seite === 'links' ? xc - 22 : xc + 22} y={Yu(dmax / 2) + 21.5} textAnchor="middle" className="verlauf-name">
            C
          </text>
        </g>,
      );
    }
  }

  // Passfedernut als Aussparung oben
  const nuten = schritt === 4 ? a.elemente.filter((e) => e.kind === 'passfeder') : [];
  return (
    <svg className="chart spez-skizze" viewBox={`0 0 ${SVB} ${H}`} role="img" aria-label={`Skizze ${a.name}: ${SPEZ_SCHRITTE[schritt]}`}>
      <defs>
        <marker id="spez-pfeil" viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0.8 L8 4 L0 7.2 z" fill="context-stroke" />
        </marker>
        <clipPath id={clip}>
          <rect x={off} y={0} width={(xB - xA) * s} height={H} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <WellenKontur k={sicht} X={X} yM={yM} s={s} strich={1.1} fuellung={(b) => (b.id === a.id ? 'var(--accent-soft)' : 'var(--surface-2)')} />
        {nuten.map((e) => 'xRel' in e && 'laenge' in e && <rect key={e.id} x={X(st.x0 + e.xRel)} y={Yo(r) - 0.5} width={e.laenge * s} height={Math.max(4, a.d * 0.12 * s)} rx={Math.min(6, a.d * 0.06 * s)} fill="var(--surface)" stroke="var(--text)" strokeWidth={1} />)}
        <Mittellinie x1={off} x2={off + (xB - xA) * s} y={yM} />
      </g>
      {masse}
      {gesetzt.map((m) =>
        m.x.art === 'oberflaeche' ? (
          // Oberflächensymbol steht direkt auf der Fläche
          <g key={m.x.id}>
            <path d={`M${m.tx - 7} ${m.ty - 10} L${m.tx} ${m.ty - 1} L${m.tx + 13} ${m.ty - 24} h34`} fill="none" stroke={farbe(m.x)} strokeWidth={1.2} />
            <text x={m.tx + 16} y={m.ty - 28} className="spez-rahmen" style={{ fill: farbe(m.x) }}>
              {kurzText(m.x, geo)}
            </text>
          </g>
        ) : (
          <g key={m.x.id}>
            <polyline points={`${m.x0 + 9},${m.y + 18} ${m.x0 + 9},${m.y + 26} ${m.tx},${m.ty - 2}`} fill="none" stroke={farbe(m.x)} strokeWidth={0.8} markerEnd="url(#spez-pfeil)" />
            <Rahmen x={m.x0} y={m.y} zellen={m.z} f={farbe(m.x)} />
          </g>
        ),
      )}
      {bezuege}
    </svg>
  );
}

// ---------- Zeilen ----------

/** Art einer Angabe wählen: Symbolknöpfe für Form und Lauf, Hüllbedingung am Durchmesser */
function artKnoepfe(x: SpezEigenschaft): { wahl: string[]; aktiv: string } | undefined {
  const e = x.id.split(':').pop() ?? '';
  const sym = x.angabe?.text.trim().split(' ')[0];
  if (e === 'rundheit') return { wahl: ['⌭', '○'], aktiv: sym === '○' ? '○' : '⌭' };
  if (e === 'rundlauf') return { wahl: ['↗', '⌰'], aktiv: sym === '⌰' ? '⌰' : '↗' };
  return undefined;
}

const SYMBOL_NAME: Record<string, string> = { '⌭': 'Zylinderform (Rundheit und Geradheit)', '○': 'Rundheit (nur je Querschnitt)', '↗': 'Rundlauf (je Querschnitt)', '⌰': 'Gesamtrundlauf (über die Länge)' };

/** Eine Eigenschaft: Symbol, Name, Angabe mit Standardmarke, Art und Wahl „allgemein“ */
function AngabeZeile({ x, wahl, geo, akt }: { x: SpezEigenschaft; wahl?: AngabeWahl; geo: GeoKlasse; akt: SpezAktionen }) {
  const [einzeln, setEinzeln] = useState(false);
  const kompakt = useKompakt();
  const e = x.id.split(':').pop() ?? '';
  const v = x.vorschlag ?? (einzeln ? eingabeOhneVorschlag(x) : undefined);
  const istRz = v?.eingabe === 'rz';
  const wert = wahl?.art === 'eigen' ? wahl.wert : istRz && x.angabe ? String(x.angabe.tol ?? v?.wert) .replace('.', ',') : (v?.wert ?? '');
  const symbolAktiv = wahl?.art === 'eigen' ? wahl.symbol : undefined;
  const huelle = wahl?.art === 'eigen' && wahl.huelle !== undefined ? wahl.huelle : v?.huelle;
  const zeigtEingabe = !!v && v.eingabe !== 'text' && !x.bewusstAllgemein && (!!x.angabe || einzeln || x.status === 'funktion');
  const vorschlagOffen = x.angabe?.herkunft === 'vorschlag';
  const knoepfe = artKnoepfe(x);
  const setze = (neu: string, extra: { symbol?: string; huelle?: boolean } = {}) => {
    const w = neu.trim();
    if (!w) return;
    if (istRz) {
      const z = Number(w.replace(',', '.'));
      if (z > 0 && x.abschnittId) akt.rz(x.abschnittId, z);
      return;
    }
    const symbol = extra.symbol ?? symbolAktiv;
    const h = extra.huelle ?? (wahl?.art === 'eigen' ? wahl.huelle : undefined);
    if (x.vorschlag && w === x.vorschlag.wert && symbol === undefined && h === undefined) akt.wahl(x.id, { art: 'bestaetigt' });
    else akt.wahl(x.id, { art: 'eigen', wert: w, ...(symbol ? { symbol } : {}), ...(h !== undefined ? { huelle: h } : {}) });
    setEinzeln(false);
  };
  const fehler = x.angabe?.fehler;
  if (kompakt) {
    // kompakt: Symbol und Wert; Einzelangaben als Eingabefeld, alles andere als Text
    const titel = `${x.element !== 'Mantel' ? `${x.element}: ` : ''}${x.name}`;
    // Allgemeintoleranzen und Normwerte gehören nicht zur Schnellbearbeitung; offene Funktionsflächen bleiben sichtbar
    if (!zeigtEingabe)
      return x.status === 'funktion' ? (
        <span className="kompakt-feld kompakt-wert" title={titel}>
          <span className="kompakt-label" style={{ color: farbe(x) }}>{symbolVon(x)}</span>
          <span className="wert fehlt">{kurzText(x, geo)}</span>
        </span>
      ) : null;
    return (
      <span className={vorschlagOffen ? 'kompakt-feld std' : 'kompakt-feld'} title={titel}>
        <span className="kompakt-label" style={{ color: farbe(x) }}>{symbolAktiv ?? knoepfe?.aktiv ?? symbolVon(x)}</span>
        <span className={(v?.eingabe === 'zahl' || istRz) ? 'eingabe mit-unit' : 'eingabe'} style={{ '--unit-ch': 2 } as CSSProperties}>
          <input
            key={`${x.id}:${wert}`}
            defaultValue={wert}
            aria-label={titel}
            onBlur={(ev) => ev.target.value.trim() !== wert && setze(ev.target.value)}
            onKeyDown={(ev) => ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()}
          />
          {(v?.eingabe === 'zahl' || istRz) && <span className="unit">{istRz ? 'µm' : 'mm'}</span>}
        </span>
        {v?.bezug && <span className="kompakt-quelle">{v.bezug}</span>}
        {huelle && <span className="kompakt-quelle">Ⓔ</span>}
      </span>
    );
  }
  return (
    <div className={`spez-zeile ${x.status}${vorschlagOffen ? ' vorschlag' : ''}`}>
      <span className="spez-symbol" style={{ color: farbe(x) }} title={x.name}>
        {symbolVon(x)}
      </span>
      <div className="spez-name">
        <span>
          {x.element !== 'Mantel' ? `${x.element}: ` : ''}
          {x.name} {x.nenn !== undefined && <span className="muted">{nennText(x)}</span>}
        </span>
        <InfoPop>
          <Hilfe was={x.grund ?? x.hinweis} woher={x.angabe ? `${x.angabe.herkunft === 'vorschlag' ? 'Vorschlag: ' : ''}${x.angabe.quelle}` : x.quelle} wofuer={x.angabe?.richtwert ? 'Richtwert ohne Normquelle: vor der Übernahme prüfen, z. B. im Katalog des Lagerherstellers.' : undefined} />
        </InfoPop>
      </div>
      <div className="spez-wert">
        {zeigtEingabe ? (
          <>
            {knoepfe && (
              <span className="spez-art" role="group" aria-label="Art der Toleranz">
                {knoepfe.wahl.map((sy) => (
                  <button key={sy} type="button" className={(symbolAktiv ?? knoepfe.aktiv) === sy ? 'aktiv' : ''} title={SYMBOL_NAME[sy]} onClick={() => setze(wert || v!.wert, { symbol: sy })}>
                    {sy}
                  </button>
                ))}
              </span>
            )}
            {!knoepfe && v?.symbol && v.eingabe === 'zahl' && <span className="spez-sym">{v.symbol}</span>}
            <span className={`field spez-feld${vorschlagOffen ? ' std' : ''}`}>
              <input
                key={`${x.id}:${wert}`}
                defaultValue={wert}
                aria-label={x.name}
                placeholder={v?.eingabe === 'wellenfeld' ? 'z. B. k6' : v?.eingabe === 'nutfeld' ? 'z. B. P9' : 'Wert'}
                onBlur={(ev) => ev.target.value.trim() !== wert && setze(ev.target.value)}
                onKeyDown={(ev) => ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()}
              />
              {(v?.eingabe === 'zahl' || istRz) && <span className="unit">{istRz ? 'µm' : 'mm'}</span>}
            </span>
            {v?.bezug && <span className="spez-sym">{v.bezug}</span>}
            {x.art === 'durchmesser' && v?.eingabe === 'wellenfeld' && (
              <span className="spez-art">
                <button type="button" className={huelle ? 'aktiv' : ''} title="Hüllbedingung: die Form darf das Maximum-Material-Maß nicht überschreiten (ISO 14405-1)" onClick={() => setze(wert || v.wert, { huelle: !huelle })}>
                  Ⓔ
                </button>
              </span>
            )}
            {vorschlagOffen && (
              <button type="button" className="std-tag" title="Vorschlag, noch nicht geprüft. Klicken, um ihn zu übernehmen." onClick={() => (istRz ? setze(v!.wert) : akt.wahl(x.id, { art: 'bestaetigt' }))}>
                Std
              </button>
            )}
            {x.angabe && !fehler && <span className="spez-abmass">{x.angabe.text.match(/\((.*)\)$/)?.[1]}</span>}
            {fehler && <span className="error spez-abmass">{fehler}</span>}
          </>
        ) : v?.eingabe === 'text' && x.angabe ? (
          <span className="muted">{x.angabe.text}</span>
        ) : (
          <span className={x.status === 'funktion' ? 'error' : 'muted'}>
            {(x.status === 'allgemein' || x.bewusstAllgemein) && !x.unbegrenzt && x.tol !== undefined ? 'allgemein: ' : ''}
            {kurzText(x, geo)}
          </span>
        )}
      </div>
      <div className="spez-aktion">
        {zeigtEingabe && !istRz && x.status !== 'norm' && (
          <button type="button" className="link-btn" title="Keine Einzelangabe: die Allgemeintoleranz gilt" onClick={() => (einzeln && !x.angabe ? setEinzeln(false) : akt.wahl(x.id, { art: 'allgemein' }))}>
            allgemein
          </button>
        )}
        {!zeigtEingabe && x.status !== 'norm' && e !== 'rz' && v?.eingabe !== 'text' && (
          <button
            type="button"
            className="link-btn"
            title="Einzeln tolerieren"
            onClick={() => {
              if (x.bewusstAllgemein) akt.wahl(x.id, undefined);
              else setEinzeln(true);
            }}
          >
            einzeln
          </button>
        )}
        {wahl?.art === 'eigen' && x.vorschlag && (
          <button type="button" className="link-btn" title={`Zurück zum Vorschlag ${x.vorschlag.wert}`} onClick={() => akt.wahl(x.id, undefined)}>
            ↺
          </button>
        )}
      </div>
    </div>
  );
}

/** Schritte, die ein Abschnitt hat (Elemente nur, wenn es welche gibt) */
export function abschnittSchritte(zeilen: SpezEigenschaft[]): number[] {
  return SPEZ_SCHRITTE.map((_, i) => i).filter((i) => zeilen.some((x) => spezSchritt(x) === i));
}

/** Schritte eines Abschnitts mit Status (erledigt = keine offenen Angaben) */
function spezSchrittInfos(zeilen: SpezEigenschaft[]) {
  return abschnittSchritte(zeilen).map((i) => {
    const offen = zeilen.filter((x) => spezSchritt(x) === i && istOffen(x)).length;
    return { i, titel: SPEZ_SCHRITTE[i], fertig: offen === 0, offen };
  });
}

/** Eingabe eines Abschnitts in Schritten mit Schrittleiste links und Skizze */
export function AbschnittWizard(props: { p: Welle; d: SpezifikationsDaten; a: Abschnitt; zeilen: SpezEigenschaft[]; angaben: Record<string, AngabeWahl>; geo: GeoKlasse; akt: SpezAktionen; naechster?: string; onFertig: () => void; start?: number }) {
  const { p, d, a, zeilen, geo, akt } = props;
  const infos = spezSchrittInfos(zeilen);
  const [pos, setPos] = useState(props.start ?? 0);
  const j = Math.min(pos, infos.length - 1);
  const schritt = infos[j]?.i ?? 0;
  const aktuell = zeilen.filter((x) => spezSchritt(x) === schritt);
  const offenHier = aktuell.filter((x) => istOffen(x) && x.angabe?.herkunft === 'vorschlag');
  return (
    <Schrittfolge
      schritte={infos}
      aktiv={j}
      onWahl={setPos}
      abschluss={
        <button className="primary" onClick={props.onFertig}>
          <Icon name="check" /> {props.naechster ? <>Fertig, weiter zu „{props.naechster}“</> : 'Fertig'}
        </button>
      }
    >
      <AbschnittSkizze p={p} d={d} a={a} schritt={schritt} zeilen={aktuell} geo={geo} />
      {offenHier.length > 0 && (
        <div className="std-leiste">
          <span>{offenHier.length === 1 ? 'Ein Vorschlag' : `${offenHier.length} Vorschläge`} (gelb umrandet) noch nicht geprüft.</span>
          <button type="button" className="link-btn" onClick={() => akt.bestaetigeAlle(offenHier)}>
            Alle übernehmen
          </button>
        </div>
      )}
      <div className="spez-zeilen">
        {aktuell.map((x) => (
          <AngabeZeile key={x.id} x={x} wahl={props.angaben[x.id]} geo={geo} akt={akt} />
        ))}
      </div>
      {schritt === 1 && aktuell.some((x) => x.id === `${a.id}:rundheit`) && (
        <Collapsible zu summary="Beispiel ansehen: welche reale Form diese Angaben zulassen">
          <QuerschnittVergleich d={d} a={a} />
        </Collapsible>
      )}
    </Schrittfolge>
  );
}

/** Angaben eines Abschnitts als Symbolkette für den Kartenkopf, z. B. „Ø k6 Ⓔ · ⌭ 0,007 · ↗ 0,013 A–B · Rz 6,3“ */
export function angabenKurz(zeilen: SpezEigenschaft[], geo: GeoKlasse): string {
  return zeilen
    .filter((x) => x.angabe && x.vorschlag?.eingabe !== 'text' && x.id.split(':').length === 2)
    .map((x) => (x.art === 'durchmesser' ? `Ø ${kurzText(x, geo)}` : kurzText(x, geo)))
    .join(' · ');
}

/** Karte eines Abschnitts: zu, kompakt (alle Angaben in Zeilen je Schritt) oder geführt */
export function AbschnittKarte(props: {
  p: Welle;
  d: SpezifikationsDaten;
  a: Abschnitt;
  titel: string;
  zeilen: SpezEigenschaft[];
  angaben: Record<string, AngabeWahl>;
  geo: GeoKlasse;
  akt: SpezAktionen;
  offen: boolean;
  /** gewählte Ansicht beim Öffnen; ohne Angabe abgeschlossene kompakt, sonst geführt */
  modus: { a?: Ansicht; start?: number };
  setModus: (m: { a: Ansicht; start?: number }) => void;
  onOffen: (o: boolean) => void;
  naechster?: string;
  onFertig: () => void;
}) {
  const { zeilen, geo } = props;
  const offen = zeilen.filter(istOffen).length;
  const einzeln = zeilen.filter((x) => x.status === 'einzeln').length;
  const fertig = offen === 0;
  const infos = spezSchrittInfos(zeilen);
  const ansicht: Ansicht = !props.offen ? 'zu' : (props.modus.a ?? (fertig ? 'kompakt' : 'bearbeiten'));
  const setAnsicht = (a: Ansicht, start?: number) => {
    if (a === 'zu') return props.onOffen(false);
    if (!props.offen) props.onOffen(true);
    props.setModus({ a, start });
  };
  return (
    <SchrittKarte
      id={`spez-${props.a.id}`}
      className="spez-karte-abschnitt"
      ansicht={ansicht}
      setAnsicht={(a) => setAnsicht(a)}
      fertig={fertig}
      kopf={
        <>
          <span className="fold-title">{props.titel}</span>
          <span className="fold-meta spez-kurz">{angabenKurz(zeilen, geo) || (einzeln ? '' : 'nur Allgemeintoleranz')}</span>
        </>
      }
      status={offen ? <span className="badge std">{offen} offen</span> : <span className="badge ok">{einzeln ? '✓ geprüft' : '✓ allgemein'}</span>}
      kompakt={
        <KompaktAnsicht
          schritte={infos.map((s) => ({
            ...s,
            inhalt: (() => {
              const hier = zeilen.filter((x) => spezSchritt(x) === s.i);
              // ohne Einzelangabe und ohne offene Funktionsfläche gilt in diesem Schritt nur die Allgemeintoleranz
              const einzeln = hier.some((x) => x.status === 'funktion' || (!!x.angabe && x.vorschlag?.eingabe !== 'text' && !x.bewusstAllgemein));
              return einzeln ? hier.map((x) => <AngabeZeile key={x.id} x={x} wahl={props.angaben[x.id]} geo={geo} akt={props.akt} />) : <span className="kompakt-text spez-allgemein">allgemein</span>;
            })(),
          }))}
          onSchritt={(j) => setAnsicht('bearbeiten', j)}
        />
      }
      gefuehrt={<AbschnittWizard key={props.modus.start ?? -1} {...props} start={props.modus.start} />}
    />
  );
}

/** Karte „Welle gesamt“: Gesamtlänge, Lagerabstand, Bohrungen; ein Schritt ohne Schrittleiste */
export function GesamtKarte(props: { zeilen: SpezEigenschaft[]; angaben: Record<string, AngabeWahl>; geo: GeoKlasse; akt: SpezAktionen; offen: boolean; onOffen: (o: boolean) => void }) {
  const offen = props.zeilen.filter(istOffen).length;
  if (!props.zeilen.length) return null;
  return (
    <section className={`card fold spez-karte-abschnitt${props.offen ? ' open' : ''}`}>
      <div className="fold-head-row">
        <button className="fold-head" aria-expanded={props.offen} onClick={() => props.onOffen(!props.offen)}>
          <span className="chevron" aria-hidden>
            ▸
          </span>
          <span className="fold-title">Welle gesamt</span>
          <span className="fold-meta">Gesamtlänge, Lagerabstand{props.zeilen.some((x) => /bohrung/i.test(x.element)) ? ', Bohrungen' : ''}</span>
        </button>
        <div className="qs-status">{offen ? <span className="badge std">{offen} offen</span> : <span className="badge ok">✓</span>}</div>
      </div>
      {props.offen && (
        <div className="fold-body">
          <div className="spez-zeilen">
            {props.zeilen.map((x) => (
              <AngabeZeile key={x.id} x={x} wahl={props.angaben[x.id]} geo={props.geo} akt={props.akt} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
