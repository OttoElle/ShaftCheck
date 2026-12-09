/**
 * Druckbarer Festigkeitsnachweis einer Welle mit Rechengang und eingesetzten Zahlenwerten.
 */
import { Fragment, type ReactNode } from 'react';
import { Icon } from './Icons';
import { Checkbox } from './ui';
import { pruefstellen, STATUS_TEXT, zusammenfassung } from './pruefstellen';
import { modulTitel } from './Module';
import { mitIndizes } from './ergebnis';
import { MATERIAL_GROUP_LABELS, type Betrieb, type CrossSectionResult, type LoadType, type Woehlerparameter } from '../core';
import { fmt, fmtS } from './format';
import { BEANSPRUCHUNG, kerbLabel, ZEIT_LABEL } from './labels';
import { NACHWEISART, SymErm } from './BetriebView';
import { fmtN } from './format';
import { berechne, betriebTeil4, deffWirksam, ermuedung, geoFehler, lastFehler, mittelAmplitude, werkstoff, wirksam, type Welle, type Querschnitt } from './model';
import { NotchSketch } from './Sketch';
import { zahnkraefte } from '../core';
import { entwurfItems, entwurfKennwerte, istDynamisch, LAGE_TEXT, lagerMax, Verlaeufe } from './EntwurfView';
import { diMaxFunktion, loeseEntwurf, querschnittListe } from './model';
import { kerbTagStatus } from './pruefstellen';
import { ART_LABEL, dStrichFunktion, gestaltungHinweisTexte, WellenSkizze, zuDuenn } from './GestaltungView';
import { aussenkanten, bohrerwinkel, kanteText, kontur, werteKollektivAus, WOEHLER_STANDARD } from '../core';
import { ANORDNUNG_NAME, BAUART_NAME, KATALOGWERTE, S0_BETRIEB_NAME } from '../core';
import { betriebsviskositaet, lagerErgebnis } from './lagerModel';
import { lagerItems } from './LagerView';
import { PF_GRUPPE_NAME } from '../core';
import { neueRwdrEingabe, pruefeRwdr, RWDR_MEDIEN, rwdrBezeichnung, rwdrGroessen, type Abschnitt } from '../core';
import { rechneVerbindung, verbindungen, type Verbindung, type VerbindungsErgebnis } from './passfederModel';
import { passfederItems, pressverbandItems, profilItems } from './VerbindungenView';
import type { Derived } from './Derived';
import { drehzahlKriterien, verformungKriterien, verformungsDaten } from './verformungModel';
import { BiegelinieSkizze, verformungItems } from './VerformungView';

const SYM: Record<LoadType, { s: ReactNode }> = {
  zd: { s: <>σ<sub>zd</sub></> },
  b: { s: <>σ<sub>b</sub></> },
  t: { s: <>τ<sub>t</sub></> },
};

const n = (x: number | undefined, d = 3) => fmt(x, d);

/** Normen und Literatur aus den angelegten Modulen */
function normenListe(p: Welle): string[] {
  const l = ['DIN 743-1:2012-12, DIN 743-2:2012-12, DIN 743-3:2024-07 (Tragfähigkeitsberechnung von Wellen und Achsen)'];
  if (betriebTeil4(p)) l.push('DIN 743-4:2012-12 (Zeitfestigkeit, Dauerfestigkeit, Schädigungsäquivalente Spannungsamplitude)');
  if (p.entwurf) l.push('Roloff/Matek Maschinenelemente (überschlägige Wellenberechnung, Richtdurchmesser)');
  if (p.lagerung) l.push('DIN ISO 281 (dynamische Tragzahl und nominelle Lebensdauer), DIN ISO 76 (statische Tragzahl)');
  const arten = new Set((p.verbindungen ?? []).map((v) => v.art));
  if (arten.has('passfeder')) l.push('DIN 6892 (Passfedern, Berechnung und Gestaltung), DIN 6885-1 (Passfedern, Maße)');
  if (arten.has('pressverband')) l.push('DIN 7190-1 (Pressverbände), DIN EN ISO 286 (Passungen)');
  if (arten.has('profil')) l.push('DIN 5480 (Zahnwellen), DIN ISO 14 (Keilwellen), Roloff/Matek (Flankenpressung)');
  const g = p.gestaltung;
  if (g?.abschnitte.some((a) => a.elemente.some((e) => e.kind === 'sicherungsring'))) l.push('DIN 471 (Sicherungsringe für Wellen)');
  if (g?.abschnitte.some((a) => a.art === 'dichtung' && a.rwdr)) l.push('DIN 3760 (Radial-Wellendichtringe)');
  if (p.verformung) l.push('Roloff/Matek Maschinenelemente (Verformung von Wellen, biegekritische Drehzahl nach Rayleigh); Grenzwerte als Richtwerte');
  return l;
}

/** Eine Zeile des Rechengangs: Größe = Formel = Ergebnis, Quelle */
function Step({ sym, formel, wert, einheit, quelle }: { sym: ReactNode; formel?: ReactNode; wert: ReactNode; einheit?: string; quelle?: string }) {
  return (
    <tr>
      <td className="r-sym">{sym}</td>
      <td className="r-formel">{formel ? <>= {formel}</> : null}</td>
      <td className="r-wert">
        = {wert}
        {einheit && <span className="r-einheit"> {einheit}</span>}
      </td>
      <td className="r-quelle">{quelle}</td>
    </tr>
  );
}

function aktiveLasten(r: CrossSectionResult, p: Welle): LoadType[] {
  return (['b', 't', 'zd'] as LoadType[]).filter((l) => {
    const c = r.components[l];
    return (p.art === 'welle' || l !== 't') && (c.m !== 0 || c.a !== 0 || c.max !== 0);
  });
}

function adkFormel(r: CrossSectionResult, l: LoadType): ReactNode {
  const c = r.components[l];
  if (!c.adk) return null;
  const mv = l === 't' ? r.tauMv : r.sigmaMv;
  const g = c.adk.gleichung;
  if (['(10)', '(11)', '(12)'].includes(g)) return <>{n(c.WK, 1)} − {n(c.psi, 4)} · {n(mv, 1)}</>;
  if (['(13)', '(14)'].includes(g)) return <>{n(c.FK, 1)} − {n(mv, 1)}</>;
  if (['(15)', '(16)', '(17)'].includes(g)) return <>{n(c.WK, 1)} / (1 + {n(c.psi, 4)} · {n(mv, 1)} / {n(c.a, 1)})</>;
  if (['(18)', '(19)'].includes(g)) return <>{n(c.FK, 1)} / (1 + {n(mv, 1)} / {n(c.a, 1)})</>;
  const dfk = r.components.zd.FK;
  if (g.includes('Fall 1')) return <>{n(mv, 1)} + {n(dfk, 1)}</>;
  return <>{n(dfk, 1)} · {n(c.a, 1)} / ({n(c.a, 1)} − ({n(mv, 1)}))</>;
}

