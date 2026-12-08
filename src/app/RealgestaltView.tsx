/**
 * Spezifikation: Beispiel einer realen Form. Querschnitt eines Abschnitts, der jede Angabe gerade noch einhält,
 * neben demselben Querschnitt mit bzw. ohne Hüllbedingung (zugeklappt im Form-Schritt).
 */
import { realDurchmesser, realgestalt, type Abschnitt, type Begrenzung, type RealMantel } from '../core';
import { fmt } from './format';
import { mantelAngaben, type MantelAngaben, type SpezifikationsDaten } from './spezifikationModel';

const f3 = (x: number) => fmt(x, 3);

/** Querschnitt in der Mitte des Abschnitts: Grenzen der Maßtoleranz, Hülle und Beispielprofil */
function Querschnitt(props: { titel: string; m: MantelAngaben; r: RealMantel; V: number }) {
  const { m, r, V } = props;
  const G = 230;
  const C = G / 2;
  const R0 = 72;
  const ring = (dmm: number) => R0 + ((dmm - m.spez.d) / 2) * V;
  const xi = 0.5;
  const ex = 0;
  const ey = -(r.e + r.f) * V;
  const D = realDurchmesser(r, xi);
  const pkt: string[] = [];
  for (let j = 0; j <= 180; j++) {
    const phi = (j / 180) * 2 * Math.PI;
    const rad = R0 + ((D - m.spez.d) / 2 + r.a * Math.cos(3 * phi)) * V;
    pkt.push(`${C + ex + rad * Math.sin(phi)},${C + ey - rad * Math.cos(phi)}`);
  }
  const mms = m.spez.d + m.spez.es;
  const lms = m.spez.d + m.spez.ei;
  return (
    <figure className="real-querschnitt">
      <figcaption>{props.titel}</figcaption>
      <svg className="chart" viewBox={`0 0 ${G} ${G}`} role="img" aria-label={props.titel}>
        <circle cx={C} cy={C} r={ring(mms)} fill="none" stroke="var(--muted)" strokeWidth={0.8} />
        <circle cx={C} cy={C} r={ring(lms)} fill="none" stroke="var(--muted)" strokeWidth={0.8} />
        <circle cx={C} cy={C} r={R0} fill="none" stroke="var(--text)" strokeWidth={0.8} strokeDasharray="4 3" />
        {m.spez.huelle && <circle cx={C + ex} cy={C + ey} r={ring(mms)} fill="none" stroke="var(--ok)" strokeWidth={1.2} strokeDasharray="6 3" />}
        <polygon points={pkt.join(' ')} fill="var(--accent-soft)" fillOpacity={0.7} stroke="var(--accent)" strokeWidth={1.4} />
        {/* Zweipunktmaß: eine Messung quer durch das Gleichdick */}
        {[0, 60, 120].map((g) => {
          const phi = (g * Math.PI) / 180;
          const r1 = R0 + ((D - m.spez.d) / 2 + r.a * Math.cos(3 * phi)) * V;
          const r2 = R0 + ((D - m.spez.d) / 2 + r.a * Math.cos(3 * (phi + Math.PI))) * V;
          return (
            <line
              key={g}
              x1={C + ex + r1 * Math.sin(phi)}
              y1={C + ey - r1 * Math.cos(phi)}
              x2={C + ex - r2 * Math.sin(phi)}
              y2={C + ey + r2 * Math.cos(phi)}
              stroke="var(--accent)"
              strokeWidth={0.7}
              strokeDasharray="2 2"
            />
          );
        })}
        <path d={`M${C - 6} ${C} h12 M${C} ${C - 6} v12`} stroke="var(--text)" strokeWidth={0.9} />
        <circle cx={C + ex} cy={C + ey} r={2.2} fill="var(--accent)" />
      </svg>
      <dl className="real-werte">
        <dt>Zweipunktmaß</dt>
        <dd>
          {f3(D)} in jeder Richtung ({f3(lms)} … {f3(mms)} zulässig)
        </dd>
        <dt>Rundheit</dt>
        <dd>
          {f3(r.rundheit)} · {grenzeText(r.grenze.form, m, 'form')}
        </dd>
        <dt>Rundlauf zu A–B</dt>
        <dd>
          {f3(r.rundlauf)} · {grenzeText(r.grenze.lage === 'frei' ? 'frei' : 'spez', m, 'lauf')}
        </dd>
      </dl>
    </figure>
  );
}

