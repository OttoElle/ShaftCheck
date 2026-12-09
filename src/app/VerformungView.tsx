/**
 * Modul Verformung: Biegelinie, Neigung in den Lagern, Verdrehwinkel und biegekritische Drehzahl.
 * Kontur aus der Gestaltung, Lager und Lasten aus dem Entwurf; Grenzwerte als Standardwerte.
 */
import { kontur } from '../core';
import { Bereiche, Kopf } from './bereiche';
import { FARBEN } from './Chart';
import { DerivedBar, type Derived } from './Derived';
import { Ergebnis } from './ergebnis';
import { fmt } from './format';
import { Explain, Hilfe } from './help';
import { Hinzufuegen, ListenWerkzeug, type Hinzu } from './liste';
import type { Welle } from './model';
import { href } from './navigation';
import { markierer } from './standard';
import { Checkbox, NumberField, StandardLeiste, Uebernommen, type Hinweis } from './ui';
import {
  drehzahlKriterien,
  NEIGUNG_TABELLE,
  neueZusatzmasse,
  verformungStandardPasst,
  verdrehungJeMeter,
  verformungKriterien,
  verformungsDaten,
  zahnradMasse,
  type VerformungEinstellungen,
  type VerformungsDaten,
  type Zusatzmasse,
} from './verformungModel';
import { LagerZeichen, Mittellinie, WellenKontur } from './wellenZeichnung';

const BOGENMINUTE = Math.PI / (180 * 60);

/** Kennwerte der Verformung für Modulseite und Bericht */
export function verformungItems(p: Welle, d: VerformungsDaten): Derived[] {
  const r = d.ergebnis;
  const e = d.eingabe;
  if (!r || !e) return [];
  const l = Math.abs(e.xB - e.xA);
  const items: Derived[] = [{ key: 'l', sym: 'l', wert: l, digits: 1, einheit: 'mm', info: 'Lagerabstand' }];
  if (d.mitLasten) {
    items.push(
      { key: 'f', sym: <>f<sub>max</sub></>, wert: r.fMax, digits: 4, einheit: 'mm', info: `größte Durchbiegung, bei x = ${fmt(r.xFmax, 0)} mm`, formel: <>doppelte Integration von M<sub>b</sub>/(E·I)</> },
      { key: 'bA', sym: <>β<sub>A</sub></>, wert: r.neigungA / BOGENMINUTE, digits: 3, einheit: '′', info: 'Neigung der Biegelinie im Lager A' },
      { key: 'bB', sym: <>β<sub>B</sub></>, wert: r.neigungB / BOGENMINUTE, digits: 3, einheit: '′', info: 'Neigung der Biegelinie im Lager B' },
    );
    if (r.lT > 0)
      items.push(
        { key: 'phi', sym: 'φ', wert: (r.phi * 180) / Math.PI, digits: 3, einheit: '°', formel: <>∫ T/(G·I<sub>p</sub>) dx</>, info: `Verdrehwinkel über ${fmt(r.lT, 0)} mm mit Torsion` },
        { key: 'phiL', sym: 'φ′', wert: verdrehungJeMeter(r), digits: 3, einheit: '°/m', formel: <>φ / l<sub>T</sub></> },
      );
  }
  items.push(
    { key: 'm', sym: 'm', wert: r.masse, digits: 3, einheit: 'kg', info: 'Welle und Zusatzmassen' },
    { key: 'nk', sym: <>n<sub>krit</sub></>, wert: r.nKrit, digits: 0, einheit: '1/min', formel: <>(30/π)·√(g·Σm·y / Σm·y²)</>, info: 'Rayleigh, aus der Durchbiegung unter Eigengewicht', quelle: 'Roloff/Matek' },
  );
  if (p.drehzahl) items.push({ key: 'nv', sym: <>n/n<sub>krit</sub></>, wert: p.drehzahl / r.nKrit, digits: 3 });
  return items;
}

const VB = 900;
const RAND = 30;

