/**
 * Leiste „Daraus berechnet“: zeigt, welche Größen der Rechner aus den Eingaben eines Schritts ableitet.
 * Ein Klick auf einen Wert blendet Formel, eingesetzte Zahlen und Normstelle ein.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { useKompakt } from './schritte';
import { K1, k1Equation, type CrossSectionResult, type LoadType, type Material } from '../core';
import { fmt } from './format';
import type { Welle, Querschnitt } from './model';

export interface Derived {
  key: string;
  sym: ReactNode;
  wert: number | string | undefined;
  digits?: number;
  einheit?: string;
  formel?: ReactNode;
  quelle?: string;
  info?: ReactNode;
}

/** Innerhalb des eingeklappten Bereichs „Daraus berechnet“ eines Ergebnisblocks: ohne eigenen Klappkopf */
export const ImBerechnet = createContext(false);

/** Zwischenwerte zum Nachschlagen: immer ganz unten und standardmäßig eingeklappt */
export function DerivedBar({ items, titel }: { items: Derived[]; titel?: string }) {
  const imErgebnis = useContext(ImBerechnet);
  const [offen, setOffen] = useState<string>();
  const [aufState, setAuf] = useState(false);
  const kompakt = useKompakt();
  const auf = imErgebnis || aufState;
  const sichtbar = items.filter((i) => i.wert !== undefined);
  if (kompakt || !sichtbar.length) return null;
  const aktiv = sichtbar.find((i) => i.key === offen);
  return (
    <div className={auf ? 'derived' : 'derived zu'}>
      {imErgebnis ? (
        titel && <div className="derived-head">{titel}</div>
      ) : (
        <button type="button" className="derived-head klapp-kopf" aria-expanded={auf} onClick={() => setAuf(!auf)}>
          <span className="chevron" aria-hidden>▸</span> {titel ?? 'Daraus berechnet'} <span className="derived-anzahl">({sichtbar.length})</span>
        </button>
      )}
      {auf && (<>
      <div className="derived-chips">
        {sichtbar.map((i) => (
          <button key={i.key} className={i.key === offen ? 'dchip active' : 'dchip'} aria-expanded={i.key === offen} onClick={() => setOffen(i.key === offen ? undefined : i.key)}>
            <span className="dchip-sym">{i.sym}</span> = {typeof i.wert === 'number' ? fmt(i.wert, i.digits ?? 3) : i.wert}
            {i.einheit && <span className="muted"> {i.einheit}</span>}
          </button>
        ))}
      </div>
      {aktiv && (
        <div className="derived-detail">
          <div>
            <strong>{aktiv.sym}</strong>
            {aktiv.formel && <> = {aktiv.formel}</>} ={' '}
            <strong>{typeof aktiv.wert === 'number' ? fmt(aktiv.wert, aktiv.digits ?? 3) : aktiv.wert}</strong>
            {aktiv.einheit && ` ${aktiv.einheit}`}
          </div>
          {aktiv.info && <div className="muted">{aktiv.info}</div>}
          {aktiv.quelle && <div className="ref">{aktiv.quelle}</div>}
        </div>
      )}
      </>)}
    </div>
  );
}

const S: Record<LoadType, string> = { zd: 'zd', b: 'b', t: 't' };
const st = (l: LoadType) => (l === 't' ? 'τ' : 'σ');
const n3 = (x: number | undefined, d = 3) => fmt(x, d);

