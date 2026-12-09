/**
 * Radial-Wellendichtring an einer Dichtungslauffläche der Gestaltung (DIN 3760).
 */
import { neueRwdrEingabe, pruefeRwdr, RWDR_MEDIEN, rwdrBezeichnung, rwdrDurchmesser, rwdrGroessen, type RwdrEingabe, type RwdrForm, type RwdrWerkstoff } from '../core';
import { fmt } from './format';
import { Explain, Hilfe } from './help';
import { Hinweise, Checkbox, NumberField, SelectField, Uebernommen } from './ui';
import { Ergebnis } from './ergebnis';
import { rwdrKriterien } from './kriterien';
import { rwdrBefunde } from './rwdrBefund';

export function RwdrPanel(props: {
  d: number;
  l: number;
  rwdr?: RwdrEingabe;
  drehzahl?: number;
  onChange: (r: RwdrEingabe) => void;
  /** Link zu den Grunddaten, wo die Drehzahl eingegeben wird */
  grunddaten: string;
}) {
  const { d } = props;
  const r = props.rwdr ?? neueRwdrEingabe(d);
  const set = (patch: Partial<RwdrEingabe>) => props.onChange({ ...r, ...patch });
  const groessen = rwdrGroessen(d);
  const n = props.drehzahl ?? 0;

  if (!groessen.length) {
    const alle = rwdrDurchmesser();
    const unten = [...alle].reverse().find((x) => x < d);
    const oben = alle.find((x) => x > d);
    return (
      <div className="element-zeile">
        <Hinweise liste={[{ art: 'warn', text: `Für Ø${fmt(d)} gibt es keinen RWDR nach DIN 3760. Nächste Durchmesser: ${[unten, oben].filter((x) => x !== undefined).map((x) => `Ø${x}`).join(', ')}.` }]} />
      </div>
    );
  }

  const e = pruefeRwdr(r, d, n, props.l);
  const w = e.welle;
  const schluessel = (g: { d2: number; b: number }) => `${g.d2}x${g.b}`;
  return (
    <div className="element-zeile">
      <div className="grid three">
        <SelectField
          label="RWDR d₂ × b"
          value={e.groesse ? schluessel(r) : ''}
          options={[
            ...(e.groesse ? [] : [{ value: '', label: '–' }]),
            ...groessen.map((g) => ({ value: schluessel(g), label: `${g.d2} × ${g.b}${g.alt ? ' (alt)' : ''}` })),
          ]}
          onChange={(k) => {
            const g = groessen.find((x) => schluessel(x) === k);
            if (g) set({ d2: g.d2, b: g.b });
          }}
          hint={<Hilfe was="Außendurchmesser d₂ und Breite b des Dichtrings; d₁ ist der Wellendurchmesser." woher="Normgrößen nach DIN 3760 passend zu d₁; „alt“ nicht für Neukonstruktionen." wofuer="Einbauraum im Gehäuse." />}
        />
        <SelectField<RwdrForm>
          label="Form"
          value={r.form}
          options={[
            { value: 'A', label: 'A (ohne Schutzlippe)' },
            { value: 'AS', label: 'AS (mit Schutzlippe)' },
          ]}
          onChange={(form) => set({ form })}
          hint={<Hilfe woher="Mit Schutzlippe (AS) bei Staub oder Spritzwasser von außen." />}
        />
        <SelectField<RwdrWerkstoff>
          label="Werkstoff"
          value={r.werkstoff}
          options={[
            { value: 'NBR', label: 'NBR' },
            { value: 'FKM', label: 'FKM' },
          ]}
          onChange={(werkstoff) => set({ werkstoff })}
          hint={<Hilfe woher="NBR ist Standard; FKM für höhere Temperaturen und Umfangsgeschwindigkeiten." wofuer="Zulässige Umfangsgeschwindigkeit und Temperatur." />}
        />
        <SelectField label="Medium" value={r.medium} options={RWDR_MEDIEN.map((m) => ({ value: m.key, label: m.name }))} onChange={(medium) => set({ medium })} hint={<Hilfe was="Was abgedichtet wird, meist das Getriebeöl." wofuer="Verträglichkeit mit dem Dichtungswerkstoff." />} />
        <NumberField label="Dauertemperatur" unit="°C" value={r.temperatur} onChange={(temperatur) => set({ temperatur })} hint={<Hilfe was="Dauertemperatur an der Dichtlippe, etwa Öltemperatur." woher="Ohne Angabe wie die Lagertemperatur ansetzen." wofuer="Grenztemperatur des Dichtungswerkstoffs." />} />
        <NumberField label="Druckunterschied Δp" unit="bar" value={r.druck} min={0} onChange={(druck) => set({ druck })} hint={<Hilfe was="Überdruck auf der Ölseite gegenüber außen; 0 = drucklos." woher="Getriebe mit Entlüftung sind drucklos." wofuer="Mit Druck gelten engere Grenzen für n und v (DIN 3760, Tabelle 4)." />} />
        <Uebernommen label="Drehzahl n" feld="drehzahl" unit="1/min" wert={props.drehzahl ? fmt(props.drehzahl) : undefined} quelle="Grunddaten" href={props.grunddaten} hint={<Hilfe wofuer="Umfangsgeschwindigkeit an der Dichtlippe." />} />
        <div className="field stufe-weg">
          <Checkbox label="Schmutz" checked={r.schmutz} onChange={(schmutz) => set({ schmutz })} hint={<Hilfe was="Schmutz von außen oder verschmutztes Medium." wofuer="Empfehlung für Schutzlippe oder Vorschaltdichtung." />} />
        </div>
      </div>

      <Ergebnis
        kriterien={rwdrKriterien(e)}
        befunde={rwdrBefunde(r, e, d, n)}
        berechnet={
          <>
            <p className="muted">
              {rwdrBezeichnung(r.form, { d1: d, d2: r.d2, b: r.b }, r.werkstoff)} · n<sub>max</sub> ≈ {fmt(e.nmax, 0)} 1/min drucklos
            </p>
            <h4>Welle an der Lauffläche</h4>
            <ul className="rwdr-welle">
              <li>Ø{fmt(d)} {w.toleranz}, Gehäusebohrung H8</li>
              <li>{w.rauheit}</li>
              <li>≥ {w.haerte} HRC, Einhärtetiefe ≥ 0,3 mm</li>
              {w.lauf && <li>Laufflächenbereich ≥ {fmt(w.lauf.eMin)} mm (Dichtkante bei {fmt(w.lauf.e)} mm)</li>}
              <li>Einführschräge d₁ − d₃ ≥ {fmt(w.fase)} mm unter 15° … 30° (oder Radius ≥ {fmt(w.fase)} mm)</li>
              <li>Rundlauf ≤ {fmt(w.rundlauf, 2)} mm{n > 0 ? ` bei ${fmt(n, 0)} 1/min` : ''}</li>
            </ul>
          </>
        }
      />

      <Explain title="Woher die Werte stammen">
        Größen, Einsatzgrenzen und Anforderungen nach DIN 3760:1996-09. Die zulässige Umfangsgeschwindigkeit bei drucklosem Betrieb
        stammt aus Bild 3, mit Druck aus Tabelle 4 (dann gelten Δp, n und v gleichzeitig). Die Dauertemperatur je Medium stammt aus
        Tabelle 5. Die Härte steigt auf 55 HRC bei Schmutz oder v &gt; 4 m/s. Bild 3 und die Rundlauftoleranz (Bild 8) sind aus den
        Diagrammen abgelesen (Näherung). Werden mehrere Grenzen gleichzeitig ausgenutzt, empfiehlt die Norm Rücksprache mit dem Hersteller.
      </Explain>
    </div>
  );
}
