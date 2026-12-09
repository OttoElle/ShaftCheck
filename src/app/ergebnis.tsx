/**
 * Ergebnisblock aller Module nach einem Muster:
 * Kriterien (Ist, Soll, Auslastung, Status) → Befunde → Hinweise → Kernwerte → Diagramme → Daraus berechnet (eingeklappt).
 * Warnungen und Kernwerte stehen vor den Diagrammen, damit man sie ohne Scrollen sieht.
 */
import { useState, type ReactNode } from 'react';
import { ImBerechnet } from './Derived';
import { Befunde, type Befund } from './befund';
import { fmt, fmtS } from './format';
import { massgebendesKriterium, type Kriterium } from './kriterien';
import { Auslastung, Hinweise, type Hinweis } from './ui';
import { useKompakt } from './schritte';
export { Hinweise, type Hinweis };

/** Symbolschreibweise im Namen: p_eq → p<sub>eq</sub>, f_W·p_zul → f<sub>W</sub>·p<sub>zul</sub> */
export function mitIndizes(text: string): ReactNode {
  const teile = text.split(/([A-Za-zα-ωΑ-Ω]+_[A-Za-z0-9,]+)/);
  return teile.map((t, i) => {
    const m = /^([A-Za-zα-ωΑ-Ω]+)_([A-Za-z0-9,]+)$/.exec(t);
    return m ? (
      <span key={i}>
        {m[1]}
        <sub>{m[2]}</sub>
      </span>
    ) : (
      t
    );
  });
}

function wert(k: Kriterium, x: number) {
  if (k.sicherheit) return fmtS(x);
  return `${fmt(x, k.digits ?? 2)}${k.einheit ? ` ${k.einheit}` : ''}`;
}

/** Tabelle der Nachweiskriterien; das maßgebende ist hervorgehoben */
export function KriterienTabelle({ kriterien }: { kriterien: Kriterium[] }) {
  if (!kriterien.length) return null;
  const m = massgebendesKriterium(kriterien);
  return (
    <div className="table-wrap">
      <table className="values kriterien">
        <thead>
          <tr>
            <th>Nachweis</th>
            <th className="num">vorhanden</th>
            <th />
            <th className="num">gefordert</th>
            <th className="num">Auslastung</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {kriterien.map((k) => (
            <tr key={k.name} className={k === m && kriterien.length > 1 ? 'massgebend' : undefined} title={k.quelle}>
              <th scope="row">
                {mitIndizes(k.name)}
                {k === m && kriterien.length > 1 && <span className="muted"> · maßgebend</span>}
              </th>
              {k.text !== undefined ? (
                <td colSpan={3}>{k.text}</td>
              ) : (
                <>
                  <td className="num">{wert(k, k.ist)}</td>
                  <td className="vergleich">{k.vergleich}</td>
                  <td className="num">{wert(k, k.soll)}</td>
                </>
              )}
              <td className="num">
                <Auslastung wert={k.auslastung} />
              </td>
              <td>
                <span className={k.ok ? (k.vorbehalt ? 'badge std' : 'badge ok') : 'badge fail'}>{k.ok ? (k.vorbehalt ? 'prüfen' : 'erfüllt') : 'nicht erfüllt'}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Zwischenwerte zum Nachschlagen, ganz unten und standardmäßig eingeklappt */
function Berechnet({ children }: { children: ReactNode }) {
  const [auf, setAuf] = useState(false);
  return (
    <div className={auf ? 'derived berechnet' : 'derived berechnet zu'}>
      <button type="button" className="derived-head klapp-kopf" aria-expanded={auf} onClick={() => setAuf(!auf)}>
        <span className="chevron" aria-hidden>▸</span> Daraus berechnet
      </button>
      {auf && <ImBerechnet.Provider value={true}>{children}</ImBerechnet.Provider>}
    </div>
  );
}

/** Ergebnisblock in fester Reihenfolge */
export function Ergebnis(props: { kriterien: Kriterium[]; befunde?: Befund[]; berechnet?: ReactNode; diagramme?: ReactNode; hinweise?: Hinweis[]; /** Hauptergebnis ohne Kriterium (z. B. Lagerkräfte im Entwurf) */ kernwerte?: ReactNode }) {
  if (useKompakt()) {
    // kompakt: maßgebendes Kriterium und die wirksamste Hilfe in einer Zeile
    const m = massgebendesKriterium(props.kriterien);
    const hilfe = props.befunde?.[0]?.hilfen[0];
    return (
      <>
        {m && (
          <span className={m.ok ? 'kompakt-text' : 'kompakt-text nicht'}>
            {mitIndizes(m.name)}: {m.text ?? <>{wert(m, m.ist)} {m.vergleich} {wert(m, m.soll)}</>}
          </span>
        )}
        {hilfe && <span className="kompakt-hilfe">Hilft: {hilfe}</span>}
      </>
    );
  }
  return (
    <div className="ergebnis">
      <KriterienTabelle kriterien={props.kriterien} />
      {props.befunde && <Befunde befunde={props.befunde} />}
      {props.hinweise && <Hinweise liste={props.hinweise} />}
      {props.kernwerte}
      {props.diagramme}
      {props.berechnet && <Berechnet>{props.berechnet}</Berechnet>}
    </div>
  );
}
