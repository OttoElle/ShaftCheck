import { kerbeEntschaerfen, type CrossSectionResult, type LoadType, type Notch } from '../core';
import { fmt, fmtS } from './format';
import { BEANSPRUCHUNG } from './labels';
import { ermuedung, querschnittKriterien, type BauteilArt } from './model';
import { Ergebnis } from './ergebnis';
import type { ReactNode } from 'react';
import { NACHWEISART } from './BetriebView';
import { fmtN } from './format';
import type { Befund } from './befund';

interface Row {
  label: React.ReactNode;
  unit?: string;
  value: (l: LoadType) => number | string | undefined;
  ref?: string;
  digits?: number;
}

/** Beanspruchungsarten, die im Querschnitt vorkommen (Spalten der Ergebnistabelle) */
function spalten(r: CrossSectionResult, art: BauteilArt): LoadType[] {
  const aktiv = (['zd', 'b', 't'] as LoadType[]).filter((l) => {
    const c = r.components[l];
    return (art === 'welle' || l !== 't') && (c.m !== 0 || c.a !== 0 || c.max !== 0);
  });
  return aktiv.length ? aktiv : ['b'];
}

/** Befunde aller nicht erfüllten Sicherheiten eines Querschnitts (geführt im Ergebnis, kompakt die erste Hilfe) */
export function querschnittBefunde(r: CrossSectionResult, art: BauteilArt, kerbe?: { notch: Notch; d: number }): Befund[] {
  const nachweise = [
    { name: ermuedung(r).name, S: ermuedung(r).S },
    { name: 'bleibende Verformung', S: r.SF },
    ...(r.SA !== undefined ? [{ name: 'Anriss der Randschicht', S: r.SA }] : []),
  ];
  return nachweise.filter((n) => n.S < r.Smin).map((n) => nachweisBefund(r, spalten(r, art), n.name, n.S, kerbe));
}