/** Werkstoffkarte: Größeneinfluss und Festigkeitswerte */
export function werkstoffItems(w: Material, deff: number): Derived[] {
  const kB = K1(deff, w.group, 'B');
  const kS = K1(deff, w.group, 'S');
  return [
    { key: 'k1b', sym: <>K<sub>1</sub>(σ<sub>B</sub>)</>, wert: kB, quelle: `DIN 743-2, Gl. (${k1Equation(w.group, 'B')})`, info: `Technologischer Größeneinfluss für d_eff = ${n3(deff)} mm.` },
    { key: 'k1s', sym: <>K<sub>1</sub>(σ<sub>S</sub>)</>, wert: kS, quelle: `DIN 743-2, Gl. (${k1Equation(w.group, 'S')})` },
    { key: 'sbd', sym: <>σ<sub>B</sub>(d)</>, wert: kB * w.sigmaB, digits: 1, einheit: 'N/mm²', formel: <>{n3(w.sigmaB)} · {n3(kB)}</>, info: 'Zugfestigkeit beim Bauteildurchmesser' },
    { key: 'ssd', sym: <>σ<sub>S</sub>(d)</>, wert: kS * w.sigmaS, digits: 1, einheit: 'N/mm²', formel: <>{n3(w.sigmaS)} · {n3(kS)}</>, info: 'Streckgrenze beim Bauteildurchmesser' },
    { key: 'sbw', sym: <>σ<sub>bW</sub>(d<sub>B</sub>)</>, wert: w.sigmaBW ?? 0.5 * w.sigmaB, digits: 1, einheit: 'N/mm²', formel: <>0,5 · {n3(w.sigmaB)}</>, quelle: 'DIN 743-3, Gl. (1)–(3)', info: 'Biegewechselfestigkeit der glatten Probe (Bezugsdurchmesser).' },
    { key: 'szdw', sym: <>σ<sub>zdW</sub>(d<sub>B</sub>)</>, wert: w.sigmaZdW ?? 0.4 * w.sigmaB, digits: 1, einheit: 'N/mm²', formel: <>0,4 · {n3(w.sigmaB)}</>, quelle: 'DIN 743-3, Gl. (1)–(3)' },
    { key: 'ttw', sym: <>τ<sub>tW</sub>(d<sub>B</sub>)</>, wert: w.tauTW ?? 0.3 * w.sigmaB, digits: 1, einheit: 'N/mm²', formel: <>0,3 · {n3(w.sigmaB)}</>, quelle: 'DIN 743-3, Gl. (1)–(3)' },
  ];
}

function loadsFor(p: Welle, r: CrossSectionResult): LoadType[] {
  const l: LoadType[] = ['b'];
  if (p.art === 'welle') l.push('t');
  const zd = r.components.zd;
  if (zd.m !== 0 || zd.a !== 0 || zd.max !== 0) l.push('zd');
  return l;
}

