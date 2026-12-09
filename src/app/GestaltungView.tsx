/**
 * Gestaltung einer Welle: Abschnitte von links nach rechts, Skizze mit Mindestkontur und Kerbstellen.
 */
import { useId, useState, type ReactNode } from 'react';
import { KEGEL_STEIL, passfederFuer, PASSFEDER_LAENGEN, ohneNutVorschlag, kegelUebergang, profilBereich, profilAuslaufLinks, profilBeginn, abschnittsLaengeAendern, kegelWinkel, normiereKegel, neueRwdrEingabe, bohrerwinkel, bohrungsKontur, din471, kerndurchmesser, ringnut, wellenmutterSteigung, gestaltungshinweise, kontur, aussenkanten, kanteText, kantenHinweise, faseVorschlag, type Kante, type Abschnitt, type Bohrung, type Bohrungen, type AbschnittArt, type Element, type Kerbstelle, type Uebergang } from '../core';
import { AchsTitel, ticks } from './Chart';
import { fmt, fmtS } from './format';
import { Explain, Hilfe } from './help';
import { Icon } from './Icons';
import { KERB_BILD } from './Bilder';
import { DerivedBar, type Derived } from './Derived';
import { kerbLabel } from './labels';
import {
  deffAusGestaltung,
  rauheitAbschnitt,
  deffWirksam,
  dStrichFunktion,
  diMaxFunktion,
  entwurfBereich,
  gestaltungKerbstellen,
  vorabAbhilfe,
  VORAB_KNAPP,
  loeseEntwurf,
  mbFunktion,
  neueGestaltung,
  querschnittAusKerbstelle,
  querschnittListe,
  abschnittName,
  istAutoName,
  uid,
  wirksam,
  type Gestaltung,
  type Welle,
  type Querschnitt,
  lagerRadius,
} from './model';
import { lagersitz } from './lagerModel';
import { Checkbox, Field, NochEinzugeben, NumberField, SelectField } from './ui';
import { href } from './navigation';
import { RZ_TABELLE } from './tabellen';
import { cadElemente, type CadFormat } from './cad/auftrag';
export { dStrichFunktion } from './model';
import { istDynamisch, lagerMax } from './EntwurfView';
import { RwdrPanel } from './RwdrPanel';
import { HoverEtikett, tagReihen } from './skizzeTags';
import type { Befund } from './befund';
import { Ergebnis } from './ergebnis';
import { kerbTagStatus, querschnittPruefstellen, type TagStatus } from './pruefstellen';
import { mindestens, type Kriterium } from './kriterien';
import { KerbTag, TagLegende, konturFlaeche, konturPfad, LagerZeichen, Mittellinie, wellenBereich, type KonturStueck } from './wellenZeichnung';
import { AlleKlappen, Bereiche, Kopf, useEingeklappt } from './bereiche';
import { fuegeEin, Hinzufuegen, kopieName, ListenWerkzeug } from './liste';

export const ART_LABEL: Record<AbschnittArt, string> = {
  zylinder: 'Zylinder / Bund',
  lagersitz: 'Lagersitz',
  nabensitz: 'Nabensitz (Rad, Kupplung)',
  dichtung: 'Dichtungslauffläche',
  wellenende: 'Wellenende',
  gewinde: 'Gewinde (Wellenmutter)',
  kegel: 'Kegel (verbindet die Nachbarn)',
};

/** Prinzipskizze je Element für die Auswahl */
const ELEMENT_BILD: Record<Element['kind'], ReactNode> = {
  pressverband: KERB_BILD.pressverband,
  passfeder: KERB_BILD.passfeder,
  sicherungsring: KERB_BILD.rechtecknut,
  querbohrung: KERB_BILD.querbohrung,
  keilwelle: KERB_BILD.keilwelle,
  rundnut: KERB_BILD.rundnut,
  spitzkerbe: KERB_BILD.spitzkerbe,
};

const ELEMENT_LABEL: Record<Element['kind'], string> = {
  pressverband: 'Pressverband',
  passfeder: 'Passfedernut',
  sicherungsring: 'Sicherungsringnut',
  querbohrung: 'Querbohrung',
  keilwelle: 'Profilwelle',
  rundnut: 'Rundnut',
  spitzkerbe: 'Spitzkerbe',
};

/** bearbeitetes Element: aus dem Vorschlag wird eine eigene Eingabe */
function ohneVorschlagMarke(e: Element): Element {
  if (e.kind !== 'passfeder' || !e.vorschlag) return e;
  return { id: e.id, kind: e.kind, anzahl: e.anzahl, xRel: e.xRel, laenge: e.laenge };
}

function neuesElement(kind: Element['kind'], a: Abschnitt): Element {
  switch (kind) {
    case 'passfeder':
      return { id: uid(), kind, anzahl: 1, xRel: Math.min(5, a.l / 10), laenge: Math.max(1, a.l - 2 * Math.min(5, a.l / 10)) };
    case 'sicherungsring':
    {
      // Nutmaße aus DIN 471, falls der Durchmesser genormt ist
      const z = din471(a.d);
      return z ? { id: uid(), kind, xRel: Math.max(0, a.l - z.m / 2 - 1), m: z.m, t: z.t, r: z.r, norm: 'regel' } : { id: uid(), kind, xRel: Math.max(0, a.l - 3), m: 1.6, t: 1, r: 0.2 };
    }
    case 'querbohrung':
      return { id: uid(), kind, xRel: a.l / 2, dL: Math.max(1, Math.round(a.d * 0.15)) };
    case 'pressverband':
      return { id: uid(), kind, xRel: 0, laenge: a.l };
    case 'rundnut':
      return { id: uid(), kind, xRel: a.l / 2, t: Math.max(0.5, Math.round(a.d * 0.05 * 2) / 2), r: Math.max(0.5, Math.round(a.d * 0.05 * 2) / 2) };
    case 'spitzkerbe':
      return { id: uid(), kind, xRel: Math.round((a.l / 3) * 10) / 10, t: Math.max(0.5, Math.round(a.d * 0.03 * 2) / 2) };
    case 'keilwelle': {
      // Fußkreis etwa 0,88·d (übliche Zahnwellen nach DIN 5480), Profil über den ganzen Abschnitt
      const df = Math.round(a.d * 0.88 * 10) / 10;
      return { id: uid(), kind, profil: 'zahnwelle', xRel: 0, laenge: a.l, df, auslauf: 0 };
    }
  }
}

/** Prüft, ob die Welle alle Lager und Lasten des Entwurfs trägt */
function laengenHinweis(p: Welle, laenge: number): { abschnittId: string; text: string }[] {
  const e = p.entwurf;
  if (!e || !p.gestaltung?.abschnitte.length) return [];
  const xs = [e.xA, e.xB, ...e.lasten.map((l) => l.x)];
  const xMax = Math.max(...xs);
  const xMin = Math.min(...xs);
  const out: { abschnittId: string; text: string }[] = [];
  if (laenge < xMax - 1e-9) out.push({ abschnittId: '', text: `Die Welle ist ${fmt(laenge)} mm lang, im Entwurf liegen Lager oder Lasten bis x = ${fmt(xMax)} mm. Die Gestaltung ist kürzer als der Entwurf.` });
  if (xMin < -1e-9) out.push({ abschnittId: '', text: `Im Entwurf liegt eine Last bei x = ${fmt(xMin)} mm, also links vom Wellenanfang (x = 0).` });
  return out;
}

/** größter erforderlicher Durchmesser: größter Richtdurchmesser des Entwurfs bzw. größter Durchmesser der Gestaltung */
export function groessterDurchmesser(p: Welle): { d: number; quelle: 'Entwurf' | 'Gestaltung' } | undefined {
  if (p.gestaltung?.abschnitte.length) return { d: deffAusGestaltung(p.gestaltung), quelle: 'Gestaltung' };
  const ds = dStrichFunktion(p);
  if (!ds || !p.entwurf) return undefined;
  const [lo, hi] = entwurfBereich(p.entwurf);
  let m = 0;
  for (let i = 0; i <= 100; i++) m = Math.max(m, ds(lo + ((hi - lo) * i) / 100));
  return m > 0 ? { d: m, quelle: 'Entwurf' } : undefined;
}

/** Länge einer vorgeschlagenen Passfedernut: größte Vorzugslänge nach DIN 6885-1, die mit 5 mm Abstand je Seite in den Sitz passt */
export function nutVorschlagLaenge(l: number, d: number): number | undefined {
  const m = passfederFuer(d);
  if (!m) return undefined;
  const passt = PASSFEDER_LAENGEN.filter((x) => x > m.b && x <= l - 10);
  return passt.length ? passt[passt.length - 1] : undefined;
}

/** alle Hinweise der Gestaltung (Gestaltungsregeln, Kanten, Länge); Modulseite und Modulkarte nutzen dieselbe Liste */
export function gestaltungAlleHinweise(p: Welle, g: Gestaltung) {
  const laenge = g.abschnitte.reduce((s, a) => s + a.l, 0);
  return [...gestaltungshinweise(g.abschnitte, g.bohrungen), ...kantenHinweise(g.abschnitte, g.bohrungen), ...laengenHinweis(p, laenge)];
}

/** Hinweise der Gestaltung als Text, mit den Abschnitten unter d′: für Modulkarte und Bericht */
export function gestaltungHinweisTexte(p: Welle): string[] {
  const g = p.gestaltung;
  if (!g) return [];
  const d = zuDuenn(g, dStrichFunktion(p));
  return [
    ...kontur(g.abschnitte)
      .filter((s) => d.has(s.abschnitt.id))
      .map((s) => `${s.abschnitt.name}: dünner als der Richtdurchmesser d′.`),
    ...gestaltungAlleHinweise(p, g).map((h) => h.text),
  ];
}

/** Abschnitte, deren Durchmesser irgendwo unter dem Richtdurchmesser liegt */
export function zuDuenn(g: Gestaltung, dStrich: ((x: number) => number) | undefined): Set<string> {
  const out = new Set<string>();
  if (!dStrich) return out;
  for (const s of kontur(g.abschnitte)) {
    for (let i = 0; i <= 20; i++) {
      const x = s.x0 + ((s.x1 - s.x0) * i) / 20;
      if (s.abschnitt.d < dStrich(x) - 1e-6) {
        out.add(s.abschnitt.id);
        break;
      }
    }
  }
  return out;
}

/** Patch zum Anlegen einer Gestaltung (beginnt mit dem linken Wellenende) */
export function gestaltungAnlegen(p: Welle): Partial<Welle> {
  return { gestaltung: neueGestaltung(p) };
}

/** Patch zum Löschen der Gestaltung: verknüpfte Querschnitte behalten ihre zuletzt wirksamen Maße */
export function gestaltungLoeschen(p: Welle): Partial<Welle> {
  return {
    gestaltung: undefined,
    // zuletzt übernommener Wert bleibt als eigene Eingabe
    deff: deffWirksam(p),
    verbindungen: p.verbindungen?.map((v) => ({ ...v, elementId: undefined })),
    querschnitte: p.querschnitte.map((q) => {
      if (q.geoQuelle !== 'gestaltung') return q;
      const w = wirksam(p, q);
      return { ...q, d: w.d, di: w.di, notch: w.notch, x: w.x, oberflaeche: w.oberflaeche, geoQuelle: 'eigen' as const, kerbstelle: undefined };
    }),
  };
}