/** Wellenkontur mit Lagern und darunter die Biegelinie (überhöht); gestrichelt die Form unter Eigengewicht */
export function BiegelinieSkizze({ p, d }: { p: Welle; d: VerformungsDaten }) {
  const r = d.ergebnis;
  const e = d.eingabe;
  if (!r || !e || !p.gestaltung) return null;
  const k = kontur(p.gestaltung.abschnitte);
  const lo = 0;
  const hi = d.laenge;
  const dmax = Math.max(1, ...k.map((s) => Math.max(s.dl, s.dr)));
  const s = Math.min((VB - 2 * RAND) / (hi - lo), 70 / dmax);
  const x0 = (VB - (hi - lo) * s) / 2;
  const X = (x: number) => x0 + (x - lo) * s;
  const yM = 14 + (dmax / 2) * s;
  const yLager = yM + (dmax / 2) * s;
  const y0 = yLager + 42;
  const H = 90;
  const hoehe = y0 + H + 30;
  const mitLast = d.mitLasten && r.fMax > 0;
  const wMax = mitLast ? r.fMax : Math.max(...r.wEigen.map(Math.abs), 1e-12);
  const Y = (w: number) => y0 + (w / wMax) * H * 0.85;
  const linie = (w: number[]) => r.x.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(w[i]).toFixed(1)}`).join(' ');
  const eigenMax = Math.max(...r.wEigen.map(Math.abs), 1e-12);
  const eigen = r.wEigen.map((w) => (Math.abs(w) / eigenMax) * wMax);
  return (
    <figure className="verlaeufe">
      <svg className="chart" viewBox={`0 0 ${VB} ${hoehe}`} role="img" aria-label="Biegelinie der Welle">
        <WellenKontur k={k} X={X} yM={yM} s={s} strich={1} />
        <Mittellinie x1={X(lo) - 6} x2={X(hi) + 6} y={yM} />
        <LagerZeichen x={X(e.xA)} y={yLager} fest={p.entwurf?.festlager !== 'B'} name="A" nameRechts />
        <LagerZeichen x={X(e.xB)} y={yLager} fest={p.entwurf?.festlager === 'B'} name="B" nameRechts />
        <line x1={X(lo)} x2={X(hi)} y1={y0} y2={y0} stroke="var(--muted)" strokeWidth={0.8} />
        {[e.xA, e.xB].map((x) => (
          <line key={x} x1={X(x)} x2={X(x)} y1={yLager + 18} y2={y0} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={0.8} />
        ))}
        <path d={linie(eigen)} fill="none" stroke={FARBEN.grau} strokeDasharray="5 4" strokeWidth={1.2} />
        {mitLast && <path d={linie(r.w)} fill="none" stroke={FARBEN.b} strokeWidth={2} />}
        {mitLast && (
          <>
            <circle cx={X(r.xFmax)} cy={Y(r.fMax)} r={3.5} fill={FARBEN.b} />
            <text x={X(r.xFmax)} y={Y(r.fMax) + 18} textAnchor="middle" className="verlauf-name">
              f<tspan baselineShift="sub" fontSize="0.75em">max</tspan> = {fmt(r.fMax, 4)} mm
            </text>
          </>
        )}
      </svg>
      <figcaption className="muted">
        {mitLast ? 'Biegelinie unter den Lasten des Entwurfs (Nennwerte, überhöht); gestrichelt die Form unter Eigengewicht für n_krit.' : 'Biegeform unter Eigengewicht und Zusatzmassen (überhöht), Grundlage für n_krit.'}
      </figcaption>
    </figure>
  );
}

function ZusatzmasseZeile(props: { z: Zusatzmasse; i: number; n: number; onChange: (z: Zusatzmasse) => void; onLoeschen: () => void }) {
  const { z } = props;
  const set = (patch: Partial<Zusatzmasse>) => props.onChange({ ...z, ...patch });
  return (
    <div className="entwurf-last">
      <div className="entwurf-last-head">
        <span className="badge open">Masse</span>
        <input className="entwurf-last-name" aria-label="Bezeichnung" value={z.name} onChange={(ev) => set({ name: ev.target.value })} />
        <ListenWerkzeug was="Masse" i={props.i} n={props.n} onLoeschen={props.onLoeschen} />
      </div>
      <div className="grid three">
        <NumberField label="Lage x" unit="mm" value={z.x} onChange={(x) => set({ x })} hint={<Hilfe was="Schwerpunkt der Masse, ab dem linken Wellenende." />} />
        <NumberField label="Masse m" unit="kg" value={z.m} min={0} onChange={(m) => set({ m })} hint={<Hilfe was="Masse von Zahnrad, Nabe oder Kupplungshälfte ohne den Wellenabschnitt darunter." woher="CAD-Modell oder überschlägig als Scheibe: m = ρ·π/4·(D² − d²)·b." wofuer="Biegekritische Drehzahl." />} />
      </div>
    </div>
  );
}

export function VerformungSeite({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const v = p.verformung!;
  const setV = (patch: Partial<VerformungEinstellungen>) => set({ verformung: { ...v, ...patch } });
  const std = markierer(v, v.standard, (patch) => setV(patch as Partial<VerformungEinstellungen>));
  const d = verformungsDaten(p);
  const e = d.eingabe;
  const g = p.gestaltung;
  const konturText = g?.abschnitte.length ? `${g.abschnitte.length} Abschnitte, L = ${fmt(d.laenge || kontur(g.abschnitte).reduce((s, x) => Math.max(s, x.x1), 0), 1)} mm` : undefined;
  const vorhanden = new Set(v.zusatzmassen.map((z) => z.name));
  const vorschlaege: Hinzu[] = (p.entwurf?.lasten ?? [])
    .filter((l) => l.art !== 'moment' && !vorhanden.has(l.name))
    .map((l) => ({
      key: l.id,
      label: l.name,
      title: l.art === 'zahnrad' ? 'Masse geschätzt als Vollscheibe mit Breite 0,25·d; bitte prüfen' : 'Masse bitte eintragen',
      onClick: () => setV({ zusatzmassen: [...v.zusatzmassen, neueZusatzmasse(l.name, l.x, l.art === 'zahnrad' ? +zahnradMasse(l.d, v.rho).toFixed(2) : 0)] }),
    }));
  const kriterien = [...verformungKriterien(p, d), ...drehzahlKriterien(p, d)];
  const hinweise: Hinweis[] = [...d.hinweise];
  if (d.fehler) hinweise.unshift({ art: 'warn', text: d.fehler });
  else if (!p.drehzahl) hinweise.push({ art: 'warn', text: 'Die Drehzahl fehlt in den Grunddaten; die kritische Drehzahl wird nicht verglichen.' });
  if (e && !v.zusatzmassen.length) hinweise.push('Ohne Zusatzmassen zählt nur die Welle selbst; Zahnräder und Naben senken die kritische Drehzahl deutlich.');

  return (
    <section className="card">
      <div className="card-body">
        <Bereiche schluessel="verformung">
          <Explain title="Was hier berechnet wird">
            Die Biegelinie der abgesetzten Welle entsteht durch zweifache Integration von M<sub>b</sub>/(E·I) entlang der Kontur, getrennt für
            beide Ebenen. Daraus folgen die größte Durchbiegung und die Neigung in den Lagern, aus T/(G·I<sub>p</sub>) der Verdrehwinkel. Die
            biegekritische Drehzahl kommt nach Rayleigh aus der Durchbiegung unter Eigengewicht und Zusatzmassen. Die Lasten sind die Nennwerte
            des Entwurfs; die Grenzwerte sind Richtwerte und hängen von Verzahnung, Lagern und Dichtungen ab.
          </Explain>
          <StandardLeiste std={v.standard} obj={v} passt={verformungStandardPasst(v)} setze={(standard) => setV({ standard })} patch={(x) => setV(x as Partial<VerformungEinstellungen>)} />

          <Kopf titel="Welle und Lasten" info={e ? `Lager bei ${fmt(e.xA)} und ${fmt(e.xB)} mm` : undefined} />
          <div className="grid three">
            <Uebernommen label="Kontur" wert={konturText} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={<Hilfe wofuer="Durchmesser und Bohrungen entlang der Welle, also E·I und G·Ip." />} />
            <Uebernommen
              label="Lagerstellen"
              wert={e ? `A ${fmt(e.xA)} mm, B ${fmt(e.xB)} mm` : undefined}
              quelle={d.lagerQuelle === 'gestaltung' ? 'Gestaltung' : 'Entwurf'}
              href={href(p.id, d.lagerQuelle === 'gestaltung' ? 'gestaltung' : 'entwurf')}
              hint={<Hilfe was="Stützstellen der Biegelinie. Ohne Entwurf die Mitte der Lagersitze." />}
            />
            <Uebernommen label="Lasten" wert={p.entwurf ? <>{p.entwurf.lasten.length} Lasten, Nennwerte ohne K<sub>A</sub></> : undefined} quelle="Entwurf" href={href(p.id, 'entwurf')} hint={<Hilfe wofuer="Biegemomente und Torsionsmoment; die Verformung im Betrieb rechnet mit Nennlasten." />} />
            <Uebernommen label="Drehzahl n" feld="drehzahl" unit="1/min" wert={p.drehzahl ? fmt(p.drehzahl) : undefined} quelle="Grunddaten" href={href(p.id, 'grunddaten')} hint={<Hilfe wofuer="Vergleich mit der biegekritischen Drehzahl." />} />
          </div>
          <div className="grid three">
            <NumberField label="Elastizitätsmodul E" unit="N/mm²" value={v.E} min={0} onChange={(E) => setV({ E })} standard={std('E', v.E)} hint={<Hilfe woher="Stahl 210 000 N/mm², Gusseisen mit Kugelgraphit etwa 170 000 N/mm²." />} />
            <NumberField label="Schubmodul G" unit="N/mm²" value={v.G} min={0} onChange={(G) => setV({ G })} standard={std('G', v.G)} hint={<Hilfe woher="Stahl 81 000 N/mm²." wofuer="Verdrehwinkel." />} />
            <NumberField label="Dichte ρ" unit="kg/dm³" value={v.rho} min={0} onChange={(rho) => setV({ rho })} standard={std('rho', v.rho)} hint={<Hilfe woher="Stahl 7,85 kg/dm³." wofuer="Eigengewicht für die kritische Drehzahl." />} />
          </div>

          <Kopf titel="Zulässige Werte" />
          <div className="grid three">
            <NumberField
              label={<>f<sub>zul</sub> = l / …</>}
              value={v.fZulTeiler}
              min={1}
              onChange={(fZulTeiler) => setV({ fZulTeiler })}
              standard={std('fZulTeiler', v.fZulTeiler)}
              hint={<Hilfe was="Zulässige Durchbiegung als Anteil des Lagerabstands l." woher="Richtwerte (Literatur, z. B. Roloff/Matek): allgemeiner Maschinenbau l/3000, an Zahnrädern strenger (etwa 0,01·m), Werkzeugmaschinen l/5000." wofuer="Eingriff der Verzahnung, Spalt an Dichtungen." />}
            />
            <NumberField label={<>β<sub>A,zul</sub> Lager A</>} unit="′" value={v.neigungA} min={0} tabelle={NEIGUNG_TABELLE} onChange={(neigungA) => setV({ neigungA })} standard={std('neigungA', v.neigungA)} hint={<Hilfe was="Zulässige Schiefstellung des Lagers in Winkelminuten." woher="Herstellerkatalog; Tabelle (Etikett TAB. am Feld) mit Richtwerten. Vorbelegt aus der Lagerbauart der Lagerung." />} />
            <NumberField label={<>β<sub>B,zul</sub> Lager B</>} unit="′" value={v.neigungB} min={0} tabelle={NEIGUNG_TABELLE} onChange={(neigungB) => setV({ neigungB })} standard={std('neigungB', v.neigungB)} hint={<Hilfe was="Zulässige Schiefstellung des Lagers in Winkelminuten." woher="Herstellerkatalog; Tabelle (Etikett TAB. am Feld) mit Richtwerten." />} />
            {v.phiPruefen && <NumberField label={<>φ′<sub>zul</sub></>} unit="°/m" value={v.phiZul} min={0} onChange={(phiZul) => setV({ phiZul })} standard={std('phiZul', v.phiZul)} hint={<Hilfe woher="Richtwert für Getriebewellen etwa 0,25 °/m; bei Gelenk- und Fahrwerkswellen größer." wofuer="Verdrehsteifigkeit, Tragbild breiter Zahnräder." />} />}
            <NumberField label={<>n/n<sub>krit</sub> ≤</>} value={v.nAbstand} min={0} onChange={(nAbstand) => setV({ nAbstand })} standard={std('nAbstand', v.nAbstand)} hint={<Hilfe was="Betriebsdrehzahl höchstens dieser Anteil der biegekritischen Drehzahl (unterkritischer Lauf)." woher="Üblich 0,7 bis 0,8; überkritisch laufende Wellen brauchen eine eigene Betrachtung." />} />
          </div>

          <div className="lager-optionen">
            <Checkbox
              label="Verdrehwinkel prüfen"
              checked={v.phiPruefen}
              onChange={(phiPruefen) => setV({ phiPruefen })}
              hint={<Hilfe was="Vergleicht den Verdrehwinkel je Meter mit einem Grenzwert." woher="Der Richtwert 0,25 °/m stammt von langen Transmissionswellen. Bei kurzen Getriebewellen ist er meist nicht maßgebend; dort zählt die Breitenlastverteilung der Verzahnung." wofuer="Verdrehsteifigkeit, z. B. bei langen Wellen oder Fahrwerken." />}
            />
          </div>

          <Kopf titel="Zusatzmassen" info={v.zusatzmassen.length ? `${v.zusatzmassen.length} · ${fmt(v.zusatzmassen.reduce((s, z) => s + z.m, 0), 2)} kg` : undefined} />
          {v.zusatzmassen.map((z, i) => (
            <ZusatzmasseZeile
              key={z.id}
              z={z}
              i={i}
              n={v.zusatzmassen.length}
              onChange={(neu) => setV({ zusatzmassen: v.zusatzmassen.map((x) => (x.id === z.id ? neu : x)) })}
              onLoeschen={() => setV({ zusatzmassen: v.zusatzmassen.filter((x) => x.id !== z.id) })}
            />
          ))}
          <Hinzufuegen
            vorschlaege={vorschlaege}
            quelle="aus dem Entwurf"
            frei={[{ key: 'masse', label: 'Masse', onClick: () => setV({ zusatzmassen: [...v.zusatzmassen, neueZusatzmasse(`Masse ${v.zusatzmassen.length + 1}`, e ? (e.xA + e.xB) / 2 : 0, 0)] }) }]}
          />

          <Kopf titel="Ergebnis" />
          <Ergebnis kriterien={kriterien} berechnet={<DerivedBar items={verformungItems(p, d)} />} diagramme={<BiegelinieSkizze p={p} d={d} />} hinweise={hinweise} />
        </Bereiche>
      </div>
    </section>
  );
}
