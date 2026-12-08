/**
 * Spezifikation, Etappe 3: Ideal neben Real. Eine mögliche reale Welle, die jede Angabe gerade noch einhält,
 * im Längsschnitt (überhöht) und im Querschnitt des gewählten Abschnitts, mit Vergleich mit und ohne Hüllbedingung.
 */
import {
  kontur,
  realAchse,
  realDurchmesser,
  realgestalt,
  type Begrenzung,
  type RealMantel,
} from "../core";
import { fmt } from "./format";
import type { Welle } from "./model";
import {
  mantelAngaben,
  type MantelAngaben,
  type SpezifikationsDaten,
} from "./spezifikationModel";
import { Mittellinie } from "./wellenZeichnung";

const VB = 760;
const RAND = 30;
/** größte Abweichung im Längsschnitt in Pixeln */
const UEBERHOEHUNG_PX = 11;

const f3 = (x: number) => fmt(x, 3);

/** Längsschnitt: ideale Kontur gestrichelt, mögliche reale Kontur überhöht */
function Laengsschnitt(props: {
  p: Welle;
  d: SpezifikationsDaten;
  auswahl?: string;
  onWahl: (id?: string) => void;
}) {
  const k = kontur(props.p.gestaltung?.abschnitte ?? []);
  if (!k.length) return null;
  const L = k[k.length - 1].x1;
  const dmax = Math.max(...k.map((s) => Math.max(s.dl, s.dr)));
  const s = Math.min((VB - 2 * RAND) / L, 90 / dmax);
  const x0 = (VB - L * s) / 2;
  const X = (x: number) => x0 + x * s;
  const yM = 10 + 1.6 * UEBERHOEHUNG_PX + (dmax / 2) * s;
  const hoehe = yM + (dmax / 2) * s + 1.6 * UEBERHOEHUNG_PX + 10;
  const real = k.map((st) => {
    const m = mantelAngaben(props.d, st.abschnitt);
    return m ? realgestalt(m.spez) : undefined;
  });
  // Maßstab aus den Abschnitten mit Einzelangabe; nicht begrenzte Abweichungen werden am Rand abgeschnitten
  const angegeben = k.map((st, i) => {
    const m = real[i] && mantelAngaben(props.d, st.abschnitt);
    return !!m && (m.spez.huelle || !!m.spez.form || !!m.spez.lauf);
  });
  const maxAbw = Math.max(
    1e-6,
    ...real.map((r, i) =>
      angegeben[i] || !angegeben.some(Boolean) ? (r?.maxAbw ?? 0) : 0,
    ),
  );
  const V = UEBERHOEHUNG_PX / maxAbw;
  const kappe = (px: number) =>
    Math.max(-1.6 * UEBERHOEHUNG_PX, Math.min(1.6 * UEBERHOEHUNG_PX, px));
  let gekappt = false;
  const N = 24;
  const oben: string[] = [];
  const unten: string[] = [];
  const idealO: string[] = [];
  const idealU: string[] = [];
  k.forEach((st, i) => {
    const r = real[i];
    idealO.push(
      `${X(st.x0)},${yM - (st.dl / 2) * s}`,
      `${X(st.x1)},${yM - (st.dr / 2) * s}`,
    );
    idealU.push(
      `${X(st.x0)},${yM + (st.dl / 2) * s}`,
      `${X(st.x1)},${yM + (st.dr / 2) * s}`,
    );
    if (!r) {
      oben.push(
        `${X(st.x0)},${yM - (st.dl / 2) * s}`,
        `${X(st.x1)},${yM - (st.dr / 2) * s}`,
      );
      unten.push(
        `${X(st.x0)},${yM + (st.dl / 2) * s}`,
        `${X(st.x1)},${yM + (st.dr / 2) * s}`,
      );
      return;
    }
    const dn = st.abschnitt.d;
    for (let j = 0; j <= N; j++) {
      const xi = j / N;
      const x = X(st.x0 + (st.x1 - st.x0) * xi);
      const c = realAchse(r, xi);
      const R = realDurchmesser(r, xi) / 2;
      // Schnittebene φ = 0 (oben) und φ = π (unten): r(0) = R + a, r(π) = R − a
      const devO = c + R + r.a - dn / 2;
      const devU = c - (R - r.a) + dn / 2;
      const pO = kappe(devO * V);
      const pU = kappe(devU * V);
      if (pO !== devO * V || pU !== devU * V) gekappt = true;
      oben.push(`${x},${yM - (dn / 2) * s - pO}`);
      unten.push(`${x},${yM + (dn / 2) * s - pU}`);
    }
  });
  const flaeche = `M${oben.join(" L")} L${[...unten].reverse().join(" L")} Z`;
  return (
    <figure className="verlaeufe">
      <svg
        className="chart"
        viewBox={`0 0 ${VB} ${hoehe}`}
        role="img"
        aria-label="Längsschnitt ideal und real"
      >
        <path
          d={flaeche}
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth={1.3}
          strokeLinejoin="round"
        />
        <polyline
          points={idealO.join(" ")}
          fill="none"
          stroke="var(--text)"
          strokeWidth={0.9}
          strokeDasharray="4 3"
        />
        <polyline
          points={idealU.join(" ")}
          fill="none"
          stroke="var(--text)"
          strokeWidth={0.9}
          strokeDasharray="4 3"
        />
        <Mittellinie x1={X(0) - 8} x2={X(L) + 8} y={yM} />
        {k.map((st, i) => {
          const aktiv = props.auswahl === st.abschnitt.id;
          const r = (Math.max(st.dl, st.dr) / 2) * s + UEBERHOEHUNG_PX;
          return (
            <rect
              key={st.abschnitt.id}
              x={X(st.x0)}
              y={yM - r}
              width={(st.x1 - st.x0) * s}
              height={2 * r}
              fill={aktiv ? "var(--accent)" : "transparent"}
              fillOpacity={aktiv ? 0.1 : 0}
              stroke={aktiv ? "var(--accent)" : "none"}
              strokeDasharray="3 2"
              style={{ cursor: real[i] ? "pointer" : "default" }}
              onClick={() =>
                real[i] && props.onWahl(aktiv ? undefined : st.abschnitt.id)
              }
            >
              <title>{st.abschnitt.name}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="hint">
        Abweichungen {fmt(V / s, 0)}-fach überhöht, gestrichelt die
        Nenngeometrie. Klick auf einen Abschnitt zeigt seinen Querschnitt.
        {gekappt
          ? " Wo die Kontur am Rand anstößt, ist die Abweichung nicht begrenzt und viel größer als gezeichnet."
          : ""}
      </figcaption>
    </figure>
  );
}

/** Querschnitt in der Mitte des Abschnitts: Grenzen der Maßtoleranz, Hülle und Beispielprofil */
function Querschnitt(props: {
  titel: string;
  m: MantelAngaben;
  r: RealMantel;
  V: number;
}) {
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
      <svg
        className="chart"
        viewBox={`0 0 ${G} ${G}`}
        role="img"
        aria-label={props.titel}
      >
        <circle
          cx={C}
          cy={C}
          r={ring(mms)}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={0.8}
        />
        <circle
          cx={C}
          cy={C}
          r={ring(lms)}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={0.8}
        />
        <circle
          cx={C}
          cy={C}
          r={R0}
          fill="none"
          stroke="var(--text)"
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />
        {m.spez.huelle && (
          <circle
            cx={C + ex}
            cy={C + ey}
            r={ring(mms)}
            fill="none"
            stroke="var(--ok)"
            strokeWidth={1.2}
            strokeDasharray="6 3"
          />
        )}
        <polygon
          points={pkt.join(" ")}
          fill="var(--accent-soft)"
          fillOpacity={0.7}
          stroke="var(--accent)"
          strokeWidth={1.4}
        />
        {/* Zweipunktmaß: eine Messung quer durch das Gleichdick */}
        {[0, 60, 120].map((g) => {
          const phi = (g * Math.PI) / 180;
          const r1 = R0 + ((D - m.spez.d) / 2 + r.a * Math.cos(3 * phi)) * V;
          const r2 =
            R0 + ((D - m.spez.d) / 2 + r.a * Math.cos(3 * (phi + Math.PI))) * V;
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
        <path
          d={`M${C - 6} ${C} h12 M${C} ${C - 6} v12`}
          stroke="var(--text)"
          strokeWidth={0.9}
        />
        <circle cx={C + ex} cy={C + ey} r={2.2} fill="var(--accent)" />
      </svg>
      <dl className="real-werte">
        <dt>Zweipunktmaß</dt>
        <dd>
          {f3(D)} in jeder Richtung ({f3(lms)} … {f3(mms)} zulässig)
        </dd>
        <dt>Rundheit</dt>
        <dd>
          {f3(r.rundheit)} · {grenzeText(r.grenze.form, m, "form")}
        </dd>
        <dt>Rundlauf zu A–B</dt>
        <dd>
          {f3(r.rundlauf)} ·{" "}
          {grenzeText(r.grenze.lage === "frei" ? "frei" : "spez", m, "lauf")}
        </dd>
      </dl>
    </figure>
  );
}

function grenzeText(
  g: Begrenzung,
  m: MantelAngaben,
  art: "form" | "lauf" | "achse" | "groesse",
): string {
  if (g === "frei") return "nicht begrenzt, Beispielwert";
  if (g === "huelle") return "begrenzt durch Ⓔ";
  if (g === "lauf") return `begrenzt durch ${m.lauf}`;
  if (art === "form") return `begrenzt durch ${m.form}`;
  if (art === "lauf") return `begrenzt durch ${m.lauf}`;
  if (art === "achse") return `begrenzt durch ${m.form}`;
  return `begrenzt durch ${m.groesse}`;
}

/** Tabelle: Eigenschaft, Angabe, Wert im Beispiel, was maßgebend ist */
function RealTabelle({ m, r }: { m: MantelAngaben; r: RealMantel }) {
  const zeilen: [string, string, string, string][] = [
    [
      "Örtliches Zweipunktmaß",
      m.groesse,
      `${f3(r.dLinks)} … ${f3(r.dRechts)}`,
      r.grenze.groesse === "huelle"
        ? "Maßtoleranz; Ⓔ hält Platz für die Form frei"
        : r.grenze.groesse === "lauf"
          ? `Maßtoleranz und ${m.lauf}`
          : "Maßtoleranz",
    ],
    [
      "Rundheit (Gleichdick)",
      m.form ?? "–",
      f3(r.rundheit),
      grenzeText(r.grenze.form, m, "form"),
    ],
    [
      "Geradheit der Achse",
      m.form?.startsWith("⌭") ? m.form : "–",
      f3(r.geradheit),
      grenzeText(r.grenze.achse, m, "achse"),
    ],
    [
      "Versatz zur Achse A–B",
      m.lauf ?? "–",
      f3(r.e),
      r.grenze.lage === "frei"
        ? "nicht begrenzt, Beispielwert"
        : `Rest von ${m.lauf}`,
    ],
    [
      "Rundlauf zu A–B",
      m.lauf ?? "–",
      f3(r.rundlauf),
      r.grenze.lage === "frei"
        ? "nicht begrenzt, Beispielwert"
        : `begrenzt durch ${m.lauf}`,
    ],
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
              <td
                className={
                  dd.startsWith("nicht begrenzt") ? "error" : undefined
                }
              >
                {dd}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ideal neben Real für die Welle und den gewählten Abschnitt */
export function RealgestaltAnsicht(props: {
  p: Welle;
  d: SpezifikationsDaten;
  auswahl?: string;
  onWahl: (id?: string) => void;
}) {
  const { p, d } = props;
  const abschnitte = p.gestaltung?.abschnitte ?? [];
  const gewaehlt =
    abschnitte.find((a) => a.id === props.auswahl && mantelAngaben(d, a)) ??
    (d.lagerA ? abschnitte.find((a) => a.id === d.lagerA!.id) : undefined) ??
    abschnitte.find((a) => mantelAngaben(d, a));
  const m = gewaehlt && mantelAngaben(d, gewaehlt);
  const v = gewaehlt && mantelAngaben(d, gewaehlt, !m?.spez.huelle);
  const r = m && realgestalt(m.spez);
  const rv = v && realgestalt(v.spez);
  const V = r && rv ? 26 / Math.max(r.maxAbw, rv.maxAbw, 1e-6) : 1;
  return (
    <>
      <Laengsschnitt p={p} d={d} auswahl={gewaehlt?.id} onWahl={props.onWahl} />
      {gewaehlt && m && r && v && rv && (
        <>
          <p className="hint">
            {gewaehlt.name}, Querschnitt in der Mitte. Blau: eine mögliche reale
            Form, die alle Angaben gerade einhält (Gleichdick: das Zweipunktmaß
            ist in jeder Richtung gleich). Graue Kreise: Grenzen der
            Maßtoleranz, gestrichelt: Nennmaß
            {m.spez.huelle || v.spez.huelle
              ? ", grün gestrichelt: Hülle im Maximum-Material-Maß"
              : ""}
            . Kreuz: Bezugsachse A–B.
          </p>
          <div className="real-vergleich">
            <Querschnitt
              titel={`Wie spezifiziert${m.spez.huelle ? " (mit Ⓔ)" : ""}`}
              m={m}
              r={r}
              V={V}
            />
            <Querschnitt
              titel={
                v.spez.huelle ? "Zum Vergleich: mit Ⓔ" : "Zum Vergleich: ohne Ⓔ"
              }
              m={v}
              r={rv}
              V={V}
            />
          </div>
          <RealTabelle m={m} r={r} />
        </>
      )}
    </>
  );
}