/** Bearbeitungsseite der Gestaltung (setzt eine vorhandene Gestaltung voraus) */
export function GestaltungSeite(props: {
  p: Welle;
  set: (patch: Partial<Welle>) => void;
  onQuerschnittAnlegen: (qs: Querschnitt[]) => void;
  onQuerschnittOeffnen: (id: string) => void;
}) {
  const { p, set } = props;
  const g = p.gestaltung!;
  const setG = (neu: Gestaltung) => set({ gestaltung: neu });
  const setAbschnitte = (abschnitte: Abschnitt[]) => setG({ ...g, abschnitte: normiereKegel(abschnitte) });
  const ks = gestaltungKerbstellen(p);
  const stellen = kerbTagStatus(p);
  const dStrich = dStrichFunktion(p);
  const diMax = diMaxFunktion(p);
  const duenn = zuDuenn(g, dStrich);
  const laenge = g.abschnitte.reduce((s, a) => s + a.l, 0);
  const hinweise = gestaltungAlleHinweise(p, g);
  const kanten = aussenkanten(g.abschnitte);

  return (
    <section className="card">
        <div>
          <Bereiche schluessel="gestaltung">
          <Explain title="So funktioniert die Gestaltung">
            Die Welle wird von links nach rechts aus Abschnitten zusammengesetzt. Jeder Abschnitt hat einen Durchmesser, eine Länge
            und einen Übergang zum rechten Nachbarn. Die Lage x ergibt sich aus den Längen und beginnt am linken Wellenende, so wie im
            Entwurf. Aus Übergängen und Elementen (Nuten, Bohrungen, Pressverbände) leitet das Tool die Kerbstellen ab, die
            nachgewiesen werden sollten. Liegt ein Entwurf vor, zeigt die Skizze die Mindestkontur d′/2 (bei Bohrungen auch die
            größte Bohrung di′max/2) und rechnet jede Kerbstelle und die am höchsten beanspruchte glatte Stelle jedes Abschnitts
            vorläufig mit den Standardwerten durch. Die vorläufige Sicherheit steht am Abschnitt; verbindlich ist erst der Nachweis.
          </Explain>

          <WellenSkizze p={p} g={g} duenn={duenn} dStrich={dStrich} diMax={diMax} />
          <CadLeiste name={p.name} g={g} onKantenFasen={() => setAbschnitte(kantenFasen(g.abschnitte, g.bohrungen))} />

          <Kopf id="aussen" titel="Außenkontur" info={`${g.abschnitte.length} Abschnitte · L = ${fmt(laenge)} mm`} />
          <AlleKlappen keys={g.abschnitte.map((a) => `abschnitt:${a.id}`)} />
          {kontur(g.abschnitte).map((s, i) => (
            <AbschnittZeile
              key={s.abschnitt.id}
              a={s.abschnitt}
              x0={s.x0}
              wellenLaenge={laenge}
              dl={s.dl}
              dr={s.dr}
              info={abschnittInfo(p, s.abschnitt)}
              dStrichMax={dStrichMax(s.x0, s.x0 + s.abschnitt.l, dStrich)}
              kerben={stellen.filter((st) => st.k.abschnittId === s.abschnitt.id)}
              Smin={p.nachweis.Smin}
              hinweise={hinweise.filter((h) => h.abschnittId === s.abschnitt.id).map((h) => h.text)}
              letzter={i === g.abschnitte.length - 1}
              duenn={duenn.has(s.abschnitt.id)}
              onChange={(neu) => setAbschnitte(g.abschnitte.map((x) => (x.id === neu.id ? neu : x)))}
              onRemove={() => setAbschnitte(g.abschnitte.filter((x) => x.id !== s.abschnitt.id))}
              onMove={(dir) => {
                const list = [...g.abschnitte];
                const j = i + dir;
                if (j < 0 || j >= list.length) return;
                [list[i], list[j]] = [list[j], list[i]];
                setAbschnitte(list);
              }}
              onDuplizieren={() => setAbschnitte(fuegeEin(g.abschnitte, i, { ...structuredClone(s.abschnitt), id: uid(), name: kopieName(s.abschnitt.name) }))}
              onInsert={() => {
                const a = s.abschnitt;
                const neu: Abschnitt = { id: uid(), art: 'zylinder', name: abschnittName('zylinder', g.abschnitte), d: a.d, l: 20, elemente: [], uebergang: { kind: 'absatz', r: a.uebergang.r } };
                setAbschnitte([...g.abschnitte.slice(0, i + 1), neu, ...g.abschnitte.slice(i + 1)]);
              }}
              naechster={g.abschnitte[i + 1]}
              kanteLinks={kanten.get(s.abschnitt.id)?.links ?? false}
              kanteRechts={kanten.get(s.abschnitt.id)?.rechts ?? false}
              onKegel={(an, u) => {
                const liste = u ? g.abschnitte.map((x) => (x.id === s.abschnitt.id ? { ...x, uebergang: u } : x)) : g.abschnitte;
                setAbschnitte(kegelUebergang(liste, i, an, { id: uid(), name: abschnittName('kegel', liste) }));
              }}
              first={i === 0}
              alle={g.abschnitte}
              drehzahl={p.drehzahl}
              grunddaten={href(p.id, 'grunddaten')}
            />
          ))}

          <Hinzufuegen
            quelle="aus der Lagerung"
            vorschlaege={(['A', 'B'] as const)
              .filter((k) => p.lagerung && !lagersitz(p, k))
              .map((k) => {
                const lg = p.lagerung![k];
                return {
                  key: k,
                  label: `Lagersitz für Lager ${k} (Ø${fmt(lg.d)}${lg.B ? ` × ${fmt(lg.B)}` : ''})`,
                  title: 'Lagersitz mit Bohrung und Breite des Lagers rechts anfügen',
                  onClick: () =>
                    setAbschnitte([
                      ...g.abschnitte,
                      { id: uid(), art: 'lagersitz', lagerstelle: k, name: `Lagersitz ${k}`, d: lg.d, l: lg.B || 20, elemente: [], uebergang: { kind: 'absatz', r: lagerRadius(lg.d) } },
                    ]),
                };
              })}
            frei={[
              {
                key: 'abschnitt',
                label: g.abschnitte.length ? 'Abschnitt rechts anfügen' : 'Ersten Abschnitt anlegen',
                onClick: () => {
                  const last = g.abschnitte[g.abschnitte.length - 1];
                  const d = last?.d ?? 40;
                  setAbschnitte([
                    ...g.abschnitte,
                    { id: uid(), art: g.abschnitte.length ? 'zylinder' : 'wellenende', name: abschnittName(g.abschnitte.length ? 'zylinder' : 'wellenende', g.abschnitte), d, l: 20, elemente: [], uebergang: { kind: 'absatz', r: Math.max(0.5, Math.ceil(d / 10) / 2) } },
                  ]);
                },
              },
            ]}
          />

          <Kopf id="innen" titel="Innenkontur" info={g.bohrungen?.links || g.bohrungen?.rechts ? 'Bohrungen' : 'Vollwelle'} />
          <BohrungenEditor g={g} laenge={laenge} diMax={diMax} onChange={(bohrungen) => setG({ ...g, bohrungen })} />

          <NochEinzugeben meldungen={hinweise.filter((h) => !h.abschnittId).map((h) => h.text)} />

          <Kopf titel="Kerbstellen" info={`${ks.length} Kerbstellen${stellen.length > ks.length ? ` · ${stellen.length - ks.length} glatte Stellen` : ''}`} />
          <Kerbstellen p={p} onAnlegen={props.onQuerschnittAnlegen} onOeffnen={props.onQuerschnittOeffnen} />

          <Kopf titel="Ergebnis" />
          <Ergebnis kriterien={vorabKriterien(p)} befunde={[...vorabBefunde(p), ...gestaltungBefunde(p, g, duenn, dStrich), ...bohrungBefunde(p, g, diMax)]} berechnet={<DerivedBar items={gestaltungItems(p, g, ks, duenn)} />} />
          </Bereiche>
        </div>
    </section>
  );
}

/** berechnete Größen der Gestaltung für die Zusammenfassung */
function gestaltungItems(p: Welle, g: Gestaltung, ks: Kerbstelle[], duenn: Set<string>): Derived[] {
  const laenge = g.abschnitte.reduce((s, a) => s + a.l, 0);
  const hohl = !!(g.bohrungen?.links || g.bohrungen?.rechts);
  return [
    { key: 'l', sym: 'L', wert: laenge, digits: 1, einheit: 'mm', formel: 'Σ l', info: 'Gesamtlänge der Welle' },
    { key: 'd', sym: <>d<sub>max</sub></>, wert: deffAusGestaltung(g), einheit: 'mm', info: <>größter Durchmesser, Vorschlag für d<sub>eff</sub></> },
    { key: 'k', sym: 'Kerbstellen', wert: String(ks.length), info: `davon ${p.querschnitte.filter((q) => q.geoQuelle === 'gestaltung' && ks.some((k) => k.id === q.kerbstelle)).length} mit Querschnitt` },
    ...(p.entwurf ? [{ key: 'u', sym: <>Abschnitte &lt; d′</>, wert: String(duenn.size), info: 'Abschnitte, die irgendwo dünner als der Richtdurchmesser aus dem Entwurf sind' }] : []),
    ...(hohl ? [{ key: 'h', sym: 'Hohlwelle', wert: 'ja', info: 'Bohrungen von den Wellenenden' }] : []),
  ];
}

function BohrungenEditor({ g, laenge, diMax, onChange }: { g: Gestaltung; laenge: number; diMax?: (x: number) => number; onChange: (b: Bohrungen) => void }) {
  const b = g.bohrungen ?? {};
  const dKlein = Math.min(...g.abschnitte.map((a) => a.d), 40);
  const seite = (key: 'links' | 'rechts', titel: string) => {
    const bo = b[key];
    const setBo = (neu: Bohrung | undefined) => onChange({ ...b, [key]: neu });
    return (
      <div className="entwurf-last">
        <div className="entwurf-last-head">
          <Checkbox
            label={titel}
            checked={!!bo}
            onChange={(v) => setBo(v ? { stufen: [{ di: Math.max(1, Math.round(dKlein * 0.4)), tiefe: Math.round(Math.min(laenge, 40)) }], grund: 'spitze', winkel: 118 } : undefined)}
          />
        </div>
        {bo && (
          <>
            {bo.stufen.map((st, j) => {
              const t0 = bo.stufen.slice(0, j).reduce((sum, x) => sum + x.tiefe, 0);
              const m = diMax ? stufeDiMax(diMax, key, laenge, t0, st.tiefe) : undefined;
              const zuGross = m !== undefined && st.di > m + 1e-6;
              return (
              <div className="grid three" key={j}>
                <NumberField
                  label={<>Stufe {j + 1}: Innendurchmesser d<sub>i</sub>{m !== undefined ? <span className={zuGross ? 'label-zusatz error' : 'label-zusatz'}> d<sub>i</sub>′<sub>max</sub> = {fmt(m, 1)}</span> : null}</>}
                  unit="mm"
                  value={st.di}
                  min={0}
                  onChange={(di) => setBo({ ...bo, stufen: bo.stufen.map((x, k) => (k === j ? { ...x, di } : x)) })}
                  hint={<Hilfe was="Durchmesser der Bohrung in dieser Stufe." wofuer={<>Querschnittswerte an jeder Stelle. d<sub>i</sub>′<sub>max</sub>: größte Bohrung nach der Überschlagsrechnung des Entwurfs (wie d′, nur innen); maßgebend ist die vorläufige Sicherheit.</>} />}
                />
                <NumberField label="Tiefe der Stufe" unit="mm" value={st.tiefe} min={0} onChange={(tiefe) => setBo({ ...bo, stufen: bo.stufen.map((x, k) => (k === j ? { ...x, tiefe } : x)) })} hint={j === 0 ? `ab dem ${key === 'links' ? 'linken' : 'rechten'} Wellenende` : 'anschließend an die vorige Stufe'} />
                {bo.stufen.length > 1 ? (
                  <div className="field stufe-weg">
                    <button className="danger" onClick={() => setBo({ ...bo, stufen: bo.stufen.filter((_, k) => k !== j) })}><Icon name="trash" /> Stufe entfernen</button>
                  </div>
                ) : <div />}
              </div>
              );
            })}
            <div className="grid three">
              <SelectField
                label="Bohrungsgrund"
                value={String(bohrerwinkel(bo) ?? 'flach')}
                options={[
                  ...[90, 118, 120, 130, 135, 140].map((w) => ({ value: String(w), label: `Bohrerspitze ${w}°` })),
                  { value: 'flach', label: 'eben (oder Durchgangsbohrung)' },
                ]}
                onChange={(v) => setBo(v === 'flach' ? { ...bo, grund: 'flach', winkel: undefined } : { ...bo, grund: 'spitze', winkel: Number(v) })}
                hint={<Hilfe was="Form des Bohrungsgrunds." woher="Spitzenwinkel des Bohrers, meist 118°; eben bei Senker oder Durchgangsbohrung." wofuer="Mit Bohrerspitze sind auch die Absätze zwischen den Stufen kegelig." />}
              />
            </div>
            <div className="actions element-actions">
              <button onClick={() => { const l = bo.stufen[bo.stufen.length - 1]; setBo({ ...bo, stufen: [...bo.stufen, { di: Math.max(1, Math.round(l.di * 0.7)), tiefe: 20 }] }); }}>
                <Icon name="plus" /> Stufe anfügen
              </button>
              <button onClick={() => setBo({ ...bo, stufen: [{ di: bo.stufen[0].di, tiefe: laenge }], grund: 'flach' })}>
                Durchgangsbohrung
              </button>
            </div>
          </>
        )}
      </div>
    );
  };
  return (
    <>
      <Explain title="Hohlwellen nach DIN 743">
        Die Bohrung geht in die Widerstandsmomente W<sub>b</sub> und W<sub>t</sub> des Nachweises ein (DIN 743-1). Die Formzahlen und
        Kerbwirkungszahlen der DIN 743-2 gelten für Hohlwellen nur, solange die Bohrung die äußere Kerbe nicht beeinflusst. Als
        Orientierung nennt die Norm für Umlaufkerben (D − d<sub>i</sub>)/(2t) ≥ 3; das Tool prüft das an jedem Absatz. Absätze in der
        Bohrung und der Bohrungsgrund sind innere Kerben, die DIN 743 nicht erfasst. Bohrungen sind nur von den Wellenenden aus
        möglich, so kann kein hohler Abschnitt mitten in einer Vollwelle entstehen.
      </Explain>
      {seite('links', 'Bohrung vom linken Wellenende')}
      {seite('rechts', 'Bohrung vom rechten Wellenende')}
    </>
  );
}