export function ResultView({ result: r, art, diagramme, kerbe }: { result: CrossSectionResult; art: BauteilArt; diagramme?: ReactNode; kerbe?: { notch: Notch; d: number } }) {
  const cols = spalten(r, art);
  const c = r.components;

  const rows: Row[] = [
    { label: 'Mittelspannung', unit: 'N/mm²', value: (l) => c[l].m, ref: '743-1 Tab. 1', digits: 1 },
    { label: 'Spannungsamplitude', unit: 'N/mm²', value: (l) => c[l].a, ref: '743-1 Tab. 1', digits: 1 },
    { label: 'Maximalspannung', unit: 'N/mm²', value: (l) => c[l].max, ref: '743-1 Tab. 4', digits: 1 },
    { label: 'Formzahl α', value: (l) => c[l].notch.alpha, ref: '743-2 Abschn. 5' },
    { label: "bez. Spannungsgefälle G'", unit: '1/mm', value: (l) => c[l].notch.G, ref: '743-2 Tab. 2' },
    { label: 'Stützzahl n', value: (l) => c[l].notch.n, ref: '743-2 Gl. (5)' },
    { label: <>Kerbwirkungszahl β(d<sub>BK</sub>)</>, value: (l) => c[l].notch.betaDBK, ref: '743-2 Abschn. 4.2' },
    { label: <>K<sub>3</sub>(d<sub>BK</sub>) / K<sub>3</sub>(d)</>, value: (l) => (c[l].notch.K3d ? `${fmt(c[l].notch.K3dBK)} / ${fmt(c[l].notch.K3d)}` : undefined), ref: '743-2 Gl. (17)' },
    { label: 'Kerbwirkungszahl β', value: (l) => c[l].notch.beta, ref: '743-2 Gl. (3)/(4)' },
    { label: <>Größeneinfluss K<sub>2</sub>(d)</>, value: (l) => c[l].K2, ref: '743-2 Gl. (16)' },
    { label: <>Rauheitsfaktor K<sub>F</sub></>, value: (l) => c[l].notch.KF, ref: '743-2 Abschn. 7' },
    { label: <>Verfestigung K<sub>V</sub></>, value: (l) => c[l].KV, ref: '743-2 Tab. 4' },
    { label: 'Gesamteinflussfaktor K', value: (l) => c[l].K, ref: '743-1 Gl. (8)/(9)' },
    { label: <>Werkstoff-Wechselfestigkeit (d<sub>B</sub>)</>, unit: 'N/mm²', value: (l) => c[l].W, ref: '743-3 Gl. (1)–(3)', digits: 1 },
    { label: 'Bauteil-Wechselfestigkeit', unit: 'N/mm²', value: (l) => c[l].WK, ref: '743-1 Gl. (5)–(7)', digits: 1 },
    { label: 'Mittelspannungsempfindlichkeit ψ', value: (l) => c[l].psi, ref: '743-1 Gl. (20)–(22)', digits: 4 },
    { label: 'ertragbare Amplitude ADK', unit: 'N/mm²', value: (l) => c[l].adk?.ADK, ref: '743-1 Abschn. 4.3', digits: 1 },
    { label: 'angewendete Gleichung', value: (l) => (c[l].adk ? `743-1 ${c[l].adk!.gleichung}` : undefined) },
    { label: <>statische Stützwirkung K<sub>2F</sub></>, value: (l) => c[l].K2F, ref: '743-1 Tab. 3' },
    { label: <>Erhöhungsfaktor γ<sub>F</sub></>, value: (l) => c[l].gammaF, ref: '743-1 Tab. 2' },
    { label: 'Bauteilfließgrenze FK', unit: 'N/mm²', value: (l) => c[l].FK, ref: '743-1 Gl. (31)/(32)', digits: 1 },
  ];

  const berechnet = (
      <div className="result">
        {r.teil4 && <Teil4Tabelle r={r} cols={cols} />}

        <h3>Werkstoff</h3>
        <div className="table-wrap">
          <table className="values">
            <tbody>
              <tr><td>K<sub>1</sub>(d<sub>eff</sub>) für σ<sub>B</sub></td><td className="num">{fmt(r.K1B)}</td><td className="ref">743-2 Gl. ({r.k1GleichungB})</td></tr>
              <tr><td>K<sub>1</sub>(d<sub>eff</sub>) für σ<sub>S</sub></td><td className="num">{fmt(r.K1S)}</td><td className="ref">743-2 Gl. ({r.k1GleichungS})</td></tr>
              <tr><td>σ<sub>B</sub>(d) in N/mm²</td><td className="num">{fmt(r.sigmaBd, 1)}</td><td className="ref">σ<sub>B</sub>(d<sub>B</sub>) · K<sub>1</sub></td></tr>
              <tr><td>σ<sub>S</sub>(d) in N/mm²</td><td className="num">{fmt(r.sigmaSd, 1)}</td><td className="ref">σ<sub>S</sub>(d<sub>B</sub>) · K<sub>1</sub></td></tr>
              {r.rho !== undefined && <tr><td>Strukturradius ρ* in mm</td><td className="num">{fmt(r.rho, 4)}</td><td className="ref">743-2 Abschn. 4.2.4</td></tr>}
              <tr><td>Vergleichsmittelspannung σ<sub>mv</sub> in N/mm²</td><td className="num">{fmt(r.sigmaMv, 1)}</td><td className="ref">743-1 Gl. (23)</td></tr>
              <tr><td>Vergleichsmittelspannung τ<sub>mv</sub> in N/mm²</td><td className="num">{fmt(r.tauMv, 1)}</td><td className="ref">743-1 Gl. (24)</td></tr>
            </tbody>
          </table>
        </div>

        <h3>Rechengang je Beanspruchungsart</h3>
        <div className="table-wrap">
          <table className="values">
            <thead>
              <tr>
                <th>Größe</th>
                {cols.map((l) => (
                  <th key={l} className="num">{BEANSPRUCHUNG[l]}</th>
                ))}
                <th>Quelle</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((row) => cols.some((l) => row.value(l) !== undefined))
                .map((row, i) => (
                  <tr key={i}>
                    <td>
                      {row.label}
                      {row.unit && <span className="muted"> in {row.unit}</span>}
                    </td>
                    {cols.map((l) => {
                      const v = row.value(l);
                      return (
                        <td key={l} className="num">
                          {typeof v === 'number' ? fmt(v, row.digits ?? 3) : (v ?? '–')}
                        </td>
                      );
                    })}
                    <td className="ref">{row.ref}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
  );

  return (
    <Ergebnis
      kriterien={querschnittKriterien(r)}
      befunde={querschnittBefunde(r, art, kerbe)}
      diagramme={diagramme}
      hinweise={r.notes.map((n) => ({ art: n.level, text: n.text }))}
      berechnet={berechnet}
    />
  );
}

/** Zwischenwerte des Nachweises nach DIN 743-4 */
function Teil4Tabelle({ r, cols }: { r: CrossSectionResult; cols: LoadType[] }) {
  const t = r.teil4!;
  const k = cols.filter((l) => t.komponenten[l]);
  const zeile = (label: React.ReactNode, f: (l: LoadType) => number | undefined, ref: string, digits = 3) => (
    <tr>
      <td>{label}</td>
      {k.map((l) => (
        <td key={l} className="num">{fmt(f(l), digits)}</td>
      ))}
      <td className="ref">{ref}</td>
    </tr>
  );
  return (
    <>
      <h3>Ermüdung nach DIN 743-4</h3>
      <p className="muted">
        {NACHWEISART[t.art]}
        {t.kollektiv ? `; Σni = ${fmtN(t.kollektiv.summeN)}, N* = ${fmtN(t.kollektiv.Nstern)}, ${t.kollektiv.dauerbereich ? 'Dauerfestigkeitsbereich' : 'Zeitfestigkeitsbereich'}` : `; NL = ${fmtN(t.NL)}`}
        . Zum Vergleich S<sub>D</sub> nach DIN 743-1 = {fmtS(r.SD)}.
      </p>
      {k.length > 0 && (
        <div className="table-wrap">
          <table className="values">
            <thead>
              <tr>
                <th>Größe</th>
                {k.map((l) => (
                  <th key={l} className="num">{BEANSPRUCHUNG[l]}</th>
                ))}
                <th>Quelle</th>
              </tr>
            </thead>
            <tbody>
              {zeile('Wöhlerlinienexponent q', (l) => t.komponenten[l]!.q, '743-4, 4.2.1.3')}
              {t.kollektiv && zeile(<>Amplitude der größten Stufe<span className="muted"> in N/mm²</span></>, (l) => t.komponenten[l]!.a1, '743-4, Gl. (6)', 1)}
              {t.kollektiv && zeile('Völligkeit ν', (l) => t.komponenten[l]!.nu, '743-4, Gl. (9)/(10)')}
              {t.kollektiv && zeile(<>Kollektivfaktor K<sub>K</sub></>, (l) => t.komponenten[l]!.KK, '743-4, Gl. (7)')}
              {zeile(<>schädigungsäquivalente Amplitude<span className="muted"> in N/mm²</span></>, (l) => t.komponenten[l]!.aEq, '743-4, Gl. (6)', 1)}
              {zeile(<>{k.some((l) => t.komponenten[l]!.zeit) ? 'Zeitfestigkeit ANK' : 'ertragbare Amplitude ADK'}<span className="muted"> in N/mm²</span></>, (l) => t.komponenten[l]!.festigkeit, k.some((l) => t.komponenten[l]!.zeit) ? '743-4, Gl. (2)/(3)' : '743-1, 4.3', 1)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Hinweise, womit sich ein nicht erfüllter Nachweis verbessern lässt, nach dem maßgebenden Einfluss geordnet */
/** Warum der Querschnittsnachweis nicht erfüllt ist und was hilft */
function nachweisBefund(r: CrossSectionResult, cols: LoadType[], name: string, S: number, kerbe?: { notch: Notch; d: number }): Befund {
  const c = r.components;
  const dauer = name !== 'bleibende Verformung';
  const ursachen: Befund['ursachen'] = [];
  const hilfen: Befund['hilfen'] = [];
  if (dauer) {
    // Beanspruchungsart mit der größten Auslastung der ertragbaren Amplitude
    const t4 = name === 'Ermüdungsbruch' ? r.teil4 : undefined;
    const ausl = (x: LoadType) => {
      const k4 = t4?.komponenten[x];
      return k4 ? k4.aEq / k4.festigkeit : (c[x].a ?? 0) / (c[x].adk?.ADK || Infinity);
    };
    const l = cols.reduce((b, x) => (ausl(x) > ausl(b) ? x : b), cols[0]);
    const k = c[l];
    const sym = l === 't' ? 'τ' : 'σ';
    const k4 = t4?.komponenten[l];
    if (t4 && k4) {
      ursachen.push(
        <>
          {BEANSPRUCHUNG[l]}: {t4.kollektiv ? 'schädigungsäquivalente ' : ''}Amplitude {sym}<sub>a{t4.kollektiv ? ',eq' : ''}</sub> = {fmt(k4.aEq, 1)} N/mm² gegen ertragbare{' '}
          {k4.zeit ? <>{sym}<sub>ANK</sub></> : <>{sym}<sub>ADK</sub></>} = {fmt(k4.festigkeit, 1)} N/mm² bei N = {fmtN(t4.NL)}.
        </>,
      );
      if (k4.zeit && k.adk) ursachen.push(<>Die Zeitfestigkeit hebt die ertragbare Amplitude nur um den Faktor {fmt(k4.festigkeit / k.adk.ADK, 2)} über {sym}<sub>ADK</sub> = {fmt(k.adk.ADK, 1)} N/mm².</>);
      if (t4.kollektiv) ursachen.push(<>Größte Kollektivstufe {sym}<sub>a1</sub> = {fmt(k4.a1, 1)} N/mm²{k4.KK !== undefined ? <>, Kollektivbeiwert K<sub>K</sub> = {fmt(k4.KK, 2)}</> : null}.</>);
    } else if (k.adk)
      ursachen.push(<>{BEANSPRUCHUNG[l]}: Amplitude {sym}<sub>a</sub> = {fmt(k.a, 1)} N/mm² gegen ertragbare {sym}<sub>ADK</sub> = {fmt(k.adk.ADK, 1)} N/mm².</>);
    ursachen.push(<>Gesamteinflussfaktor K = {fmt(k.K, 2)}: Die Bauteil-Wechselfestigkeit ist nur {fmt(100 / k.K, 0)} % der Werkstoff-Wechselfestigkeit ({fmt(k.W, 0)} → {fmt(k.WK, 0)} N/mm²).</>);
    const beta = k.notch.beta ?? 1;
    const KF = k.notch.KF ?? 1;
    if (beta > 1.5) ursachen.push(<>Kerbwirkung β = {fmt(beta, 2)}{k.notch.alpha !== undefined ? <> (Formzahl α = {fmt(k.notch.alpha, 2)})</> : null}.</>);
    if (KF < 0.9) ursachen.push(<>Rauheit: K<sub>F</sub> = {fmt(KF, 2)}.</>);
    // wirksamste Hilfe zuerst: Bei großem Fehlbetrag reicht Kerbe oder Oberfläche allein nicht, dann zuerst der Durchmesser
    const faktorD = Math.cbrt(r.Smin / S);
    const durchmesser = <>Größerer Durchmesser: die Spannungen sinken mit d³, für S = S<sub>min</sub> etwa um den Faktor {fmt(faktorD, 2)}.</>;
    if (faktorD > 1.15) hilfen.push(durchmesser);
    if (beta > 1.8) hilfen.push(<>{kerbeEntschaerfen(kerbe?.notch, kerbe?.d)}</>);
    if (KF < 0.9) hilfen.push(<>Feinere Oberfläche im Kerbgrund, z. B. geschliffen statt gedreht.</>);
    if (faktorD <= 1.15) hilfen.push(durchmesser);
    hilfen.push(<>Festerer Werkstoff oder Vergüten; bei hochfesten Stählen wirken Kerbe und Rauheit stärker.</>);
    if (k.KV <= 1) hilfen.push(<>Randschicht verfestigen (Festwalzen, Kugelstrahlen, Nitrieren), K<sub>V</sub> in den Grunddaten.</>);
    if (t4) hilfen.push(<>Lastspielzahl bzw. Kollektiv mit der Aufgabenstellung abgleichen: Weniger Lastwechsel heben die ertragbare Amplitude.</>);
  } else {
    const l = cols.reduce((b, x) => ((c[x].max ?? 0) / (c[x].FK || Infinity) > (c[b].max ?? 0) / (c[b].FK || Infinity) ? x : b), cols[0]);
    const k = c[l];
    const sym = l === 't' ? 'τ' : 'σ';
    ursachen.push(<>{BEANSPRUCHUNG[l]}: Maximalspannung {sym}<sub>max</sub> = {fmt(k.max, 1)} N/mm² gegen Bauteilfließgrenze {fmt(k.FK, 1)} N/mm².</>);
    hilfen.push(<>Faktor für Maximalbelastung prüfen; er geht hier direkt ein.</>);
    hilfen.push(<>Größerer Durchmesser (etwa Faktor {fmt(Math.cbrt(r.Smin / S), 2)}) oder Werkstoff mit höherer Streckgrenze.</>);
  }
  return {
    titel: <>Sicherheit gegen {name}</>,
    vergleich: <>S = {fmtS(S)}, gefordert S<sub>min</sub> = {fmtS(r.Smin)}</>,
    ursachen,
    hilfen,
  };
}