function Querschnittsbericht({ p, q: qEingabe, nr }: { p: Welle; q: Querschnitt; nr: string }) {
  const q = wirksam(p, qEingabe);
  const ausEntwurf = q.lastQuelle === 'entwurf' && !!p.entwurf && !lastFehler(p, qEingabe);
  const ausGestaltung = q.geoQuelle === 'gestaltung' && !!p.gestaltung && !geoFehler(p, qEingabe);
  const { result: r, fehler } = berechne(p, q);
  const w = werkstoff(p);
  const kopf = (
    <h2 className="r-h2">
      {nr} · {q.name}
      {q.x !== undefined && <span className="r-muted"> (x = {n(q.x, 1)} mm)</span>}
    </h2>
  );
  if (!r || fehler) {
    return (
      <section className="r-section">
        {kopf}
        <p className="r-muted">Nicht berechnet: {fehler}</p>
      </section>
    );
  }
  const lasten = aktiveLasten(r, p);
  const notch = q.notch;
  const t = 'D' in notch ? (notch.D - q.d) / 2 : undefined;
  const lastInfo = (k: 'F' | 'Mb' | 'Mt') => {
    const { m, a } = mittelAmplitude(q.lasten[k]);
    return { m, a };
  };

  return (
    <section className="r-section">
      {kopf}
      <div className="r-cols">
        <div>
          <h3 className="r-h3">Eingaben</h3>
          <table className="r-kv">
            <tbody>
              <tr><td>Kerbform</td><td>{kerbLabel(notch.kind)}</td></tr>
              {ausGestaltung && <tr><td>Herkunft der Geometrie</td><td>Gestaltung, x = {n(q.x, 1)} mm</td></tr>}
              <tr><td>Durchmesser d</td><td>{n(q.d)} mm</td></tr>
              {'D' in notch && <tr><td>großer Durchmesser D</td><td>{n(notch.D)} mm (t = {n(t)} mm)</td></tr>}
              {'r' in notch && <tr><td>Radius r</td><td>{n(notch.r)} mm</td></tr>}
              {notch.kind === 'rechtecknut' && <tr><td>Nutbreite m</td><td>{n(notch.m)} mm</td></tr>}
              {notch.kind === 'querbohrung' && <tr><td>Bohrungsdurchmesser d<sub>L</sub></td><td>{n(notch.dL)} mm</td></tr>}
              {notch.kind === 'passfeder' && <tr><td>Anzahl Passfedern</td><td>{notch.anzahl}</td></tr>}
              <tr><td>Rautiefe R<sub>z</sub></td><td>{n(q.oberflaeche.Rz)} µm</td></tr>
              {(['Mb', 'Mt', 'F'] as const)
                .filter((k) => (k !== 'Mt' || p.art === 'welle') && q.lasten[k].verlauf !== 'keine')
                .map((k) => {
                  const { m, a } = lastInfo(k);
                  const unit = k === 'F' ? 'N' : 'Nm';
                  return (
                    <tr key={k}>
                      <td>{k === 'Mb' ? 'Biegemoment' : k === 'Mt' ? 'Torsionsmoment' : 'Längskraft'}</td>
                      <td>
                        {n(m, 1)} ± {n(a, 1)} {unit}
                      </td>
                    </tr>
                  );
                })}
              {ausEntwurf && <tr><td>Herkunft der Lasten</td><td>Entwurf an x = {n(q.x, 1)} mm (Nennwerte)</td></tr>}
              <tr><td>Anwendungsfaktor K<sub>A</sub></td><td>{n(q.KA)}</td></tr>
              <tr><td>Faktor Maximalbelastung</td><td>{n(q.stossfaktor)}</td></tr>
              <tr><td>Beanspruchungsfall</td><td>Fall {q.lastfall}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="r-sketch">
          <NotchSketch notch={notch} d={q.d} />
        </div>
      </div>

      <h3 className="r-h3">Querschnittswerte und Nennspannungen</h3>
      <table className="r-steps">
        <tbody>
          {lasten.includes('zd') && <Step sym="A" wert={n(r.section.A, 1)} einheit="mm²" quelle="743-1 Tab. 1" />}
          {lasten.includes('b') && <Step sym={<>W<sub>b</sub></>} wert={n(r.section.Wb, 0)} einheit="mm³" quelle="743-1 Tab. 1" />}
          {lasten.includes('t') && <Step sym={<>W<sub>t</sub></>} wert={n(r.section.Wt, 0)} einheit="mm³" quelle="743-1 Tab. 1" />}
          {lasten.map((l) => {
            const c = r.components[l];
            return (
              <Step
                key={l}
                sym={<>{SYM[l].s}<sub>m</sub> / {SYM[l].s}<sub>a</sub> / {SYM[l].s}<sub>max</sub></>}
                wert={`${n(c.m, 1)} / ${n(c.a, 1)} / ${n(c.max, 1)}`}
                einheit="N/mm²"
                quelle="743-1 Tab. 1, 4"
              />
            );
          })}
        </tbody>
      </table>

      <h3 className="r-h3">Werkstoff und Größeneinfluss</h3>
      <table className="r-steps">
        <tbody>
          <Step sym={<>K<sub>1</sub>(d<sub>eff</sub>) für σ<sub>B</sub></>} wert={n(r.K1B)} quelle={`743-2 Gl. (${r.k1GleichungB})`} />
          <Step sym={<>K<sub>1</sub>(d<sub>eff</sub>) für σ<sub>S</sub></>} wert={n(r.K1S)} quelle={`743-2 Gl. (${r.k1GleichungS})`} />
          <Step sym={<>σ<sub>B</sub>(d)</>} formel={<>{n(w.sigmaB)} · {n(r.K1B)}</>} wert={n(r.sigmaBd, 1)} einheit="N/mm²" />
          <Step sym={<>σ<sub>S</sub>(d)</>} formel={<>{n(w.sigmaS)} · {n(r.K1S)}</>} wert={n(r.sigmaSd, 1)} einheit="N/mm²" />
          {r.rho !== undefined && <Step sym="ρ*" wert={n(r.rho, 4)} einheit="mm" quelle="743-2 Abschn. 4.2.4" />}
        </tbody>
      </table>

      {lasten.map((l) => {
        const c = r.components[l];
        const k = c.notch;
        const st = l === 't' ? 'τ' : 'σ';
        return (
          <div key={l} className="r-block">
            <h3 className="r-h3">{BEANSPRUCHUNG[l]}</h3>
            <table className="r-steps">
              <tbody>
                {k.alpha !== undefined && <Step sym={<>α<sub>{st}</sub></>} wert={n(k.alpha)} quelle="743-2 Abschn. 5" />}
                {k.G !== undefined && <Step sym="G′" wert={n(k.G)} einheit="1/mm" quelle="743-2 Tab. 2" />}
                {k.n !== undefined && <Step sym="n" wert={n(k.n)} quelle="743-2 Gl. (5)/(6)" />}
                {k.n !== undefined && k.alpha !== undefined && <Step sym={<>β<sub>{st}</sub></>} formel={<>{n(k.alpha)} / {n(k.n)}</>} wert={n(k.beta)} quelle="743-2 Gl. (4)" />}
                {k.betaDBK !== undefined && (
                  <>
                    <Step sym={<>β<sub>{st}</sub>(d<sub>BK</sub> = {k.dBK} mm)</>} wert={n(k.betaDBK)} quelle="743-2 Abschn. 4.2" />
                    <Step sym={<>K<sub>3</sub>(d<sub>BK</sub>) / K<sub>3</sub>(d)</>} wert={`${n(k.K3dBK)} / ${n(k.K3d)}`} quelle="743-2 Gl. (17)" />
                    <Step sym={<>β<sub>{st}</sub></>} formel={<>{n(k.betaDBK)} · {n(k.K3dBK)} / {n(k.K3d)}</>} wert={n(k.beta)} quelle="743-2 Gl. (3)" />
                  </>
                )}
                {k.alpha === undefined && k.betaDBK === undefined && <Step sym={<>β<sub>{st}</sub></>} wert={n(k.beta)} />}
                <Step sym={<>K<sub>2</sub>(d)</>} wert={n(c.K2)} quelle="743-2 Gl. (15)/(16)" />
                {k.KFRz !== undefined ? (
                  <Step sym={<>K<sub>F{st}</sub></>} formel={<>{n(k.KFRz)} / {n(k.KFRzB)}</>} wert={n(k.KF)} quelle="743-2 Gl. (20)/(21)" />
                ) : (
                  <Step sym={<>K<sub>F{st}</sub></>} wert={n(k.KF)} quelle="743-2 Abschn. 7" />
                )}
                <Step sym={<>K<sub>V</sub></>} wert={n(c.KV)} quelle="743-2 Tab. 4" />
                <Step
                  sym={<>K<sub>{st}</sub></>}
                  formel={<>({n(k.beta)} / {n(c.K2)} + 1 / {n(k.KF)} − 1) / {n(c.KV)}</>}
                  wert={n(c.K)}
                  quelle="743-1 Gl. (8)/(9)"
                />
                <Step sym={<>{SYM[l].s}<sub>W</sub>(d<sub>B</sub>)</>} wert={n(c.W, 1)} einheit="N/mm²" quelle="743-3 Gl. (1)–(3)" />
                <Step sym={<>{SYM[l].s}<sub>WK</sub></>} formel={<>{n(c.W, 1)} · {n(r.K1B)} / {n(c.K)}</>} wert={n(c.WK, 1)} einheit="N/mm²" quelle="743-1 Gl. (5)–(7)" />
                <Step sym={<>ψ<sub>{st}K</sub></>} formel={<>{n(c.WK, 1)} / (2 · {n(r.K1B)} · {n(w.sigmaB)} − {n(c.WK, 1)})</>} wert={n(c.psi, 4)} quelle="743-1 Gl. (20)–(22)" />
                <Step sym={<>K<sub>2F</sub> / γ<sub>F</sub></>} wert={`${n(c.K2F)} / ${n(c.gammaF)}`} quelle="743-1 Tab. 2, 3" />
                <Step
                  sym={<>{SYM[l].s}<sub>FK</sub></>}
                  formel={<>{n(r.K1S)} · {n(c.K2F)} · {n(c.gammaF)} · {n(w.sigmaS)}{l === 't' ? ' / √3' : ''}</>}
                  wert={n(c.FK, 1)}
                  einheit="N/mm²"
                  quelle="743-1 Gl. (31)/(32)"
                />
              </tbody>
            </table>
          </div>
        );
      })}

      <h3 className="r-h3">Nachweis gegen Dauerbruch (Fall {q.lastfall})</h3>
      <table className="r-steps">
        <tbody>
          <Step sym={<>σ<sub>mv</sub></>} wert={n(r.sigmaMv, 1)} einheit="N/mm²" quelle="743-1 Gl. (23)" />
          {lasten.includes('t') && <Step sym={<>τ<sub>mv</sub></>} formel={<>{n(r.sigmaMv, 1)} / √3</>} wert={n(r.tauMv, 1)} einheit="N/mm²" quelle="743-1 Gl. (24)" />}
          {lasten
            .filter((l) => r.components[l].adk)
            .map((l) => (
              <Step
                key={l}
                sym={<>{SYM[l].s}<sub>ADK</sub></>}
                formel={adkFormel(r, l)}
                wert={n(r.components[l].adk!.ADK, 1)}
                einheit="N/mm²"
                quelle={`743-1 ${r.components[l].adk!.gleichung}`}
              />
            ))}
          <Step
            sym={<>S<sub>D</sub></>}
            formel={
              <>
                1 / √(
                {(() => {
                  const q = (l: LoadType) => `${n(r.components[l].a, 1)} / ${n(r.components[l].adk!.ADK, 1)}`;
                  const normal = (['zd', 'b'] as LoadType[]).filter((l) => lasten.includes(l) && r.components[l].adk);
                  const teile: string[] = [];
                  if (normal.length) teile.push(`(${normal.map(q).join(' + ')})²`);
                  if (lasten.includes('t') && r.components.t.adk) teile.push(`(${q('t')})²`);
                  return teile.join(' + ');
                })()}
                )
              </>
            }
            wert={<strong>{fmtS(r.SD)}</strong>}
            quelle="743-1 Gl. (2)"
          />
        </tbody>
      </table>

      {r.teil4 && <Teil4Bericht r={r} lasten={lasten} />}

      <h3 className="r-h3">Nachweis gegen bleibende Verformung</h3>
      <table className="r-steps">
        <tbody>
          <Step
            sym={<>S<sub>F</sub></>}
            formel={
              <>
                1 / √((
                {n(Math.abs(r.components.zd.max), 1)} / {n(r.components.zd.FK, 1)} + {n(Math.abs(r.components.b.max), 1)} /{' '}
                {n(r.components.b.FK, 1)})² + ({n(Math.abs(r.components.t.max), 1)} / {n(r.components.t.FK, 1)})²)
              </>
            }
            wert={<strong>{fmtS(r.SF)}</strong>}
            quelle="743-1 Gl. (25)"
          />
        </tbody>
      </table>

      {r.SA !== undefined && (
        <>
          <h3 className="r-h3">Nachweis gegen Anriss der harten Randschicht</h3>
          <table className="r-steps">
            <tbody>
              <Step sym={<>S<sub>A</sub></>} wert={<strong>{fmtS(r.SA)}</strong>} quelle="743-1 Gl. (28)" />
            </tbody>
          </table>
        </>
      )}

      <p className={!r.ok ? 'r-fazit fail' : r.nichtAbgedeckt.length ? 'r-fazit na' : 'r-fazit ok'}>
        {!r.ok ? 'Nachweis nicht erfüllt' : r.nichtAbgedeckt.length ? 'Rechnerisch erfüllt, aber von DIN 743 nicht abgedeckt (nur Anhalt, genauer z. B. mit FEM)' : 'Nachweis erfüllt'}: <SymErm teil4={!!r.teil4} /> = {fmtS(ermuedung(r).S)}, S<sub>F</sub> = {fmtS(r.SF)}
        {r.SA !== undefined && <>, S<sub>A</sub> = {fmtS(r.SA)}</>} bei S<sub>min</sub> = {fmtS(r.Smin)}.
      </p>
      {r.notes.length > 0 && (
        <ul className="r-notes">
          {r.notes.map((x, i) => (
            <li key={i}>{x.text}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Report({ projekt: p, onChange }: { projekt: Welle; onChange: (p: Welle) => void }) {
  const w = werkstoff(p);
  const stellen = pruefstellen(p);
  const gesamt = zusammenfassung(stellen);
  const datum = new Date().toLocaleDateString('de-DE');
  const aus = new Set(p.berichtAus ?? []);
  const mit = (k: string) => !aus.has(k);
  const umschalten = (k: string) => onChange({ ...p, berichtAus: aus.has(k) ? [...aus].filter((x) => x !== k) : [...aus, k] });
  const b4 = betriebTeil4(p);
  // Reihenfolge wie in der App: Grunddaten, Gesamtübersicht, dann die Module
  const teile: { k: string; label: string; da: boolean }[] = [
    { k: 'uebersicht', label: 'Gesamtübersicht', da: true },
    { k: 'entwurf', label: 'Entwurf', da: !!p.entwurf },
    { k: 'lagerung', label: 'Lagerung', da: !!p.lagerung },
    { k: 'verbindungen', label: 'Welle-Nabe-Verbindungen', da: !!p.verbindungen?.length },
    { k: 'gestaltung', label: 'Gestaltung', da: !!p.gestaltung },
    { k: 'verformung', label: 'Verformung', da: !!p.verformung },
    { k: 'betrieb', label: 'Ermüdung (Teil 4)', da: !!b4 },
  ];

  return (
    <div className="report-wrap">
      <div className="report-tools no-print">
        <div className="field">
          <label htmlFor="bearb">Bearbeiter/in</label>
          <input id="bearb" value={p.bearbeiter ?? ''} onChange={(e) => onChange({ ...p, bearbeiter: e.target.value })} placeholder="Name, Matrikelnummer" />
        </div>
        <div className="field">
          <label htmlFor="bem">Bemerkung</label>
          <input id="bem" value={p.bemerkung ?? ''} onChange={(e) => onChange({ ...p, bemerkung: e.target.value })} placeholder="z. B. Konstruktionsübung, Zwischenwelle" />
        </div>
        <button className="primary" onClick={() => window.print()}>
          <Icon name="print" /> Drucken / als PDF speichern
        </button>
        <fieldset className="bericht-umfang">
          <legend>Umfang</legend>
          <div className="bericht-umfang-gruppe">
            {teile
              .filter((t) => t.da)
              .map((t) => (
                <Checkbox key={t.k} label={t.label} checked={mit(t.k)} onChange={() => umschalten(t.k)} />
              ))}
          </div>
          {p.querschnitte.length > 0 && (
            <div className="bericht-umfang-gruppe">
              <span className="r-muted">Querschnitte:</span>
              {querschnittListe(p).map(({ q, kennung }) => (
                <Checkbox key={q.id} label={`${kennung} ${q.name}`} checked={mit(`q:${q.id}`)} onChange={() => umschalten(`q:${q.id}`)} />
              ))}
            </div>
          )}
        </fieldset>
      </div>

      <article className="report">
        <header className="r-header">
          <div>
            <div className="r-muted">ShaftCheck · Berechnungsbericht</div>
            <h1 className="r-h1">{p.name}</h1>
            {p.bemerkung && <div>{p.bemerkung}</div>}
          </div>
          <div className="r-meta">
            {p.bearbeiter && <div>{p.bearbeiter}</div>}
            <div>{datum}</div>
          </div>
        </header>

        <h2 className="r-h2">Grunddaten</h2>
        <table className="r-kv">
          <tbody>
            <tr><td>Bauteil</td><td>{p.art === 'welle' ? 'Welle' : 'Achse'}{!p.gestaltung && p.di > 0 ? `, Hohlwelle d_i = ${n(p.di)} mm` : ''}</td></tr>
            <tr><td>Werkstoff</td><td>{w.name} ({MATERIAL_GROUP_LABELS[w.group]}), σ<sub>B</sub>(d<sub>B</sub>) = {n(w.sigmaB)} N/mm², σ<sub>S</sub>(d<sub>B</sub>) = {n(w.sigmaS)} N/mm²</td></tr>
            <tr><td>Wärmebehandlungsdurchmesser</td><td>d<sub>eff</sub> = {n(deffWirksam(p))} mm{p.gestaltung && p.deffQuelle === 'gestaltung' ? ' (größter Durchmesser der Gestaltung)' : ''}</td></tr>
            <tr><td>Oberflächenverfestigung</td><td>K<sub>V</sub> = {n(p.KV)}{p.hardLayer ? `, harte Randschicht${p.sigmaBRand ? `, σB,Rand = ${n(p.sigmaBRand)} N/mm²` : ''}` : ''}</td></tr>
            <tr><td>Betrieb</td><td>{p.drehzahl ? `n = ${n(p.drehzahl)} 1/min, ` : ''}geforderte Lebensdauer L<sub>h</sub> = {n(p.Lh, 0)} h{p.lastkollektiv ? `, Lastkollektiv mit ${p.lastkollektiv.length} Stufen` : ', gleichbleibende Belastung'}</td></tr>
          </tbody>
        </table>

        {mit('uebersicht') && (
          <>
            <h2 className="r-h2">Gesamtübersicht</h2>
            <table className="r-overview">
              <thead>
                <tr>
                  <th>Modul</th>
                  <th>Kennung</th>
                  <th>Prüfstelle</th>
                  <th>maßgebend</th>
                  <th className="num">Auslastung</th>
                  <th>Ergebnis</th>
                </tr>
              </thead>
              <tbody>
                {stellen.map((x) => (
                  <tr key={`${x.modul}:${x.kennung}`}>
                    <td>{modulTitel(x.modul)}</td>
                    <td>{x.kennung}</td>
                    <td>{x.name}</td>
                    <td>{x.kriterium ? mitIndizes(x.kriterium) : (x.fehler ?? '–')}</td>
                    <td className="num">{x.auslastung !== undefined && Number.isFinite(x.auslastung) ? `${fmt(100 * x.auslastung, 0)} %` : '–'}</td>
                    <td>{STATUS_TEXT[x.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={gesamt.status === 'erfuellt' || gesamt.status === 'unbelastet' || gesamt.status === 'standard' ? 'r-fazit ok' : 'r-fazit fail'}>
              {!gesamt.n
                ? 'Es sind noch keine Prüfstellen angelegt.'
                : gesamt.status === 'erfuellt' || gesamt.status === 'unbelastet'
                  ? `Alle ${gesamt.n} Prüfstellen erfüllen ihre Nachweise; höchste Auslastung ${fmt(100 * (gesamt.auslastung ?? 0), 0)} %.`
                  : gesamt.status === 'standard'
                    ? `Alle ${gesamt.n} Prüfstellen erfüllen ihre Nachweise (höchste Auslastung ${fmt(100 * (gesamt.auslastung ?? 0), 0)} %); ${gesamt.anzahl} davon mit noch ungeprüften Standardwerten.`
                    : gesamt.status === 'nicht'
                      ? `${gesamt.anzahl} von ${gesamt.n} Prüfstellen erfüllen ihren Nachweis nicht.`
                      : `${gesamt.anzahl} von ${gesamt.n} Prüfstellen sind unvollständig.`}
            </p>
          </>
        )}

        {p.entwurf && mit('entwurf') && <EntwurfBericht p={p} />}
        {p.lagerung && mit('lagerung') && <LagerBericht p={p} />}
        {p.verbindungen && mit('verbindungen') && <VerbindungenBericht p={p} />}
        {p.gestaltung && mit('gestaltung') && <GestaltungBericht p={p} />}
        {p.verformung && mit('verformung') && <VerformungBericht p={p} />}

        <h2 className="r-h2">Nachweis nach DIN 743</h2>
        <table className="r-kv">
          <tbody>
            <tr><td>Mindestsicherheit</td><td>S<sub>min</sub> = {fmtS(p.nachweis.Smin)}</td></tr>
            <tr><td>Ermüdung</td><td>{NACHWEISART[b4?.art ?? 'dauer']}</td></tr>
          </tbody>
        </table>
        {b4 && mit('betrieb') && <BetriebBericht b={b4} />}
        {querschnittListe(p)
          .filter(({ q }) => mit(`q:${q.id}`))
          .map(({ q, kennung }) => (
            <Querschnittsbericht key={q.id} p={p} q={q} nr={kennung} />
          ))}

        <h2 className="r-h2">Normen und Grundlagen</h2>
        <ul className="r-normen">
          {normenListe(p).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>

        <footer className="r-footer">
          Erstellt mit ShaftCheck. Die Berechnung ersetzt keine fachkundige Prüfung.
        </footer>
      </article>
    </div>
  );
}

function GestaltungBericht({ p }: { p: Welle }) {
  const g = p.gestaltung!;
  const dStrich = dStrichFunktion(p);
  const ak = aussenkanten(g.abschnitte);
  const stellen = kerbTagStatus(p);
  return (
    <section className="r-section">
      <h2 className="r-h2">Gestaltung: Wellenabschnitte und Kerbstellen</h2>
      <WellenSkizze p={p} g={g} duenn={zuDuenn(g, dStrich)} dStrich={dStrich} diMax={diMaxFunktion(p)} />
      <table className="r-overview">
        <thead>
          <tr><th>Abschnitt</th><th>Art</th><th className="num">x in mm</th><th className="num">d in mm</th><th>Übergang nach rechts</th><th>Kanten</th></tr>
        </thead>
        <tbody>
          {kontur(g.abschnitte).map(({ abschnitt: a, x0, x1, dl, dr }, i) => (
            <tr key={a.id}>
              <td>{a.name}</td>
              <td>{ART_LABEL[a.art]}</td>
              <td className="num">{n(x0)} … {n(x1)}</td>
              <td className="num">{a.art === 'kegel' ? `${n(dl)} → ${n(dr)}` : n(a.d)}</td>
              <td>{i === g.abschnitte.length - 1 || a.art === 'kegel' ? '–' : a.uebergang.kind === 'freistich' ? `Freistich r = ${n(a.uebergang.r)}, t = ${n(a.uebergang.t)}` : `Radius r = ${n(a.uebergang.r)}`}</td>
              <td>{[ak.get(a.id)?.links && a.kanten?.links && `links ${kanteText(a.kanten.links)}`, ak.get(a.id)?.rechts && a.kanten?.rechts && `rechts ${kanteText(a.kanten.rechts)}`].filter(Boolean).join(', ') || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(['links', 'rechts'] as const).map((seite) => {
        const b = g.bohrungen?.[seite];
        if (!b?.stufen.length) return null;
        return (
          <p key={seite} className="r-muted">
            Bohrung vom {seite === 'links' ? 'linken' : 'rechten'} Wellenende: {b.stufen.map((st) => `d_i = ${n(st.di)} mm auf ${n(st.tiefe)} mm`).join(', dann ')}; Grund {bohrerwinkel(b) ? `Bohrerspitze ${bohrerwinkel(b)}°` : 'eben'}.
          </p>
        );
      })}
      {stellen.length > 0 && (
        <table className="r-overview" style={{ marginTop: '1rem' }}>
          <thead>
            <tr><th>Nr.</th><th>Stelle</th><th>Kerbform</th><th className="num">x in mm</th><th className="num">d in mm</th><th className="num">d<sub>i</sub> in mm</th>{p.entwurf && <><th className="num">S<sub>D</sub> vorab</th><th className="num">S<sub>F</sub> vorab</th></>}</tr>
          </thead>
          <tbody>
            {stellen.map((st) => (
              <tr key={st.k.id}>
                <td>{st.kennung}</td>
                <td>{st.k.name}{st.nichtAbgedeckt.length > 0 && <> (nicht von DIN 743 abgedeckt)</>}</td>
                <td>{st.k.art === 'glatt' ? 'ohne Kerbe' : st.k.art === 'bohrung' ? 'innere Kerbe' : kerbLabel(st.k.notch.kind)}</td>
                <td className="num">{n(st.k.x)}</td>
                <td className="num">{n(st.k.d)}</td>
                <td className="num">{st.k.di > 0 ? n(st.k.di) : '–'}</td>
                {p.entwurf && <><td className="num">{st.SD !== undefined ? fmtS(st.SD) : '–'}</td><td className="num">{st.SF !== undefined ? fmtS(st.SF) : '–'}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {gestaltungHinweisTexte(p).length > 0 && (
        <>
          <h3 className="r-h3">Hinweise zur Gestaltung</h3>
          <ul className="r-liste">
            {gestaltungHinweisTexte(p).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </>
      )}
      {p.entwurf && stellen.length > 0 && <p className="r-muted">Vorab: vorläufige Sicherheiten mit Entwurfslasten und Standardwerten; verbindlich ist der Nachweis. G = glatte Stelle oder innere Kerbe, nur aufgeführt, wenn knapp.</p>}
      {g.abschnitte.filter((a) => a.art === 'dichtung').map((a) => (
        <RwdrBericht key={a.id} a={a} n={p.drehzahl ?? 0} />
      ))}
    </section>
  );
}

/** Radial-Wellendichtring an einer Dichtungslauffläche (DIN 3760) */
function RwdrBericht({ a, n: drehzahl }: { a: Abschnitt; n: number }) {
  const r = a.rwdr ?? neueRwdrEingabe(a.d);
  const titel = <h3 className="r-h3">{a.name}: Radial-Wellendichtring nach DIN 3760</h3>;
  if (!rwdrGroessen(a.d).length)
    return (
      <>
        {titel}
        <p className="r-fazit fail">Für Ø{n(a.d)} mm gibt es keinen RWDR nach DIN 3760.</p>
      </>
    );
  const e = pruefeRwdr(r, a.d, drehzahl, a.l);
  const w = e.welle;
  const ok = e.pruefungen.every((x) => x.ok);
  return (
    <>
      {titel}
      <table className="r-kv">
        <tbody>
          <tr><td>Dichtring</td><td>{rwdrBezeichnung(r.form, { d1: a.d, d2: r.d2, b: r.b }, r.werkstoff)}; drucklos zulässig v<sub>max</sub> ≈ {n(e.vmax, 1)} m/s bzw. n<sub>max</sub> ≈ {n(e.nmax, 0)} 1/min (Bild 3, abgelesen)</td></tr>
          <tr><td>Betrieb</td><td>n = {n(drehzahl, 0)} 1/min, {RWDR_MEDIEN.find((m) => m.key === r.medium)?.name ?? r.medium} bei {n(r.temperatur, 0)} °C, Δp = {n(r.druck, 2)} bar{r.schmutz ? ', mit Schmutz' : ''}</td></tr>
          {e.pruefungen.map((x) => (
            <tr key={x.name}><td>{x.name}</td><td>{x.text} {x.ok ? (x.vorbehalt ? '(prüfen)' : '✓') : '✗'}</td></tr>
          ))}
          <tr>
            <td>Welle an der Lauffläche</td>
            <td>
              Ø{n(a.d)} {w.toleranz}; {w.rauheit}; ≥ {w.haerte} HRC, Einhärtetiefe ≥ 0,3 mm
              {w.lauf ? <>; Laufflächenbereich ≥ {n(w.lauf.eMin)} mm</> : null}; Einführschräge d<sub>1</sub> − d<sub>3</sub> ≥ {n(w.fase)} mm unter 15° … 30°; Rundlauf ≤ {n(w.rundlauf, 2)} mm; Gehäusebohrung H8
            </td>
          </tr>
        </tbody>
      </table>
      <p className={ok ? 'r-fazit ok' : 'r-fazit fail'}>
        {drehzahl > 0 ? `Dichtring ${ok ? 'innerhalb' : 'außerhalb'} der Einsatzgrenzen.` : 'Dichtring nicht vollständig geprüft: Drehzahl fehlt.'}
      </p>
    </>
  );
}

function EntwurfBericht({ p }: { p: Welle }) {
  const e = p.entwurf!;
  const { ergebnis, fehler } = loeseEntwurf(e);
  return (
    <section className="r-section">
      <h2 className="r-h2">Entwurf: Lager, Lasten und Schnittgrößen</h2>
      {!ergebnis ? (
        <p className="r-muted">Nicht berechnet: {fehler}</p>
      ) : (
        <>
          <table className="r-kv">
            <tbody>
              <tr><td>Lagerung</td><td>A bei x = {n(e.xA)} mm, B bei x = {n(e.xB)} mm, Festlager {e.festlager}</td></tr>
              {e.lasten.map((l) => (
                <tr key={l.id}>
                  <td>{l.name}</td>
                  <td>
                    x = {n(l.x)} mm, {ZEIT_LABEL[l.zeit ?? 'statisch']};{' '}
                    {l.art === 'zahnrad' ? (() => {
                      const z = zahnkraefte(l);
                      return <>Zahnrad d = {n(l.d)} mm, β = {n(l.beta)}°, α<sub>n</sub> = {n(l.alphaN)}°, {l.flanke === 'rechts' ? 'rechtssteigend' : 'linkssteigend'}, Eingriff bei φ = {n(l.phi)}°, T = {n(l.T)} Nm: F<sub>t</sub> = {n(z.Ft, 0)} N, F<sub>r</sub> = {n(z.Fr, 0)} N, F<sub>a</sub> = {n(z.Fa, 0)} N</>;
                    })() : l.art === 'kraft' ? (
                      <>F<sub>y</sub> = {n(l.Fy)} N, F<sub>z</sub> = {n(l.Fz)} N, F<sub>a</sub> = {n(l.Fa)} N{l.r > 0 && <> (Hebel {n(l.r)} mm bei φ = {n(l.phi)}°)</>}</>
                    ) : (
                      <>Drehmoment T = {n(l.T)} Nm</>
                    )}
                  </td>
                </tr>
              ))}
              <tr><td>Faktoren</td><td>K<sub>A</sub> = {n(e.KA)}, Maximalbelastung {n(e.stossfaktor)}, {e.umlaufend ? 'Welle dreht sich (Umlaufbiegung)' : 'stillstehend'}</td></tr>
              {(['A', 'B'] as const).map((k) => {
                const L = lagerMax(ergebnis, k);
                return <tr key={k}><td>Lagerkraft {k} (Höchstwert ohne K<sub>A</sub>{istDynamisch(e) ? `, ${LAGE_TEXT[L.lage]}` : ''})</td><td>F<sub>y</sub> = {n(L.y, 0)} N, F<sub>z</sub> = {n(L.z, 0)} N, radial {n(L.radial, 0)} N, axial {n(L.axial, 0)} N</td></tr>;
              })}
            </tbody>
          </table>
          {ergebnis.hinweise.map((h) => <p key={h} className="r-muted">{h}</p>)}
          <Verlaeufe p={p} e={e} l={ergebnis} />
          <table className="r-kv">
            <tbody>
              {entwurfItems(p, e, ergebnis, entwurfKennwerte(p, e, ergebnis)).map((i) => (
                <tr key={i.key}>
                  <td>{i.sym}</td>
                  <td>
                    {i.formel && <>{i.formel} = </>}
                    {typeof i.wert === 'number' ? n(i.wert, i.digits) : i.wert} {i.einheit}
                    {i.info && <span className="r-muted"> ({i.info})</span>}
                    {i.quelle && <span className="r-muted">, {i.quelle}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function BetriebBericht({ b }: { b: Betrieb }) {
  const w = b.parameter;
  const a = b.art === 'kollektiv' ? werteKollektivAus(b.stufen, w.ND) : undefined;
  return (
    <>
      <h3 className="r-h3">Betrieb nach DIN 743-4</h3>
      <table className="r-kv">
        <tbody>
          <tr><td>Lastspielzahl</td><td>N<sub>L</sub> = {fmtN(b.NL)}</td></tr>
          <tr>
            <td>Wöhlerlinie</td>
            <td>
              q<sub>σ</sub> = {n(w.qSigma)}, q<sub>τ</sub> = {n(w.qTau)}, N<sub>D</sub> = {fmtN(w.ND)}, N<sub>S</sub> = {fmtN(w.NS)}
              {b.art === 'kollektiv' && <>, D<sub>M</sub> = {n(w.DM)}</>}
              {(Object.keys(WOEHLER_STANDARD) as (keyof Woehlerparameter)[]).some((k) => (b.art === 'kollektiv' || k !== 'DM') && w[k] !== WOEHLER_STANDARD[k]) && ' (abweichend von den Normwerten gewählt)'}
            </td>
          </tr>
          {a && (
            <tr>
              <td>Kollektiv</td>
              <td>Σn<sub>i</sub> = {fmtN(a.summeN)}, N* = {fmtN(a.Nstern)}, {a.dauerbereich ? `Dauerfestigkeitsbereich, k = ${a.k}, ne = ${fmtN(a.ne)}` : 'Zeitfestigkeitsbereich, k = j'}</td>
            </tr>
          )}
        </tbody>
      </table>
      {a && (
        <table className="r-overview">
          <thead>
            <tr><th>Stufe</th><th className="num">Lastfaktor</th><th className="num">n<sub>i</sub></th><th className="num">berücksichtigt</th></tr>
          </thead>
          <tbody>
            {[...b.stufen].filter((s) => s.faktor > 0 && s.n > 0).sort((x, y) => y.faktor - x.faktor).map((s, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td className="num">{n(s.faktor)}</td>
                <td className="num">{fmtN(s.n)}</td>
                <td className="num">{fmtN(a.stufen[i]?.n ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Teil4Bericht({ r, lasten }: { r: CrossSectionResult; lasten: LoadType[] }) {
  const t = r.teil4!;
  const ls = lasten.filter((l) => t.komponenten[l]);
  const zeit = ls.some((l) => t.komponenten[l]!.zeit);
  const F = (l: LoadType) => (zeit ? <>{l === 't' ? 'τ' : 'σ'}<sub>{l}ANK</sub></> : <>{l === 't' ? 'τ' : 'σ'}<sub>{l}ADK</sub></>);
  return (
    <>
      <h3 className="r-h3">Nachweis gegen Ermüdungsbruch nach DIN 743-4</h3>
      <table className="r-steps">
        <tbody>
          {ls.map((l) => {
            const c = t.komponenten[l]!;
            return (
              <Fragment key={l}>
                {c.KK !== undefined && (
                  <>
                    <Step sym={<>ν ({BEANSPRUCHUNG[l]})</>} wert={n(c.nu)} quelle={`743-4 Gl. (${l === 't' ? 10 : 9})`} />
                    <Step sym={<>K<sub>K</sub></>} formel={<>((1/{n(c.nu)}<sup>{n(c.q)}</sup> − 1) · {n(t.parameter.DM)} + 1)<sup>1/{n(c.q)}</sup></>} wert={n(c.KK)} quelle="743-4 Gl. (7)" />
                  </>
                )}
                <Step
                  sym={<>{SYM[l].s}<sub>a</sub></>}
                  formel={c.KK !== undefined ? <>{n(c.a1, 1)} / {n(c.KK)}</> : undefined}
                  wert={n(c.aEq, 1)}
                  einheit="N/mm²"
                  quelle={c.KK !== undefined ? '743-4 Gl. (6)' : '743-1'}
                />
                {c.zeit && (
                  <Step sym={F(l)} formel={<>({fmtN(t.parameter.ND)} / {fmtN(t.NL)})<sup>1/{n(c.q)}</sup> · {n(r.components[l].adk!.ADK, 1)}</>} wert={n(c.festigkeit, 1)} einheit="N/mm²" quelle={`743-4 Gl. (${l === 't' ? 3 : 2})`} />
                )}
              </Fragment>
            );
          })}
          <Step
            sym={<>S</>}
            formel={
              <>
                1 / √(
                {(() => {
                  const q = (l: LoadType) => `${n(t.komponenten[l]!.aEq, 1)} / ${n(t.komponenten[l]!.festigkeit, 1)}`;
                  const normal = (['zd', 'b'] as LoadType[]).filter((l) => ls.includes(l));
                  const teile: string[] = [];
                  if (normal.length) teile.push(`(${normal.map(q).join(' + ')})²`);
                  if (ls.includes('t')) teile.push(`(${q('t')})²`);
                  return teile.join(' + ');
                })()}
                )
              </>
            }
            wert={<strong>{fmtS(t.S)}</strong>}
            quelle={`743-4 Gl. (${zeit ? 15 : 16})`}
          />
        </tbody>
      </table>
    </>
  );
}

function LagerBericht({ p }: { p: Welle }) {
  const l = p.lagerung!;
  const r = lagerErgebnis(p)!;
  const ausEntwurf = l.lastQuelle === 'entwurf' && !!p.entwurf;
  const sm = l.schmierung;
  const kat = (k: 'A' | 'B') => {
    const x = l[k];
    const werte = KATALOGWERTE[x.bauart].map((w) => `${w === 'alpha' ? 'α' : w} = ${n(x[w])}${w === 'alpha' ? '°' : ''}`);
    return (
      <>
        {BAUART_NAME[x.bauart]}
        {x.bezeichnung && ` ${x.bezeichnung}`}: d = {n(x.d)} mm, D = {n(x.D)} mm, B = {n(x.B)} mm, C = {n(x.C / 1000)} kN, C<sub>0</sub> = {n(x.C0 / 1000)} kN
        {x.Cu > 0 && <>, C<sub>u</sub> = {n(x.Cu / 1000)} kN</>}
        {werte.length > 0 && `, ${werte.join(', ')}`}
      </>
    );
  };
  return (
    <section className="r-section">
      <h2 className="r-h2">Wälzlager nach DIN ISO 281 und DIN ISO 76</h2>
      <table className="r-kv">
        <tbody>
          <tr><td>Anordnung</td><td>{ANORDNUNG_NAME[l.anordnung]}{l.anordnung === 'festlos' && `, Festlager ${ausEntwurf ? p.entwurf!.festlager : l.festlager}`}</td></tr>
          <tr><td>Lager A</td><td>{kat('A')}</td></tr>
          <tr><td>Lager B</td><td>{kat('B')}</td></tr>
          <tr>
            <td>Lasten</td>
            <td>
              {ausEntwurf
                ? <>Lagerkräfte aus dem Entwurf{r.zustaende > 1 ? `, veränderlich, über eine Periode mit ${r.zustaende} Stützstellen gemittelt` : ''}</>
                : <>F<sub>rA</sub> = {n(l.eigen.FrA, 0)} N, F<sub>rB</sub> = {n(l.eigen.FrB, 0)} N, K<sub>a</sub> = {n(l.eigen.Ka, 0)} N</>}
              ; K<sub>A</sub> = {n(r.KA)}, Faktor Maximalbelastung {n(r.stossfaktor)}
              {r.kollektivStufen > 0 && `; Lastkollektiv mit ${r.kollektivStufen} Stufen`}
            </td>
          </tr>
          <tr><td>Betrieb</td><td>n = {n(r.n)} 1/min, geforderte Lebensdauer {n(p.Lh, 0)} h, Zuverlässigkeit {n(l.zuverlaessigkeit)} %, {S0_BETRIEB_NAME[l.s0Betrieb]}</td></tr>
          <tr>
            <td>Schmierung</td>
            <td>
              ν = {n(betriebsviskositaet(sm), 3)} mm²/s{sm.eingabe === 'vg' && ` (ISO VG ${sm.vg} bei ${n(sm.t)} °C)`}, e<sub>C</sub> = {n(sm.eC)}
              {sm.ep && ', EP-Zusätze'}
            </td>
          </tr>
        </tbody>
      </table>
      {r.fehler ? (
        <p className="r-muted">Nicht berechnet: {r.fehler}</p>
      ) : (
        (['A', 'B'] as const).map((k) => (
          <Fragment key={k}>
            <h3 className="r-h3">Lager {k}</h3>
            <table className="r-kv">
              <tbody>
                {lagerItems(r[k], r.n).map((i) => (
                  <tr key={i.key}>
                    <td>{i.sym}</td>
                    <td>
                      {i.formel && <>{i.formel} = </>}
                      {typeof i.wert === 'number' ? n(i.wert, i.digits) : i.wert} {i.einheit}
                      {i.info && <span className="r-muted"> ({i.info})</span>}
                      {i.quelle && <span className="r-muted">, {i.quelle}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={r[k].okLeben && r[k].okStatisch ? 'r-fazit ok' : 'r-fazit fail'}>
              {r[k].leben?.Lnmh !== undefined ? 'Erweiterte' : 'Nominelle'} Lebensdauer {n(r[k].Lh, 0)} h {r[k].okLeben ? '≥' : '<'} {n(p.Lh, 0)} h;
              statische Tragsicherheit S<sub>0</sub> = {fmtS(r[k].statisch.S0)} {r[k].okStatisch ? '≥' : '<'} {fmtS(r[k].statisch.S0min)}.
            </p>
            {r[k].hinweise.map((h) => <p key={h} className="r-muted">{h}</p>)}
          </Fragment>
        ))
      )}
    </section>
  );
}

function VerbindungenBericht({ p }: { p: Welle }) {
  const liste = verbindungen(p);
  return (
    <section className="r-section">
      <h2 className="r-h2">Welle-Nabe-Verbindungen</h2>
      {!liste.length && <p className="r-muted">Keine Verbindung angelegt.</p>}
      {liste.map(({ v, el }) => {
        const e = rechneVerbindung(p, v, el);
        if (v.art !== 'passfeder') return <AndereVerbindung key={v.id} v={v} e={e} />;
        const x = e.eingabe;
        const r = e.r;
        return (
          <Fragment key={v.id}>
            <h3 className="r-h3">{v.name}: Passfeder nach DIN 6892, Methode B</h3>
            {x && (
              <table className="r-kv">
                <tbody>
                  <tr><td>Passfeder</td><td>DIN 6885-1 Form {v.form}, {n(x.b)} × {n(x.h)} × {n(x.l)}{x.anzahl === 2 ? ', zwei Stück' : ''}; d = {n(x.d)} mm, t<sub>1</sub> = {n(x.t1)} mm</td></tr>
                  <tr><td>Nabe</td><td>D = {n(x.D)} mm{x.nabenlaenge > 0 && <>, Länge {n(x.nabenlaenge)} mm</>}, a<sub>0</sub>/l<sub>tr</sub> = {n(x.a0Rel)}</td></tr>
                  <tr>
                    <td>Werkstoffe</td>
                    <td>
                      Welle {x.welle.name} (R<sub>e</sub> = {n(x.welle.R, 0)} N/mm², f<sub>S</sub> = {n(x.welle.fS)}); Nabe {x.nabe.name}, {PF_GRUPPE_NAME[v.nabe.gruppe]} (R<sub>{x.nabe.sproede ? 'm' : 'e'}</sub> = {n(x.nabe.R, 0)} N/mm², f<sub>S</sub> = {n(x.nabe.fS)}); Passfeder {x.feder.name} (R<sub>e</sub> = {n(x.feder.R, 0)} N/mm², f<sub>S</sub> = {n(x.feder.fS)})
                    </td>
                  </tr>
                  <tr><td>Belastung</td><td>M<sub>tnenn</sub> = {n(x.Mtnenn, 1)} Nm, K<sub>A</sub> = {n(x.KA)}, M<sub>tmax</sub> = {n(x.Mtmax, 1)} Nm{x.MtmaxRueck > 0 ? <>, wechselnd, N<sub>W</sub> = {fmtN(x.NW)}</> : ''}, N<sub>L</sub> = {fmtN(x.NL)}{x.MtRmin > 0 && <>, M<sub>tR,min</sub> = {n(x.MtRmin, 1)} Nm</>}</td></tr>
                </tbody>
              </table>
            )}
            {!r ? (
              <p className="r-muted">Nicht berechnet: {e.fehler}</p>
            ) : (
              <>
                <table className="r-kv">
                  <tbody>
                    {passfederItems(e).map((i) => (
                      <tr key={i.key}>
                        <td>{i.sym}</td>
                        <td>
                          {i.formel && <>{i.formel} = </>}
                          {typeof i.wert === 'number' ? n(i.wert, i.digits) : i.wert} {i.einheit}
                          {i.info && <span className="r-muted"> ({i.info})</span>}
                          {i.quelle && <span className="r-muted">, {i.quelle}</span>}
                        </td>
                      </tr>
                    ))}
                    {([['Welle', r.welle], ['Nabe', r.nabe], ['Passfeder', r.feder]] as const).map(([name, t]) => (
                      <tr key={name}>
                        <td>{name}</td>
                        <td>
                          p<sub>eq</sub> = {r.ohneEq ? '–' : n(t.p_eq, 0)} ≤ f<sub>W</sub>·p<sub>zul</sub> = {n(t.fW * t.pzul, 0)} N/mm² (S = {fmtS(t.SFeq)}); p<sub>max</sub> = {r.ohneMax ? '–' : n(t.p_max, 0)} ≤ f<sub>L</sub>·p<sub>zul</sub> = {n(t.fL * t.pzul, 0)} N/mm² (S = {fmtS(t.SFmax)})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className={r.ok ? 'r-fazit ok' : 'r-fazit fail'}>Passfederverbindung {r.ok ? 'tragfähig' : 'nicht tragfähig'}.</p>
                {r.hinweise.map((h) => <p key={h} className="r-muted">{h}</p>)}
              </>
            )}
          </Fragment>
        );
      })}
    </section>
  );
}

function VerformungBericht({ p }: { p: Welle }) {
  const v = p.verformung!;
  const d = verformungsDaten(p);
  const k = [...verformungKriterien(p, d), ...drehzahlKriterien(p, d)];
  return (
    <section className="r-section">
      <h2 className="r-h2">Verformung und biegekritische Drehzahl</h2>
      <table className="r-kv">
        <tbody>
          <tr><td>Grundlagen</td><td>Kontur aus der Gestaltung, {d.lagerQuelle === 'gestaltung' ? 'Lager in der Mitte der Lagersitze' : <>Lager und Lasten (Nennwerte ohne K<sub>A</sub>) aus dem Entwurf</>}; E = {n(v.E, 0)} N/mm², G = {n(v.G, 0)} N/mm², ρ = {n(v.rho)} kg/dm³</td></tr>
          <tr><td>Zusatzmassen</td><td>{v.zusatzmassen.length ? v.zusatzmassen.map((z) => `${z.name} ${n(z.m)} kg bei x = ${n(z.x)} mm`).join('; ') : 'keine'}</td></tr>
          <tr><td>Grenzwerte</td><td>f<sub>zul</sub> = l/{n(v.fZulTeiler, 0)}, β<sub>A,zul</sub> = {n(v.neigungA)}′, β<sub>B,zul</sub> = {n(v.neigungB)}′{v.phiPruefen && <>, φ′<sub>zul</sub> = {n(v.phiZul)} °/m</>}, n ≤ {n(v.nAbstand)}·n<sub>krit</sub> (Richtwerte)</td></tr>
        </tbody>
      </table>
      {d.fehler ? (
        <p className="r-muted">Nicht berechnet: {d.fehler}</p>
      ) : (
        <>
          <ItemTabelle items={verformungItems(p, d)} />
          <BiegelinieSkizze p={p} d={d} />
          {k.map((x) => (
            <p key={x.name} className={x.ok ? 'r-fazit ok' : 'r-fazit fail'}>
              {mitIndizes(x.name)}: {n(x.ist, x.digits)}{x.einheit ? ` ${x.einheit}` : ''} {x.ok ? '≤' : '>'} {n(x.soll, x.digits)}{x.einheit ? ` ${x.einheit}` : ''}
            </p>
          ))}
          {d.hinweise.map((h) => <p key={h} className="r-muted">{h}</p>)}
        </>
      )}
    </section>
  );
}

function ItemTabelle({ items }: { items: Derived[] }) {
  return (
    <table className="r-kv">
      <tbody>
        {items.map((i) => (
          <tr key={i.key}>
            <td>{i.sym}</td>
            <td>
              {i.formel && <>{i.formel} = </>}
              {typeof i.wert === 'number' ? n(i.wert, i.digits) : i.wert} {i.einheit}
              {i.info && <span className="r-muted"> ({i.info})</span>}
              {i.quelle && <span className="r-muted">, {i.quelle}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Pressverband und Profilwelle im Bericht */
function AndereVerbindung({ v, e }: { v: Verbindung; e: VerbindungsErgebnis }) {
  const titel = v.art === 'pressverband' ? 'Pressverband nach DIN 7190-1' : 'Profilwelle (Flankenpressung nach Roloff/Matek)';
  const pv = e.pv;
  const pw = e.pw;
  return (
    <Fragment>
      <h3 className="r-h3">{v.name}: {titel}</h3>
      {pv && (
        <table className="r-kv">
          <tbody>
            <tr><td>Geometrie</td><td>D<sub>F</sub> = {n(pv.eingabe.DF)} mm, l<sub>F</sub> = {n(pv.eingabe.lF)} mm, D<sub>aA</sub> = {n(pv.eingabe.DaA)} mm{pv.eingabe.DiI > 0 && <>, D<sub>iI</sub> = {n(pv.eingabe.DiI)} mm</>}</td></tr>
            <tr><td>Passung</td><td>{pv.passung ?? 'eigene Übermaße'}: U<sub>g</sub> = {n(pv.eingabe.Ug, 1)} µm, U<sub>k</sub> = {n(pv.eingabe.Uk, 1)} µm; R<sub>zA</sub> = {n(pv.eingabe.RzA)} µm, R<sub>zI</sub> = {n(pv.eingabe.RzI)} µm</td></tr>
            <tr><td>Werkstoffe</td><td>Nabe {pv.eingabe.nabe.name} (R<sub>{pv.eingabe.nabe.sproede ? 'm' : 'eL'}</sub> = {n(pv.eingabe.nabe.Re, 0)} N/mm², E = {n(pv.eingabe.nabe.E, 0)} N/mm²); Welle {pv.eingabe.welle.name} (R<sub>eL</sub> = {n(pv.eingabe.welle.Re, 0)} N/mm²); S<sub>PA</sub> = {n(pv.eingabe.SPA)}, S<sub>PI</sub> = {n(pv.eingabe.SPI)}</td></tr>
            <tr><td>Belastung</td><td>K<sub>A</sub>·T = {n(pv.eingabe.Teq, 1)} Nm, T<sub>max</sub> = {n(pv.eingabe.Tmax, 1)} Nm{pv.eingabe.Fax > 0 && <>, F<sub>ax</sub> = {n(pv.eingabe.Fax, 0)} N</>}; ν = {n(pv.eingabe.nu)}, S<sub>r</sub> ≥ {n(pv.eingabe.Sr)}</td></tr>
            <tr><td>Fugendruck</td><td>{n(pv.r.min.p, 1)} bis {n(pv.r.max.p, 1)} N/mm² (U<sub>w</sub> = {n(pv.r.min.Uw, 1)} bis {n(pv.r.max.Uw, 1)} µm), Nabe beim Höchstübermaß {pv.r.max.zustand}</td></tr>
          </tbody>
        </table>
      )}
      {pw && (
        <table className="r-kv">
          <tbody>
            <tr><td>Profil</td><td>{pw.bezeichnung}, tragende Länge {n(pw.eingabe.L)} mm</td></tr>
            <tr><td>Belastung</td><td>K<sub>A</sub>·T = {n(pw.eingabe.Teq, 1)} Nm, T<sub>max</sub> = {n(pw.eingabe.Tmax, 1)} Nm; p<sub>zul</sub> = {n(pw.eingabe.pzul, 1)} N/mm²</td></tr>
          </tbody>
        </table>
      )}
      {e.fehler && <p className="r-muted">Nicht berechnet: {e.fehler}</p>}
      {pv && <ItemTabelle items={pressverbandItems(e)} />}
      {pw && <ItemTabelle items={profilItems(e)} />}
      {e.ok !== undefined && <p className={e.ok ? 'r-fazit ok' : 'r-fazit fail'}>{v.art === 'pressverband' ? 'Pressverband' : 'Profilwellenverbindung'} {e.ok ? 'tragfähig' : 'nicht tragfähig'}.</p>}
      {(pv?.r.hinweise ?? pw?.r.hinweise ?? []).map((h) => <p key={h} className="r-muted">{h}</p>)}
    </Fragment>
  );
}