/** Kerbstellen und knappe glatte Stellen mit vorläufigen Sicherheiten; Querschnitt anlegen oder öffnen */
function Kerbstellen(props: { p: Welle; onAnlegen: (qs: Querschnitt[]) => void; onOeffnen: (id: string) => void }) {
  const { p } = props;
  const stellen = kerbTagStatus(p);
  const frei = stellen.filter((st) => !st.q);
  const mb = mbFunktion(p);
  const hohl = stellen.some((st) => st.k.di > 0);
  if (stellen.length === 0) return <p className="hint">Keine Kerbstellen: Die Welle hat keine Übergänge und keine Elemente.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Nr.</th>
            <th>Stelle</th>
            <th>Kerbform</th>
            <th className="num">x in mm</th>
            <th className="num">d in mm</th>
            {hohl && <th className="num">d<sub>i</sub> in mm</th>}
            {mb && <th className="num">M<sub>b</sub> in Nm</th>}
            {p.entwurf && <th className="num" title="vorläufige Sicherheit gegen Ermüdung mit Entwurfslasten und Standardwerten">S<sub>D</sub> vorab</th>}
            {p.entwurf && <th className="num" title="vorläufige Sicherheit gegen bleibende Verformung mit Entwurfslasten und Standardwerten">S<sub>F</sub> vorab</th>}
            <th>Querschnitt</th>
          </tr>
        </thead>
        <tbody>
          {stellen.map((st) => {
            const k = st.k;
            const zeile = st.status === 'nicht' ? 'zeile-nicht' : st.status === 'kritisch' ? 'zeile-kritisch' : undefined;
            return (
              <tr key={k.id} className={zeile}>
                <td><span className={`k-tag ${st.tag}`}>{st.kennung}</span></td>
                <td>
                  {k.name}
                  {st.nichtAbgedeckt.length > 0 && <div className="hint na-text" title={st.nichtAbgedeckt.join(' ')}>nicht abgedeckt: {st.nichtAbgedeckt[0]}</div>}
                </td>
                <td>{k.art === 'glatt' ? 'ohne Kerbe' : k.art === 'bohrung' ? 'innere Kerbe' : kerbLabel(k.notch.kind)}</td>
                <td className="num">{fmt(k.x, 1)}</td>
                <td className="num">{fmt(k.d)}</td>
                {hohl && <td className="num">{k.di > 0 ? fmt(k.di) : '–'}</td>}
                {mb && <td className="num">{fmt(mb(k.x), 1)}</td>}
                {p.entwurf && <td className={st.massgebend === 'D' ? 'num massgebend-wert' : 'num'}>{st.SD !== undefined ? fmtS(st.SD) : '–'}</td>}
                {p.entwurf && <td className={st.massgebend === 'F' ? 'num massgebend-wert' : 'num'}>{st.SF !== undefined ? fmtS(st.SF) : '–'}</td>}
                <td>
                  {st.q ? (
                    <button className="link" onClick={() => props.onOeffnen(st.q!.id)}>
                      <Icon name="oeffnen" /> Querschnitt öffnen
                    </button>
                  ) : (
                    <button onClick={() => props.onAnlegen([querschnittAusKerbstelle(p, k, p.querschnitte.length + 1)])}>
                      <Icon name="plus" /> Querschnitt anlegen
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {p.entwurf && (
        <p className="hint">
          Vorab: Lasten aus dem Entwurf, Rauheit nach Art und die übrigen Standardwerte. Glatte Stellen (G) stehen nur hier, wenn ihre
          Sicherheit unter {fmt(VORAB_KNAPP)}·S<sub>min</sub> liegt; innere Kerben der Bohrung schon früher, weil DIN 743 sie nicht erfasst.
        </p>
      )}
      {frei.length > 1 && (
        <div className="fold-actions">
          <button onClick={() => props.onAnlegen(frei.map((st, n) => querschnittAusKerbstelle(p, st.k, p.querschnitte.length + 1 + n)))}>
            <Icon name="plus" /> Für alle {frei.length} offenen Stellen Querschnitte anlegen
          </button>
        </div>
      )}
    </div>
  );
}

/** kleinste vorläufige Sicherheit einer Liste von Stellen als Chip (Abschnittskopf) */
function VorabChip({ stellen }: { stellen: ReturnType<typeof kerbTagStatus> }) {
  const mit = stellen.filter((st) => st.s !== undefined);
  if (!mit.length) return null;
  const m = mit.reduce((a, b) => (b.s! < a.s! ? b : a));
  const na = mit.some((st) => st.nichtAbgedeckt.length);
  const klasse = m.status === 'nicht' || (m.status === 'angelegt' && m.tag === 'nicht') ? 'vorab-nicht' : na ? 'vorab-na' : m.status === 'kritisch' ? 'kritisch' : '';
  const titel = `vorläufige Sicherheit (Entwurfslasten, Standardwerte), maßgebend ${m.kennung}: S_D = ${fmtS(m.SD!)}, S_F = ${fmtS(m.SF!)}${na ? ' · teilweise nicht von DIN 743 abgedeckt' : ''}`;
  return <span className={`vorab-chip ${klasse}`} title={titel}>S vorab {fmtS(m.s!)} · {m.kennung}</span>;
}

/** Ergebniszeile der Gestaltung: kleinste vorläufige Sicherheit, nie „erfüllt“, weil Standardwerte und Vorprüfung */
function vorabKriterien(p: Welle): Kriterium[] {
  const mit = kerbTagStatus(p).filter((st) => st.s !== undefined);
  if (!mit.length) return [];
  const m = mit.reduce((a, b) => (b.s! < a.s! ? b : a));
  const k = mindestens(`Vorläufige Sicherheit, maßgebend ${m.kennung}`, m.s!, p.nachweis.Smin, { sicherheit: true, quelle: 'Vorprüfung mit Entwurfslasten und Standardwerten (DIN 743-1)' });
  return [{ ...k, vorbehalt: true }];
}

/** Befund: Stellen, deren vorläufige Sicherheit nicht reicht, mit dem, was hilft */
function vorabBefunde(p: Welle): Befund[] {
  const Smin = p.nachweis.Smin;
  const out: Befund[] = [];
  const zuKlein = kerbTagStatus(p).filter((st) => st.s !== undefined && st.s < Smin);
  if (zuKlein.length) {
    out.push({
      titel: <>Vorläufige Sicherheit unter S<sub>min</sub> = {fmt(Smin)}</>,
      vergleich: <>{zuKlein.length === 1 ? 'eine Stelle' : `${zuKlein.length} Stellen`}</>,
      ursachen: zuKlein.map((st) => {
        const h = vorabAbhilfe(p, st);
        const r = st.k.notch.kind === 'absatz' || st.k.notch.kind === 'freistich' || st.k.notch.kind === 'rundnut' ? st.k.notch.r : undefined;
        return (
          <>
            {st.kennung} {st.k.name}: S<sub>{st.massgebend === 'F' ? 'F' : 'D'}</sub> = {fmtS(st.s!)} bei d = {fmt(st.k.d)} mm.
            {h.d !== undefined ? <> Reicht ab d ≈ {fmt(h.d, 1)} mm</> : <> Auch mit dreifachem d nicht erreichbar</>}
            {h.r !== undefined && r !== undefined && h.r > r ? <> oder mit r ≈ {fmt(h.r, 1)} mm statt {fmt(r)} mm</> : null}.
          </>
        );
      }),
      hilfen: [
        <>Durchmesser vergrößern, Übergangsradien vergrößern oder die Kerbe an eine weniger belastete Stelle legen.</>,
        <>Werkstoff mit höherer Festigkeit wählen (Grunddaten).</>,
        <>Die Werte sind vorläufig; im Nachweis lassen sich die Standardwerte (Rauheit, Lastfall …) genauer angeben.</>,
      ],
    });
  }
  const na = kerbTagStatus(p).filter((st) => st.nichtAbgedeckt.length);
  if (na.length) {
    out.push({
      titel: <>Von DIN 743 nicht abgedeckt</>,
      vergleich: <>{na.length === 1 ? 'eine Stelle' : `${na.length} Stellen`}</>,
      ursachen: na.map((st) => <>{st.kennung} {st.k.name}: {st.nichtAbgedeckt.join(' ')}</>),
      hilfen: [
        <>Die gerechnete Sicherheit ist hier nur ein Anhalt. Genauer z. B. mit FEM (Formzahlen als eigene Kerbe in den Nachweis übernehmen) oder mit Versuchen.</>,
        <>Oder die Gestaltung so ändern, dass die Stelle in den Geltungsbereich fällt (z. B. dickere Wand, Bohrung kürzer oder kleiner).</>,
      ],
    });
  }
  return out;
}

/** Befund: Bohrung größer als di′max aus dem Entwurf */
function bohrungBefunde(p: Welle, g: Gestaltung, diMax?: (x: number) => number): Befund[] {
  if (!diMax || !p.entwurf) return [];
  const laenge = g.abschnitte.reduce((s, a) => s + a.l, 0);
  const zuGross: { seite: string; i: number; di: number; max: number }[] = [];
  for (const seite of ['links', 'rechts'] as const) {
    const b = g.bohrungen?.[seite];
    if (!b) continue;
    let t = 0;
    b.stufen.forEach((st, i) => {
      const m = stufeDiMax(diMax, seite, laenge, t, st.tiefe);
      if (st.di > m + 1e-6) zuGross.push({ seite, i, di: st.di, max: m });
      t += st.tiefe;
    });
  }
  if (!zuGross.length) return [];
  return [
    {
      titel: <>Bohrung größer als d<sub>i</sub>′<sub>max</sub></>,
      vergleich: <>{zuGross.length === 1 ? 'eine Stufe' : `${zuGross.length} Stufen`}</>,
      ursachen: [
        ...zuGross.map((z) => (
          <>
            Bohrung {z.seite}, Stufe {z.i + 1}: d<sub>i</sub> = {fmt(z.di)} mm, zulässig bis etwa {fmt(z.max, 1)} mm.
          </>
        )),
        <>d<sub>i</sub>′<sub>max</sub> ist die größte Bohrung, bei der die Nennspannung aus Biegung und Torsion gerade σ<sub>bW</sub>/S mit S = {fmt(p.entwurf.SD)} erreicht (wie d′, überschlägig).</>,
      ],
      hilfen: [<>Bohrung kleiner oder kürzer machen oder den Außendurchmesser dort vergrößern.</>, <>d<sub>i</sub>′<sub>max</sub> ist ein Richtwert; maßgebend ist die vorläufige Sicherheit bzw. der Nachweis.</>],
    },
  ];
}

/** kleinstes di′max über eine Bohrungsstufe (Tiefe t0 … t0 + tiefe vom Wellenende) */
function stufeDiMax(diMax: (x: number) => number, seite: 'links' | 'rechts', laenge: number, t0: number, tiefe: number): number {
  let m = Infinity;
  for (let j = 0; j <= 20; j++) {
    const t = Math.min(laenge, t0 + (tiefe * j) / 20);
    m = Math.min(m, diMax(seite === 'links' ? t : laenge - t));
  }
  return m;
}

function AbschnittZeile(props: {
  a: Abschnitt;
  x0: number;
  wellenLaenge: number;
  dl: number;
  dr: number;
  letzter: boolean;
  first: boolean;
  duenn: boolean;
  onChange: (a: Abschnitt) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  onInsert: () => void;
  onDuplizieren: () => void;
  /** rechter Nachbar */
  naechster?: Abschnitt;
  /** Außenkante links bzw. rechts (Wellenende oder dünnerer Nachbar): dort sind Fase oder Radius möglich */
  kanteLinks: boolean;
  kanteRechts: boolean;
  /** schrägen Übergang (Kegel) zum rechten Nachbarn einfügen oder entfernen */
  onKegel: (an: boolean, u?: Uebergang) => void;
  alle: Abschnitt[];
  info?: ReactNode;
  dStrichMax?: number;
  kerben: ReturnType<typeof kerbTagStatus>;
  Smin: number;
  hinweise: string[];
  drehzahl?: number;
  grunddaten: string;
}) {
  const { a } = props;
  const [zu, umschalten] = useEingeklappt(`abschnitt:${a.id}`);
  const kegel = a.art === 'kegel';
  const winkel = kegelWinkel(props.dl, props.dr, a.l);
  const steil = kegel && props.dl !== props.dr && winkel > KEGEL_STEIL;
  const naechsterKegel = props.naechster?.art === 'kegel';
  const kegelMoeglich = !kegel && !!props.naechster && props.naechster.d !== a.d;
  const artWechsel = (art: AbschnittArt) => {
    const patch: Partial<Abschnitt> = { art };
    if (art === 'gewinde') patch.gewinde = a.gewinde ?? { P: wellenmutterSteigung(a.d), laengsnut: true };
    if (art === 'dichtung') patch.rwdr = a.rwdr ?? neueRwdrEingabe(a.d);
    if (istAutoName(a.name)) patch.name = abschnittName(art, props.alle, a.id);
    // Vorschlag je Art: Nabensitz mit Passfedernut, falls noch keine Verbindung angelegt ist; ein unbearbeiteter
    // Vorschlag verschwindet wieder, wenn der Abschnitt kein Nabensitz mehr ist
    const vl = nutVorschlagLaenge(a.l, a.d);
    if (art === 'nabensitz' && !a.elemente.some((e) => e.kind === 'passfeder' || e.kind === 'keilwelle' || e.kind === 'pressverband') && vl)
      patch.elemente = [...a.elemente, { id: uid(), kind: 'passfeder', anzahl: 1, xRel: 5, laenge: vl, vorschlag: true }];
    if (art !== 'nabensitz') patch.elemente = ohneNutVorschlag(a.elemente);
    set(patch);
  };
  const set = (patch: Partial<Abschnitt>) => {
    // ein unbearbeiteter Nutvorschlag folgt Länge und Durchmesser des Abschnitts
    const neu = { ...a, ...patch };
    if ((patch.l !== undefined || patch.d !== undefined) && !patch.elemente) {
      const vl = nutVorschlagLaenge(neu.l, neu.d);
      neu.elemente = neu.elemente.flatMap((e) => (e.kind === 'passfeder' && e.vorschlag ? (vl ? [{ ...e, xRel: 5, laenge: vl }] : []) : [e]));
    }
    props.onChange(neu);
  };
  const setU = (u: Uebergang) => set({ uebergang: u });
  const setEl = (j: number, e: Element) => set({ elemente: a.elemente.map((x, k) => (k === j ? ohneVorschlagMarke(e) : x)) });
  return (
    <div className={['entwurf-last abschnitt', props.duenn ? 'duenn' : '', zu ? 'zu' : ''].filter(Boolean).join(' ')}>
      <div className="entwurf-last-head">
        <span className="badge open">x = {fmt(props.x0, 1)} … {fmt(props.x0 + a.l, 1)}</span>
        <input className="entwurf-last-name" aria-label="Bezeichnung" value={a.name} onChange={(ev) => set({ name: ev.target.value })} />
        {props.kerben.map((st) => (
          <span key={st.k.id} className={`k-tag ${st.tag as TagStatus}`} title={`${st.k.name}${st.s !== undefined ? ` · S vorab ${fmtS(st.s)}` : ''}`}>{st.kennung}</span>
        ))}
        <VorabChip stellen={props.kerben} />
        {props.duenn && <span className="badge fail">dünner als d′</span>}
        {props.info}
        {zu && <span className="listen-kurz">{ART_LABEL[a.art]} · d = {kegel ? `${fmt(props.dl)} → ${fmt(props.dr)}` : fmt(a.d)} mm · l = {fmt(a.l)} mm</span>}
        <ListenWerkzeug
          was="Abschnitt"
          waagrecht
          i={props.first ? 0 : 1}
          n={props.letzter ? (props.first ? 1 : 2) : 3}
          onVerschieben={props.onMove}
          onEinfuegen={props.onInsert}
          onDuplizieren={props.onDuplizieren}
          zu={zu}
          onEinklappen={umschalten}
          onLoeschen={props.onRemove}
        />
      </div>
      {!zu && (<>
      <div className="grid three">
        <SelectField
          label="Art"
          value={a.art}
          options={(Object.keys(ART_LABEL) as AbschnittArt[])
            // ein Wellenende gibt es nur am Anfang oder Ende der Welle
            .filter((v) => v !== 'wellenende' || props.first || props.letzter || a.art === 'wellenende')
            // ein Kegel verbindet zwei Nachbarn
            .filter((v) => v !== 'kegel' || !(props.first || props.letzter) || a.art === 'kegel')
            .map((v) => ({ value: v, label: ART_LABEL[v] }))}
          onChange={artWechsel}
          hint={<Hilfe was="Funktion des Abschnitts." wofuer="Rauheitsvorschlag im Nachweis und Verknüpfung mit Lager, Nabe oder Dichtung." />}
        />
        {a.art === 'lagersitz' && (
          <SelectField
            label="Lagerstelle"
            value={a.lagerstelle ?? ''}
            options={[
              { value: '', label: 'automatisch' },
              { value: 'A', label: 'Lager A' },
              { value: 'B', label: 'Lager B' },
            ]}
            onChange={(v) => set({ lagerstelle: v || undefined })}
            hint={<Hilfe was="Welches Lager hier sitzt." woher="Automatisch: nach der Lage im Entwurf, ohne Entwurf der erste Lagersitz A und der letzte B." wofuer="Lagerbohrung und Breite in der Lagerung." />}
          />
        )}
        <NumberField label="Länge l" unit="mm" value={a.l} min={0} onChange={(l) => props.onChange(abschnittsLaengeAendern(a, l, props.x0, props.wellenLaenge))} hint={<Hilfe woher={a.art === 'lagersitz' ? 'Lagerbreite B aus dem Katalog.' : a.art === 'nabensitz' ? 'Nabenbreite des Rads oder der Kupplung, meist etwas länger als die Nabe.' : 'Konstruktion; Lagerabstände und Lastlagen aus dem Entwurf.'} />} />
        {kegel ? (
          <Field label="Durchmesser" hint={<Hilfe was="Der Kegel verbindet den linken und rechten Nachbarn geradlinig." wofuer={`Bis ${KEGEL_STEIL}° halbem Kegelwinkel ohne Kerbwirkung; steiler zählt er als Absatz mit dem Radius am kleinen Ende.`} />}>
            {(id) => <input id={id} readOnly value={`Ø${fmt(props.dl)} → Ø${fmt(props.dr)} mm · α/2 = ${fmt(winkel, 1)}°`} />}
          </Field>
        ) : (
        <NumberField
          label={<>Durchmesser d{props.dStrichMax ? <span className="label-zusatz"> d′<sub>max</sub> = {fmt(props.dStrichMax, 1)}</span> : null}</>}
          unit="mm"
          value={a.d}
          min={0}
          onChange={(d) => set({ d })}
          hint={<Hilfe woher={a.art === 'lagersitz' ? 'Lagerbohrung; ab 20 mm in Schritten von 5 mm.' : a.art === 'dichtung' ? 'Wellendurchmesser d₁ des Dichtrings nach DIN 3760.' : 'Mindestens d′ aus dem Entwurf, auf ein Normmaß aufgerundet; Absätze für Anlageschultern etwa 10 % größer.'} />}
        />
        )}
        {!kegel && (
          <NumberField
            label={<>Rautiefe R<sub>z</sub></>}
            unit="µm"
            value={rauheitAbschnitt(a)}
            min={0}
            onChange={(Rz) => set({ Rz })}
            tabelle={RZ_TABELLE}
            standard={{ aktiv: a.Rz === undefined, ok: () => set({ Rz: rauheitAbschnitt(a) }) }}
            hint={<Hilfe was="Gemittelte Rautiefe der Oberfläche dieses Abschnitts, auch im Kerbgrund seiner Übergänge und Nuten." woher="Zeichnung; ohne Angabe übliche Rauheit nach Art (Lager- und Dichtungssitz geschliffen, Nabensitz feingedreht, sonst geschlichtet)." wofuer="Rauheitsfaktor im Nachweis und Glättung beim Pressverband." />}
          />
        )}
        {kegel && steil && (
          <NumberField label="Radius r (kleines Ende)" unit="mm" value={a.uebergang.r} min={0} onChange={(r) => setU({ kind: 'absatz', r })} hint={<Hilfe was={`Steiler Kegel (α/2 > ${KEGEL_STEIL}°): wird wie ein Absatz mit diesem Radius nachgewiesen.`} woher="Richtwert d/20 bis d/10 (Roloff/Matek)." />} />
        )}
        {!kegel && (!props.letzter || props.first) && (
          <>
            <SelectField
              label="Übergang nach rechts"
              value={(naechsterKegel ? 'kegel' : a.uebergang.kind) as Uebergang['kind'] | 'kegel'}
              options={[
                { value: 'absatz' as const, label: 'Absatz mit Radius' },
                { value: 'freistich' as const, label: 'Absatz mit Freistich' },
                ...(naechsterKegel || kegelMoeglich ? [{ value: 'kegel' as const, label: 'Schräg (Kegel)' }] : []),
              ]}
              onChange={(kind) => {
                if (kind === 'kegel') return props.onKegel(true);
                const u: Uebergang = kind === 'absatz' ? { kind, r: a.uebergang.r } : { kind: 'freistich', r: a.uebergang.r, t: a.uebergang.kind === 'freistich' ? a.uebergang.t : 0.3 };
                if (naechsterKegel) props.onKegel(false, u);
                else setU(u);
              }}
              hint={<Hilfe was="Form des Übergangs zum rechten Nachbarn; nur wirksam, wenn sich der Durchmesser ändert." woher={`Freistich (DIN 509), wenn eine geschliffene Fläche bis an die Schulter reicht, z. B. am Lagersitz. Schräg: fügt einen Kegel als eigenen Abschnitt ein, so lang, dass er mit α/2 ≤ ${KEGEL_STEIL}° kerbfrei bleibt; die Länge geht einem angrenzenden Zylinder ab.`} wofuer="Kerbform und Formzahl im Nachweis. Ein Kegel hat keine Anlageschulter." />}
            />
            {!naechsterKegel && <NumberField label="Übergangsradius r" unit="mm" value={a.uebergang.r} min={0} onChange={(r) => setU({ ...a.uebergang, r })} hint={<Hilfe woher="Richtwert d/20 bis d/10 (Roloff/Matek), höchstens die Absatzhöhe (D − d)/2. Am Lagersitz kleiner als der Kantenabstand r_s des Lagers (Katalog)." wofuer="Je größer der Radius, desto kleiner die Kerbwirkung." />} />}
            {!naechsterKegel && a.uebergang.kind === 'freistich' && (
              <NumberField label="Freistichtiefe t" unit="mm" value={a.uebergang.t} min={0} onChange={(t) => setU({ ...(a.uebergang as Extract<Uebergang, { kind: 'freistich' }>), t })} hint={<Hilfe woher="DIN 509, Form E und F: meist 0,2 bis 0,4 mm, mit Radius 0,6 bis 1,0 mm." wofuer="Kerbtiefe im kleineren Durchmesser." />} />
            )}
          </>
        )}
        {props.kanteLinks && <KanteFeld seite="links" a={a} vorschlag={faseVorschlag(props.alle, a.id, 'links')} onChange={(kt) => set({ kanten: { ...a.kanten, links: kt } })} />}
        {props.kanteRechts && <KanteFeld seite="rechts" a={a} vorschlag={faseVorschlag(props.alle, a.id, 'rechts')} onChange={(kt) => set({ kanten: { ...a.kanten, rechts: kt } })} />}
      </div>
      {a.art === 'gewinde' && (
        <div className="element-zeile">
          <div className="grid three">
            <NumberField
              label="Steigung P"
              unit="mm"
              value={a.gewinde?.P ?? wellenmutterSteigung(a.d)}
              min={0}
              onChange={(P) => set({ gewinde: { laengsnut: a.gewinde?.laengsnut ?? true, P } })}
              hint={<>Metrisches ISO-Gewinde M{fmt(a.d)}×{fmt(a.gewinde?.P ?? wellenmutterSteigung(a.d))}, Kerndurchmesser d<sub>3</sub> = {fmt(kerndurchmesser(a.d, a.gewinde?.P ?? wellenmutterSteigung(a.d)), 2)} mm. Wellenmuttern haben meist Feingewinde.</>}
            />
            <div className="field stufe-weg">
              <Checkbox label="Längsnut für Sicherungsblech" checked={a.gewinde?.laengsnut ?? true} onChange={(laengsnut) => set({ gewinde: { P: a.gewinde?.P ?? wellenmutterSteigung(a.d), laengsnut } })} />
            </div>
          </div>
          <Explain title="Wie das Gewinde gerechnet wird">
            DIN 743 enthält keine Kerbzahlen für Gewinde. Der Gewindegrund wird ersatzweise als Umdrehungskerbe gerechnet (d = d<sub>3</sub>,
            D = Nenndurchmesser, r = 0,144·P). Die Längsnut für das Sicherungsblech ist oft die maßgebende Kerbe; sie wird als Nut im
            Kerndurchmesser angesetzt. Genauer: β<sub>k</sub> aus FKM-Richtlinie oder Roloff/Matek und im Nachweis als eigene Kerbwirkungszahl eingeben.
            Den Gewindeauslauf mit dem Übergang „Absatz mit Freistich“ (DIN 76) abbilden.
          </Explain>
        </div>
      )}
      {a.art === 'lagersitz' && !a.elemente.some((e) => e.kind === 'pressverband') && (
        <div className="element-zeile">
          <Checkbox
            label="Innenring mit Übermaß (Kerbe wie Pressverband)"
            checked={a.presssitz !== false}
            onChange={(presssitz) => set({ presssitz })}
            hint={<Hilfe was="Der Lagerinnenring sitzt fest auf der Welle (Passung k6, m6, n6)." woher="Bei umlaufender Last am Innenring, also bei fast jeder drehenden Welle. Abwählen bei Schiebesitz (g6, h6)." wofuer="An beiden Ringkanten entsteht eine Kerbe wie beim Pressverband (DIN 743-2); sie wird als Kerbstelle angeboten." />}
          />
        </div>
      )}
      {a.art === 'dichtung' && (
        <RwdrPanel d={a.d} l={a.l} rwdr={a.rwdr} drehzahl={props.drehzahl} onChange={(rwdr) => set({ rwdr })} grunddaten={props.grunddaten} />
      )}
      {!kegel && a.elemente.map((e, j) => (
        <ElementZeile key={e.id} e={e} d={a.d} l={a.l} auslaufLinks={profilAuslaufLinks(props.x0, a.l, props.wellenLaenge)} onChange={(neu) => setEl(j, neu)} onRemove={() => set({ elemente: a.elemente.filter((_, k) => k !== j) })} />
      ))}
      <NochEinzugeben meldungen={props.hinweise} />
      {!kegel && <ElementWahl onWahl={(kind) => set({ elemente: [...(kind === 'pressverband' || kind === 'keilwelle' ? ohneNutVorschlag(a.elemente) : a.elemente), neuesElement(kind, a)] })} />}
      </>)}
    </div>
  );
}

/** Ein Knopf „Element hinzufügen“, der die Auswahl mit Prinzipskizzen aufklappt */
function ElementWahl({ onWahl }: { onWahl: (kind: Element['kind']) => void }) {
  const [offen, setOffen] = useState(false);
  return (
    <div className="element-wahl">
      <button className={offen ? 'link-btn open' : 'link-btn'} aria-expanded={offen} onClick={() => setOffen(!offen)}>
        <Icon name="plus" /> Element hinzufügen
        <span className="muted"> (Nut, Passfeder, Pressverband …)</span>
      </button>
      {offen && (
        <div className="bild-wahl klein" role="group" aria-label="Element">
          {(Object.keys(ELEMENT_LABEL) as Element['kind'][]).map((kind) => (
            <button
              key={kind}
              type="button"
              className="bild-kachel"
              onClick={() => {
                onWahl(kind);
                setOffen(false);
              }}
            >
              {ELEMENT_BILD[kind]}
              <span>{ELEMENT_LABEL[kind]}</span>
            </button>
          ))}
          <button type="button" className="bild-kachel abbrechen" onClick={() => setOffen(false)}>
            <span>Abbrechen</span>
          </button>
        </div>
      )}
    </div>
  );
}

function ElementZeile({ e, d, l, auslaufLinks, onChange, onRemove }: { e: Element; d: number; l: number; auslaufLinks: boolean; onChange: (e: Element) => void; onRemove: () => void }) {
  const set = (patch: Partial<Element>) => onChange({ ...e, ...patch } as Element);
  let felder: ReactNode = null;
  if (e.kind === 'passfeder') {
    felder = (
      <>
        <SelectField label="Anzahl" value={e.anzahl} options={[{ value: 1, label: 'eine' }, { value: 2, label: 'zwei' }]} onChange={(anzahl) => set({ anzahl })} />
        <NumberField label="Nutbeginn ab Anfang" unit="mm" value={e.xRel} min={0} onChange={(xRel) => set({ xRel })} hint={<Hilfe was="Abstand vom linken Abschnittsrand bis zum Nutanfang." woher="Meist mittig im Nabensitz, einige Millimeter vom Absatz entfernt." />} />
        <NumberField label="Nutlänge" unit="mm" value={e.laenge} min={0} onChange={(laenge) => set({ laenge })} hint={<Hilfe woher="Passfederlänge nach DIN 6885-1, etwas kürzer als die Nabe; das Modul Welle-Nabe-Verbindungen schlägt sie vor." wofuer="Breite und Tiefe der Nut folgen aus dem Durchmesser (DIN 6885-1)." />} />
      </>
    );
  } else if (e.kind === 'sicherungsring') {
    felder = (
      <>
        <NumberField label="Nutmitte ab Anfang" unit="mm" value={e.xRel} min={0} onChange={(xRel) => set({ xRel })} hint={<Hilfe was="Abstand vom linken Abschnittsrand bis zur Mitte der Nut." woher="Zeichnung; Sicherungsringnuten liegen meist direkt neben dem Lager oder der Nabe." wofuer="Lage x der Kerbstelle." />} />
        <SelectField
          label="Nutmaße"
          value={e.norm ?? 'eigen'}
          options={[
            { value: 'regel', label: 'DIN 471, Regelausführung' },
            { value: 'schwer', label: 'DIN 471, schwere Ausführung' },
            { value: 'eigen', label: 'eigene Eingabe' },
          ]}
          onChange={(v) => {
            if (v === 'eigen') {
              // bisher wirksame Normmaße als Startwerte übernehmen
              const n = ringnut(e, d);
              set({ norm: undefined, m: n.m, t: n.t, r: n.r });
            } else set({ norm: v });
          }}
        />
        {(() => {
          const n = ringnut(e, d);
          return n.norm ? (
            <div className="field">
              <span className="field-label label">Nut nach DIN 471 für Ø{fmt(d)}</span>
              <p className="abschnitt-info ringnut-werte">
                <span>m = {fmt(n.m)}</span>
                <span>t = {fmt(n.t)}</span>
                <span>r ≤ {fmt(n.r)}</span>
                <span>d<sub>2</sub> = {fmt(d - 2 * n.t)}</span>
                <span>n ≥ {fmt(n.n)}</span>
              </p>
            </div>
          ) : (
            <>
              <NumberField label="Nutbreite m" unit="mm" value={e.m} min={0} onChange={(m) => set({ m })} />
              <NumberField label="Nuttiefe t" unit="mm" value={e.t} min={0} onChange={(t) => set({ t })} hint={<Hilfe was="Tiefe der Nut, Nutgrunddurchmesser = d − 2t." woher="Zeichnung oder Norm der Nut." wofuer="Durchmesser im Kerbgrund für den Nachweis." />} />
              <NumberField label="Nutgrundradius r" unit="mm" value={e.r} min={0} onChange={(r) => set({ r })} />
            </>
          );
        })()}
      </>
    );
  } else if (e.kind === 'pressverband') {
    felder = (
      <>
        <NumberField label="Nabenbeginn ab Anfang" unit="mm" value={e.xRel} min={0} onChange={(xRel) => set({ xRel })} hint={<Hilfe was="Lage der linken Nabenkante." wofuer="Beide Nabenkanten werden als Kerbstellen nachgewiesen (DIN 743-2)." />} />
        <NumberField label="Nabenlänge" unit="mm" value={e.laenge} min={0} onChange={(laenge) => set({ laenge })} hint={<Hilfe woher="Fugenlänge aus der Zeichnung oder dem Modul Welle-Nabe-Verbindungen." />} />
      </>
    );
  } else if (e.kind === 'rundnut') {
    felder = (
      <>
        <NumberField label="Nutmitte ab Anfang" unit="mm" value={e.xRel} min={0} onChange={(xRel) => set({ xRel })} />
        <NumberField label="Nuttiefe t" unit="mm" value={e.t} min={0} onChange={(t) => set({ t })} hint={<Hilfe was="Tiefe der Rundnut, Kerbgrunddurchmesser = d − 2t." woher="Zeichnung." wofuer="Durchmesser im Kerbgrund für den Nachweis." />} />
        <NumberField label="Nutgrundradius r" unit="mm" value={e.r} min={0} onChange={(r) => set({ r })} />
      </>
    );
  } else if (e.kind === 'spitzkerbe') {
    felder = (
      <>
        <NumberField label="Lage ab Anfang" unit="mm" value={e.xRel} min={0} onChange={(xRel) => set({ xRel })} />
        <NumberField label="Kerbtiefe t" unit="mm" value={e.t} min={0} onChange={(t) => set({ t })} hint={<Hilfe was="Tiefe der Spitzkerbe, Kerbgrunddurchmesser = d − 2t." woher="Zeichnung, z. B. Gewindetiefe am Auslauf." wofuer="DIN 743-2 gibt für die Spitzkerbe feste Kerbwirkungszahlen (Bild 2)." />} />
      </>
    );
  } else if (e.kind === 'querbohrung') {
    felder = (
      <>
        <NumberField label="Lage ab Anfang" unit="mm" value={e.xRel} min={0} onChange={(xRel) => set({ xRel })} />
        <NumberField label={<>Bohrung d<sub>L</sub></>} unit="mm" value={e.dL} min={0} onChange={(dL) => set({ dL })} hint={<Hilfe was="Durchmesser einer Querbohrung, z. B. für einen Stift oder Schmierkanal." woher="Zeichnung." wofuer="Kerbwirkung der Querbohrung (DIN 743-2)." />} />
      </>
    );
  } else {
    felder = (
      <>
        <SelectField
          label="Profil"
          value={e.profil}
          options={[
            { value: 'keilwelle', label: 'Keilwelle' },
            { value: 'kerbzahnwelle', label: 'Kerbzahnwelle' },
            { value: 'zahnwelle', label: 'Zahnwelle (Evolvente)' },
          ]}
          onChange={(profil) => set({ profil })}
          hint={<Hilfe woher="Keilwelle DIN ISO 14, Zahnwelle DIN 5480; Auslegung im Modul Welle-Nabe-Verbindungen." wofuer="Kerbwirkungszahlen im Nachweis." />}
        />
        <NumberField
          label={`Profilbeginn ab ${auslaufLinks ? 'rechtem' : 'linkem'} Rand`}
          unit="mm"
          value={profilBeginn(e, l, auslaufLinks)}
          min={0}
          onChange={(b) => set({ xRel: profilBeginn({ xRel: b, laenge: e.laenge }, l, auslaufLinks) })}
          hint={<Hilfe was={`Abstand vom ${auslaufLinks ? 'rechten' : 'linken'} Abschnittsrand, der zum nahen Wellenende zeigt, bis zum Profilbeginn. 0 = Profil beginnt bündig am Rand. Der Auslauf liegt auf der anderen Seite, zur Wellenmitte hin.`} wofuer="Lage des Profils und der Kerbstelle." />}
        />
        <NumberField label="Profillänge" unit="mm" value={e.laenge} min={0} onChange={(laenge) => set({ laenge, xRel: profilBeginn({ xRel: profilBeginn(e, l, auslaufLinks), laenge }, l, auslaufLinks) })} hint={<Hilfe was="Länge mit voller Profiltiefe, ohne Auslauf." woher="Nabenbreite oder Zeichnung; das Modul Welle-Nabe-Verbindungen schlägt sie vor." wofuer="Tragende Länge der Profilwelle." />} />
        <NumberField label={<>Fußkreis d<sub>f</sub></>} unit="mm" value={e.df} min={0} onChange={(df) => set({ df })} hint={<Hilfe was={<>Fußkreisdurchmesser d<sub>f</sub> des Wellenprofils.</>} woher="Profilnorm, z. B. DIN 5480 oder DIN ISO 14." wofuer={<>Mit d<sub>f</sub> wird die Profilwelle nachgewiesen (DIN 743-2).</>} />} />
        <NumberField label="Auslauf" unit="mm" value={e.auslauf} min={0} onChange={(auslauf) => set({ auslauf })} hint={<Hilfe was="Länge, auf der das Profil ausläuft (Fräser- oder Wälzfräserauslauf). Er liegt auf der zur Wellenmitte gewandten Seite, das Werkzeug fährt vom nahen Wellenende her ein." woher="Werkzeugdurchmesser und Profiltiefe; 0, wenn das Profil bis an einen Absatz oder das Wellenende reicht." wofuer="Lage der Kerbstelle am Profilende." />} />
      </>
    );
  }
  return (
    <div className="element-zeile">
      <div className="element-head">
        <span className="badge open">{ELEMENT_LABEL[e.kind]}</span>
        <button className="danger" onClick={onRemove} title="Element entfernen"><Icon name="trash" /></button>
      </div>
      <div className="grid three">{felder}</div>
    </div>
  );
}

// ---------- Skizze ----------

const VB = 900;
const RAND = 24;

/** Maßstäbliche Wellenskizze mit Mindestkontur, Lagern, Lasten und Kerbstellen */

/** Abschnitte dünner als der Richtdurchmesser d′ als Befund */
function gestaltungBefunde(p: Welle, g: Gestaltung, duenn: Set<string>, dStrich?: (x: number) => number): Befund[] {
  if (!duenn.size || !p.entwurf) return [];
  const stuecke = kontur(g.abschnitte).filter((st) => duenn.has(st.abschnitt.id));
  return [
    {
      titel: <>Richtdurchmesser d′ unterschritten</>,
      vergleich: <>{stuecke.length === 1 ? 'ein Abschnitt' : `${stuecke.length} Abschnitte`}</>,
      ursachen: [
        ...stuecke.map((st) => (
          <>
            {st.abschnitt.name}: d = {fmt(st.abschnitt.d)} mm, d′ bis {fmt(dStrichMax(st.x0, st.x1, dStrich), 1)} mm.
          </>
        )),
        <>d′ ist der Durchmesser, bei dem die Nennspannung aus Biegung und Torsion gerade σ<sub>bW</sub>/S mit S = {fmt(p.entwurf.SD)} erreicht (überschlägig nach Roloff/Matek).</>,
      ],
      hilfen: [
        <>Durchmesser dieser Abschnitte mindestens auf d′ setzen.</>,
        <>Wenn das konstruktiv nicht geht (z. B. Lagersitz, Wellenende): Stelle im Nachweis genau prüfen. d′ ist nur ein Richtwert, maßgebend ist der Nachweis nach DIN 743.</>,
      ],
    },
  ];
}

/** größter Richtdurchmesser im Bereich x0…x1 */
function dStrichMax(x0: number, x1: number, dStrich?: (x: number) => number): number | undefined {
  if (!dStrich) return undefined;
  let dm = 0;
  for (let i = 0; i <= 20; i++) dm = Math.max(dm, dStrich(x0 + ((x1 - x0) * i) / 20));
  return dm > 0 ? dm : undefined;
}

/** Kurzinfo je Abschnitt aus dem Entwurf: am Lagersitz die größten Lagerkräfte */
function abschnittInfo(p: Welle, a: Abschnitt): ReactNode {
  const e = p.entwurf;
  const l = e ? loeseEntwurf(e).ergebnis : undefined;
  if (!e || !l || a.art !== 'lagersitz') return null;
  const x0 = kontur(p.gestaltung?.abschnitte ?? []).find((s) => s.abschnitt.id === a.id)?.x0 ?? 0;
  const x1 = x0 + a.l;
  const lager = (['A', 'B'] as const).filter((k) => {
    const x = k === 'A' ? e.xA : e.xB;
    return x >= x0 - 1e-9 && x <= x1 + 1e-9;
  });
  return (
    <span className="abschnitt-info">
      {lager.map((k) => {
          const L = lagerMax(l, k);
          return (
            <span key={k} title={`größte Lagerkräfte ohne K_A${istDynamisch(e) ? ` (Lage ${L.lage})` : ''}`}>
              Lager {k}: F<sub>r</sub> = {fmt(L.radial / 1000, 2)} kN{e.festlager === k ? <>, F<sub>a</sub> = {fmt(Math.abs(L.axial) / 1000, 2)} kN</> : null}
            </span>
          );
        })}
    </span>
  );
}

/** Lastnamen als Tags; liegen Lasten dicht beieinander, wandern die Tags in höhere Reihen */
function lastBeschriftung(lasten: { id: string; x: number; name: string }[], X: (x: number) => number) {
  const reihen: number[] = [];
  return [...lasten]
    .sort((a, b) => a.x - b.x)
    .map((l) => {
      const w = l.name.length * 6.4 + 12;
      const cx = Math.min(Math.max(X(l.x), RAND + w / 2), VB - RAND - w / 2);
      let r = reihen.findIndex((rechts) => rechts < cx - w / 2 - 4);
      if (r < 0) r = reihen.length;
      reihen[r] = cx + w / 2;
      return { l, cx, w, r: Math.min(r, 2) };
    });
}

/** Alle freien Außenkanten mit der üblichen Fase versehen (vorhandene Kanten bleiben) */
export function kantenFasen(abschnitte: Abschnitt[], bohrungen?: Bohrungen): Abschnitt[] {
  const ak = aussenkanten(abschnitte);
  const fase = (a: Abschnitt, seite: 'links' | 'rechts'): Kante | undefined => {
    const b = faseVorschlag(abschnitte, a.id, seite, bohrungen);
    return b ? { kind: 'fase', b } : undefined;
  };
  return abschnitte.map((a) => {
    const m = ak.get(a.id);
    if (!m || (!m.links && !m.rechts)) return a;
    const links = a.kanten?.links ?? (m.links ? fase(a, 'links') : undefined);
    const rechts = a.kanten?.rechts ?? (m.rechts ? fase(a, 'rechts') : undefined);
    if (links === a.kanten?.links && rechts === a.kanten?.rechts) return a;
    return { ...a, kanten: { links, rechts } };
  });
}

/** Export der Welle als STEP oder STL und Schnellwahl für Fasen an allen Außenkanten */
function CadLeiste({ name, g, onKantenFasen }: { name: string; g: Gestaltung; onKantenFasen: () => void }) {
  const [laeuft, setLaeuft] = useState<CadFormat | null>(null);
  const [fehler, setFehler] = useState<string>();
  const freieKanten = kantenFasen(g.abschnitte, g.bohrungen).some((a, i) => a !== g.abschnitte[i]);
  const fehlt = cadElemente(g.abschnitte).fehlt;
  const exportieren = async (format: CadFormat) => {
    setLaeuft(format);
    setFehler(undefined);
    try {
      const { cadAuftrag, cadDateiname, cadExportieren, herunterladen } = await import('./cad/auftrag');
      const blob = await cadExportieren(cadAuftrag(format, name, g.abschnitte, g.bohrungen));
      herunterladen(blob, cadDateiname(name, format));
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setLaeuft(null);
    }
  };
  const leer = !g.abschnitte.length;
  return (
    <div className="cad-leiste">
      <button onClick={() => exportieren('step')} disabled={leer || laeuft !== null} title="Volumenkörper als STEP (AP214, mm) für Creo, Onshape, SolidWorks …">
        <Icon name="cad" /> {laeuft === 'step' ? 'STEP wird erzeugt …' : 'STEP'}
      </button>
      <button onClick={() => exportieren('stl')} disabled={leer || laeuft !== null} title="Dreiecksnetz als STL, z. B. für den 3D-Druck">
        <Icon name="cad" /> {laeuft === 'stl' ? 'STL wird erzeugt …' : 'STL'}
      </button>
      {freieKanten && (
        <button className="link" onClick={onKantenFasen} title="Wellenenden und Bundkanten ohne Angabe fasen: 1 bis 2 mm × 45° nach Durchmesser, an Schultern so klein, dass eine Anlagefläche bleibt">
          <Icon name="fase" /> Außenkanten fasen
        </button>
      )}
      <Explain title="Was exportiert wird">
        <Hilfe
          was="Die Welle der Gestaltung als Volumenkörper: Absätze, Kegel, Übergangsradien, Freistiche, umlaufende Nuten, Fasen und Radien an Außenkanten, Bohrungen von den Enden, Passfedernuten (Form A, Maße nach DIN 6885-1), Querbohrungen. Gewinde als Nennzylinder, die Längsnut für das Sicherungsblech vereinfacht (Breite wie Passfeder, Grund 1 mm unter dem Kerndurchmesser)."
          woher="Noch nicht enthalten: Profilwellen."
          wofuer="Weiterkonstruieren im CAD (Creo, Onshape …). Beim ersten Export wird der CAD-Kern (OpenCascade, etwa 7 MB) nachgeladen, danach kommt er aus dem Browser-Cache."
        />
      </Explain>
      {fehlt.length > 0 && <span className="hinweis-klein">Nicht im Export: {fehlt.join(', ')}.</span>}
      {laeuft && <span className="hinweis-klein">Beim ersten Mal wird der CAD-Kern geladen, das dauert einige Sekunden.</span>}
      {fehler && <span className="badge fail" title={fehler}>Export fehlgeschlagen: {fehler}</span>}
    </div>
  );
}

/** Fase oder Radius an einer Außenkante: Auswahl der Form und ein Maß (gemeinsam für Wellenenden und Bundkanten) */
function KanteFeld({ seite, a, vorschlag, onChange }: { seite: 'links' | 'rechts'; a: Abschnitt; vorschlag?: number; onChange: (k: Kante | undefined) => void }) {
  const kt = a.kanten?.[seite];
  const wert = kt ? (kt.kind === 'fase' ? kt.b : kt.r) : (vorschlag ?? 0.5);
  return (
    <>
      <SelectField
        label={`Kante ${seite}`}
        value={kt?.kind ?? 'scharf'}
        options={[
          { value: 'scharf', label: 'scharfkantig' },
          { value: 'fase', label: 'Fase 45°' },
          { value: 'radius', label: 'Radius' },
        ]}
        onChange={(kind) => onChange(kind === 'fase' ? { kind, b: wert } : kind === 'radius' ? { kind, r: wert } : undefined)}
        hint={<Hilfe was={`Außenkante ${seite} (${seite === 'links' ? 'zum linken' : 'zum rechten'} Nachbarn oder Wellenende): Fase oder Rundung gegen scharfe Kanten und als Einführhilfe für Lager und Naben.`} woher="Üblich 1 × 45° bis Ø30, 1,5 × 45° bis Ø80, darüber 2 × 45°. An einer Anlageschulter kleiner als der Kantenabstand r_s des Lagers bzw. die Fase der Nabe." wofuer="Skizze und STEP-Export. Keine Kerbstelle im Nachweis; eine Fase verkleinert aber die Anlagefläche der Schulter." />}
      />
      {kt && (
        <NumberField
          label={kt.kind === 'fase' ? `Fase ${seite} b` : `Radius ${seite} r`}
          unit="mm"
          value={wert}
          min={0}
          onChange={(v) => onChange(kt.kind === 'fase' ? { ...kt, b: v } : { kind: 'radius', r: v })}
          hint={<Hilfe woher={kt.kind === 'fase' ? 'Axiale Länge der Fase; die Fase läuft unter 45° zur Achse.' : 'Kantenrundung.'} />}
        />
      )}
    </>
  );
}

/** Beschriftete Radien der Skizze: Übergangsradien in der Kehle (R) und Fasen/Radien an Außenkanten */
function radien(k: KonturStueck[]) {
  const out: { id: string; x: number; y: number; txt: string; links: boolean; ende?: boolean }[] = [];
  const ak = aussenkanten(k.map((s) => s.abschnitt));
  k.forEach(({ abschnitt: a, x0, x1, dl, dr }, i) => {
    const n = k[i + 1]?.abschnitt;
    const m = ak.get(a.id);
        // Text nach außen, an den Wellenenden nach innen (sonst ragt er aus der Zeichnung)
    if (m?.links && a.kanten?.links) out.push({ id: `${a.id}:kl`, x: x0, y: dl / 2, txt: kanteText(a.kanten.links), links: i > 0, ende: i === 0 });
    if (m?.rechts && a.kanten?.rechts) out.push({ id: `${a.id}:kr`, x: x1, y: dr / 2, txt: kanteText(a.kanten.rechts), links: i === k.length - 1, ende: i === k.length - 1 });
    if (!n || k[i + 1].dl === dr || a.art === 'kegel' || n.art === 'kegel' || !(a.uebergang.r > 0)) return;
    const hoch = n.d > a.d;
    out.push({ id: a.id, x: x1, y: Math.max(a.d, n.d) / 2, txt: `R${fmt(a.uebergang.r)}`, links: hoch });
  });
  return out;
}

export function WellenSkizze(props: { p: Welle; g: Gestaltung; duenn: Set<string>; dStrich?: (x: number) => number; diMax?: (x: number) => number }) {
  const { p, g, duenn, dStrich, diMax } = props;
  // Kerbstellen und knappe glatte Stellen mit ihrem Status (K…, G…)
  const kStatus = kerbTagStatus(p);
  const ks = kStatus.map((st) => st.k);
  const k = kontur(g.abschnitte);
  const laenge = k.length ? k[k.length - 1].x1 : 0;
  const [lo, hi] = wellenBereich(p);
  const s = (VB - 2 * RAND) / (hi - lo);
  const X = (x: number) => RAND + (x - lo) * s;
  const dmax = Math.max(1, ...g.abschnitte.map((a) => a.d));
  const lb = p.entwurf ? lastBeschriftung(p.entwurf.lasten, X) : [];
  // Kerbstellen-Tags in so vielen Reihen wie nötig, damit sich keine überdecken
  const reihe = tagReihen(ks.map((kk) => X(kk.x)));
  const extra = 20 * Math.max(0, Math.max(0, ...reihe) + 1 - 2);
  const basis = 60 + 18 * Math.max(0, ...lb.map((t) => t.r));
  const oben = basis + 40 + extra;
  const [hk, setHk] = useState<number | null>(null);
  const clipId = `skizze-${useId().replace(/:/g, '')}`;
  // Halbschnitt: nur die obere Hälfte der Welle, die Mittellinie ist die Unterkante
  const yM = oben + (dmax / 2) * s + 8;
  // Maßketten unter der Mittellinie: Einzellängen und Gesamtlänge
  const yKette = yM + 36;
  const yGesamt = yM + 60;
  const unten = yM + 62;
  const hoehe = unten + 92;
  const laengeW = laenge;
  const bohrPolys = (['links', 'rechts'] as const)
    .filter((seite) => g.bohrungen?.[seite]?.stufen.length)
    .map((seite) => bohrungsKontur(g.bohrungen![seite]!, laengeW, seite).map(([x, r]) => [Math.min(Math.max(x, 0), laengeW), r] as [number, number]));
  const Y = (r: number) => yM - r * s;
  const e = p.entwurf;

  const dPts: [number, number][] = [];
  if (dStrich) for (let i = 0; i <= 200; i++) {
    const x = lo + ((hi - lo) * i) / 200;
    dPts.push([x, dStrich(x)]);
  }
  // größte Bohrung di′max/2, nur bei Hohlwellen und nur über die Wellenlänge
  const diPts: [number, number][] = [];
  if (diMax && bohrPolys.length) for (let i = 0; i <= 200; i++) {
    const x = (laenge * i) / 200;
    diPts.push([x, diMax(x)]);
  }
  // unten nur freie Querschnitte; verknüpfte sind an ihrer Kerbstelle zu sehen
  const qStatus = new Map(querschnittPruefstellen(p).map((x) => [x.kennung, x.status]));
  const qs = querschnittListe(p)
    .filter(({ kennung }) => kennung.startsWith('Q'))
    .map(({ w, kennung }) => ({ q: w, nr: kennung }));
  // Querschnitts-Tags nebeneinander, wenn sie sich überdecken würden
  const qsTags = qs
    .filter(({ q }) => q.x !== undefined)
    .map(({ q, nr }) => ({ id: q.id, px: X(q.x!), nr }))
    .sort((u, v) => u.px - v.px);
  for (let i = 1; i < qsTags.length; i++) qsTags[i].px = Math.max(qsTags[i].px, qsTags[i - 1].px + 29);
  // Durchmessermaß dort, wo keine Kerbstellenlinie liegt (Mitte bevorzugt)
  const kLinien = ks.map((kk) => X(kk.x));
  const dMasse = k.filter(({ abschnitt: a }) => a.art !== 'kegel').map(({ abschnitt: a, x0, x1 }) => {
    const txt = a.art === 'gewinde' ? `M${fmt(a.d)}×${fmt(a.gewinde?.P ?? wellenmutterSteigung(a.d))}` : `Ø${fmt(a.d)}`;
    const kandidaten = [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85].map((f) => X(x0 + f * (x1 - x0)));
    const abstand = (px: number) => Math.min(Infinity, ...kLinien.map((kx) => Math.abs(kx - px)));
    const xm = kandidaten.find((px) => abstand(px) >= 22) ?? kandidaten.reduce((b, px) => (abstand(px) > abstand(b) ? px : b));
    return { id: a.id, xm, a, txt };
  });
  // Radienbeschriftung: bei Überdeckung auf die andere Seite des Absatzes, sonst nach oben ausweichen
  const rBelegt: { x: number; y: number; w: number; h: number }[] = [];
  const deckt = (a: { x: number; y: number; w: number; h: number }) => rBelegt.some((b) => a.x < b.x + b.w + 2 && b.x < a.x + a.w + 2 && a.y < b.y + b.h && b.y < a.y + a.h);
  const rTexte = radien(k).map((r) => {
    const txt = r.txt;
    const w = txt.length * 6.1 + 4;
    const lage = (links: boolean, hoch: number) => ({ x: X(r.x) + (links ? -6 - w : 6), y: Y(r.y) - 16 - hoch * 14, w, h: 13 });
    // an den Wellenenden nur nach innen ausweichen, sonst ragt der Text aus der Zeichnung
    const kandidaten = r.ende ? [lage(r.links, 0), lage(r.links, 1), lage(r.links, 2)] : [lage(r.links, 0), lage(!r.links, 0), lage(r.links, 1), lage(!r.links, 1), lage(r.links, 2)];
    const wahl = kandidaten.find((c) => !deckt(c)) ?? lage(r.links, 0);
    rBelegt.push(wahl);
    return { id: r.id, txt, ...wahl };
  });

  return (
    <figure className="verlaeufe">
      <svg className="chart" viewBox={`0 0 ${VB} ${hoehe}`} role="img" aria-label="Wellenskizze">
        <defs>
          <marker id="skizze-pfeil" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L10 5 L0 9 z" className="marker-arrowhead" />
          </marker>
          <marker id="mass-pfeil" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0 2 L10 5 L0 8 z" fill="var(--text)" />
          </marker>
          <pattern id="schraffur" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--muted)" strokeWidth="1" />
          </pattern>
        </defs>
          <clipPath id={clipId}>
            <path d={konturFlaeche(k, X, yM, s, true)} />
          </clipPath>
        {/* Abschnitte */}
        {k.map(({ abschnitt: a, x0, x1 }) => (
          <g key={a.id}>
            <rect clipPath={`url(#${clipId})`} x={X(x0)} y={Y(a.d / 2)} width={(x1 - x0) * s} height={(a.d / 2) * s} fill={duenn.has(a.id) ? 'var(--fail-soft)' : 'var(--surface-2)'} />
            {a.elemente.map((el, j) => {
              if (el.kind === 'passfeder') {
                const b0 = x0 + el.xRel;
                const t = Math.max(1.5, a.d * 0.12);
                return <rect key={j} x={X(b0)} y={Y(a.d / 2)} width={el.laenge * s} height={t * s} fill="url(#schraffur)" stroke="var(--text)" strokeWidth={0.8} />;
              }
              if (el.kind === 'sicherungsring') {
                const xm = x0 + el.xRel;
                const n = ringnut(el, a.d);
                return (
                  <g key={j}>
                    <rect x={X(xm - n.m / 2)} y={Y(a.d / 2)} width={n.m * s} height={n.t * s} fill="var(--surface)" stroke="var(--text)" strokeWidth={0.8} />
                  </g>
                );
              }
              if (el.kind === 'querbohrung') {
                const xm = x0 + el.xRel;
                return <rect key={j} x={X(xm - el.dL / 2)} y={Y(a.d / 2)} width={el.dL * s} height={(a.d / 2) * s} fill="var(--surface)" stroke="var(--text)" strokeWidth={0.8} strokeDasharray="3 2" />;
              }
              if (el.kind === 'pressverband') {
                return <rect key={j} x={X(x0 + el.xRel)} y={Y(a.d / 2) - 8} width={el.laenge * s} height={8} fill="url(#schraffur)" stroke="var(--muted)" strokeWidth={0.8} />;
              }
              if (el.kind === 'rundnut') {
                const xm = x0 + el.xRel;
                const rr = Math.min(el.r, el.t) * s;
                return <path key={j} d={`M${X(xm) - rr} ${Y(a.d / 2)} L${X(xm) - rr} ${Y(a.d / 2 - el.t) - rr} A${rr} ${rr} 0 0 0 ${X(xm) + rr} ${Y(a.d / 2 - el.t) - rr} L${X(xm) + rr} ${Y(a.d / 2)}`} fill="var(--surface)" stroke="var(--text)" strokeWidth={0.8} />;
              }
              if (el.kind === 'spitzkerbe') {
                const xm = x0 + el.xRel;
                const w = Math.max(2, el.t * s * 0.6);
                return <path key={j} d={`M${X(xm) - w} ${Y(a.d / 2)} L${X(xm)} ${Y(a.d / 2 - el.t)} L${X(xm) + w} ${Y(a.d / 2)}`} fill="var(--surface)" stroke="var(--text)" strokeWidth={0.8} />;
              }
              // Profilwelle: Fußkreis als Linie über die Profillänge, im Auslauf bis zum Außendurchmesser
              const pb = profilBereich(el, x0, a.l, laenge);
              return (
                <path
                  key={j}
                  d={pb.links
                    ? `M${X(pb.a0)} ${Y(a.d / 2)} L${X(pb.p0)} ${Y(el.df / 2)} L${X(pb.p1)} ${Y(el.df / 2)} L${X(pb.p1)} ${Y(a.d / 2)}`
                    : `M${X(pb.p0)} ${Y(a.d / 2)} L${X(pb.p0)} ${Y(el.df / 2)} L${X(pb.p1)} ${Y(el.df / 2)} L${X(pb.a1)} ${Y(a.d / 2)}`}
                  fill="none"
                  stroke="var(--text)"
                  strokeWidth={0.8}
                  strokeDasharray="4 2"
                />
              );
            })}
            {a.art === 'gewinde' && (
              <line x1={X(x0)} x2={X(x1)} y1={Y(kerndurchmesser(a.d, a.gewinde?.P ?? wellenmutterSteigung(a.d)) / 2)} y2={Y(kerndurchmesser(a.d, a.gewinde?.P ?? wellenmutterSteigung(a.d)) / 2)} stroke="var(--text)" strokeWidth={0.8} />
            )}
          </g>
        ))}
        {/* Bohrungen */}
        {bohrPolys.map((pts, i) => (
          <polygon key={i} points={[[pts[0][0], 0] as [number, number], ...pts].map(([x, r]) => `${X(x)},${Y(r)}`).join(' ')} fill="var(--surface)" stroke="var(--text)" strokeWidth={1.1} />
        ))}
        {/* Außenkontur mit Übergangsradien */}
        <path d={konturPfad(k, X, Y)} fill="none" stroke="var(--text)" strokeWidth={1.3} />
        {/* Durchmesser: senkrechte Maßlinie von der Mittellinie bis zur Kontur */}
        {dMasse.map(({ id, xm, a }) => (
          <line key={id} x1={xm} x2={xm} y1={yM} y2={Y(a.d / 2) + 1} stroke="var(--text)" strokeWidth={0.7} markerEnd="url(#mass-pfeil)" />
        ))}
        {/* Längen: Maßkette und Gesamtlänge */}
        {k.length > 0 && (
          <g>
            {[0, ...k.map((t) => t.x1)].map((x, i) => (
              <line key={i} x1={X(x)} x2={X(x)} y1={yM + 3} y2={(i === 0 || i === k.length ? yGesamt : yKette) + 4} stroke="var(--muted)" strokeWidth={0.6} />
            ))}
            {k.map(({ abschnitt: a, x0, x1 }) => {
              const w = (x1 - x0) * s;
              return (
                <g key={a.id}>
                  <line x1={X(x0)} x2={X(x1)} y1={yKette} y2={yKette} stroke="var(--text)" strokeWidth={0.7} markerStart={w > 14 ? 'url(#mass-pfeil)' : undefined} markerEnd={w > 14 ? 'url(#mass-pfeil)' : undefined} />
                  <text x={X((x0 + x1) / 2)} y={yKette - 3} textAnchor="middle" className={w > 26 ? 'skizze-mass' : 'skizze-mass klein'}>
                    {fmt(a.l, 1)}
                  </text>
                </g>
              );
            })}
            <line x1={X(0)} x2={X(laenge)} y1={yGesamt} y2={yGesamt} stroke="var(--text)" strokeWidth={0.7} markerStart="url(#mass-pfeil)" markerEnd="url(#mass-pfeil)" />
            <text x={X(laenge / 2)} y={yGesamt - 3} textAnchor="middle" className="skizze-mass">
              {fmt(laenge, 1)}
            </text>
          </g>
        )}
        {/* Mittellinie */}
        <Mittellinie x1={X(lo)} x2={X(hi)} y={yM} />
        {/* Mindestkontur */}
        {dPts.length > 0 && (
          <>
            <polyline points={dPts.map(([x, d]) => `${X(x)},${Y(d / 2)}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="5 3" />
          </>
        )}
        {diPts.length > 0 && <polyline points={diPts.map(([x, d]) => `${X(x)},${Y(d / 2)}`).join(' ')} fill="none" stroke="var(--na)" strokeWidth={1.3} strokeDasharray="2 3" />}
        {/* Lager und Lasten aus dem Entwurf */}
        {e && (
          <>
            {[{ x: e.xA, n: 'A', fest: e.festlager === 'A' }, { x: e.xB, n: 'B', fest: e.festlager === 'B' }].map((l) => {
              return (
                <LagerZeichen key={l.n} x={X(l.x)} y={yM + 1} fest={l.fest} name={l.n} nameRechts />
              );
            })}
            {lb.map(({ l, cx, w, r }) => (
              <g key={l.id}>
                <line x1={X(l.x)} x2={X(l.x)} y1={basis - 43} y2={basis - 22} stroke="var(--accent)" strokeWidth={1.4} />
                <path d={`M${X(l.x)} ${basis - 18} l-4 -7 h8 z`} fill="var(--accent)" />
                <rect x={cx - w / 2} y={basis - 58 - r * 18} width={w} height={15} rx={2} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1} />
                <text x={cx} y={basis - 47 - r * 18} textAnchor="middle" className="verlauf-last">{l.name}</text>
              </g>
            ))}
          </>
        )}
        {/* Kerbstellen */}
        {ks.map((kk, i) => {
          const y = oben - 18 - reihe[i] * 20;
          return (
            <g key={kk.id} className={hk === null ? 'kerb-tag' : hk === i ? 'kerb-tag aktiv' : 'kerb-tag gedimmt'} onMouseEnter={() => setHk(i)} onMouseLeave={() => setHk(null)}>
              <KerbTag x={X(kk.x)} y={y} yBis={yM} text={kStatus[i].kennung} status={kStatus[i].tag} />
            </g>
          );
        })}
        {/* Beschriftung von Durchmessern und Radien zuletzt, mit Hintergrund, damit keine Linie sie verdeckt */}
        {dMasse.map(({ id, xm, a, txt }) => {
          const cx = xm - 7;
          const cy = (yM + Y(a.d / 2)) / 2;
          const w = txt.length * 7 + 4;
          return (
            <g key={id} transform={`rotate(-90 ${cx} ${cy})`}>
              <rect x={cx - w / 2} y={cy - 7} width={w} height={14} rx={2} className="skizze-text-grund" />
              <text x={cx} y={cy + 4} textAnchor="middle" className="skizze-mass">
                {txt}
              </text>
            </g>
          );
        })}
        {rTexte.map(({ id, txt, x, y, w }) => {
          return (
            <g key={id}>
              <rect x={x} y={y} width={w} height={13} rx={2} className="skizze-text-grund" />
              <text x={x + w / 2} y={y + 10} textAnchor="middle" className="skizze-radius">
                {txt}
              </text>
            </g>
          );
        })}
        {/* Kerbstelle unter dem Mauszeiger: Tag obenauf und ausgeschrieben */}
        {hk !== null && ks[hk] && (
          <g pointerEvents="none">
            <rect className={`marker-tag ${kStatus[hk]?.tag ?? ''}`} x={X(ks[hk].x) - 13} y={oben - 18 - reihe[hk] * 20} width={26} height={15} rx={3} />
            <text className="marker-label" x={X(ks[hk].x)} y={oben - 7 - reihe[hk] * 20} textAnchor="middle">{kStatus[hk].kennung}</text>
            <HoverEtikett x={X(ks[hk].x)} y={oben - 42 - reihe[hk] * 20} text={`${kStatus[hk].kennung} · ${ks[hk].name}${kStatus[hk].s !== undefined ? ` · S vorab ${fmtS(kStatus[hk].s!)}` : ''}`} vb={VB} />
          </g>
        )}
        {/* Querschnitte (Nummern unten) */}
        {qsTags.map(({ id, px, nr }) => (
          <g key={id}>
            <rect className={`q-marke ${qStatus.get(nr) ?? ''}`} x={px - 13} y={unten + 24} width={26} height={15} rx={3} />
            <text x={px} y={unten + 35} textAnchor="middle" className="skizze-qs">{nr}</text>
          </g>
        ))}
        {/* x-Achse */}
        <line className="axis-line" x1={X(lo)} x2={X(hi)} y1={unten + 50} y2={unten + 50} />
        {ticks(lo, hi, 8).map((v) => (
          <text key={v} x={X(v)} y={unten + 64} textAnchor="middle">{fmt(v, 1)}</text>
        ))}
        <AchsTitel x={VB / 2} y={hoehe - 6} text="x in mm" pfeil="url(#skizze-pfeil)" />
      </svg>
      <figcaption>
        <Explain title="Legende">
        Maßstäblich, obere Hälfte bis zur Mittellinie. Durchmesser senkrecht von der Mittellinie bemaßt, darunter die Längen der
        Abschnitte und die Gesamtlänge. R = Übergangsradius in der Kehle. <TagLegende />
        {dStrich && <> Gestrichelt blau: Mindestkontur d′/2 aus dem Entwurf; rot hinterlegt: Abschnitt dünner als d′.</>}
        {diPts.length > 0 && <> Gepunktet violett: größte Bohrung d<sub>i</sub>′<sub>max</sub>/2 (Überschlag wie d′).</>}
        </Explain>
      </figcaption>
    </figure>
  );
}
