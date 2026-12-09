/**
 * Entwurf einer Welle: Lager und äußere Lasten, Schnittgrößenverläufe und Richtdurchmesser.
 */
import { type ReactNode } from 'react';
import { verlaufsPunkte, zahnkraefte, type Balkenergebnis, type Schnittgroessen } from '../core';
import { AchsTitel, FARBEN, platziere, randpunkt, ticks, type Rect } from './Chart';
import { fmt } from './format';
import { Explain, Hilfe } from './help';
import { DerivedBar, type Derived } from './Derived';
import {
  alpha0An,
  entwurfBereich,
  lastStandard,
  loeseEntwurf,
  richtdurchmesser,
  sigmaZulEntwurf,
  uid,
  ZEITANTEILE,
  einzellasten,
  momentAusgleichen,
  type Entwurf,
  type EntwurfLast,
  type EntwurfLoesung,
  type Welle,
  type Zeitverlauf,
} from './model';
import { Lastfaktoren } from './Lastfaktoren';
import { Ergebnis } from './ergebnis';
import { LagerZeichen } from './wellenZeichnung';
import { ZEIT_LABEL } from './labels';
import { Checkbox, NochEinzugeben, NumberField, SelectField, StandardLeiste } from './ui';
import { AlleKlappen, Bereiche, Kopf, useEingeklappt } from './bereiche';
import { fuegeEin, Hinzufuegen, kopieName, ListenWerkzeug, verschiebe } from './liste';
import { kopiereStandard, markierer, type StandardMarke } from './standard';

const LAST_ART: Record<EntwurfLast['art'], string> = {
  zahnrad: 'Zahnrad',
  kraft: 'Einzelkraft',
  moment: 'Drehmoment',
};


function neueLast(art: EntwurfLast['art'], x: number, vorhanden: EntwurfLast[]): EntwurfLast {
  const nr = vorhanden.filter((l) => l.art === art).length + 1;
  if (art === 'zahnrad') return { id: uid(), art, name: `Zahnrad ${nr}`, x, d: 100, beta: 0, alphaN: 20, flanke: 'rechts', phi: 0, T: 0 };
  if (art === 'kraft') return { id: uid(), art, name: `Kraft ${nr}`, x, Fy: 0, Fz: 0, Fa: 0, r: 0, phi: 0 };
  return { id: uid(), art, name: `Drehmoment ${nr}`, x, T: 0 };
}

/** true, wenn mindestens eine Last zeitlich veränderlich ist (dann gibt es zwei Extremlagen) */
export function istDynamisch(e: Entwurf) {
  return e.lasten.some((l) => (l.zeit ?? 'statisch') !== 'statisch');
}

export const LAGE_TEXT = {
  1: 'Lage 1: Lasten wie eingegeben',
  2: 'Lage 2: wechselnde Lasten umgekehrt, schwellende null',
};

/** Größte Beträge der Schnittgrößen (Höchstwerte) und ihre Stellen */
export function entwurfKennwerte(p: Welle, e: Entwurf, l: EntwurfLoesung) {
  const [lo, hi] = entwurfBereich(e);
  const pts = verlaufsPunkte(l.spitze, lo, hi, 400);
  const pts2 = verlaufsPunkte(l.minus, lo, hi, 400);
  // größter Betrag über beide Extremlagen des Lastzyklus; lage 1 = wie eingegeben, 2 = wechselnde Lasten umgekehrt
  const max = (f: (s: Schnittgroessen) => number) => {
    let b = { v: 0, x: lo, lage: 1 as 1 | 2 };
    for (const [lage, ps] of [[1, pts], [2, pts2]] as const)
      for (const pt of ps) if (Math.abs(f(pt.s)) > Math.abs(b.v) + 1e-9) b = { v: f(pt.s), x: pt.x, lage };
    return b;
  };
  const dmax = pts.reduce(
    (b, pt) => {
      const a0 = alpha0An(e, l, pt.x);
      const d = Math.max(richtdurchmesser(p, e, pt.s, a0), richtdurchmesser(p, e, l.minus.amStelle(pt.x), a0));
      return d > b.v ? { v: d, x: pt.x, a0 } : b;
    },
    { v: 0, x: lo, a0: 0.7 },
  );
  return { Mb: max((s) => s.Mb), T: max((s) => s.T), N: max((s) => s.N), d: dmax, dynamisch: istDynamisch(e) };
}

/** Kleines Symbol für den zeitlichen Verlauf einer Last (eine Periode) */
function Zeitsymbol({ zeit, breite = 56 }: { zeit: Zeitverlauf; breite?: number }) {
  const h = 20;
  const { m, a } = ZEITANTEILE[zeit];
  const Y = (v: number) => h / 2 - v * (h / 2 - 2);
  const pts = Array.from({ length: 41 }, (_, i) => {
    const t = (i / 40) * 2 * Math.PI;
    return `${((i / 40) * breite).toFixed(1)},${Y(m + a * Math.sin(t)).toFixed(1)}`;
  });
  return (
    <svg className="sparkline" width={breite} height={h} viewBox={`0 0 ${breite} ${h}`} aria-hidden>
      <line x1={0} x2={breite} y1={Y(0)} y2={Y(0)} stroke="var(--border-strong)" strokeDasharray="2 2" />
      <polyline points={pts.join(' ')} fill="none" stroke="var(--accent)" strokeWidth={1.6} />
    </svg>
  );
}