/** Schritt Geometrie und Kerbe: Formzahl, Stützzahl, Kerbwirkungszahl, Größeneinfluss */
export function geometrieItems(p: Welle, q: Querschnitt, r: CrossSectionResult): Derived[] {
  const n = q.notch;
  const out: Derived[] = [];
  if ('D' in n) {
    const t = (n.D - q.d) / 2;
    out.push({ key: 't', sym: 't', wert: t, einheit: 'mm', formel: <>({n3(n.D)} − {n3(q.d)}) / 2</>, info: 'Kerbtiefe' });
    out.push({ key: 'dD', sym: 'd/D', wert: q.d / n.D, formel: <>{n3(q.d)} / {n3(n.D)}</> });
    if ('r' in n) out.push({ key: 'rt', sym: 'r/t', wert: n.r / t, formel: <>{n3(n.r)} / {n3(t)}</> });
  }
  if (r.rho !== undefined) out.push({ key: 'rho', sym: 'ρ*', wert: r.rho, digits: 4, einheit: 'mm', formel: <>10^−(0,514 + 0,00152 · {n3(r.sigmaSd, 1)})</>, quelle: 'DIN 743-2, 4.2.4', info: 'Strukturradius nach Neuber' });
  for (const l of loadsFor(p, r)) {
    const c = r.components[l];
    const k = c.notch;
    const sub = <sub>{st(l)}{S[l] === 'zd' ? ',zd' : ''}</sub>;
    if (k.alpha !== undefined) out.push({ key: 'a' + l, sym: <>α{sub}</>, wert: k.alpha, quelle: 'DIN 743-2, Abschn. 5', info: 'Formzahl: Verhältnis der Spannungsspitze im Kerbgrund zur Nennspannung.' });
    if (k.G !== undefined) out.push({ key: 'g' + l, sym: <>G′{sub}</>, wert: k.G, einheit: '1/mm', quelle: 'DIN 743-2, Tabelle 2', info: 'Bezogenes Spannungsgefälle: wie schnell die Spannung vom Kerbgrund nach innen abfällt.' });
    if (k.n !== undefined)
      out.push({ key: 'n' + l, sym: <>n{sub}</>, wert: k.n, formel: q.notch.kind === 'formzahl' || !k.G ? undefined : p.hardLayer ? <>1 + √({n3(k.G)}) · 10^−0,7</> : <>1 + √({n3(k.G)}) · 10^−(0,33 + {n3(r.sigmaSd, 1)}/712)</>, quelle: 'DIN 743-2, Gl. (5)/(6)', info: 'Stützzahl: berücksichtigt, dass der Werkstoff Spannungsspitzen teilweise abbaut.' });
    if (k.betaDBK !== undefined) {
      out.push({ key: 'bk' + l, sym: <>β{sub}(d<sub>BK</sub>)</>, wert: k.betaDBK, quelle: 'DIN 743-2, Abschn. 4.2', info: `Kerbwirkungszahl aus Versuchen für den Bezugsdurchmesser d_BK = ${k.dBK} mm bei σB(d) = ${n3(r.sigmaBd, 0)} N/mm².` });
      out.push({ key: 'k3' + l, sym: <>K<sub>3</sub>{sub}</>, wert: `${n3(k.K3dBK)} / ${n3(k.K3d)}`, quelle: 'DIN 743-2, Gl. (17)', info: 'K3(dBK) / K3(d): Umrechnung der Kerbwirkungszahl auf den Bauteildurchmesser.' });
    }
    out.push({
      key: 'b' + l,
      sym: <>β{sub}</>,
      wert: k.beta,
      formel: k.n !== undefined && k.alpha !== undefined ? <>{n3(k.alpha)} / {n3(k.n)}</> : k.betaDBK !== undefined ? <>{n3(k.betaDBK)} · {n3(k.K3dBK)} / {n3(k.K3d)}</> : undefined,
      quelle: k.n !== undefined ? 'DIN 743-2, Gl. (4)' : 'DIN 743-2, Gl. (3)',
      info: 'Kerbwirkungszahl: um diesen Faktor sinkt die Dauerfestigkeit durch die Kerbe.',
    });
    out.push({ key: 'k2' + l, sym: <>K<sub>2</sub>{sub}</>, wert: c.K2, formel: l === 'zd' || q.d < 7.5 || q.d >= 150 ? undefined : <>1 − 0,2 · lg({n3(q.d)}/7,5) / lg 20</>, quelle: 'DIN 743-2, Gl. (15)/(16)', info: 'Geometrischer Größeneinfluss: große Durchmesser haben ein flacheres Spannungsgefälle.' });
  }
  return out;
}

