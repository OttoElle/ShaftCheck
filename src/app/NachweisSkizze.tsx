import { useState } from 'react';
import { kontur } from '../core';
import { useEingeklappt } from './bereiche';
import { HoverEtikett, tagReihen } from './skizzeTags';
import { fmtS } from './format';
import { Explain } from './help';
import { Icon } from './Icons';
import { berechne, ermuedung, querschnittListe, type Welle } from './model';
import { kerbTagStatus, querschnittPruefstellen, STATUS_TEXT, zusammenfassung } from './pruefstellen';
import { Auslastung, AuslastungBalken, StatusBadge } from './ui';
import { KerbTag, Mittellinie, TagLegende, WellenKontur, wellenBereich } from './wellenZeichnung';

const VB = 900;
const RAND = 24;

/**
 * Vereinfachte Wellenskizze über der Querschnittsliste: Kerbstellen der Gestaltung als K-Tags (mit Querschnitt in der Farbe
 * seines Status, sonst kritisch/offen) und freie Querschnitte als Q-Tags. Ein Klick öffnet den Querschnitt oder legt ihn an.
 */
export function NachweisSkizze(props: { p: Welle; onOeffnen: (qid: string) => void; onAnlegen: (kid: string) => void }) {
  const { p } = props;
  const [hk, setHk] = useState<string | null>(null);
  const g = p.gestaltung;
  const k = g ? kontur(g.abschnitte) : [];
  const frei = querschnittListe(p).filter(({ kennung, w }) => kennung.startsWith('Q') && w.x !== undefined);
  if (!k.length && !frei.length) return null;
  const [lo, hi] = wellenBereich(p, frei.map(({ w }) => w.x!));
  const dmax = Math.max(1, ...(g?.abschnitte.map((a) => a.d) ?? [1]));
  // maßstäblich, nur die obere Hälfte bis zur Mittellinie; der größte Radius ist auf 100 Einheiten begrenzt
  const s = Math.min((VB - 2 * RAND) / (hi - lo), 200 / dmax);
  const x0 = (VB - (hi - lo) * s) / 2;
  const X = (x: number) => x0 + (x - lo) * s;
  const status = kerbTagStatus(p);
  const qStatus = new Map(querschnittPruefstellen(p).map((x) => [x.kennung, x.status]));
  const klick = (qid: string | undefined, kid: string) => {
    if (qid) props.onOeffnen(qid);
    else props.onAnlegen(kid);
  };
  // Tags bei engem Abstand in höhere Reihen
  const rh = tagReihen(status.map((st) => X(st.k.x)));
  const tags = status.map((st, i) => ({ ...st, px: X(st.k.x), r: rh[i] }));
  const nReihen = Math.max(1, ...rh.map((r) => r + 1));
  const hWelle = (dmax / 2) * s;
  const top = 30 + nReihen * 20 + 8;
  const yM = top + hWelle;
  const unten = yM + 6;
  const hoehe = unten + (frei.length ? 26 : 4);

  return (
    <figure className="verlaeufe nachweis-skizze">
      <svg className="chart" viewBox={`0 0 ${VB} ${hoehe}`} role="img" aria-label="Lage der Querschnitte">
        <WellenKontur k={k} X={X} yM={yM} s={s} halb strich={1} />
        <Mittellinie x1={X(lo) - 6} x2={X(hi) + 6} y={yM} />
        {tags.map(({ k: kk, kennung, status: st, tag, pruefstelle: ps, s: sv, q, px, r, nichtAbgedeckt }) => {
          const y = 30 + (nReihen - 1 - r) * 20;
          const vorab = st === 'nicht' ? ', unter S_min' : st === 'kritisch' ? ', knapp' : '';
          const titel = `${kennung} · ${kk.name}${st === 'angelegt' ? ` · ${STATUS_TEXT[tag as keyof typeof STATUS_TEXT]}${ps?.auslastung !== undefined && Number.isFinite(ps.auslastung) ? `, ${Math.round(100 * ps.auslastung)} %` : ''} (öffnen)` : sv !== undefined ? ` · S vorab ${fmtS(sv)}${vorab}${nichtAbgedeckt.length ? ', nicht abgedeckt' : ''} (anlegen)` : ' (anlegen)'}`;
          return (
            <g
              key={kk.id}
              className={hk === null ? 'skizze-klick kerb-tag' : hk === kk.id ? 'skizze-klick kerb-tag aktiv' : 'skizze-klick kerb-tag gedimmt'}
              role="button"
              tabIndex={0}
              onMouseEnter={() => setHk(kk.id)}
              onMouseLeave={() => setHk(null)}
              onClick={() => klick(q?.id, kk.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') klick(q?.id, kk.id);
              }}
            >
              <title>{titel}</title>
              <KerbTag x={px} y={y} yBis={yM} text={kennung} status={tag} />
            </g>
          );
        })}
        {tags
          .filter((t) => t.k.id === hk)
          .map(({ k: kk, kennung, px, r }) => (
            <HoverEtikett key="hover" x={px} y={30 + (nReihen - 1 - r) * 20 - 22} text={`${kennung} · ${kk.name}`} vb={VB} />
          ))}
        {frei.map(({ q, w, kennung }) => (
          <g key={q.id} className="skizze-klick" role="button" tabIndex={0} onClick={() => props.onOeffnen(q.id)} onKeyDown={(e) => e.key === 'Enter' && props.onOeffnen(q.id)}>
            <title>{`${kennung} · ${w.name} (öffnen)`}</title>
            <line x1={X(w.x!)} x2={X(w.x!)} y1={top} y2={unten + 4} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={0.9} />
            <rect className={`q-marke ${qStatus.get(kennung) ?? ''}`} x={X(w.x!) - 14} y={unten + 4} width={28} height={15} rx={2} />
            <text x={X(w.x!)} y={unten + 15} textAnchor="middle" className="skizze-qs">
              {kennung}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <Explain title="Legende">
          <TagLegende /> Ein Klick auf einen Tag öffnet den Querschnitt oder legt ihn an.
        </Explain>
      </figcaption>
    </figure>
  );
}

/**
 * Sicherheiten aller Querschnitte in einer Tabelle unter der Skizze, standardmäßig eingeklappt (Kopf zeigt dann die
 * maßgebende Auslastung). Werte unter S_min rot, die maßgebende Zeile hervorgehoben, Klick öffnet den Querschnitt.
 */
export function SicherheitsUebersicht(props: { p: Welle; onOeffnen: (qid: string) => void }) {
  const { p } = props;
  // gespeichert wird „aufgeklappt“, damit die Tabelle anfangs zu ist
  const [auf, umschalten] = useEingeklappt('nachweis:sicherheiten-auf');
  const liste = querschnittListe(p);
  if (!liste.length) return null;
  const stellen = querschnittPruefstellen(p);
  const z = zusammenfassung(stellen);
  const zeilen = liste.map(({ q, w, kennung }, i) => {
    // unvollständige Querschnitte ohne Werte (sonst stünden dort Zwischenergebnisse, z. B. ∞ ohne Last)
    const result = stellen[i].status === 'unvollstaendig' || stellen[i].status === 'unbelastet' ? undefined : berechne(p, q).result;
    return { q, w, kennung, ps: stellen[i], r: result, e: result ? ermuedung(result) : undefined };
  });
  const mitSA = zeilen.some((x) => x.r?.SA !== undefined);
  const teil4 = zeilen.some((x) => x.e?.teil4);
  const Smin = p.nachweis.Smin;
  const wert = (v: number | undefined, massgebend: boolean) => (
    <td className={`num${v !== undefined && v < Smin - 1e-9 ? ' auslastung zu-hoch' : ''}${massgebend ? ' massgebend-wert' : ''}`}>{fmtS(v)}</td>
  );
  return (
    <section className={auf ? 'card sicherheiten bereich offen' : 'card sicherheiten bereich'}>
      <h3 className="bereich-kopf">
        <button type="button" aria-expanded={auf} onClick={umschalten}>
          <Icon name="right" />
          <span className="bereich-titel">Sicherheiten aller Querschnitte</span>
          <span className="bereich-info">
            {z.massgebend ? (
              <>
                max. <Auslastung wert={z.auslastung} /> · {z.massgebend.kennung}
              </>
            ) : (
              'noch kein Ergebnis'
            )}
          </span>
          <StatusBadge status={z.status} anzahl={z.anzahl} n={z.n} />
        </button>
      </h3>
      {auf && (
        <div className="bereich-inhalt table-wrap">
          <table className="sicherheiten-tabelle">
            <thead>
              <tr>
                <th>Nr.</th>
                <th>Querschnitt</th>
                <th className="num" title={teil4 ? 'Sicherheit gegen Ermüdungsbruch (DIN 743-1 bzw. -4)' : 'Sicherheit gegen Dauerbruch, DIN 743-1 Gl. (2)'}>
                  {teil4 ? 'S Ermüdung' : <>S<sub>D</sub></>}
                </th>
                <th className="num" title="Sicherheit gegen bleibende Verformung, DIN 743-1 Gl. (25)">S<sub>F</sub></th>
                {mitSA && <th className="num" title="Sicherheit gegen Anriss der Randschicht, DIN 743-1 Gl. (28)">S<sub>A</sub></th>}
                <th className="num">S<sub>min</sub></th>
                <th>Auslastung</th>
                <th>Ergebnis</th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map(({ q, w, kennung, ps, r, e }) => {
                const mg = z.massgebend?.kennung === kennung;
                const kr = ps.kriterium ?? '';
                return (
                  <tr
                    key={q.id}
                    className={mg ? 'zeile-klick zeile-massgebend' : 'zeile-klick'}
                    tabIndex={0}
                    title={`${kennung} öffnen${ps.kriterium ? ` · maßgebend: ${ps.kriterium}` : ''}`}
                    onClick={() => props.onOeffnen(q.id)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        props.onOeffnen(q.id);
                      }
                    }}
                  >
                    <td><span className={`k-tag ${ps.status}`}>{kennung}</span></td>
                    <td>
                      {w.name}
                      {mg && <span className="massgebend-marke">maßgebend</span>}
                    </td>
                    {wert(e?.S, /Dauer|Ermüdung/.test(kr))}
                    {wert(r?.SF, /Verformung/.test(kr))}
                    {mitSA && wert(r?.SA, /Randschicht/.test(kr))}
                    <td className="num">{fmtS(r?.Smin ?? Smin)}</td>
                    <td className="ausl-zelle">
                      <AuslastungBalken wert={ps.auslastung} status={ps.status} /> <Auslastung wert={ps.auslastung} />
                    </td>
                    <td title={ps.fehler}>
                      <StatusBadge status={ps.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