/** Bearbeitungsseite des Entwurfs (setzt einen vorhandenen Entwurf voraus) */
export function EntwurfSeite({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const e = p.entwurf!;
  const setE = (patch: Partial<Entwurf>) => set({ entwurf: { ...e, ...patch } });
  const { ergebnis, fehler } = loeseEntwurf(e);
  const std = markierer(e, e.standard, (patch) => setE(patch as Partial<Entwurf>));
  const kw = ergebnis ? entwurfKennwerte(p, e, ergebnis) : undefined;

  return (
    <section className="card">
        <div className="card-body">
          <Bereiche schluessel="entwurf">
          <Explain title="Koordinaten und Vorzeichen">
            Alle Lagen x in mm ab dem linken Wellenende. Blickt man von links auf die Welle (in +x-Richtung), zeigt y nach oben
            und z nach rechts. Winkel φ werden von +y nach +z gezählt, also im Uhrzeigersinn. Drehmomente zählen positiv, wenn
            sie in die Welle eingeleitet werden (Antrieb), und negativ, wenn sie abgegeben werden (Abtrieb). Die Summe aller
            Drehmomente muss null sein. Das Modell ist ein Balken auf zwei Lagern; Gewichtskräfte und Streckenlasten werden
            vernachlässigt.
          </Explain>

          <StandardLeiste std={e.standard} obj={e} setze={(standard) => setE({ standard })} patch={(x) => setE(x as Partial<Entwurf>)} />
          <Kopf titel="Lagerstellen" info={`A bei ${fmt(e.xA)} · B bei ${fmt(e.xB)} mm · Festlager ${e.festlager}`} />
          <div className="grid three">
            <NumberField label={<>Lager A bei x<sub>A</sub></>} unit="mm" value={e.xA} onChange={(xA) => setE({ xA })} standard={std('xA', e.xA)} hint={HILFE_LAGER} />
            <NumberField label={<>Lager B bei x<sub>B</sub></>} unit="mm" value={e.xB} onChange={(xB) => setE({ xB })} standard={std('xB', e.xB)} hint={HILFE_LAGER} />
            <SelectField
              label="Festlager"
              value={e.festlager}
              options={[
                { value: 'A', label: 'Lager A (B ist Loslager)' },
                { value: 'B', label: 'Lager B (A ist Loslager)' },
              ]}
              onChange={(festlager) => setE({ festlager })}
              standard={std('festlager', e.festlager)}
              hint={<Hilfe was="Das Lager, das die Welle in Längsrichtung führt; das andere ist Loslager." woher="Lagerungskonzept der Konstruktion." wofuer="Das Festlager nimmt die gesamte Axialkraft auf. Davon hängt ab, wo die Welle eine Längskraft trägt." />}
            />
          </div>

          <Kopf titel="Lasten" info={e.lasten.length === 1 ? '1 Last' : `${e.lasten.length} Lasten`} />
          <Explain title="Zeitlicher Verlauf der Lasten">
            Eingegeben wird immer der Höchstwert einer Last. Der zeitliche Verlauf legt fest, wie sie sich über eine Periode
            ändert: statisch bleibt sie konstant, schwellend pendelt sie zwischen 0 und dem Höchstwert, wechselnd zwischen dem
            negativen und dem positiven Höchstwert. Alle veränderlichen Lasten gelten als phasengleich. Beispiel Kurbel: Eine
            konstante, senkrechte Kurbelkraft F erzeugt das Drehmoment F·r·sin φ, also ein wechselndes Drehmoment mit dem
            Höchstwert F·r. Abtriebsmoment und Zahnkräfte, die es abstützen, sind dann ebenfalls wechselnd. Dass sich die Welle
            unter raumfesten Querkräften dreht, wird unter „Faktoren“ als Umlaufbiegung berücksichtigt.
          </Explain>
          <AlleKlappen keys={e.lasten.map((l) => `last:${l.id}`)} />
          {e.lasten.map((l, i) => (
            <EntwurfLastZeile
              key={l.id}
              last={l}
              i={i}
              n={e.lasten.length}
              std={(k, v) => std(`lasten#${l.id}.${k}`, v)}
              onChange={(neu) => setE({ lasten: e.lasten.map((x) => (x.id === l.id ? neu : x)) })}
              onRemove={() => setE({ lasten: e.lasten.filter((x) => x.id !== l.id) })}
              onVerschieben={(d) => setE({ lasten: verschiebe(e.lasten, i, d) })}
              onDuplizieren={() => {
                const kopie = { ...l, id: uid(), name: kopieName(l.name) } as EntwurfLast;
                setE({ lasten: fuegeEin(e.lasten, i, kopie), standard: { ...e.standard, ...kopiereStandard(e.standard, `lasten#${l.id}.`, `lasten#${kopie.id}.`) } });
              }}
            />
          ))}
          <Hinzufuegen
            frei={(['zahnrad', 'kraft', 'moment'] as const).map((art) => ({
              key: art,
              label: LAST_ART[art],
              onClick: () => {
                const neu = neueLast(art, (e.xA + e.xB) / 2, e.lasten);
                setE({ lasten: [...e.lasten, neu], standard: { ...e.standard, ...lastStandard(neu) } });
              },
            }))}
          />

          <Kopf titel="Faktoren" info={`KA = ${fmt(e.KA)} · Maximalbelastung ${fmt(e.stossfaktor)} · S für d′ ${fmt(e.SD)}`} />
          <div className="grid">
            <Lastfaktoren werte={e} onChange={setE} std={std} />
            <NumberField
              label="Sicherheit für d′"
              value={e.SD}
              min={1}
              onChange={(SD) => setE({ SD })}
              standard={std('SD', e.SD)}
              hint={<Hilfe was="Sicherheit der überschlägigen Auslegung." woher="Roloff/Matek empfiehlt 4, weil Kerben und Oberfläche noch unbekannt sind." wofuer="Nur für den Richtdurchmesser d′, nicht für den Nachweis nach DIN 743." />}
            />
            <div className="field">
              <span className="label">Drehung</span>
              <Checkbox
                label="Umlaufbiegung"
                checked={e.umlaufend}
                onChange={(umlaufend) => setE({ umlaufend })}
                standard={std('umlaufend', e.umlaufend)}
                hint={<Hilfe was="Die Welle dreht sich unter raumfesten Querkräften." woher="Fast immer zutreffend. Nicht bei stehender Achse oder mitdrehender Last (Unwucht)." wofuer="Die Biegung wird im Nachweis zur reinen Wechselbiegung." />}
              />
            </div>
          </div>

          <Kopf titel="Ergebnis" info={kw ? `Mb,max ${fmt(Math.abs(kw.Mb.v), 0)} Nm · d′max ${fmt(kw.d.v, 1)} mm` : undefined} />
          <NochEinzugeben meldungen={[fehler]} />
          {ergebnis && kw && (
            <Ergebnis
              kriterien={[]}
              kernwerte={
                <>
                  <h3>Lagerkräfte (Höchstwerte, ohne K<sub>A</sub>)</h3>
                  <Lagerkraefte l={ergebnis} dynamisch={istDynamisch(e)} />
                </>
              }
              berechnet={<DerivedBar items={entwurfItems(p, e, ergebnis, kw)} />}
              diagramme={<Verlaeufe p={p} e={e} l={ergebnis} />}
              hinweise={[
                ...ergebnis.hinweise.map((text) => ({ art: 'warn' as const, text })),
                ...(ergebnis.spitze.hinweise.some((h) => h.includes('heben sich nicht auf'))
                  ? [
                      {
                        art: 'warn' as const,
                        text: (
                          <span className="actions">
                            Ausgleichen an:
                            {e.lasten
                              .filter((l) => l.art !== 'kraft' && l.T !== 0)
                              .map((l) => (
                                <button key={l.id} title={`${l.name} übernimmt den Rest, sodass sich die Drehmomente aufheben`} onClick={() => setE(momentAusgleichen(e, l.id))}>
                                  {l.name}
                                </button>
                              ))}
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
          </Bereiche>
        </div>
    </section>
  );
}

/** Lagerkraft der ungünstigeren Lage (größte Radialkraft) */
export function lagerMax(l: EntwurfLoesung, k: 'A' | 'B') {
  return l.minus.lager[k].radial > l.spitze.lager[k].radial + 1e-9 ? { ...l.minus.lager[k], lage: 2 as const } : { ...l.spitze.lager[k], lage: 1 as const };
}

/** berechnete Größen des Entwurfs für die Zusammenfassung */
export function entwurfItems(p: Welle, e: Entwurf, l: EntwurfLoesung, kw: ReturnType<typeof entwurfKennwerte>): Derived[] {
  const { sigmaBW, sigmaZul } = sigmaZulEntwurf(p, e);
  const A = lagerMax(l, 'A');
  const B = lagerMax(l, 'B');
  const lage = (n: number) => (kw.dynamisch ? `, ${LAGE_TEXT[n as 1 | 2]}` : '');
  return [
    { key: 'FA', sym: <>F<sub>A</sub></>, wert: A.radial, digits: 0, einheit: 'N', formel: <>√(F<sub>Ay</sub>² + F<sub>Az</sub>²)</>, info: <>Radialkraft Lager A, Höchstwert ohne K<sub>A</sub>{lage(A.lage)}{e.festlager === 'A' ? <>; axial {fmt(A.axial, 0)} N</> : null}</> },
    { key: 'FB', sym: <>F<sub>B</sub></>, wert: B.radial, digits: 0, einheit: 'N', formel: <>√(F<sub>By</sub>² + F<sub>Bz</sub>²)</>, info: <>Radialkraft Lager B, Höchstwert ohne K<sub>A</sub>{lage(B.lage)}{e.festlager === 'B' ? <>; axial {fmt(B.axial, 0)} N</> : null}</> },
    { key: 'Mb', sym: <>M<sub>b,max</sub></>, wert: Math.abs(kw.Mb.v), digits: 1, einheit: 'Nm', info: <>bei x = {fmt(kw.Mb.x, 0)} mm, Nennwert{lage(kw.Mb.lage)}</> },
    ...(p.art === 'welle' ? [{ key: 'T', sym: <>T<sub>max</sub></>, wert: Math.abs(kw.T.v), digits: 1, einheit: 'Nm', info: <>bei x = {fmt(kw.T.x, 0)} mm, Nennwert{lage(kw.T.lage)}</> }] : []),
    {
      key: 'sz',
      sym: <>σ<sub>b,zul</sub></>,
      wert: sigmaZul,
      digits: 1,
      einheit: 'N/mm²',
      formel: <>σ<sub>bW</sub>/S = {fmt(sigmaBW, 0)}/{fmt(e.SD)} (Sicherheit für d′)</>,
      quelle: 'Roloff/Matek Gl. 11.8',
    },
    {
      key: 'd',
      sym: <>d′<sub>max</sub></>,
      wert: kw.d.v,
      digits: 1,
      einheit: 'mm',
      formel: <>∛(32·M<sub>v</sub> / (π·σ<sub>b,zul</sub>)), M<sub>v</sub> = √((K<sub>A</sub>·M<sub>b</sub>)² + 0,75·(α<sub>0</sub>·K<sub>A</sub>·T)²)</>,
      info: <>bei x = {fmt(kw.d.x, 0)} mm, α<sub>0</sub> = {fmt(kw.d.a0)} (1,0 wenn Biegung und Torsion wechselnd, sonst 0,7). Richtwert für die Gestaltung, kein Nachweis.</>,
      quelle: 'Roloff/Matek Gl. 11.7',
    },
  ];
}

const HILFE_LAGER = (
  <Hilfe
    was="Lagermitte, ab dem linken Wellenende."
    woher="Getriebeskizze oder Vorentwurf. Bei Schrägkugel- und Kegelrollenlagern der Druckmittelpunkt (Katalogmaß a)."
    wofuer="Auflager des Balkenmodells; daraus folgen Lagerkräfte und Biegemomente."
  />
);

const hilfeMoment = (vorzeichen: string) => (
  <Hilfe
    was={`Höchstwert des Drehmoments. ${vorzeichen}`}
    woher={<>Aufgabenstellung oder aus der Leistung: T = 9550·P/n (P in kW, n in 1/min). Der Ausdruck lässt sich direkt eintippen, z. B. 9550*7,5/500.</>}
    wofuer="Torsion der Welle zwischen den Momentenstellen. Die Summe aller Momente muss null sein."
  />
);

function EntwurfLastZeile(props: {
  last: EntwurfLast;
  i: number;
  n: number;
  std: (k: string, v: unknown) => StandardMarke;
  onChange: (l: EntwurfLast) => void;
  onRemove: () => void;
  onVerschieben: (d: -1 | 1) => void;
  onDuplizieren: () => void;
}) {
  const { last: l, std, onChange, onRemove } = props;
  const [zu, umschalten] = useEingeklappt(`last:${l.id}`);
  const set = (patch: Partial<EntwurfLast>) => onChange({ ...l, ...patch } as EntwurfLast);
  const zeit = l.zeit ?? 'statisch';
  let felder: ReactNode;
  let info: ReactNode = null;
  if (l.art === 'zahnrad') {
    const z = zahnkraefte(l);
    felder = (
      <>
        <NumberField label="Teilkreis-Ø d" unit="mm" value={l.d} min={0} onChange={(d) => set({ d })} standard={std('d', l.d)} hint={<Hilfe was="Teilkreisdurchmesser des Rades auf dieser Welle." woher={<>Verzahnungsauslegung: d = m<sub>n</sub>·z/cos β.</>} wofuer={<>Zahnkräfte, z. B. F<sub>t</sub> = 2T/d.</>} />} />
        <NumberField label="Drehmoment T" unit="Nm" value={l.T} onChange={(T) => set({ T })} standard={std('T', l.T)} hint={hilfeMoment('Eingeleitet positiv (Rad wird vom Gegenrad angetrieben), abgegeben negativ (Rad treibt das Gegenrad, z. B. Ritzel auf der Antriebswelle).')} />
        <NumberField label="Schrägungswinkel β" unit="°" value={l.beta} onChange={(beta) => set({ beta })} standard={std('beta', l.beta)} hint={<Hilfe woher="Verzahnungsauslegung; 0 bei Geradverzahnung." wofuer={<>Axialkraft F<sub>a</sub> = F<sub>t</sub>·tan β.</>} />} />
        <NumberField label="Eingriffswinkel αn" unit="°" value={l.alphaN} onChange={(alphaN) => set({ alphaN })} standard={std('alphaN', l.alphaN)} hint={<Hilfe woher="Genormt sind 20°." wofuer={<>Radialkraft F<sub>r</sub> = F<sub>t</sub>·tan α<sub>n</sub>/cos β.</>} />} />
        <SelectField
          label="Flankenrichtung"
          value={l.flanke}
          options={[
            { value: 'rechts', label: 'rechtssteigend' },
            { value: 'links', label: 'linkssteigend' },
          ]}
          onChange={(flanke) => set({ flanke })}
          standard={std('flanke', l.flanke)}
          hint={<Hilfe woher="Verzahnungsauslegung. Ritzel und Rad haben entgegengesetzte Flankenrichtung." wofuer="Mit der Drehmomentrichtung die Richtung der Axialkraft." />}
        />
        <NumberField label="Lage des Eingriffs φ" unit="°" value={l.phi} onChange={(phi) => set({ phi })} standard={std('phi', l.phi)} hint={<Hilfe was="Wo das Gegenrad eingreift, von links auf die Welle gesehen: 0° oben (+y), 90° rechts (+z), 180° unten, 270° links." woher="Lage der Wellen zueinander in der Getriebeskizze." wofuer="Richtung der Zahnkräfte und damit ihre Aufteilung auf die Ebenen x-y und x-z." />} />
      </>
    );
    info = (
      <p className="hint">
        F<sub>t</sub> = {fmt(z.Ft, 0)} N, F<sub>r</sub> = {fmt(z.Fr, 0)} N{z.Fa > 0 && <>, F<sub>a</sub> = {fmt(z.Fa, 0)} N in {z.last.Fa > 0 ? '+x' : '−x'}-Richtung</>}
      </p>
    );
  } else if (l.art === 'kraft') {
    felder = (
      <>
        <NumberField label={<>F<sub>y</sub></>} unit="N" value={l.Fy} onChange={(Fy) => set({ Fy })} hint={<Hilfe was="Querkraft nach oben (+y), Höchstwert." woher="Zum Beispiel Riemen-, Ketten- oder Gewichtskraft." />} />
        <NumberField label={<>F<sub>z</sub></>} unit="N" value={l.Fz} onChange={(Fz) => set({ Fz })} hint={<Hilfe was="Querkraft nach rechts (+z), von links auf die Welle gesehen, Höchstwert." />} />
        <NumberField label={<>F<sub>a</sub></>} unit="N" value={l.Fa} onChange={(Fa) => set({ Fa })} hint={<Hilfe was="Axialkraft, positiv in +x-Richtung." />} />
        <NumberField label="Hebelarm von Fa" unit="mm" value={l.r} min={0} onChange={(r) => set({ r })} hint={<Hilfe was={<>Abstand des Angriffspunkts von F<sub>a</sub> zur Achse, z. B. halber Scheibendurchmesser; 0 in der Achse.</>} wofuer={<>F<sub>a</sub>·r erzeugt ein Biegemoment.</>} />} />
        {l.r > 0 && <NumberField label="Lage des Angriffs φ" unit="°" value={l.phi} onChange={(phi) => set({ phi })} />}
      </>
    );
  } else {
    felder = <NumberField label="Drehmoment T" unit="Nm" value={l.T} onChange={(T) => set({ T })} standard={std('T', l.T)} hint={hilfeMoment('Eingeleitet positiv (Antrieb), abgegeben negativ (Abtrieb).')} />;
  }
  return (
    <div className={zu ? 'entwurf-last zu' : 'entwurf-last'}>
      <div className="entwurf-last-head">
        <span className="badge open">{LAST_ART[l.art]}</span>
        <input className="entwurf-last-name" aria-label="Bezeichnung" value={l.name} onChange={(ev) => set({ name: ev.target.value })} />
        <span className="entwurf-zeit" title={ZEIT_LABEL[zeit]}>
          <Zeitsymbol zeit={zeit} />
        </span>
        {zu && <span className="listen-kurz">{lastKurz(l)}</span>}
        <ListenWerkzeug was="Last" i={props.i} n={props.n} onVerschieben={props.onVerschieben} onDuplizieren={props.onDuplizieren} zu={zu} onEinklappen={umschalten} onLoeschen={onRemove} />
      </div>
      {!zu && (<>
      <div className="grid three">
        <NumberField label="Lage x" unit="mm" value={l.x} onChange={(x) => set({ x })} standard={std('x', l.x)} hint={<Hilfe was={l.art === 'zahnrad' ? 'Mitte der Zahnbreite, ab dem linken Wellenende.' : l.art === 'moment' ? 'Mitte der Nabe, die das Moment ein- oder ableitet (Kupplung, Riemenscheibe), ab dem linken Wellenende.' : 'Angriffspunkt der Kraft, ab dem linken Wellenende.'} woher="Getriebeskizze oder Vorentwurf." />} />
        {felder}
        <SelectField
          label="Zeitlicher Verlauf"
          value={zeit}
          options={(Object.keys(ZEIT_LABEL) as Zeitverlauf[]).map((v) => ({ value: v, label: ZEIT_LABEL[v] }))}
          onChange={(z) => set({ zeit: z })}
          standard={std('zeit', zeit)}
          hint={<Hilfe was="Wie sich die Last über eine Periode ändert; eingegeben wird immer der Höchstwert." woher="Betriebsweise der Maschine, zum Beispiel wechselndes Moment an einer Kurbel." wofuer="Mittel- und Ausschlagspannung im Nachweis." />}
        />
      </div>
      {info}
      </>)}
    </div>
  );
}

/** Kurzbeschreibung einer eingeklappten Last */
function lastKurz(l: EntwurfLast): string {
  const x = `x = ${fmt(l.x)} mm`;
  if (l.art === 'zahnrad') return `${x} · d = ${fmt(l.d)} mm · T = ${fmt(l.T)} Nm`;
  if (l.art === 'kraft') return `${x} · Fy = ${fmt(l.Fy)} N · Fz = ${fmt(l.Fz)} N${l.Fa ? ` · Fa = ${fmt(l.Fa)} N` : ''}`;
  return `${x} · T = ${fmt(l.T)} Nm`;
}

/** ganze Newton ohne „−0“ */
const n0 = (v: number) => fmt(Math.abs(v) < 0.5 ? 0 : v, 0);

function Lagerkraefte({ l, dynamisch }: { l: EntwurfLoesung; dynamisch: boolean }) {
  const zeile = (name: string, k: Balkenergebnis['lager']['A'], lage?: number) => (
    <tr key={name + (lage ?? '')}>
      <td>{name}</td>
      {dynamisch && <td>{lage}</td>}
      <td className="num">{n0(k.y)}</td>
      <td className="num">{n0(k.z)}</td>
      <td className="num">{n0(k.radial)}</td>
      <td className="num">{n0(k.axial)}</td>
    </tr>
  );
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Lager</th>
            {dynamisch && <th title={`${LAGE_TEXT[1]}; ${LAGE_TEXT[2]}`}>Lage</th>}
            <th className="num">F<sub>y</sub> in N</th>
            <th className="num">F<sub>z</sub> in N</th>
            <th className="num">F<sub>r</sub> (radial) in N</th>
            <th className="num">F<sub>a</sub> (axial) in N</th>
          </tr>
        </thead>
        <tbody>
          {zeile('A', l.spitze.lager.A, 1)}
          {dynamisch && zeile('A', l.minus.lager.A, 2)}
          {zeile('B', l.spitze.lager.B, 1)}
          {dynamisch && zeile('B', l.minus.lager.B, 2)}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Verlaufsdiagramme ----------

const VB = 900;
/** linker Rand des Diagrammbereichs (Zeilentitel und Skalenwerte davor) */
const PL = 196;
const PR = 24;
const ZEILE = 112;
const LUECKE = 22;
const SKIZZE = 112;
const XACHSE = 36;

interface Zeile {
  titel: string;
  einheit: string;
  farbe: string;
  wert: (s: Schnittgroessen, x: number) => number;
  /** nur als Linie ohne Fläche (Richtdurchmesser) */
  linie?: boolean;
}

/** Skizze der Welle mit Lagern und Lasten, darunter die Verläufe auf gemeinsamer x-Achse */
export function Verlaeufe({ p, e, l }: { p: Welle; e: Entwurf; l: EntwurfLoesung }) {
  const [lo, hi] = entwurfBereich(e);
  const pts = verlaufsPunkte(l.spitze, lo, hi, 300);
  const dyn = istDynamisch(e);
  const pts2 = dyn ? verlaufsPunkte(l.minus, lo, hi, 300) : undefined;
  const X = (x: number) => PL + ((x - lo) / (hi - lo)) * (VB - PL - PR);
  const zeilen: Zeile[] = [
    { titel: 'Querkraft Qy', einheit: 'N', farbe: '#0e7490', wert: (s) => s.Qy },
    { titel: 'Querkraft Qz', einheit: 'N', farbe: '#0e7490', wert: (s) => s.Qz },
    { titel: 'Mb Ebene x-y', einheit: 'Nm', farbe: FARBEN.b, wert: (s) => s.Mby },
    { titel: 'Mb Ebene x-z', einheit: 'Nm', farbe: FARBEN.b, wert: (s) => s.Mbz },
    { titel: 'Mb resultierend', einheit: 'Nm', farbe: FARBEN.b, wert: (s) => s.Mb },
  ];
  if (p.art === 'welle') zeilen.push({ titel: 'Torsion T', einheit: 'Nm', farbe: FARBEN.t, wert: (s) => s.T });
  if (pts.some((pt) => Math.abs(pt.s.N) > 1e-9)) zeilen.push({ titel: 'Längskraft N', einheit: 'N', farbe: FARBEN.zd, wert: (s) => s.N });
  zeilen.push({ titel: "Richtdurchmesser d'", einheit: 'mm', farbe: '#3d4652', wert: (s, x) => {
      const a0 = alpha0An(e, l, x);
      return Math.max(richtdurchmesser(p, e, s, a0), richtdurchmesser(p, e, l.minus.amStelle(x), a0));
    }, linie: true });
  const S = skizzeHoehe(e, X);
  const yAchse = S + zeilen.length * (ZEILE + LUECKE);
  const hoehe = yAchse + XACHSE;
  const xt = ticks(lo, hi, 8);

  return (
    <figure className="verlaeufe">
      <svg className="chart" viewBox={`0 0 ${VB} ${hoehe}`} role="img" aria-label="Schnittgrößenverläufe entlang der Welle">
        <defs>
          <marker id="verlauf-pfeil" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L10 5 L0 9 z" className="marker-arrowhead" />
          </marker>
        </defs>
        {/* senkrechte Gitterlinien über alle Diagramme */}
        {xt.map((v) => (
          <line key={v} className="grid-line" x1={X(v)} x2={X(v)} y1={S} y2={yAchse - LUECKE} />
        ))}
        <Skizze e={e} X={X} y0={8} />
        {zeilen.map((z, i) => (
          <Diagrammzeile key={z.titel} zeile={z} pts={pts} pts2={z.linie ? undefined : pts2} X={X} y0={S + i * (ZEILE + LUECKE)} />
        ))}
        {/* x-Achse */}
        <line className="axis-line" x1={PL} x2={VB - PR} y1={yAchse - LUECKE} y2={yAchse - LUECKE} />
        {xt.map((v) => (
          <text key={v} x={X(v)} y={yAchse - LUECKE + 14} textAnchor="middle">
            {fmt(v, 1)}
          </text>
        ))}
        <AchsTitel x={(PL + VB - PR) / 2} y={hoehe - 6} text="x in mm" pfeil="url(#verlauf-pfeil)" />
      </svg>
      <figcaption>
        {dyn && (
          <div className="verlauf-legende">
            <span><i className="leg-linie" /> {LAGE_TEXT[1]}</span>
            <span><i className="leg-linie gestrichelt" /> {LAGE_TEXT[2]}</span>
          </div>
        )}
        <Explain title="Legende">
          Nennwerte ohne K<sub>A</sub>; der Richtdurchmesser enthält K<sub>A</sub>. Bei zeitlich veränderlichen Lasten treten die
          Extremwerte in einer der beiden Lagen auf: alle wechselnden Lasten mit dem eingegebenen Vorzeichen (Lage 1) oder umgekehrt
          (Lage 2, schwellende Lasten dann null). Beide Lagen werden ausgewertet, die Eingabe in der einen oder anderen Lage liefert
          dasselbe Ergebnis. Die Tags zeigen den größten Betrag und die Lage, in der er auftritt.
        </Explain>
      </figcaption>
    </figure>
  );
}

/** Lastbeschriftungen als Tags: von links nach rechts, jeweils in der untersten freien Reihe */
function lastTags(e: Entwurf, X: (x: number) => number) {
  const tagH = 16;
  const reihen: number[] = [];
  const tags = [...e.lasten]
    .sort((a, b) => a.x - b.x)
    .map((l) => {
      const w = l.name.length * 6.4 + 12;
      const cx = Math.min(Math.max(X(l.x), PL + w / 2), VB - PR - w / 2);
      const x0 = cx - w / 2;
      let r = reihen.findIndex((rechts) => rechts < x0 - 4);
      if (r < 0) r = reihen.length;
      reihen[r] = x0 + w;
      return { l, cx, w, r };
    });
  return { tags, reihen: Math.max(1, reihen.length), tagH };
}

const REIHE = 20;
/** Höhe der Skizze über den Diagrammen; wächst mit der Zahl der Tag-Reihen */
function skizzeHoehe(e: Entwurf, X: (x: number) => number) {
  return Math.max(SKIZZE, lastTags(e, X).reihen * REIHE + 96);
}

function Skizze({ e, X, y0 }: { e: Entwurf; X: (x: number) => number; y0: number }) {
  const { tags, reihen, tagH } = lastTags(e, X);
  const ya = y0 + reihen * REIHE + 36;
  const xs = [e.xA, e.xB, ...e.lasten.map((l) => l.x)];
  const lager = (x: number, name: string, fest: boolean) => <LagerZeichen key={name} x={X(x)} y={ya + 4} fest={fest} name={name} />;
  // Koordinatensystem: x nach rechts, y nach oben, z aus der Zeichenebene heraus
  const ox = 36;
  const oy = ya + 22;
  const momentBei = (x: number) => e.lasten.some((m) => m.art === 'moment' && Math.abs(X(m.x) - X(x)) < 3);
  const komp = einzellasten(e);
  return (
    <g>
      <g className="koordinaten">
        <line x1={ox} y1={oy} x2={ox + 34} y2={oy} stroke="var(--text)" strokeWidth={1.2} markerEnd="url(#verlauf-pfeil)" />
        <line x1={ox} y1={oy} x2={ox} y2={oy - 34} stroke="var(--text)" strokeWidth={1.2} markerEnd="url(#verlauf-pfeil)" />
        <circle cx={ox} cy={oy} r={5} fill="var(--surface)" stroke="var(--text)" strokeWidth={1.2} />
        <circle cx={ox} cy={oy} r={1.6} fill="var(--text)" />
        <text x={ox + 38} y={oy + 4} className="verlauf-name">x</text>
        <text x={ox - 4} y={oy - 38} className="verlauf-name">y</text>
        <text x={ox - 18} y={oy + 16} className="verlauf-name">z</text>
      </g>
      <line x1={X(Math.min(...xs))} x2={X(Math.max(...xs))} y1={ya} y2={ya} stroke="var(--text)" strokeWidth={3} />
      {lager(e.xA, 'A', e.festlager === 'A')}
      {lager(e.xB, 'B', e.festlager === 'B')}
      {e.lasten.map((l, i) => {
        const x = X(l.x);
        const k = komp[i];
        if (l.art === 'moment') {
          // Momentenvektor als Doppelpfeil längs der Achse (Rechte-Hand-Regel um x)
          const r = l.T >= 0 ? 1 : -1;
          const spitze = x + r * 20;
          return (
            <g key={l.id}>
              <title>{l.T >= 0 ? 'Drehmoment um +x (Rechte-Hand-Regel)' : 'Drehmoment um −x (Rechte-Hand-Regel)'}</title>
              <line x1={x - r * 4} x2={spitze - r * 4} y1={ya - 10} y2={ya - 10} stroke="var(--accent)" strokeWidth={1.6} />
              <path d={`M${spitze} ${ya - 10} l${-r * 7} -4 v8 z M${spitze - r * 6} ${ya - 10} l${-r * 7} -4 v8 z`} fill="var(--accent)" />
              <line x1={x} x2={x} y1={ya - 30} y2={ya - 14} stroke="var(--accent)" strokeWidth={0.8} />
            </g>
          );
        }
        const z = Math.abs(k.Fz) > 1e-9;
        const y = Math.abs(k.Fy) > 1e-9;
        const versatz = momentBei(l.x) ? 12 : z ? 8 : 3;
        return (
          <g key={l.id}>
            {y && k.Fy < 0 && (
              <>
                <line x1={x} x2={x} y1={ya - 30} y2={ya - versatz - 2} stroke="var(--accent)" strokeWidth={1.6} />
                <path d={`M${x} ${ya - versatz} l-4 -8 h8 z`} fill="var(--accent)" />
              </>
            )}
            {y && k.Fy > 0 && (
              <>
                <line x1={x} x2={x} y1={ya + 30} y2={ya + versatz + 2} stroke="var(--accent)" strokeWidth={1.6} />
                <path d={`M${x} ${ya + versatz} l-4 8 h8 z`} fill="var(--accent)" />
              </>
            )}
            {!(y && k.Fy < 0) && <line x1={x} x2={x} y1={ya - 30} y2={ya - versatz} stroke="var(--accent)" strokeWidth={0.8} />}
            {z && (
              <g>
                <title>{k.Fz > 0 ? 'Kraft in +z (aus der Zeichenebene heraus)' : 'Kraft in −z (in die Zeichenebene hinein)'}</title>
                <circle cx={x} cy={ya} r={6} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1.4} />
                {k.Fz > 0 ? (
                  <circle cx={x} cy={ya} r={1.8} fill="var(--accent)" />
                ) : (
                  <path d={`M${x - 3.6} ${ya - 3.6} L${x + 3.6} ${ya + 3.6} M${x - 3.6} ${ya + 3.6} L${x + 3.6} ${ya - 3.6}`} stroke="var(--accent)" strokeWidth={1.4} />
                )}
              </g>
            )}
            {Math.abs(k.Fa) > 1e-9 && (
              <path
                d={k.Fa > 0 ? `M${x + 8} ${ya - 9} h14 m0 0 l-6 -3.5 v7 z` : `M${x - 8} ${ya - 9} h-14 m0 0 l6 -3.5 v7 z`}
                stroke="var(--accent)"
                strokeWidth={1.4}
                fill="var(--accent)"
              />
            )}
          </g>
        );
      })}
      {tags.map(({ l, r }) => (
        <line key={l.id} x1={X(l.x)} x2={X(l.x)} y1={ya - 36 - r * REIHE} y2={ya - 30} stroke="var(--accent)" strokeWidth={0.8} strokeDasharray={r ? '2 2' : undefined} />
      ))}
      {tags.map(({ l, cx, w, r }) => {
        const ty = ya - 36 - tagH - r * REIHE;
        return (
          <g key={l.id}>
            <rect x={cx - w / 2} y={ty} width={w} height={tagH} rx={2} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1} />
            <text x={cx} y={ty + 11.5} textAnchor="middle" className="verlauf-last">
              {l.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Diagrammzeile(props: { zeile: Zeile; pts: { x: number; s: Schnittgroessen }[]; pts2?: { x: number; s: Schnittgroessen }[]; X: (x: number) => number; y0: number }) {
  const { zeile, pts, X, y0 } = props;
  const vals = pts.map((pt) => ({ x: pt.x, v: zeile.wert(pt.s, pt.x), lage: 1 })).filter((p) => Number.isFinite(p.v));
  const vals2 = (props.pts2 ?? []).map((pt) => ({ x: pt.x, v: zeile.wert(pt.s, pt.x), lage: 2 })).filter((p) => Number.isFinite(p.v));
  const alle = [...vals, ...vals2];
  const vmin = Math.min(0, ...alle.map((p) => p.v));
  const vmax = Math.max(0, ...alle.map((p) => p.v));
  const spanne = vmax - vmin || 1;
  // etwas Platz oberhalb und unterhalb für die Tags
  const lo = vmin - spanne * (vmin < 0 ? 0.3 : 0.06);
  const hi = vmax + spanne * (vmax > 0 ? 0.3 : 0.06);
  const Y = (v: number) => y0 + ZEILE - ((v - lo) / (hi - lo)) * ZEILE;
  const yt = ticks(lo, hi, 4).filter((v) => v >= lo && v <= hi);
  const linie = vals.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
  const linie2 = vals2.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
  const flaeche = vals.length
    ? `M${X(vals[0].x)} ${Y(0)}${vals.map((p) => `L${X(p.x).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')}L${X(vals[vals.length - 1].x)} ${Y(0)}Z`
    : '';
  const feld: Rect = { x: PL + 2, y: y0 + 2, w: VB - PL - PR - 4, h: ZEILE - 4 };

  // Extremwerte (größter positiver und kleinster negativer Wert) als Tag mit Pfeil
  const extreme: { x: number; v: number; lage: number }[] = [];
  const pmax = alle.reduce((b, p) => (p.v > b.v + 1e-9 ? p : b), { x: 0, v: 0, lage: 1 });
  const pmin = alle.reduce((b, p) => (p.v < b.v - 1e-9 ? p : b), { x: 0, v: 0, lage: 1 });
  const schwelle = spanne * 1e-6;
  if (pmax.v > schwelle) extreme.push(pmax);
  if (pmin.v < -schwelle) extreme.push(pmin);
  // die Kurven sollen nicht verdeckt werden
  const kurve = [vals.map((p) => [X(p.x), Y(p.v)] as [number, number]), vals2.map((p) => [X(p.x), Y(p.v)] as [number, number])];
  const belegt: Rect[] = extreme.map((p) => ({ x: X(p.x) - 5, y: Y(p.v) - 5, w: 10, h: 10 }));
  const tags = extreme.map((p) => {
    // gleich großer Extremwert in beiden Lagen (z. B. Torsion bei wechselndem Moment)
    const beide = vals2.length > 0 && [vals, vals2].every((reihe) => reihe.some((q) => Math.abs(q.v - p.v) <= spanne * 1e-6));
    const lage = vals2.length ? ` · Lage ${beide ? '1 und 2' : p.lage}` : '';
    const label = `${fmt(p.v, zeile.einheit === 'N' ? 0 : 1)} ${zeile.einheit}${lage}`;
    const r = platziere(label, X(p.x), Y(p.v), kurve, belegt, [], feld);
    belegt.push(r);
    return { p, r, label };
  });

  return (
    <g>
      <text x={8} y={y0 + ZEILE / 2 - 3} className="verlauf-titel">
        {zeile.titel}
      </text>
      <text x={8} y={y0 + ZEILE / 2 + 13}>in {zeile.einheit}</text>
      {yt.map((v) => (
        <g key={v}>
          <line className="grid-line" x1={PL} x2={VB - PR} y1={Y(v)} y2={Y(v)} />
          <text x={PL - 6} y={Y(v) + 4} textAnchor="end">
            {fmt(v, 3)}
          </text>
        </g>
      ))}
      <line className="axis-line" x1={PL} x2={PL} y1={y0} y2={y0 + ZEILE} />
      {!zeile.linie && <path d={flaeche} fill={zeile.farbe} fillOpacity={0.12} />}
      <line x1={PL} x2={VB - PR} y1={Y(0)} y2={Y(0)} stroke="var(--muted)" strokeWidth={1} />
      <path className="series" d={linie} stroke={zeile.farbe} />
      {linie2 && <path className="series" d={linie2} stroke={zeile.farbe} strokeDasharray="6 4" />}
      {tags.map(({ p, r, label }) => {
        const cx = X(p.x);
        const cy = Y(p.v);
        const [ax, ay] = randpunkt(r, cx, cy);
        const dx = cx - (r.x + r.w / 2);
        const dy = cy - (r.y + r.h / 2);
        const len = Math.hypot(dx, dy) || 1;
        const ex = cx - (dx / len) * 6;
        const ey = cy - (dy / len) * 6;
        return (
          <g key={label}>
            <circle className="marker" cx={cx} cy={cy} r={4.5} fill={zeile.farbe} />
            {Math.hypot(ex - ax, ey - ay) > 4 && <line className="marker-arrow" x1={ax} y1={ay} x2={ex} y2={ey} />}
            <rect className="marker-tag" x={r.x} y={r.y} width={r.w} height={r.h} rx={3} />
            <text className="marker-label" x={r.x + r.w / 2} y={r.y + r.h / 2 + 4} textAnchor="middle">
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}