/** Schritt Oberfläche: Rauheitsfaktoren */
export function oberflaecheItems(p: Welle, q: Querschnitt, r: CrossSectionResult): Derived[] {
  const out: Derived[] = [];
  for (const l of loadsFor(p, r)) {
    const k = r.components[l].notch;
    const sym = <>K<sub>F{st(l)}</sub>{l === 'zd' ? ' (zd)' : ''}</>;
    if (l === 'zd' && r.components.b.notch.KF === k.KF) continue;
    let formel: ReactNode;
    let quelle = 'DIN 743-2, Abschn. 7';
    if (k.KFRz !== undefined) {
      formel = <>{n3(k.KFRz)} / {n3(k.KFRzB)}</>;
      quelle = 'DIN 743-2, Gl. (20)/(21)';
    } else if (k.KF === 1 && q.oberflaeche.Rz > 1 && k.betaDBK !== undefined) {
      quelle = 'in der Kerbwirkungszahl enthalten';
    } else if (l === 't') {
      formel = <>0,575 · {n3(r.components.b.notch.KF)} + 0,425</>;
    } else {
      formel = <>1 − 0,22 · lg({n3(q.oberflaeche.Rz)}) · (lg({n3(r.sigmaBd, 1)}/20) − 1)</>;
    }
    out.push({ key: 'kf' + l, sym, wert: k.KF, formel, quelle });
  }
  out.push({ key: 'kv', sym: <>K<sub>V</sub></>, wert: r.components.b.KV, quelle: 'DIN 743-2, Tabelle 4', info: 'Oberflächenverfestigung, in den allgemeinen Daten der Welle festgelegt.' });
  for (const l of loadsFor(p, r)) {
    const c = r.components[l];
    out.push({
      key: 'K' + l,
      sym: <>K<sub>{st(l)}{l === 'zd' ? ',zd' : ''}</sub></>,
      wert: c.K,
      formel: <>({n3(c.notch.beta)} / {n3(c.K2)} + 1/{n3(c.notch.KF)} − 1) / {n3(c.KV)}</>,
      quelle: 'DIN 743-1, Gl. (8)/(9)',
      info: 'Gesamteinflussfaktor aus Kerbe, Größe, Rauheit und Verfestigung.',
    });
  }
  return out;
}

/** Schritt Belastung: Nennspannungen und Vergleichsmittelspannung */
export function belastungItems(p: Welle, r: CrossSectionResult): Derived[] {
  const out: Derived[] = [];
  const W: Record<LoadType, [ReactNode, number, string]> = {
    zd: ['A', r.section.A, 'mm²'],
    b: [<>W<sub>b</sub></>, r.section.Wb, 'mm³'],
    t: [<>W<sub>t</sub></>, r.section.Wt, 'mm³'],
  };
  for (const l of loadsFor(p, r)) {
    const c = r.components[l];
    if (c.m === 0 && c.a === 0 && c.max === 0) continue;
    const [ws, wv, wu] = W[l];
    out.push({ key: 'w' + l, sym: ws, wert: wv, digits: 0, einheit: wu, quelle: 'DIN 743-1, Tabelle 1' });
    const f = l === 'zd' ? 1 : 1000;
    const nenn = (v: number, sym: ReactNode, key: string, tab: string) =>
      out.push({ key: key + l, sym, wert: v, digits: 1, einheit: 'N/mm²', formel: <>{n3((v * wv) / f, 1)} {l === 'zd' ? 'N' : 'Nm · 1000'} / {n3(wv, 0)}</>, quelle: `DIN 743-1, ${tab}` });
    nenn(c.m, <>{st(l)}<sub>{l === 'zd' ? 'zd' : l}m</sub></>, 'm', 'Tabelle 1');
    nenn(c.a, <>{st(l)}<sub>{l === 'zd' ? 'zd' : l}a</sub></>, 'a', 'Tabelle 1');
    nenn(c.max, <>{st(l)}<sub>{l === 'zd' ? 'zd' : l}max</sub></>, 'x', 'Tabelle 4');
  }
  const zdm = r.components.zd.m;
  const bm = r.components.b.m;
  const tm = r.components.t.m;
  out.push({
    key: 'smv',
    sym: <>σ<sub>mv</sub></>,
    wert: r.sigmaMv,
    digits: 1,
    einheit: 'N/mm²',
    formel: r.H === undefined ? <>√(({n3(zdm, 1)} + {n3(bm, 1)})² + 3 · {n3(tm, 1)}²)</> : <>H/|H| · √|H|, H = {n3(r.H, 0)}</>,
    quelle: 'DIN 743-1, Gl. (23)',
    info: 'Vergleichsmittelspannung: fasst alle Mittelspannungen zu einer Größe zusammen.',
  });
  if (p.art === 'welle') out.push({ key: 'tmv', sym: <>τ<sub>mv</sub></>, wert: r.tauMv, digits: 1, einheit: 'N/mm²', formel: <>{n3(r.sigmaMv, 1)} / √3</>, quelle: 'DIN 743-1, Gl. (24)' });
  return out;
}