function grenzeText(g: Begrenzung, m: MantelAngaben, art: 'form' | 'lauf' | 'achse' | 'groesse'): string {
  if (g === 'frei') return 'nicht begrenzt, Beispielwert';
  if (g === 'huelle') return 'begrenzt durch Ⓔ';
  if (g === 'lauf') return `begrenzt durch ${m.lauf}`;
  if (art === 'form') return `begrenzt durch ${m.form}`;
  if (art === 'lauf') return `begrenzt durch ${m.lauf}`;
  if (art === 'achse') return `begrenzt durch ${m.form}`;
  return `begrenzt durch ${m.groesse}`;
}

/** Tabelle: Eigenschaft, Angabe, Wert im Beispiel, was maßgebend ist */
function RealTabelle({ m, r }: { m: MantelAngaben; r: RealMantel }) {
  const zeilen: [string, string, string, string][] = [
    [
      'Örtliches Zweipunktmaß',
      m.groesse,
      `${f3(r.dLinks)} … ${f3(r.dRechts)}`,
      r.grenze.groesse === 'huelle' ? 'Maßtoleranz; Ⓔ hält Platz für die Form frei' : r.grenze.groesse === 'lauf' ? `Maßtoleranz und ${m.lauf}` : 'Maßtoleranz',
    ],
    ['Rundheit (Gleichdick)', m.form ?? '–', f3(r.rundheit), grenzeText(r.grenze.form, m, 'form')],
    ['Geradheit der Achse', m.form?.startsWith('⌭') ? m.form : '–', f3(r.geradheit), grenzeText(r.grenze.achse, m, 'achse')],
    ['Versatz zur Achse A–B', m.lauf ?? '–', f3(r.e), r.grenze.lage === 'frei' ? 'nicht begrenzt, Beispielwert' : `Rest von ${m.lauf}`],
    ['Rundlauf zu A–B', m.lauf ?? '–', f3(r.rundlauf), r.grenze.lage === 'frei' ? 'nicht begrenzt, Beispielwert' : `begrenzt durch ${m.lauf}`],
  ];
  return (
    <div className="table-wrap">
      <table className="values spez-tabelle">
        <thead>
          <tr>
            <th>Abweichung</th>
            <th>Angabe</th>
            <th className="num">im Beispiel (mm)</th>
            <th>maßgebend</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map(([a, b, c, dd]) => (
            <tr key={a}>
              <td>{a}</td>
              <td className="mono">{b}</td>
              <td className="num">{c}</td>
              <td className={dd.startsWith('nicht begrenzt') ? 'error' : undefined}>{dd}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Beispiel im Form-Schritt: Querschnitt wie spezifiziert neben demselben mit bzw. ohne Hüllbedingung */
export function QuerschnittVergleich({ d, a }: { d: SpezifikationsDaten; a: Abschnitt }) {
  const m = mantelAngaben(d, a);
  const v = mantelAngaben(d, a, !m?.spez.huelle);
  if (!m || !v) return null;
  const r = realgestalt(m.spez);
  const rv = realgestalt(v.spez);
  const V = 26 / Math.max(r.maxAbw, rv.maxAbw, 1e-6);
  return (
    <>
      <p className="hint">
        Blau: eine mögliche reale Form, die alle Angaben gerade einhält. Als Gleichdick ist ihr Zweipunktmaß in jeder Richtung gleich, sie ist trotzdem unrund. Graue Kreise:
        Grenzen der Maßtoleranz, grün gestrichelt: Hülle im Maximum-Material-Maß, Kreuz: Achse A–B.
      </p>
      <div className="real-vergleich">
        <Querschnitt titel={`Wie spezifiziert${m.spez.huelle ? ' (mit Ⓔ)' : ''}`} m={m} r={r} V={V} />
        <Querschnitt titel={v.spez.huelle ? 'Zum Vergleich: mit Ⓔ' : 'Zum Vergleich: ohne Ⓔ'} m={v} r={rv} V={V} />
      </div>
      <RealTabelle m={m} r={r} />
    </>
  );
}
