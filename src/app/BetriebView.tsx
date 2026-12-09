/**
 * Betrieb der Welle (Grunddaten: Drehzahl, Lebensdauer, Lastkollektiv) und Einstellungen des Nachweises
 * (Mindestsicherheit, Ermüdung nach DIN 743-1 oder DIN 743-4 mit Wöhlerlinie).
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  kollektivfaktor,
  voelligkeit,
  werteKollektivAus,
  WOEHLER_STANDARD,
  zeitfestigkeit,
  type Betrieb,
  type Nachweisart,
  type Woehlerparameter,
} from '../core';
import { AchsTitel, FARBEN } from './Chart';
import { DerivedBar, type Derived } from './Derived';
import { fmt, fmtN } from './format';
import { Collapsible, Explain, Hilfe } from './help';
import { Icon } from './Icons';
import { betriebFehler, betriebTeil4, kollektivFehler, KOLLEKTIV_VORGABE, lastspiele, type KollektivAnteil, type NachweisEinstellungen, type Welle } from './model';
import { href } from './navigation';
import { istAusdruck, merkeTerm, rechne } from './rechnen';
import { Hinweise, HerkunftWahl, NochEinzugeben, NumberField, SelectField, StandardTag, Uebernommen } from './ui';
import { markierer, type StandardMarke } from './standard';

export const NACHWEISART: Record<Nachweisart, string> = {
  dauer: 'Dauerfestigkeit (DIN 743-1)',
  zeit: 'Zeitfestigkeit, konstante Amplitude (DIN 743-4)',
  kollektiv: 'Lastkollektiv (DIN 743-4)',
};

/** Bereich „Betrieb“ der Grunddaten: gilt für alle Module (Lager, Dichtungen, Verbindungen, Nachweis) */
export function BetriebGrunddaten({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const std = markierer(p, p.standard, (patch) => set(patch as Partial<Welle>));
  const N = lastspiele(p);
  const fehler = kollektivFehler(p);
  return (
    <>
      <div className="grid three">
        <NumberField
          label="Drehzahl n"
          anker="drehzahl"
          unit="1/min"
          value={p.drehzahl}
          min={0}
          onChange={(drehzahl) => set({ drehzahl })}
          hint={<Hilfe was="Betriebsdrehzahl dieser Welle." woher="Aufgabenstellung; bei Zwischenwellen über die Übersetzung aus der Antriebsdrehzahl." wofuer="Lagerlebensdauer, Dichtringe und Lastspielzahl für DIN 743-4." />}
        />
        <NumberField
          label={<>Lebensdauer L<sub>h</sub></>}
          anker="Lh"
          unit="h"
          value={p.Lh}
          min={0}
          onChange={(Lh) => set({ Lh })}
          standard={std('Lh', p.Lh)}
          hint={<Hilfe woher="Aufgabenstellung. Richtwerte: allgemeine Getriebe etwa 4 000 bis 20 000 h, im Dauerbetrieb höher." wofuer="Lebensdauer der Lager und Lastspielzahl N = 60·n·Lh für DIN 743-4." />}
        />
        <SelectField
          label="Belastung"
          value={p.lastkollektiv ? 'kollektiv' : 'gleich'}
          options={[
            { value: 'gleich', label: 'gleichbleibend' },
            { value: 'kollektiv', label: 'Lastkollektiv (Stufen)' },
          ]}
          onChange={(v) => set({ lastkollektiv: v === 'kollektiv' ? KOLLEKTIV_VORGABE.map((x) => ({ ...x })) : undefined, standard: { ...p.standard, ...(v === 'kollektiv' ? { lastkollektiv: KOLLEKTIV_VORGABE } : {}) } })}
          hint={<Hilfe was="Gleichbleibend: Die eingegebenen Lasten wirken die ganze Lebensdauer. Lastkollektiv: Betriebszustände unterschiedlicher Höhe mit ihrem Anteil." woher="Aufgabenstellung, z. B. Betrieb mit Teillast." wofuer="Lagerlebensdauer und, wenn im Nachweis gewählt, Betriebsfestigkeit nach DIN 743-4." />}
        />
      </div>
      {p.lastkollektiv && <KollektivTabelle stufen={p.lastkollektiv} N={N} onChange={(lastkollektiv) => set({ lastkollektiv })} standard={std('lastkollektiv', p.lastkollektiv)} />}
      <NochEinzugeben meldungen={[fehler]} />
      {N !== undefined && <DerivedBar items={[{ key: 'N', sym: 'N', wert: fmtN(N), formel: <>60 · n · L<sub>h</sub></>, info: 'Lastspiele über die Lebensdauer, eines je Umdrehung' }]} />}
    </>
  );
}

/** Einstellungen des Nachweises: Mindestsicherheit und Nachweis gegen Ermüdungsbruch */
export function NachweisEinstellungenAbschnitt({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const e = p.nachweis;
  const setE = (patch: Partial<NachweisEinstellungen>) => set({ nachweis: { ...e, ...patch } });
  const setP = (patch: Partial<Woehlerparameter>) => setE({ parameter: { ...e.parameter, ...patch } });
  const std = markierer(e, e.standard, (patch) => setE(patch as Partial<NachweisEinstellungen>));
  const b = betriebTeil4(p);
  const fehler = betriebFehler(p);
  const KA = p.entwurf?.KA ?? 1;
  const N = lastspiele(p);
  return (
    <>
      <div className="grid three">
        <NumberField
          label={<>Mindestsicherheit S<sub>min</sub></>}
          value={e.Smin}
          min={1}
          onChange={(Smin) => setE({ Smin })}
          standard={std('Smin', e.Smin)}
          hint={<Hilfe was="Geforderte Sicherheit gegen Ermüdungsbruch und bleibende Verformung." woher="DIN 743 fordert mindestens 1,2; höhere Werte nach Aufgabenstellung oder Vereinbarung." wofuer="Grenze, ab der ein Querschnitt als nachgewiesen gilt." />}
        />
        <SelectField
          label="Ermüdung"
          value={e.ermuedung}
          options={[
            { value: 'teil1', label: 'Dauerfestigkeit (DIN 743-1)' },
            { value: 'teil4', label: p.lastkollektiv ? 'Betriebsfestigkeit mit Lastkollektiv (DIN 743-4)' : 'Zeitfestigkeit (DIN 743-4)' },
          ]}
          onChange={(ermuedung) => setE({ ermuedung })}
          standard={std('ermuedung', e.ermuedung)}
          hint={
            <Hilfe
              was="Dauerfestigkeit: beliebig viele Lastwechsel. DIN 743-4: begrenzte Zahl von Lastwechseln und, falls in den Grunddaten angegeben, das Lastkollektiv."
              woher="Aufgabenstellung. Im Zweifel Dauerfestigkeit, sie liegt auf der sicheren Seite."
              wofuer="Welche ertragbare Amplitude der Nachweis ansetzt."
            />
          }
        />
      </div>
      {e.ermuedung === 'teil4' && (
        <>
          <div className="grid three">
            <HerkunftWahl
              label={<>Herkunft N<sub>L</sub></>}
              value={e.NLQuelle}
              aus="grunddaten"
              eigen="eigen"
              modul="Grunddaten"
              detail="60·n·Lh"
              was={<>Zahl der Lastwechsel über die Lebensdauer, bei Umlaufbiegung einer je Umdrehung; beim Kollektiv die Summe aller Stufen. Erhöht die ertragbare Amplitude, solange N<sub>L</sub> unter N<sub>D</sub> liegt.</>}
              onChange={(NLQuelle) => setE(NLQuelle === 'eigen' ? { NLQuelle, NL: N ?? e.NL } : { NLQuelle })}
            />
            {e.NLQuelle === 'grunddaten' ? (
              <Uebernommen label={<>N<sub>L</sub> = 60·n·L<sub>h</sub></>} wert={N !== undefined ? fmtN(N) : undefined} quelle="Grunddaten" href={href(p.id, 'grunddaten')} />
            ) : (
              <NumberField label={<>N<sub>L</sub></>} value={e.NL} min={0} onChange={(NL) => setE({ NL })} standard={std('NL', e.NL)} hint={<Hilfe woher="Eingabe z. B. als 2·10^5." />} />
            )}
          </div>
          <div className="grid three">
            <NumberField label={<>q<sub>σ</sub> (Biegung, Zug)</>} value={e.parameter.qSigma} min={0} onChange={(qSigma) => setP({ qSigma })} standard={std('parameter.qSigma', e.parameter.qSigma)} hint={<Hilfe was="Neigung der Wöhlerlinie im Zeitfestigkeitsbereich." woher="Normwert 5 für gekerbte Rundstäbe (DIN 743-4)." />} />
            <NumberField label={<>q<sub>τ</sub> (Torsion)</>} value={e.parameter.qTau} min={0} onChange={(qTau) => setP({ qTau })} standard={std('parameter.qTau', e.parameter.qTau)} hint={<Hilfe was="Neigung der Wöhlerlinie für Torsion." woher="Normwert 8 für gekerbte Rundstäbe (DIN 743-4)." />} />
            <NumberField label={<>Knickpunkt N<sub>D</sub></>} value={e.parameter.ND} min={0} onChange={(ND) => setP({ ND })} standard={std('parameter.ND', e.parameter.ND)} hint={<Hilfe was="Lastspielzahl, ab der die Dauerfestigkeit gilt." woher="Normwert 10^6 (DIN 743-4)." />} />
            <NumberField label={<>Knickpunkt N<sub>S</sub></>} value={e.parameter.NS} min={0} onChange={(NS) => setP({ NS })} standard={std('parameter.NS', e.parameter.NS)} hint={<Hilfe was="Untere Grenze der Zeitfestigkeit; darunter gilt Teil 4 nicht." woher="Normwert 10^3 (DIN 743-4)." />} />
            {p.lastkollektiv && (
              <NumberField label={<>Minersumme D<sub>M</sub></>} value={e.parameter.DM} min={0} onChange={(DM) => setP({ DM })} standard={std('parameter.DM', e.parameter.DM)} hint={<Hilfe was="Schadenssumme, bei der Versagen angenommen wird." woher="Empfohlen 0,3; mit eigener Erfahrung bis 1 (DIN 743-4)." wofuer="Je kleiner, desto vorsichtiger die Kollektivrechnung." />} />
            )}
          </div>
          {b && <Abweichungen p={e.parameter} art={b.art} />}
          <NochEinzugeben meldungen={[fehler]} />
          {!fehler && b?.art === 'kollektiv' && KA !== 1 && (
            <Hinweise liste={[{ art: 'info', text: <>Im Entwurf ist K<sub>A</sub> = {fmt(KA)} eingestellt. Ein Lastkollektiv beschreibt den Betrieb bereits; in der Regel ist dann K<sub>A</sub> = 1.</> }]} />
          )}
          {!fehler && b && (
            <Collapsible summary={b.art === 'zeit' ? 'Diagramm zur Wöhlerlinie' : 'Diagramm zum Lastkollektiv'}>
              {b.art === 'zeit' ? <ZeitDiagramm b={b} /> : <KollektivDiagramm b={b} />}
            </Collapsible>
          )}
          {!fehler && b && <DerivedBar items={betriebItems(b)} />}
        </>
      )}
    </>
  );
}

function Abweichungen({ p, art }: { p: Woehlerparameter; art: Nachweisart }) {
  const keys = (Object.keys(WOEHLER_STANDARD) as (keyof Woehlerparameter)[]).filter((k) => (art === 'kollektiv' || k !== 'DM') && p[k] !== WOEHLER_STANDARD[k]);
  if (!keys.length) return null;
  return (
    <Hinweise liste={[`Abweichend von den Normwerten gewählt: ${keys.join(', ')}. Die Norm verlangt, dies in der Dokumentation auszuweisen; der Bericht führt die Werte auf.`]} />
  );
}

/** Zahl in einer Tabellenzelle (Rechenausdrücke erlaubt) */
function ZellZahl({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [text, setText] = useState(fmt(value, 6));
  const [fokus, setFokus] = useState(false);
  useEffect(() => {
    if (!fokus && rechne(text) !== value) setText(fmt(value, 6));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const v = rechne(text);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className={text.trim() !== '' && (Number.isNaN(v) || v < 0) ? 'invalid' : undefined}
      value={text}
      onFocus={() => setFokus(true)}
      onBlur={() => {
        setFokus(false);
        if (Number.isNaN(v)) return;
        if (istAusdruck(text)) merkeTerm(text, v);
        setText(fmt(v, 6));
      }}
      onChange={(e) => {
        setText(e.target.value);
        const n = rechne(e.target.value);
        if (!Number.isNaN(n)) onChange(n);
      }}
    />
  );
}

function KollektivTabelle({ stufen, N, onChange, standard }: { stufen: KollektivAnteil[]; N?: number; onChange: (s: KollektivAnteil[]) => void; standard?: StandardMarke }) {
  const setS = (i: number, patch: Partial<KollektivAnteil>) => onChange(stufen.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const summe = stufen.reduce((s, x) => s + Math.max(0, x.anteil), 0);
  return (
    <>
      <Explain title="Wie das Lastkollektiv eingegeben wird">
        Jede Stufe ist ein Betriebszustand. Der Lastfaktor ist das Verhältnis ihrer Last zu den eingegebenen Lasten; die größte
        Stufe hat in der Regel den Faktor 1. Alle Lasten der Welle (Biegung, Torsion, Längskraft, Lagerkräfte) ändern sich mit
        demselben Faktor. Der Anteil ist der Teil aller Lastspiele (bei gleicher Drehzahl: der Betriebszeit), in dem die Stufe
        wirkt; die Anteile werden auf ihre Summe bezogen.
      </Explain>
      {standard?.aktiv && (
        <p className="std-summe">
          <StandardTag marke={standard} /> Beispielkollektiv
        </p>
      )}
      <div className="table-wrap">
        <table className={standard?.aktiv ? 'values kollektiv std' : 'values kollektiv'}>
          <thead>
            <tr>
              <th>Stufe</th>
              <th>Lastfaktor</th>
              <th>Anteil in %</th>
              <th className="num">Lastspiele n<sub>i</sub></th>
              <th />
            </tr>
          </thead>
          <tbody>
            {stufen.map((s, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td><ZellZahl label={`Lastfaktor Stufe ${i + 1}`} value={s.faktor} onChange={(faktor) => setS(i, { faktor })} /></td>
                <td><ZellZahl label={`Anteil Stufe ${i + 1}`} value={s.anteil} onChange={(anteil) => setS(i, { anteil })} /></td>
                <td className="num">{N !== undefined && summe > 0 ? fmtN((N * Math.max(0, s.anteil)) / summe) : '–'}</td>
                <td>
                  <button className="danger" title="Stufe entfernen" onClick={() => onChange(stufen.filter((_, k) => k !== i))}>
                    <Icon name="trash" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <button onClick={() => onChange([...stufen, { faktor: stufen.length ? Math.min(...stufen.map((s) => s.faktor)) / 2 : 1, anteil: 10 }])}>
          <Icon name="plus" /> Stufe anfügen
        </button>{' '}
        <span className="muted">Summe der Anteile {fmt(summe)} %{N === undefined ? ' · Lastspiele mit Drehzahl und Lebensdauer' : ''}</span>
      </p>
    </>
  );
}

/** Kenngrößen des Betriebs, die nicht vom Querschnitt abhängen */
export function betriebItems(b: Betrieb): Derived[] {
  const p = b.parameter;
  if (b.art === 'zeit') {
    const N = Math.min(Math.max(b.NL, p.NS), p.ND);
    return [
      { key: 'fs', sym: <>σ<sub>ANK</sub>/σ<sub>ADK</sub></>, wert: zeitfestigkeit(1, b.NL, p.qSigma, p.ND, p.NS), formel: <>(N<sub>D</sub>/N<sub>L</sub>)<sup>1/q<sub>σ</sub></sup> = ({fmtN(p.ND)}/{fmtN(N)})<sup>1/{fmt(p.qSigma)}</sup></>, quelle: 'DIN 743-4, Gl. (2)', info: 'Erhöhung der ertragbaren Amplitude für Biegung und Zug/Druck.' },
      { key: 'ft', sym: <>τ<sub>ANK</sub>/τ<sub>ADK</sub></>, wert: zeitfestigkeit(1, b.NL, p.qTau, p.ND, p.NS), formel: <>({fmtN(p.ND)}/{fmtN(N)})<sup>1/{fmt(p.qTau)}</sup></>, quelle: 'DIN 743-4, Gl. (3)' },
    ];
  }
  const a = werteKollektivAus(b.stufen, p.ND);
  const items: Derived[] = [
    { key: 'ns', sym: <>N*</>, wert: fmtN(a.Nstern), quelle: `DIN 743-4, Gl. (${a.dauerbereich ? 13 : 14})`, info: a.dauerbereich ? 'Σni ≥ ND: Bezug auf den Knickpunkt, Nachweis mit σADK.' : 'Σni < ND: Bezug auf Σni, Nachweis mit σANK für NL = N*.' },
    { key: 'k', sym: <>k / j</>, wert: `${a.k} / ${a.j}`, info: 'berücksichtigte und eingegebene Stufen', quelle: 'DIN 743-4, 4.2.2.3' },
  ];
  if (a.dauerbereich) items.push({ key: 'ne', sym: <>n<sub>e</sub></>, wert: fmtN(a.ne), formel: <>N<sub>D</sub> − Σn<sub>i</sub> (i &lt; k)</>, quelle: 'DIN 743-4, Gl. (11)' });
  for (const [l, q] of [['σ', p.qSigma], ['τ', p.qTau]] as [string, number][]) {
    const nu = voelligkeit(a, q);
    const KK = kollektivfaktor(nu, q, p.DM);
    items.push({ key: 'nu' + l, sym: <>ν<sub>{l}</sub></>, wert: nu, formel: <>(Σ n<sub>i</sub>/N* · (f<sub>i</sub>/f<sub>1</sub>)<sup>{fmt(q)}</sup>)<sup>1/{fmt(q)}</sup></>, quelle: `DIN 743-4, Gl. (${l === 'σ' ? 9 : 10})`, info: 'Völligkeit des Kollektivs' });
    items.push({ key: 'kk' + l, sym: <>K<sub>K{l}</sub></>, wert: KK, formel: <>((1/ν<sup>q</sup> − 1) · D<sub>M</sub> + 1)<sup>1/q</sup> = ((1/{fmt(nu)}<sup>{fmt(q)}</sup> − 1) · {fmt(p.DM)} + 1)<sup>1/{fmt(q)}</sup></>, quelle: 'DIN 743-4, Gl. (7)', info: `Die schädigungsäquivalente Amplitude ist die Amplitude der größten Stufe geteilt durch K_K${l}.` });
  }
  return items;
}

// ---------- Diagramme ----------

const W = 420;
const H = 240;
const PAD = { l: 48, r: 14, t: 14, b: 38 };

function LogAchse(props: { n0: number; n1: number; y0: number; y1: number; yTicks: number[]; logY?: boolean; xLabel: string; yLabel: string; id: string; children: (sx: (n: number) => number, sy: (y: number) => number) => ReactNode }) {
  const { n0, n1, y0, y1 } = props;
  const sx = (n: number) => PAD.l + ((Math.log10(n) - Math.log10(n0)) / (Math.log10(n1) - Math.log10(n0))) * (W - PAD.l - PAD.r);
  const ty = (y: number) => (props.logY ? Math.log10(y) : y);
  const sy = (y: number) => H - PAD.b - ((ty(y) - ty(y0)) / (ty(y1) - ty(y0))) * (H - PAD.t - PAD.b);
  const dekaden: number[] = [];
  for (let e = Math.ceil(Math.log10(n0)); e <= Math.floor(Math.log10(n1)); e++) dekaden.push(10 ** e);
  const pfeil = `url(#${props.id}-pfeil)`;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.yLabel}>
      <defs>
        <marker id={`${props.id}-pfeil`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 1 L10 5 L0 9 z" className="marker-arrowhead" />
        </marker>
      </defs>
      {props.yTicks.map((v) => (
        <g key={'y' + v}>
          <line className="grid-line" x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} />
          <text x={PAD.l - 5} y={sy(v) + 4} textAnchor="end">{fmt(v, 2)}</text>
        </g>
      ))}
      {dekaden.map((v) => (
        <g key={'x' + v}>
          <line className="grid-line" x1={sx(v)} x2={sx(v)} y1={PAD.t} y2={H - PAD.b} />
          <text x={sx(v)} y={H - PAD.b + 14} textAnchor="middle">{fmtN(v)}</text>
        </g>
      ))}
      <line className="axis-line" x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} />
      <line className="axis-line" x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={H - PAD.b} />
      <AchsTitel x={(PAD.l + W - PAD.r) / 2} y={H - 4} text={props.xLabel} pfeil={pfeil} />
      <AchsTitel x={11} y={(PAD.t + H - PAD.b) / 2} text={props.yLabel} pfeil={pfeil} drehen />
      {props.children(sx, sy)}
    </svg>
  );
}

function Tag({ x, y, text, anchor = 'start' }: { x: number; y: number; text: string; anchor?: 'start' | 'end' | 'middle' }) {
  const w = text.length * 6.3 + 10;
  const rx = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return (
    <g>
      <rect className="marker-tag" x={rx} y={y - 13} width={w} height={18} rx={4} />
      <text className="marker-label" x={rx + w / 2} y={y} textAnchor="middle">{text}</text>
    </g>
  );
}

/** Zeitfestigkeitsfaktor σANK/σADK über der Lastspielzahl, für q_σ und q_τ */
function ZeitDiagramm({ b }: { b: Betrieb }) {
  const p = b.parameter;
  const n0 = Math.min(p.NS / 10, b.NL);
  const n1 = Math.max(p.ND * 100, b.NL * 10);
  const fMax = zeitfestigkeit(1, p.NS, Math.min(p.qSigma, p.qTau), p.ND, p.NS);
  const y1 = fMax * 1.15;
  const yt = [1, 1.5, 2, 3, 4, 5, 6, 8].filter((v) => v <= y1);
  const kurve = (q: number) => [n0, p.NS, p.ND, n1].map((n) => [n, zeitfestigkeit(1, n, q, p.ND, p.NS)] as [number, number]);
  const NL = Math.min(Math.max(b.NL, n0), n1);
  return (
    <figure>
      <figcaption className="chart-title">Wöhlerlinie: Zeitfestigkeit bezogen auf die Dauerfestigkeit</figcaption>
      <LogAchse id="zeit" n0={n0} n1={n1} y0={0.9} y1={y1} logY yTicks={yt} xLabel="Lastspielzahl N" yLabel="σANK / σADK" >
        {(sx, sy) => (
          <>
            {[['σ', p.qSigma, FARBEN.b], ['τ', p.qTau, FARBEN.t]].map(([l, q, c]) => (
              <polyline key={l as string} className="series" stroke={c as string} points={kurve(q as number).map(([n, y]) => `${sx(n)},${sy(y)}`).join(' ')} />
            ))}
            <line x1={sx(NL)} x2={sx(NL)} y1={PAD.t} y2={H - PAD.b} stroke="#b42318" strokeDasharray="3 3" />
            <Tag x={sx(NL) + 4} y={PAD.t + 14} text={`NL = ${fmtN(b.NL)}`} />
            <Tag x={sx(p.ND) + 4} y={sy(1) - 8} text={`ND = ${fmtN(p.ND)}`} />
            {[['σ', p.qSigma, FARBEN.b], ['τ', p.qTau, FARBEN.t]].map(([l, q, c]) => (
              <circle key={'m' + l} className="marker" cx={sx(NL)} cy={sy(zeitfestigkeit(1, b.NL, q as number, p.ND, p.NS))} r={5} fill={c as string} />
            ))}
          </>
        )}
      </LogAchse>
      <div className="legend">
        <span><i style={{ background: FARBEN.b }} />Biegung, Zug/Druck (q = {fmt(p.qSigma)})</span>
        <span><i style={{ background: FARBEN.t }} />Torsion (q = {fmt(p.qTau)})</span>
      </div>
    </figure>
  );
}

/** Kollektiv als Treppe über der Summenlastspielzahl; der bei ND abgeschnittene Anteil grau */
function KollektivDiagramm({ b }: { b: Betrieb }) {
  const p = b.parameter;
  const a = werteKollektivAus(b.stufen, p.ND);
  const alle = b.stufen.filter((s) => s.faktor > 0 && s.n > 0).sort((x, y) => y.faktor - x.faktor);
  if (!alle.length) return null;
  const n0 = Math.max(1, Math.min(alle[0].n / 3, 10 ** Math.floor(Math.log10(alle[0].n))));
  const n1 = Math.max(a.summeN, p.ND) * 3;
  const yt = [0, 0.25, 0.5, 0.75, 1];
  let summe = 0;
  const balken = alle.map((s) => {
    const von = summe;
    summe += s.n;
    return { von: Math.max(von, n0), bis: summe, rel: s.faktor / a.faktorMax };
  });
  return (
    <figure>
      <figcaption className="chart-title">Lastkollektiv (Summenhäufigkeit)</figcaption>
      <LogAchse id="koll" n0={n0} n1={n1} y0={0} y1={1.1} yTicks={yt} xLabel="Summe der Lastspiele" yLabel="Lastfaktor / größter">
        {(sx, sy) => (
          <>
            {balken.map((s, i) => {
              const grenze = a.dauerbereich ? Math.min(Math.max(p.ND, s.von), s.bis) : s.bis;
              return (
                <g key={i}>
                  {grenze > s.von && <rect x={sx(s.von)} y={sy(s.rel)} width={sx(grenze) - sx(s.von)} height={sy(0) - sy(s.rel)} fill={FARBEN.b} fillOpacity={0.25} stroke={FARBEN.b} />}
                  {s.bis > grenze && <rect x={sx(Math.max(grenze, s.von))} y={sy(s.rel)} width={sx(s.bis) - sx(Math.max(grenze, s.von))} height={sy(0) - sy(s.rel)} fill={FARBEN.grau} fillOpacity={0.2} stroke={FARBEN.grau} strokeDasharray="4 3" />}
                </g>
              );
            })}
            <line x1={sx(p.ND)} x2={sx(p.ND)} y1={PAD.t} y2={H - PAD.b} stroke="#b42318" strokeDasharray="3 3" />
            <Tag x={sx(p.ND) + 4} y={PAD.t + 14} text={`ND = ${fmtN(p.ND)}`} />
            {!a.dauerbereich && <Tag x={sx(a.summeN) - 4} y={PAD.t + 36} anchor="end" text={`N* = ${fmtN(a.Nstern)}`} />}
          </>
        )}
      </LogAchse>
      <div className="legend">
        <span><i style={{ background: FARBEN.b }} />berücksichtigt</span>
        {a.dauerbereich && <span><i style={{ background: FARBEN.grau }} />jenseits N<sub>D</sub>, unberücksichtigt</span>}
      </div>
    </figure>
  );
}

/** Symbol der Ermüdungssicherheit: S_D nach Teil 1, S nach Teil 4 */
export function SymErm({ teil4 }: { teil4: boolean }) {
  return teil4 ? <>S</> : <>S<sub>D</sub></>;
}
