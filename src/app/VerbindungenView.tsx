/**
 * Modul Verbindungen: Welle-Nabe-Verbindungen. Passfeder nach DIN 6892 (Methode B), Pressverband nach DIN 7190-1,
 * Profilwelle (Keilwelle DIN ISO 14, Zahnwelle DIN 5480) mit der Flankenpressung nach Roloff/Matek.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  DIN5480_MODULN,
  FUEGETEMPERATUREN,
  HAFTBEIWERTE,
  keilwelleFuer,
  passungenImFenster,
  uebermassFenster,
  type PressverbandEingabe,
  zahnwelle,
  IT_GRADE,
  PF_GRUPPE_NAME,
  PV_WERKSTOFFE,
  PV_WERKSTOFF_NAME,
  passfederFuer,
  stuetzfaktoren,
  wellenfeld,
  type PassfederBauteil,
  type PassfederWerkstoffGruppe,
} from '../core';
import { DerivedBar, type Derived } from './Derived';
import { fmt, fmtN, fmtS } from './format';
import { Explain, Hilfe } from './help';
import { Icon } from './Icons';
import { entwurfAnlegen, uid, type Welle, type Zeitverlauf } from './model';
import { markierer, offeneStandardKeys, type StandardMarke } from './standard';
import { KompaktAnsicht, NurGefuehrt, SchrittKarte, Schrittfolge, useSchritt, type Ansicht, type SchrittInfo } from './schritte';
import { ART_NAME, verbindungStandard, mindestwerte, type MindestKey, freieLasten, freiePassfedern, inGestaltung, lastwechsel, verbindungStandardPasst, passfederAnLast, momentLasten, neueVerbindung, rechneVerbindung, verbindungAnLast, verbindungAusElement, verbindungen, wellenseite, type WnvElement, type Verbindung, type PfWerkstoffEingabe, pvArtFuer, type PvDaten, type PwDaten, type VerbindungsArt, type VerbindungsErgebnis } from './passfederModel';
import { Hinweise, Mindestwerte, BildWahl, Checkbox, Field, NochEinzugeben, NumberField, SelectField, StandardLeiste, HerkunftWahl, PruefStatusKopf, Uebernommen, ZeilenWahl, type Hinweis, type Wertetabelle } from './ui';
import { href } from './navigation';
import { RZ_TABELLE } from './tabellen';
import { Lastfaktoren, LastfaktorenAusEntwurf } from './Lastfaktoren';
import { ZEIT_LABEL } from './labels';
import { Befunde } from './befund';
import { Ergebnis } from './ergebnis';
import { verbindungPruefstellen, type Pruefstelle } from './pruefstellen';
import { verbindungBefunde } from './verbindungBefund';
import { NABEN_WERKSTOFFE, NabenWerkstoffTabelle, type NabenWerkstoff } from './werkstoffWahl';
import { LaengenDiagramm, UebermassDiagramm } from './ergebnisDiagramme';
import { KeilwellenTabelle, ZahnwellenTabelle } from './profilWahl';
import { fuegeEin, Hinzufuegen, kopieName, ListenWerkzeug, verschiebe } from './liste';
import { FUEGE_BILD, PASSFEDER_BILD, PROFIL_BILD, VERBINDUNG_BILD } from './Bilder';

const LAGE = [
  { value: 0, label: 'vorn (a0/ltr = 0)' },
  { value: 0.5, label: 'Mitte (a0/ltr = 0,5)' },
  { value: 1, label: 'hinten (a0/ltr = 1)' },
];

/** Standardwert-Markierung der gerade bearbeiteten Verbindung; Pfade relativ zur Verbindung */
const VStd = createContext<(pfad: string, wert: unknown) => StandardMarke | undefined>(() => undefined);

/** Werkstoffeingabe für Nabe und Passfeder; die Nabe nutzt sie bei allen Verbindungsarten (fS nur bei der Passfeder) */
const EIGENER = '__eigener__';

const MINDEST_LABEL: Record<MindestKey, (v: Verbindung) => ReactNode> = {
  l: (v) => (v.art === 'passfeder' ? 'Passfederlänge l' : v.art === 'pressverband' ? <>Fugenlänge l<sub>F</sub></> : 'tragende Länge L'),
  d: (v) => (v.art === 'profil' ? (v.pw.profil === 'zahnwelle' ? <>Bezugsdurchmesser d<sub>B</sub></> : 'Außendurchmesser D') : 'Wellendurchmesser d'),
  D: () => 'Nabenaußen-Ø D',
  U: () => <>Übermaß U<sub>k</sub> … U<sub>g</sub></>,
  anzahl: () => 'Anzahl Passfedern',
  reihe: () => 'Reihe DIN ISO 14',
};
const MINDEST_EINHEIT: Partial<Record<MindestKey, string>> = { l: 'mm', d: 'mm', D: 'mm', U: 'µm' };

function WerkstoffEingabe<T extends PfWerkstoffEingabe>(props: { titel: string; kurz?: string; teil: PassfederBauteil; w: T; onChange: (w: T) => void; fS?: boolean; children?: ReactNode }) {
  const { w } = props;
  const std = useContext(VStd);
  const gruppen = (Object.keys(PF_GRUPPE_NAME) as PassfederWerkstoffGruppe[]).filter((g) => stuetzfaktoren(props.teil, g));
  const sf = stuetzfaktoren(props.teil, w.gruppe);
  const mitFS = props.fS !== false;
  // die Werkstoffart nach DIN 7190-1 folgt der Gruppe, solange sie nicht eigens gewählt wird
  const art = (gruppe: PassfederWerkstoffGruppe, R: number, pv?: string) => ('pv' in w ? { pv: pv ?? pvArtFuer(gruppe, R) } : {});
  const liste = NABEN_WERKSTOFFE.filter((x) => stuetzfaktoren(props.teil, x.gruppe));
  const gruppenListe = gruppen.filter((g) => liste.some((x) => x.gruppe === g));
  const bekannt = liste.some((x) => x.name === w.name);
  const waehle = (n: NabenWerkstoff) =>
    props.onChange({ ...w, name: n.name, gruppe: n.gruppe, R: n.R, fS: stuetzfaktoren(props.teil, n.gruppe)?.fS[0] ?? w.fS, ...art(n.gruppe, n.R, n.pv) });
  return (
    <div className="grid three">
      <Field
        label={props.titel}
        kurz={props.kurz}
        tabelle={(schliessen) => (
          <NabenWerkstoffTabelle
            teil={props.teil}
            aktiv={w.name}
            onWahl={(n) => {
              waehle(n);
              schliessen();
            }}
          />
        )}
        hint={<Hilfe was="Werkstoff aus der Liste; Gruppe und Streckgrenze werden mit eingetragen. Fehlt er, „Eigener Werkstoff“ mit Gruppe und Werten aus dem Werkstoffblatt." wofuer={mitFS ? 'Zulässige Flächenpressung nach DIN 6892.' : 'Zulässiger Fugendruck und Elastizitätswerte nach DIN 7190-1.'} />}
      >
        {(id) => (
          <select
            id={id}
            value={bekannt ? w.name : EIGENER}
            onChange={(e) => {
              const n = liste.find((x) => x.name === e.target.value);
              if (n) waehle(n);
              else props.onChange({ ...w, name: '' });
            }}
          >
            {gruppenListe.map((g) => (
              <optgroup key={g} label={PF_GRUPPE_NAME[g]}>
                {liste.filter((x) => x.gruppe === g).map((x) => (
                  <option key={x.name} value={x.name}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={EIGENER}>Eigener Werkstoff …</option>
          </select>
        )}
      </Field>
      {!bekannt && (
        <>
          <SelectField
            label="Werkstoffgruppe"
            kurz="Gruppe"
            value={w.gruppe}
            options={gruppen.map((g) => ({ value: g, label: PF_GRUPPE_NAME[g] }))}
            onChange={(gruppe) => props.onChange({ ...w, gruppe, fS: stuetzfaktoren(props.teil, gruppe)?.fS[0] ?? w.fS, ...art(gruppe, w.R) })}
            hint={<Hilfe wofuer={mitFS ? <>Stützfaktor f<sub>S</sub> nach DIN 6892, Tabelle B.1.</> : 'Elastizitätswerte nach DIN 7190-1, Tabelle 7.'} />}
          />
          <Field label="Bezeichnung" optional>
            {(id) => <input id={id} value={w.name} placeholder="z. B. 20MnCr5" onChange={(e) => props.onChange({ ...w, name: e.target.value })} />}
          </Field>
        </>
      )}
      <NumberField
        label={w.gruppe === 'gjl' ? <>Zugfestigkeit R<sub>m</sub></> : <>Streckgrenze R<sub>e</sub></>}
        kurz={w.gruppe === 'gjl' ? <>R<sub>m</sub></> : <>R<sub>e</sub></>}
        unit="N/mm²"
        value={w.R}
        min={0}
        onChange={(R) => props.onChange({ ...w, R })}
        standard={std(`${props.teil}.R`, w.R)}
        hint={<Hilfe woher="Werkstoffnorm für die vorliegende Abmessung; bei Gusseisen mit Lamellengraphit die Zugfestigkeit." wofuer={mitFS ? <>Zulässige Flächenpressung p<sub>zul</sub> = f<sub>S</sub>·R<sub>e</sub>.</> : 'Zulässige Spannung bzw. Pressung in der Nabe; maßgebend ist der schwächere Werkstoff.'} />}
      />
      {mitFS && (
        <NumberField
          label={<>Stützfaktor f<sub>S</sub></>}
          kurz={<>f<sub>S</sub></>}
          value={w.fS}
          min={1}
          onChange={(fS) => props.onChange({ ...w, fS })}
          standard={std(`${props.teil}.fS`, w.fS)}
          hint={sf ? <Hilfe was="Stützwirkung bei örtlich begrenzter Pressung." woher={`DIN 6892, Tabelle B.1: ${sf.fS[0] === sf.fS[1] ? fmt(sf.fS[0]) : `${fmt(sf.fS[0])} bis ${fmt(sf.fS[1])}`}${sf.fS[0] !== sf.fS[1] ? '; bei ungenügender Kenntnis des Werkstoffs der kleinere Wert' : ''}.`} /> : undefined}
        />
      )}
      {props.children}
    </div>
  );
}

/** berechnete Zwischenwerte einer Verbindung */
export function passfederItems(e: VerbindungsErgebnis): Derived[] {
  const r = e.r!;
  const x = e.eingabe!;
  return [
    { key: 'Mt', sym: <>M<sub>teq</sub></>, wert: r.Mteq, digits: 1, einheit: 'Nm', formel: <>K<sub>A</sub>·M<sub>tnenn</sub> = {fmt(x.KA)}·{fmt(x.Mtnenn, 1)}</>, info: e.momentQuelle ? `aus dem Entwurf: ${e.momentQuelle}` : undefined, quelle: 'DIN 6892, Gl. (1)' },
    { key: 'Mtmax', sym: <>M<sub>tmax</sub></>, wert: r.Mtmax, digits: 1, einheit: 'Nm', info: x.MtmaxRueck > 0 ? 'in beiden Richtungen (wechselnd)' : 'nur in einer Richtung' },
    { key: 't1', sym: <>t<sub>1tr</sub></>, wert: r.t1tr, digits: 2, einheit: 'mm', formel: <>t<sub>1</sub> − (r + s<sub>1</sub>) − ½(d − √(d² − (b + 2s<sub>1</sub>)²))</>, info: `b × h = ${fmt(x.b)} × ${fmt(x.h)}, t1 = ${fmt(x.t1)}, r = ${fmt(x.r, 2)} mm`, quelle: 'DIN 6892, Gl. (4); DIN 6885-1' },
    { key: 't2', sym: <>t<sub>2tr</sub></>, wert: r.t2tr, digits: 2, einheit: 'mm', formel: <>h − t<sub>1</sub> − (r + s<sub>2</sub>) + ½(d − √(d² − (b + 2s<sub>2</sub>)²))</>, quelle: 'DIN 6892, Gl. (5)' },
    { key: 'ltr', sym: <>l<sub>tr</sub></>, wert: r.ltr, digits: 1, einheit: 'mm', info: <>Welle l<sub>1tr</sub> = {fmt(r.l1tr, 1)} mm, Nabe l<sub>2tr</sub> = {fmt(r.l2tr, 1)} mm</>, quelle: 'DIN 6892, Gl. (6) bis (8)' },
    { key: 'Kl', sym: <>K<sub>λ</sub></>, wert: r.Klambda, digits: 3, info: <>K<sub>λe</sub> = {fmt(r.KlambdaE, 3)} bei Q<sub>A</sub> = {fmt(r.QA, 3)}, l<sub>tr</sub>/d = {fmt(Math.min(r.ltr, r.l2tr) / x.d, 2)}, a<sub>0</sub>/l<sub>tr</sub> = {fmt(x.a0Rel)}; aus den Diagrammen abgelesen und interpoliert (Näherung)</>, quelle: 'DIN 6892, Gl. (14), (15), Bilder 4 bis 6' },
    { key: 'Kn', sym: <>K<sub>ν</sub></>, wert: r.KnuEq, digits: 3, info: x.anzahl === 2 ? <>für p<sub>max</sub>: {fmt(r.KnuMax, 3)}</> : 'eine Passfeder', quelle: 'DIN 6892, Gl. (13)' },
    { key: 'KR', sym: <>K<sub>R,eq</sub></>, wert: r.KReq, digits: 3, info: <>K<sub>R,max</sub> = {fmt(r.KRmax, 3)}{x.MtRmin > 0 ? '' : '; ohne Übermaßpassung 1'}</>, quelle: 'DIN 6892, Gl. (17), (18)' },
    {
      key: 'C',
      sym: 'Methode C (Vergleich)',
      wert: r.methodeC.zulaessig ? `${fmt(r.methodeC.Mtzul, 0)} Nm` : 'nicht zulässig',
      info: r.methodeC.zulaessig ? <>zulässiges Moment mit p<sub>zul</sub> = 0,9·R<sub>e,min</sub> = {fmt(r.methodeC.pzul, 0)} N/mm²; M<sub>teq</sub> = {fmt(r.Mteq, 0)} Nm</> : 'bei Richtungsumkehr des Moments nur Methode B (DIN 6892, 8.2 c)',
      quelle: 'DIN 6892, Gl. (34), (35), zum Vergleich',
    },
  ];
}

/** Schritte einer Verbindung je nach Art */
type VSchritt = 'art' | 'last' | 'passung' | 'werkstoff' | 'fuegen' | 'profil' | 'ergebnis';
const V_SCHRITT: Record<VSchritt, string> = { art: 'Art und Maße', last: 'Belastung', passung: 'Passung', werkstoff: 'Werkstoffe', fuegen: 'Fügen', profil: 'Profil und Werkstoff', ergebnis: 'Ergebnis' };
function vSchrittIds(v: Verbindung): VSchritt[] {
  if (v.art === 'pressverband') return ['art', 'last', 'passung', 'werkstoff', 'fuegen', 'ergebnis'];
  if (v.art === 'profil') return ['art', 'last', 'profil', 'ergebnis'];
  return ['art', 'last', 'werkstoff', 'ergebnis'];
}
/** Schritt, in dem ein Standardwert eingegeben wird */
function vSchrittVon(pfad: string, v: Verbindung): VSchritt {
  if (pfad === 'D' || pfad === 'a0Rel') return 'art';
  if (['NL', 'KA', 'stossfaktor'].includes(pfad)) return 'last';
  if (pfad === 'pv.RzA' || pfad === 'pv.RzI') return 'passung';
  if (pfad === 'pv.tAzul') return 'fuegen';
  if (v.art === 'profil') return 'profil';
  return 'werkstoff';
}
function verbindungSchritte(p: Welle, v: Verbindung, el: WnvElement | undefined, e: VerbindungsErgebnis): SchrittInfo[] {
  const ids = vSchrittIds(v);
  const passt = verbindungStandardPasst(p, v, el);
  const offen = offeneStandardKeys(v.standard, v, passt);
  const weiter = v.fortschritt ?? -1;
  return ids.map((id, i) => ({
    titel: V_SCHRITT[id],
    fertig: weiter >= i && (id !== 'ergebnis' || e.ok !== undefined),
    offen: offen.filter((k) => vSchrittVon(k, v) === id).length,
  }));
}

function VerbindungKarte(props: {
  pruefstelle: Pruefstelle;
  p: Welle;
  v: Verbindung;
  el?: WnvElement;
  onChange: (v: Verbindung) => void;
  onPatch: (patch: Partial<Welle>) => void;
  onRemove: () => void;
  i: number;
  n: number;
  onVerschieben: (d: -1 | 1) => void;
  onDuplizieren: () => void;
  ansicht: Ansicht;
  start?: number;
  setAnsicht: (a: Ansicht, schritt?: number) => void;
}) {
  const { p, v, el } = props;
  const set = (patch: Partial<Verbindung>) => props.onChange({ ...v, ...patch });
  const std = markierer(v, v.standard, (patch) => set(patch as Partial<Verbindung>));
  const e = rechneVerbindung(p, v, el);
  const d = el?.d ?? v.d;
  const l = el?.l ?? v.l;
  const anzahl = el?.anzahl ?? v.anzahl;
  const lasten = momentLasten(p);
  const last = lasten.find((x) => x.id === v.lastId);
  const ausEntwurf = v.lastQuelle === 'entwurf' && !!p.entwurf && (!!el || !!last);
  // bei Verknüpfung gehen Länge und Anzahl in die Gestaltung
  const setGestaltung = (patch: Partial<Verbindung>) => {
    const r = inGestaltung(p, { ...v, ...patch });
    if (r.patch) props.onPatch(r.patch);
  };
  const setGeo = (patch: Partial<Verbindung>) => (el ? setGestaltung(patch) : set(patch));
  const uebernahme = !el && p.gestaltung ? inGestaltung(p, v) : undefined;
  const m = v.art === 'passfeder' ? passfederFuer(d) : undefined;
  const kurz =
    v.art === 'passfeder'
      ? m && <>Passfeder {v.form} {fmt(m.b)}×{fmt(m.h)}×{fmt(l)}{anzahl === 2 ? ', zwei Stück' : ''}</>
      : v.art === 'pressverband'
        ? <>Pressverband {e.pv?.passung ?? ''}, l = {fmt(l)} mm</>
        : <>{e.pw?.bezeichnung ?? 'Profilwelle'}, l = {fmt(l)} mm</>;
  const laengeLabel = v.art === 'passfeder' ? 'Passfederlänge l' : v.art === 'pressverband' ? 'Fugenlänge lF' : 'tragende Länge L';
  const schritte = verbindungSchritte(p, v, el, e);
  const ids = vSchrittIds(v);
  const passt = verbindungStandardPasst(p, v, el);
  const inhalt = (id: VSchritt) => (
    <>
      {id !== 'ergebnis' && <StandardLeiste std={v.standard} obj={v} passt={(k) => passt(k) && vSchrittVon(k, v) === id} setze={(standard) => set({ standard })} patch={(x) => set(x as Partial<Verbindung>)} />}
      {id === 'art' && (
        <>
        <BildWahl
          label="Art"
          value={v.art}
          options={(Object.keys(ART_NAME) as VerbindungsArt[]).map((a) => ({ value: a, label: ART_NAME[a], bild: VERBINDUNG_BILD[a] }))}
          onChange={(art) => set({ art, elementId: undefined, d, l, fortschritt: Math.min(v.fortschritt ?? -1, 0) })}
          hint={el ? 'Ein Wechsel der Art löst die Verknüpfung mit der Gestaltung; danach kann die neue Art übernommen werden.' : undefined}
        />
        <div className="grid three">
          <NurGefuehrt>
            <Field label="Name" optional>{(id) => <input id={id} value={v.name} onChange={(ev) => set({ name: ev.target.value })} />}</Field>
          </NurGefuehrt>
          {lasten.length > 0 && (
            <SelectField
              label="Sitz an der Last" kurz="Last"
              value={v.lastId ?? ''}
              options={[{ value: '', label: 'keine (eigene Lage)' }, ...lasten.map((x) => ({ value: x.id, label: `${x.name} (x = ${fmt(x.x)} mm)` }))]}
              onChange={(lastId) => set({ lastId: lastId || undefined, lastQuelle: lastId ? v.lastQuelle : 'eigen' })}
              hint={<Hilfe was="Die Last des Entwurfs, an der die Nabe sitzt (Zahnrad, Kupplung)." wofuer="Von dort kommen Lage und Drehmoment." />}
            />
          )}
          {el ? (
            <Uebernommen label="Wellendurchmesser d" kurz="d" unit="mm" wert={fmt(d)} quelle="Gestaltung" href={href(p.id, 'gestaltung')} />
          ) : (
            <NumberField
              label={v.art === 'profil' ? (v.pw.profil === 'zahnwelle' ? 'Bezugsdurchmesser dB' : 'Außendurchmesser D') : 'Wellendurchmesser d'}
              kurz={v.art === 'profil' ? (v.pw.profil === 'zahnwelle' ? <>d<sub>B</sub></> : 'D') : 'd'}
              unit="mm"
              value={v.d}
              onChange={(d) => set({ d })}
              hint={p.gestaltung ? undefined : 'Ohne Gestaltung aus d′ des Entwurfs an der Last, auf 5 mm aufgerundet.'}
            />
          )}
          <NumberField
            label={laengeLabel}
            kurz={v.art === 'passfeder' ? 'l' : v.art === 'pressverband' ? <>l<sub>F</sub></> : 'L'}
            unit="mm"
            value={l}
            min={0}
            onChange={(l) => setGeo({ l })}
            hint={`${v.art === 'passfeder' ? 'Normlängen nach DIN 6885-1. ' : ''}${el ? 'Änderungen gehen direkt in die Gestaltung.' : ''}` || undefined}
          />
          <NumberField
            label="Nabenaußen-Ø D"
            kurz={<>D<sub>Nabe</sub></>}
            unit="mm"
            value={v.D}
            min={0}
            onChange={(D) => set({ D })}
            standard={std('D', v.D)}
            hint={<Hilfe was="Außendurchmesser der Nabe." woher="Zeichnung des Rads; bei Zahnrädern etwa der Fußkreis bzw. der Steg, bei abgesetzter Nabe der Ersatzdurchmesser (DIN 6892)." wofuer="Nabenspannungen; beim Pressverband möglichst d/D ≤ 0,5." />}
          />
          {v.art === 'passfeder' && (
            <>
              <SelectField
                label="Anzahl"
                value={anzahl}
                options={[
                  { value: 1, label: 'eine Passfeder' },
                  { value: 2, label: 'zwei Passfedern (180°)' },
                ]}
                onChange={(anzahl) => setGeo({ anzahl })}
              />
              <BildWahl
                label="Passfederform"
                kurz="Form"
                value={v.form}
                breit
                options={[
                  { value: 'A', label: 'rundstirnig (A, E, C)', bild: PASSFEDER_BILD.A },
                  { value: 'B', label: 'geradstirnig (B, D, F)', bild: PASSFEDER_BILD.B },
                  { value: 'AB', label: 'kombiniert (AB)', bild: PASSFEDER_BILD.AB },
                ]}
                onChange={(form) => set({ form })}
                hint={<Hilfe woher="Zeichnung; meist rundstirnig (Form A) in einer gefrästen Nut." wofuer={<>Tragende Länge: rundstirnig l<sub>tr</sub> = l − b, geradstirnig l<sub>tr</sub> = l, kombiniert l − b/2.</>} />}
              />
              <NumberField
                label="Nabenlänge"
                kurz="Nabe l"
                unit="mm"
                value={v.nabenlaenge}
                min={0}
                onChange={(nabenlaenge) => set({ nabenlaenge })}
                hint={<Hilfe was="Tragende Länge der Nabennut; 0, wenn die Passfeder ganz in der Nabe liegt." woher="Nabenbreite aus der Zeichnung." wofuer="Ragt die Passfeder heraus, trägt sie in der Welle höchstens 1·b über die Nabe hinaus mit." />}
              />
              <SelectField
                label="Lastein- bzw. -ableitung"
                kurz="Einleitung"
                value={v.a0Rel}
                options={LAGE}
                onChange={(a0Rel) => set({ a0Rel })}
                standard={std('a0Rel', v.a0Rel)}
                hint={<Hilfe was="Wo die Nabe das Moment ein- oder ableitet (z. B. Mitte Zahnkranz), bezogen auf die Passfeder." woher="Lage des Zahnkranzes zur Nut in der Zeichnung; ohne Kenntnis „Mitte“." wofuer="Ungleichmäßige Lastverteilung Kλ; „hinten“ ist günstig (DIN 6892)." />}
              />
              <NumberField label={<>Fase Wellennut s<sub>1</sub></>} kurz={<>s<sub>1</sub></>} unit="mm" value={v.s1} min={0} onChange={(s1) => set({ s1 })} hint={<Hilfe was="Fase oder Rundung an der Nutkante; 0 ohne." woher="Zeichnung oder DIN 6885-1." wofuer="Verkleinert die tragende Nuttiefe." />} />
              <NumberField label={<>Fase Nabennut s<sub>2</sub></>} kurz={<>s<sub>2</sub></>} unit="mm" value={v.s2} min={0} onChange={(s2) => set({ s2 })} hint={<Hilfe was="Fase oder Rundung an der Nutkante der Nabe; 0 ohne." woher="Zeichnung oder DIN 6885-1." wofuer="Verkleinert die tragende Nuttiefe." />} />
            </>
          )}
        </div>
        <Hinweise
          liste={[
            ...(el ? [`Verknüpft mit „${el.name}“ der Gestaltung; Durchmesser und Länge gelten dort.`] : []),
          ]}
        />
        <Mindestwerte
          zeilen={mindestwerte(p, v, el).map((z) => ({
            key: z.key,
            label: MINDEST_LABEL[z.key](v),
            einheit: MINDEST_EINHEIT[z.key],
            vorhanden: z.vorhanden,
            noetig: z.noetig,
            ok: z.ok,
            hinweis: z.hinweis,
            aktion: z.patch ? (
              <button className="link" onClick={() => (z.geo ? setGeo(z.patch!) : set(z.patch!))}>übernehmen</button>
            ) : z.gestaltung && !z.ok ? (
              <a className="link" href={href(p.id, 'gestaltung')}>in der Gestaltung</a>
            ) : undefined,
          }))}
        />
        <NurGefuehrt>
        {uebernahme && (
          <div className="grid">
            <SelectField
              label="Abschnitt in der Gestaltung"
              value={v.abschnittId ?? ''}
              options={[
                { value: '', label: last ? `an der Last „${last.name}“ (x = ${fmt(last.x)} mm)` : 'bitte wählen' },
                ...p.gestaltung!.abschnitte.filter((a) => a.art !== 'kegel').map((a) => ({ value: a.id, label: `${a.name} (Ø${fmt(a.d)} × ${fmt(a.l)} mm)` })),
              ]}
              onChange={(abschnittId) => set({ abschnittId: abschnittId || undefined })}
              hint={<Hilfe was="Abschnitt, in den die Verbindung als Element übernommen wird." wofuer="Danach gelten Durchmesser und Länge aus der Gestaltung." />}
            />
          </div>
        )}
        {uebernahme && (
          <div className="actions">
            {uebernahme.patch ? (
              <>
                <button onClick={() => props.onPatch(uebernahme.patch!)}>
                  <Icon name="gestaltung" /> In die Gestaltung übernehmen
                </button>
                <span className="hint">{uebernahme.text}</span>
              </>
            ) : (
              <span className="hint">{uebernahme.fehler}</span>
            )}
          </div>
        )}
        </NurGefuehrt>

        </>
      )}
      {id === 'last' && (
        <>
        <div className="grid three">
          {(el || last) && p.entwurf && (
            <HerkunftWahl label="Herkunft Drehmoment" value={v.lastQuelle} aus="entwurf" eigen="eigen" modul="Entwurf" onChange={(lastQuelle) => set(lastQuelle === 'eigen' && e.moment ? { lastQuelle, Mtnenn: Math.round(e.moment.Mtnenn * 10) / 10, zeit: e.moment.wechselnd ? 'wechselnd' : v.zeit === 'wechselnd' ? 'schwellend' : v.zeit } : { lastQuelle })} />
          )}
          {ausEntwurf ? (
            <>
              <Uebernommen label={<>Nennmoment M<sub>tnenn</sub></>} kurz="T" unit="Nm" wert={e.moment ? fmt(e.moment.Mtnenn, 1) : undefined} quelle="Entwurf" href={href(p.id, 'entwurf')} />
              <Uebernommen label="Zeitlicher Verlauf" kurz="Verlauf" wert={e.moment ? (e.moment.wechselnd ? ZEIT_LABEL.wechselnd : 'ohne Richtungswechsel') : undefined} quelle="Entwurf" href={href(p.id, 'entwurf')} />
              <LastfaktorenAusEntwurf welleId={p.id} werte={p.entwurf!} />
            </>
          ) : (
            <>
              <NumberField label={<>Nennmoment M<sub>tnenn</sub></>} kurz="T" unit="Nm" value={v.Mtnenn} min={0} onChange={(Mtnenn) => set({ Mtnenn })} hint={<Hilfe woher="Aufgabenstellung oder aus der Leistung: T = 9550·P/n (P in kW, n in 1/min)." />} />
              {v.art === 'passfeder' && (
                <SelectField
                  label="Zeitlicher Verlauf"
                  kurz="Verlauf"
                  value={v.zeit}
                  options={(Object.keys(ZEIT_LABEL) as Zeitverlauf[]).map((z) => ({ value: z, label: ZEIT_LABEL[z] }))}
                  onChange={(zeit) => set({ zeit })}
                  hint={<Hilfe was="Wie sich das Moment über eine Periode ändert; eingegeben wird der Höchstwert." wofuer={<>„wechselnd“ heißt Lastrichtungswechsel (Reversierbetrieb) mit dem Faktor f<sub>W</sub> nach DIN 6892.</>} />}
                />
              )}
              <Lastfaktoren werte={v} onChange={set} std={std} />
            </>
          )}
          {v.art === 'passfeder' && (
            <>
              <NumberField
                label={<>Reibschlussmoment M<sub>tR,min</sub></>}
                kurz={<>M<sub>tR,min</sub></>}
                unit="Nm"
                value={v.MtRmin}
                min={0}
                onChange={(MtRmin) => set({ MtRmin })}
                hint={<Hilfe was="Moment, das die Passung schon durch Reibung überträgt; 0 bei Spiel- oder Übergangspassung." woher="Pressverbandsrechnung nach DIN 7190-1 für die nutfreie Bohrung." wofuer="Entlastet die Passfeder." />}
              />
              <NumberField
                label={<>Lastspitzen N<sub>L</sub></>}
                kurz={<>N<sub>L</sub></>}
                value={v.NL}
                min={0}
                onChange={(NL) => set({ NL })}
                standard={std('NL', v.NL)}
                hint={<Hilfe was="Anzahl der Spitzenmomente (Anfahren, Blockieren) über die Lebensdauer." woher="Schätzung, z. B. Anläufe pro Tag mal Betriebstage; ohne Kenntnis 10⁸ (sichere Seite)." wofuer={<>Lastspitzenfaktor f<sub>L</sub>: ab 10⁸ gilt 1, seltene Spitzen erlauben bis 1,5.</>} />}
              />
              {(ausEntwurf ? e.moment?.wechselnd : v.zeit === 'wechselnd') ? (
                <>
                  <HerkunftWahl
                    label={<>Herkunft N<sub>W</sub></>}
                    value={v.NWQuelle}
                    aus="grunddaten"
                    eigen="eigen"
                    modul="Grunddaten"
                    detail="2·60·n·Lh"
                    was={<>Anzahl der Richtungswechsel des Moments über die Lebensdauer; bei einer Kurbel zwei je Umdrehung. Lastrichtungswechselfaktor f<sub>W</sub> = 2·N<sub>W</sub><sup>−0,1</sup> ≤ 1 (DIN 6892).</>}
                    onChange={(NWQuelle) => set(NWQuelle === 'eigen' ? { NWQuelle, NW: lastwechsel(p, v) ?? v.NW } : { NWQuelle })}
                  />
                  {v.NWQuelle === 'eigen' ? (
                    <NumberField label={<>Lastwechsel N<sub>W</sub></>} kurz={<>N<sub>W</sub></>} value={v.NW} min={0} onChange={(NW) => set({ NW })} />
                  ) : (
                    <Uebernommen label={<>Lastwechsel N<sub>W</sub></>} kurz={<>N<sub>W</sub></>} wert={lastwechsel(p, v) !== undefined ? fmtN(lastwechsel(p, v)!) : undefined} quelle="Grunddaten" href={href(p.id, 'grunddaten')} />
                  )}
                </>
              ) : null}
            </>
          )}
          {v.art === 'pressverband' && (
            <NumberField
              label={<>Axialkraft F<sub>ax</sub></>}
              kurz={<>F<sub>ax</sub></>}
              optional
              unit="N"
              value={v.pv.Fax}
              min={0}
              onChange={(Fax) => set({ pv: { ...v.pv, Fax } })}
              hint={<Hilfe was={<>Axialkraft, die zusätzlich über die Fuge geht, mit K<sub>A</sub>.</>} woher="Zum Beispiel Axialkraft der Schrägverzahnung aus dem Entwurf." wofuer="Wird mit der Umfangskraft zur Rutschkraft zusammengesetzt (Roloff/Matek)." />}
            />
          )}
        </div>

        </>
      )}
      <VStd.Provider value={std}>
        {v.art === 'passfeder' && <PassfederTeil v={v} e={e} set={set} teil={id} />}
        {v.art === 'pressverband' && <PressverbandTeil p={p} v={v} el={el} d={d} e={e} set={set} teil={id} />}
        {v.art === 'profil' && <ProfilTeil v={v} d={d} dFrei={!el} e={e} set={set} teil={id} />}
      </VStd.Provider>
      {id === 'ergebnis' && e.ok !== undefined && (
        <NurGefuehrt>
          <div className="diagramm-klein">
            <LaengenDiagramm p={p} v={v} el={el} />
          </div>
        </NurGefuehrt>
      )}
    </>
  );
  return (
    <SchrittKarte
      id={`v-${v.id}`}
      className="verbindung"
      ansicht={props.ansicht}
      setAnsicht={(a) => props.setAnsicht(a)}
      fertig={(v.fortschritt ?? -1) >= ids.length - 1}
      kopf={
        <>
          <span className={`k-tag ${props.pruefstelle.status}`}>{props.pruefstelle.kennung}</span>
          <span className="fold-title">{v.name}</span>
          <span className="fold-meta">
            d = {fmt(d)} mm{kurz && <> · {kurz}</>}
          </span>
        </>
      }
      status={<PruefStatusKopf {...props.pruefstelle} />}
      werkzeug={<ListenWerkzeug was="Verbindung" i={props.i} n={props.n} onVerschieben={props.onVerschieben} onDuplizieren={props.onDuplizieren} onLoeschen={props.onRemove} />}
      kompakt={<KompaktAnsicht schritte={schritte.map((x, i) => ({ ...x, inhalt: inhalt(ids[i]) }))} onSchritt={(i) => props.setAnsicht('bearbeiten', i)} />}
      gefuehrt={<VerbindungGefuehrt key={props.start ?? -1} v={v} e={e} schritte={schritte} start={props.start} set={set} inhalt={(i) => inhalt(ids[i])} onFertig={() => props.setAnsicht('zu')} />}
    />
  );
}

/** Geführte Ansicht einer Verbindung */
function VerbindungGefuehrt(props: { v: Verbindung; e: VerbindungsErgebnis; schritte: SchrittInfo[]; start?: number; set: (patch: Partial<Verbindung>) => void; inhalt: (i: number) => ReactNode; onFertig: () => void }) {
  const { v, schritte } = props;
  const [aktiv, setAktiv] = useSchritt(schritte, v.fortschritt, (fortschritt) => props.set({ fortschritt }), props.start);
  return (
    <Schrittfolge
      schritte={schritte}
      aktiv={aktiv}
      onWahl={setAktiv}
      abschluss={
        <button
          className="primary"
          disabled={props.e.ok === undefined}
          onClick={() => {
            props.set({ fortschritt: schritte.length - 1 });
            props.onFertig();
          }}
        >
          <Icon name="check" /> Fertig
        </button>
      }
    >
      {props.inhalt(aktiv)}
    </Schrittfolge>
  );
}

function Fehler({ e }: { e: VerbindungsErgebnis }) {
  return <NochEinzugeben meldungen={[e.fehler]} />;
}

function PassfederTeil({ v, e, set, teil }: { v: Verbindung; e: VerbindungsErgebnis; set: (patch: Partial<Verbindung>) => void; teil: VSchritt }) {
  const std = useContext(VStd);
  if (teil === 'ergebnis') return <VerbindungErgebnis e={e} berechnet={e.r && <DerivedBar items={passfederItems(e)} />} hinweise={e.r?.hinweise} />;
  if (teil !== 'werkstoff') return null;
  return (
    <>
      <WerkstoffEingabe titel="Nabenwerkstoff" kurz="Nabe" teil="nabe" w={v.nabe} onChange={(nabe) => set({ nabe })} />
      <WerkstoffEingabe titel="Passfederwerkstoff" kurz="Passfeder" teil="feder" w={v.feder} onChange={(feder) => set({ feder })} />
      <div className="grid three">
        <NumberField
          label={<>Stützfaktor Welle f<sub>S</sub></>}
          kurz={<>f<sub>S</sub> Welle</>}
          value={v.fSWelle}
          min={1}
          onChange={(fSWelle) => set({ fSWelle })}
          standard={std('fSWelle', v.fSWelle)}
          hint={<Hilfe woher={<>DIN 6892, Tabelle B.1: 1,3 bis 1,7. Der Wellenwerkstoff kommt aus den Grunddaten (R<sub>e</sub> = σ<sub>S</sub>).</>} />}
        />
      </div>
    </>
  );
}

/** Ergebnis einer Verbindung: geführt der Ergebnisblock, kompakt eine Zeile mit maßgebendem Kriterium und erster Hilfe */
function VerbindungErgebnis({ e, berechnet, hinweise }: { e: VerbindungsErgebnis; berechnet?: ReactNode; hinweise?: Hinweis[] }) {
  return (
    <>
      <Fehler e={e} />
      {!e.fehler && e.kriterien && <Ergebnis kriterien={e.kriterien} befunde={verbindungBefunde(e)} berechnet={berechnet} hinweise={hinweise} />}
    </>
  );
}

const HAFT_TABELLE: Wertetabelle = {
  titel: 'Haftbeiwerte für Rutschen',
  quelle: 'DIN 7190-1, Tabelle 4 (Querpressverbände) und Tabelle 3 (Längspressverbände, νrl)',
  ecke: 'Paarung, Fügung',
  spalten: [{ label: 'ν' }],
  zeilen: HAFTBEIWERTE.map((h) => ({ label: h.text, sub: h.gruppe, werte: [h.nu] })),
  hinweis: 'Richtwerte auf der sicheren Seite. Bei Längspressverbänden gilt beim Einpressen der höhere Haftbeiwert für Lösen (Tabelle 3).',
};
const PROFIL_S_TABELLE: Wertetabelle = {
  titel: 'Sicherheit für die zulässige Flankenpressung',
  quelle: 'Roloff/Matek, TB 12-1 b',
  ecke: 'Belastung',
  spalten: [{ label: 'Stahl, GS', sub: 'pzul = Re/S' }, { label: 'GJL', sub: 'pzul = Rm/S' }],
  zeilen: [
    { label: 'einseitig, stoßfrei', werte: [[1.3, 1.5], [1.7, 1.8]] },
    { label: 'wechselnd, stoßhaft', werte: [[2.7, 3.6], [3.4, 4]] },
  ],
  hinweis: 'Für eine unbelastet verschiebbare Nabe S um den Faktor 3 erhöhen, für eine unter Last verschiebbare um den Faktor 6 (GJL 12).',
};
const TEMP_TABELLE: Wertetabelle = {
  titel: 'Größte Fügetemperatur des Außenteils',
  quelle: 'DIN 7190-1, Tabelle 8',
  ecke: 'Werkstoff der Nabe',
  spalten: [{ label: 'ϑ', sub: '°C' }],
  zeilen: FUEGETEMPERATUREN.map((t) => ({ label: t.text, werte: [t.t] })),
};

/** gebräuchliche Toleranzfelder der Welle für Übermaßpassungen */
const PRESSFELDER = ['n6', 'p6', 'r5', 'r6', 's5', 's6', 's7', 't6', 'u6', 'u7', 'u8', 'v6', 'x6', 'x7', 'x8', 'y6', 'z6', 'z7', 'z8', 'za7', 'za8', 'zb8', 'zc8'];

const ZUSTAND = { elastisch: 'elastisch', 'elastisch-plastisch': 'elastisch-plastisch', vollplastisch: 'vollplastisch', spiel: 'kein Übermaß' };

/** Übermaßfenster des Pressverbands und ISO-Passungen, die hineinpassen */
function UebermassVorschlag(props: { x: PressverbandEingabe; d: number; aktiv?: string; onWahl: (bohrungGrad: number, wellenfeld: string) => void }) {
  const f = uebermassFenster(props.x);
  const vorschlaege = f.Ukerf <= f.Ugzul ? passungenImFenster(props.d, f.Ukerf, f.Ugzul).slice(0, 8) : [];
  return (
    <div className="uebermass">
      {f.Ukerf > f.Ugzul ? (
        <Befunde
          befunde={[
            {
              titel: <>Kein Übermaß erfüllt beide Bedingungen</>,
              vergleich: <>nötig U<sub>k</sub> ≥ {fmt(f.Ukerf, 0)} µm &gt; zulässig U<sub>g</sub> ≤ {fmt(f.Ugzul, 0)} µm</>,
              ursachen: [<>Zum Übertragen braucht die Fuge p ≥ {fmt(f.pmin, 0)} N/mm², die Bauteile vertragen elastisch nur p ≤ {fmt(f.pmax, 0)} N/mm².</>],
              hilfen: [<>Längere Fuge oder größerer Fugendurchmesser (senkt den nötigen Fugendruck).</>, <>Größerer Nabenaußendurchmesser oder festerer Nabenwerkstoff (erhöht den zulässigen Fugendruck).</>, <>Höherer Haftbeiwert, z. B. Schrumpfverband entfettet.</>, <>Elastisch-plastische Auslegung zulassen.</>],
            },
          ]}
        />
      ) : vorschlaege.length ? (
        <ZeilenWahl
          titel="Passende ISO-Passungen (Einheitsbohrung)"
          quelle="ISO 286-1; die Übermaße enthalten noch die Glättung. Klick übernimmt die Passung."
          spalten={[{ label: 'Passung' }, { label: <>U<sub>k</sub> in µm</>, num: true }, { label: <>U<sub>g</sub> in µm</>, num: true }, { label: 'Reserve in µm', num: true }]}
          aktiv={props.aktiv}
          onWahl={(w) => props.onWahl(w.bohrungGrad, w.wellenfeld)}
          zeilen={vorschlaege.map((w, i) => ({
            key: w.text,
            zellen: [w.text, fmt(w.Uk, 0), fmt(w.Ug, 0), fmt(w.reserve, 0)],
            eignung: w.bohrungGrad === 7 ? 'übliche Werkstattgenauigkeit' : w.bohrungGrad === 6 ? 'feinere Fertigung (Schleifen)' : 'gröbere Fertigung',
            ueblich: i === 0,
            wert: w,
          }))}
        />
      ) : (
        <p className="hint">Keine Normpassung H6/5, H7/6 oder H8/7 passt in dieses Fenster; eigene Übermaße eintragen oder die Auslegung ändern.</p>
      )}
      <div className="diagramm-klein">
        <UebermassDiagramm x={props.x} />
      </div>
    </div>
  );
}

function PressverbandTeil({ p, v, el, d, e, set, teil }: { p: Welle; v: Verbindung; el?: WnvElement; d: number; e: VerbindungsErgebnis; set: (patch: Partial<Verbindung>) => void; teil: VSchritt }) {
  const pv = v.pv;
  const ws = wellenseite(p, v, el);
  const std = useContext(VStd);
  const setP = (patch: Partial<PvDaten>) => set({ pv: { ...pv, ...patch } });
  const felder = PRESSFELDER.filter((f) => {
    const m = /^([a-z]+)(\d+)$/.exec(f)!;
    return wellenfeld(m[1], Number(m[2]), d);
  });
  // Nabenwerkstoff mit anderer Werkstoffart: Haftbeiwert und Fügetemperatur passend vorbelegen
  const nabeAendern = (nabe: Verbindung['nabe']) =>
    set({ nabe, ...(nabe.pv !== v.nabe.pv ? { pv: { ...pv, nu: nabe.pv.startsWith('gj') ? 0.1 : pv.nu, tAzul: nabe.pv === 'stahl' ? pv.tAzul : 350 } } : {}) });
  const r = e.pv?.r;
  const x = e.pv?.eingabe;
  return (
    <>
      {teil === 'passung' && (
      <>
      <div className="grid three">
        <SelectField
          label="Übermaß"
          value={pv.passung}
          options={[
            { value: 'iso', label: 'ISO-Passung (Einheitsbohrung)' },
            { value: 'eigen', label: 'eigene Übermaße' },
          ]}
          onChange={(passung) => setP({ passung })}
        />
        {pv.passung === 'iso' ? (
          <>
            <SelectField label="Bohrung" kurz="Bohrung" value={pv.bohrungGrad} options={IT_GRADE.filter((g) => g >= 5 && g <= 9).map((g) => ({ value: g, label: `H${g}` }))} onChange={(bohrungGrad) => setP({ bohrungGrad })} hint={<Hilfe woher="Zeichnung; Standard ist H7 (Einheitsbohrung)." />} />
            <SelectField
              label="Welle"
              value={pv.wellenfeld}
              options={(felder.includes(pv.wellenfeld) ? felder : [pv.wellenfeld, ...felder]).map((f) => ({ value: f, label: f }))}
              onChange={(wellenfeld) => setP({ wellenfeld })}
              hint={<Hilfe was="Toleranzfeld der Welle nach ISO 286." woher="Zeichnung; für Presspassungen z. B. H7/s6 oder H7/u6. Paarungen: H6 mit Grad 5, H7 mit 6, H8 mit 7." wofuer="Größt- und Kleinstübermaß." />}
            />
          </>
        ) : (
          <>
            <NumberField label={<>Höchstübermaß U<sub>g</sub></>} kurz={<>U<sub>g</sub></>} unit="µm" value={pv.Ug} onChange={(Ug) => setP({ Ug })} hint={<Hilfe woher="Größtmaß Welle minus Kleinstmaß Bohrung." wofuer="Spannungen in Nabe und Welle." />} />
            <NumberField label={<>Mindestübermaß U<sub>k</sub></>} kurz={<>U<sub>k</sub></>} unit="µm" value={pv.Uk} onChange={(Uk) => setP({ Uk })} hint={<Hilfe woher="Kleinstmaß Welle minus Größtmaß Bohrung." wofuer="Übertragbares Moment (Rutschsicherheit)." />} />
          </>
        )}
        <NumberField label={<>Rautiefe Nabe R<sub>zA</sub></>} kurz={<>R<sub>zA</sub></>} unit="µm" value={pv.RzA} min={0} onChange={(RzA) => setP({ RzA })} tabelle={RZ_TABELLE} standard={std('pv.RzA', pv.RzA)} hint={<Hilfe woher="Zeichnung (oft als Ra: Rz ≈ 4 bis 7·Ra) oder Tabelle nach Bearbeitung." wofuer="Glättung beim Fügen mindert das wirksame Übermaß." />} />
        {ws.aus ? (
          <>
            <Uebernommen label={<>Rautiefe Welle R<sub>zI</sub></>} kurz={<>R<sub>zI</sub></>} unit="µm" wert={fmt(ws.RzI)} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={<Hilfe wofuer="Glättung beim Fügen mindert das wirksame Übermaß." />} />
            <Uebernommen label={<>Wellenbohrung D<sub>iI</sub></>} kurz={<>D<sub>iI</sub></>} unit="mm" wert={fmt(ws.DiI)} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={<Hilfe was="Größte Bohrung der Welle im Bereich der Fuge; 0 bei Vollwelle." />} />
          </>
        ) : (
          <>
            <NumberField label={<>Rautiefe Welle R<sub>zI</sub></>} kurz={<>R<sub>zI</sub></>} unit="µm" value={pv.RzI} min={0} onChange={(RzI) => setP({ RzI })} tabelle={RZ_TABELLE} standard={std('pv.RzI', pv.RzI)} hint={<Hilfe woher="Zeichnung (oft als Ra: Rz ≈ 4 bis 7·Ra) oder Tabelle nach Bearbeitung." wofuer="Glättung beim Fügen mindert das wirksame Übermaß." />} />
            <NumberField label={<>Wellenbohrung D<sub>iI</sub></>} kurz={<>D<sub>iI</sub></>} optional unit="mm" value={pv.DiI} min={0} onChange={(DiI) => setP({ DiI })} hint={<Hilfe was="Bohrung der Welle im Bereich der Fuge; 0 bei Vollwelle." />} />
          </>
        )}
      </div>

      <NurGefuehrt>
        {x && <UebermassVorschlag x={x} d={d} aktiv={pv.passung === 'iso' ? `H${pv.bohrungGrad}/${pv.wellenfeld}` : undefined} onWahl={(bohrungGrad, wellenfeld) => setP({ passung: 'iso', bohrungGrad, wellenfeld })} />}
      </NurGefuehrt>
      </>
      )}

      {teil === 'werkstoff' && (
      <>
      <WerkstoffEingabe titel="Nabenwerkstoff" kurz="Nabe" teil="nabe" fS={false} w={v.nabe} onChange={nabeAendern}>
        <SelectField
          label="Elastizitätswerte"
          kurz="E-Werte"
          value={v.nabe.pv}
          options={Object.keys(PV_WERKSTOFFE).map((k) => ({ value: k, label: PV_WERKSTOFF_NAME[k] }))}
          onChange={(art) => nabeAendern({ ...v.nabe, pv: art })}
          hint={<Hilfe was="E-Modul, Querdehnzahl und Ausdehnungskoeffizient der Nabe." woher="DIN 7190-1, Tabelle 7; folgt der Werkstoffgruppe. Die Welle ist aus Stahl." />}
        />
      </WerkstoffEingabe>
      <div className="grid three">
        <NumberField label={<>Sicherheit Nabe S<sub>PA</sub></>} kurz={<>S<sub>PA</sub></>} value={pv.SPA} min={1} onChange={(SPA) => setP({ SPA })} standard={std('pv.SPA', pv.SPA)} hint={<Hilfe was="Sicherheit der Nabe gegen plastische Dehnung (spröde: gegen Bruch)." woher="Die Beispiele der Norm verwenden 1,1 bis 1,25." />} />
        <NumberField label={<>Sicherheit Welle S<sub>PI</sub></>} kurz={<>S<sub>PI</sub></>} value={pv.SPI} min={1} onChange={(SPI) => setP({ SPI })} standard={std('pv.SPI', pv.SPI)} hint={<Hilfe was="Sicherheit der Welle gegen plastische Dehnung." woher="Wie die Nabe; kleiner zulässig, wenn Anschlussteile die Verformung behindern." />} />
        <NumberField
          label={<>Haftbeiwert ν<sub>r</sub></>}
          kurz={<>ν<sub>r</sub></>}
          value={pv.nu}
          min={0}
          onChange={(nu) => setP({ nu })}
          hint={<Hilfe was="Reibwert in der Fuge in Umfangs- und Längsrichtung." woher="Tabelle (Etikett TAB. am Feld) nach Werkstoffpaarung und Fügeart." wofuer="Übertragbares Moment." />}
          standard={std('pv.nu', pv.nu)}
          tabelle={HAFT_TABELLE}
        />
        <NumberField
          label={<>Rutschsicherheit S<sub>r</sub></>}
          kurz={<>S<sub>r</sub></>}
          value={pv.Sr}
          min={1}
          onChange={(Sr) => setP({ Sr })}
          standard={std('pv.Sr', pv.Sr)}
          hint={<Hilfe was={<>Sicherheit gegen Rutschen mit K<sub>A</sub>·T<sub>nenn</sub>.</>} woher="Etwa 1,5 bei ruhender bis 2 bei wechselnder Belastung (Roloff/Matek)." wofuer="Erforderliches Mindestübermaß; mit dem Spitzenmoment muss S ≥ 1 bleiben." />}
        />
      </div>
      <Checkbox
        label="elastisch-plastisch zulassen"
        checked={pv.plastisch}
        onChange={(plastisch) => setP({ plastisch })}
        hint={<Hilfe was="Die Nabe darf an der Fuge teilweise plastisch werden (DIN 7190-1, 4.3)." wofuer="Höherer zulässiger Fugendruck." />}
      />
      </>
      )}

      {teil === 'fuegen' && (
      <div className="grid three">
        <BildWahl
          label="Fügeart"
          kurz="Fügen"
          value={pv.fuegeart}
          breit
          options={[
            { value: 'quer', label: 'Querpressverband (Schrumpfen)', bild: FUEGE_BILD.quer },
            { value: 'laengs', label: 'Längspressverband (Einpressen)', bild: FUEGE_BILD.laengs },
          ]}
          onChange={(fuegeart) => setP({ fuegeart })}
          hint={<Hilfe woher="Querpressverband: Nabe erwärmen oder Welle unterkühlen, übliche Wahl. Längspressverband: kalt einpressen, nur bei kleinen Übermaßen." wofuer="Haftbeiwert und Fügetemperatur bzw. Einpresskraft." />}
        />
        {pv.fuegeart === 'quer' ? (
          <>
            <NumberField label="zul. Temperatur Nabe" kurz={<>ϑ<sub>A,zul</sub></>} unit="°C" value={pv.tAzul} min={20} onChange={(tAzul) => setP({ tAzul })} tabelle={TEMP_TABELLE} standard={std('pv.tAzul', pv.tAzul)} hint={<Hilfe was="Höchste Temperatur, auf die die Nabe zum Fügen erwärmt werden darf." woher="Tabelle (Etikett TAB. am Feld) nach Werkstoff und Wärmebehandlung." wofuer="Prüfung, ob sich die Nabe weit genug aufweiten lässt." />} />
            <NumberField label="Temperatur der Welle" kurz={<>ϑ<sub>I</sub></>} unit="°C" value={pv.tI} onChange={(tI) => setP({ tI })} hint={<Hilfe woher="20 °C ohne Unterkühlen; Trockeneis −78 °C, flüssiger Stickstoff −196 °C." wofuer="Fügespiel beim Querpressverband." />} />
          </>
        ) : (
          <NumberField
            label={<>Haftbeiwert ν<sub>ll</sub> (Lösen)</>}
            kurz={<>ν<sub>ll</sub></>}
            value={pv.nuLoes}
            min={0}
            onChange={(nuLoes) => setP({ nuLoes })}
            hint={<Hilfe was="Haftbeiwert beim Lösen bzw. Einpressen des Längspressverbands." woher="DIN 7190-1, Tabelle 3: z. B. E335 trocken 0,11, geschmiert 0,08; S235 0,10 / 0,07; EN-GJL-250 0,12 / 0,06." wofuer={<>Einpresskraft F<sub>e</sub>.</>} />}
          />
        )}
      </div>
      )}

      {teil === 'ergebnis' && (
          <VerbindungErgebnis
            e={e}
            hinweise={r?.hinweise}
            berechnet={r && x && 
              <>
                <div className="table-wrap">
                  <table className="values lager-tabelle">
                    <thead>
                      <tr>
                        <th />
                        <th className="num">Übermaß U in µm</th>
                        <th className="num">wirksam U<sub>w</sub> in µm</th>
                        <th className="num">Fugendruck p in N/mm²</th>
                        <th>Nabe</th>
                      </tr>
                    </thead>
                    <tbody>
                      {([['kleinstes', x.Uk, r.min], ['größtes', x.Ug, r.max]] as const).map(([name, U, z]) => (
                        <tr key={name}>
                          <th scope="row">{name}</th>
                          <td className="num">{fmt(U, 1)}</td>
                          <td className="num">{fmt(z.Uw, 1)}</td>
                          <td className="num">{fmt(z.p, 1)}</td>
                          <td>{ZUSTAND[z.zustand]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <DerivedBar items={pressverbandItems(e)} />
              </>
            }
          />
      )}
    </>
  );
}

/** berechnete Werte eines Pressverbands */
export function pressverbandItems(e: VerbindungsErgebnis): Derived[] {
  const { r, eingabe: x } = e.pv!;
  const items: Derived[] = [
    { key: 'Q', sym: <>Q<sub>A</sub></>, wert: r.QA, digits: 3, formel: <>D<sub>F</sub>/D<sub>aA</sub></>, info: r.QI > 0 ? <>Q<sub>I</sub> = {fmt(r.QI, 3)}</> : 'Vollwelle', quelle: 'DIN 7190-1, Gl. (10), (11)' },
    { key: 'K', sym: 'K', wert: r.K, digits: 3, quelle: 'DIN 7190-1, Gl. (13)' },
    { key: 'G', sym: 'Glättung', wert: r.glaettung, digits: 1, einheit: 'µm', formel: <>0,4·(R<sub>zA</sub> + R<sub>zI</sub>)</>, quelle: 'DIN 7190-1, Gl. (7)' },
    { key: 'p', sym: 'p', wert: r.min.p, digits: 1, einheit: 'N/mm²', formel: <>ξ<sub>w</sub>·E<sub>A</sub>/K</>, info: <>kleinster Fugendruck; größter {fmt(r.max.p, 1)} N/mm²</>, quelle: r.max.zustand === 'elastisch-plastisch' ? 'DIN 7190-1, Gl. (24), (43)' : 'DIN 7190-1, Gl. (24)' },
    {
      key: 'pz',
      sym: <>p<sub>zul</sub></>,
      wert: Math.min(r.pzulA, r.pzulI),
      digits: 1,
      einheit: 'N/mm²',
      info: <>Nabe {fmt(r.pzulA, 1)}, Welle {fmt(r.pzulI, 1)} N/mm² (rein elastisch); Ist-Sicherheiten S<sub>PA</sub> = {fmtS(r.SPAist)}, S<sub>PI</sub> = {fmtS(r.SPIist)}</>,
      quelle: 'DIN 7190-1, Gl. (15) bis (17)',
    },
  ];
  if (r.max.zeta !== undefined)
    items.push({ key: 'z', sym: 'ζ', wert: r.max.zeta, digits: 3, info: <>plastischer Anteil q<sub>PA</sub>/q<sub>A</sub> = {fmt(r.max.qPA, 3)} ≤ 0,3; p<sub>PA</sub> = {fmt(r.pPA, 1)}, p<sub>PI</sub> = {fmt(r.pPI, 1)} N/mm²</>, quelle: 'DIN 7190-1, Gl. (27) bis (43)' });
  items.push(
    { key: 'T', sym: <>T<sub>R</sub></>, wert: r.Tr, digits: 1, einheit: 'Nm', formel: <>π/2·D<sub>F</sub>²·l<sub>F</sub>·ν·p<sub>min</sub></>, info: 'Rutschmoment beim kleinsten Übermaß, ohne Sicherheit', quelle: 'DIN 7190-1, Gl. (1)' },
    { key: 'Sr', sym: <>S<sub>r</sub></>, wert: r.SrEq, digits: 2, info: <>mit K<sub>A</sub>·T = {fmt(x.Teq, 1)} Nm (Soll {fmt(x.Sr)}); mit T<sub>max</sub> = {fmt(x.Tmax, 1)} Nm: {fmtS(r.SrMax)}</>, quelle: 'DIN 7190-1, Gl. (1), (2); Roloff/Matek Gl. 12.9' },
  );
  if (x.fuegeart === 'quer')
    items.push({ key: 'tA', sym: <>ϑ<sub>A,erf</sub></>, wert: r.tAerf, digits: 0, einheit: '°C', formel: <>ϑ<sub>R</sub> + U<sub>F</sub>/(α<sub>A</sub>·D<sub>F</sub>) + α<sub>I</sub>/α<sub>A</sub>·(ϑ<sub>I</sub> − ϑ<sub>R</sub>)</>, info: <>U<sub>F</sub> = U<sub>g</sub> + 0,001·D<sub>F</sub> = {fmt(r.UF, 1)} µm; zulässig {fmt(x.tAzul)} °C, damit fügbar bis {fmt(r.Umax, 0)} µm</>, quelle: 'DIN 7190-1, Gl. (50) bis (53)' });
  else items.push({ key: 'Fe', sym: <>F<sub>e</sub></>, wert: r.Fe / 1000, digits: 1, einheit: 'kN', formel: <>π·D<sub>F</sub>·l<sub>F</sub>·ν<sub>ll</sub>·p<sub>max</sub></>, quelle: 'DIN 7190-1, Gl. (48)' });
  if (x.n > 0 && Number.isFinite(r.uab))
    items.push({ key: 'n', sym: <>p<sub>n</sub></>, wert: r.pn, digits: 1, einheit: 'N/mm²', formel: <>(1 − (u/u<sub>ab</sub>)²)·p</>, info: <>u = {fmt(r.u, 1)} m/s, u<sub>ab</sub> = {fmt(r.uab, 0)} m/s bei n = {fmt(x.n)} 1/min</>, quelle: 'DIN 7190-1, Gl. (56) bis (58)' });
  return items;
}

function ProfilTeil({ v, d, dFrei, e, set, teil }: { v: Verbindung; d: number; dFrei: boolean; e: VerbindungsErgebnis; set: (patch: Partial<Verbindung>) => void; teil: VSchritt }) {
  const pw = v.pw;
  const std = useContext(VStd);
  const setW = (patch: Partial<PwDaten>) => set({ pw: { ...pw, ...patch } });
  const r = e.pw?.r;
  if (teil === 'ergebnis') return <VerbindungErgebnis e={e} berechnet={r && e.pw && <DerivedBar items={profilItems(e)} />} hinweise={r?.hinweise} />;
  if (teil !== 'profil') return null;
  return (
    <>
      <div className="grid three">
        <BildWahl
          label="Profil"
          value={pw.profil}
          breit
          options={[
            { value: 'zahnwelle', label: 'Zahnwelle DIN 5480', bild: PROFIL_BILD.zahnwelle },
            { value: 'keilwelle', label: 'Keilwelle DIN ISO 14', bild: PROFIL_BILD.keilwelle },
          ]}
          onChange={(profil) => setW({ profil })}
        />
        {pw.profil === 'keilwelle' ? (
          <SelectField
            label="Reihe"
            value={pw.reihe}
            options={[
              { value: 'leicht', label: 'leichte Reihe' },
              { value: 'mittel', label: 'mittlere Reihe' },
            ]}
            onChange={(reihe) => setW({ reihe })}
            tabelle={(schliessen) => (
              <KeilwellenTabelle
                d={d}
                aktiv={keilwelleFuer(pw.reihe, d)}
                onWahl={(k) => {
                  set({ pw: { ...pw, reihe: k.reihe }, ...(dFrei ? { d: k.D } : {}) });
                  schliessen();
                }}
              />
            )}
            hint={<Hilfe woher="Leichte Reihe für feste Naben, mittlere für verschiebbare oder stark belastete." wofuer="Gewählt wird das größte Profil, dessen Außendurchmesser höchstens dem Wellendurchmesser entspricht." />}
          />
        ) : (
          <>
            <SelectField
              label="Modul m"
              kurz="m"
              value={pw.m}
              options={DIN5480_MODULN.map((m) => ({ value: m, label: `${fmt(m)} mm` }))}
              onChange={(m) => setW({ m, z: 0 })}
              tabelle={(schliessen) => (
                <ZahnwellenTabelle
                  dB={d}
                  aktiv={pw.m}
                  onWahl={(m) => {
                    setW({ m, z: 0 });
                    schliessen();
                  }}
                />
              )}
              hint={<Hilfe woher="Tabelle (Etikett TAB. am Feld). Kleine Moduln ergeben mehr Zähne und eine feinere Teilung; Bezugsdurchmesser und Modul legen die Zähnezahl fest (DIN 5480-2)." wofuer="Zähnezahl, Durchmesser und tragende Zahnhöhe." />}
            />
            <Field label="Zähnezahl z" kurz="z" hint={<Hilfe was="Ergibt sich aus Bezugsdurchmesser und Modul: größte Zähnezahl mit nicht negativer Profilverschiebung." woher="DIN 5480-2; vor der Fertigung mit der Normtabelle abgleichen." />}>
              {(id) => <input id={id} readOnly value={`${zahnwelle(d, pw.m).z} (berechnet)`} title={`aus dB = ${fmt(d)} mm und m = ${fmt(pw.m)} mm`} />}
            </Field>
          </>
        )}
        <NumberField
          label="Sicherheit S"
          kurz="S"
          value={pw.S}
          min={1}
          onChange={(S) => setW({ S })}
          standard={std('pw.S', pw.S)}
          tabelle={PROFIL_S_TABELLE}
          hint={<Hilfe woher="Tabelle (Etikett TAB. am Feld); bei Richtungswechsel des Moments oder Stößen deutlich höher." wofuer={<>p<sub>zul</sub> = R<sub>e</sub>/S des schwächeren Werkstoffs (GJL: R<sub>m</sub>/S).</>} />}
        />
      </div>
      <WerkstoffEingabe titel="Nabenwerkstoff" kurz="Nabe" teil="nabe" fS={false} w={v.nabe} onChange={(nabe) => set({ nabe })} />
    </>
  );
}

/** berechnete Werte einer Profilwelle */
export function profilItems(e: VerbindungsErgebnis): Derived[] {
  const { r, eingabe: x, bezeichnung } = e.pw!;
  return [
    { key: 'b', sym: 'Profil', wert: bezeichnung, quelle: x.art === 'keilwelle' ? 'DIN ISO 14, Tabelle 1' : 'DIN 5480-1, -2' },
    { key: 'dm', sym: <>d<sub>m</sub></>, wert: r.dm, digits: 1, einheit: 'mm', formel: x.art === 'keilwelle' ? <>(D + d)/2</> : <>m·z</> },
    { key: 'h', sym: <>h<sub>tr</sub></>, wert: r.htr, digits: 2, einheit: 'mm', formel: x.art === 'keilwelle' ? <>0,4·(D − d)</> : <>0,5·(d<sub>a1</sub> − d<sub>a2</sub> − 0,16·m)</> },
    { key: 'L', sym: <>L</>, wert: r.Lr, digits: 1, einheit: 'mm', info: 'höchstens 1,3·d' },
    { key: 'pe', sym: <>p<sub>eq</sub></>, wert: r.pEq, digits: 1, einheit: 'N/mm²', formel: <>2·K<sub>A</sub>·T/(d<sub>m</sub>·L·h<sub>tr</sub>·0,75·{r.i})</>, info: <>S = {fmtS(r.SEq)}</>, quelle: 'Roloff/Matek Gl. 12.3' },
    { key: 'pm', sym: <>p<sub>max</sub></>, wert: r.pMax, digits: 1, einheit: 'N/mm²', info: <>mit T<sub>max</sub>; S = {fmtS(r.SMax)}</> },
    { key: 'pz', sym: <>p<sub>zul</sub></>, wert: x.pzul, digits: 1, einheit: 'N/mm²', formel: <>R<sub>e</sub>/S</> },
  ];
}

/** Bearbeitungsseite des Moduls Verbindungen */
export function VerbindungenSeite({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const liste = verbindungen(p);
  const stellen = verbindungPruefstellen(p);
  const gespeichert = p.verbindungen ?? [];
  const speichere = (v: Verbindung) => set({ verbindungen: gespeichert.map((x) => (x.id === v.id ? v : x)) });
  // je Verbindung zu, kompakt oder geführt (ab Schritt start); neue öffnen geführt, die übrigen schließen sich dabei
  const [ansicht, setAnsicht] = useState<Record<string, { a: Ansicht; start?: number }>>({});
  const zeige = (id: string, a: Ansicht, start?: number) => setAnsicht((s) => (a === 'bearbeiten' ? { [id]: { a, start } } : { ...s, [id]: { a, start } }));
  const neu = (v: Verbindung) => {
    set({ verbindungen: [...gespeichert, { ...v, standard: verbindungStandard(v) }] });
    zeige(v.id, 'bearbeiten');
  };
  const lasten = freieLasten(p);
  const anLast = new Set(lasten.map((x) => passfederAnLast(p, x)?.id));
  const federn = freiePassfedern(p).filter((x) => !anLast.has(x.id));
  return (
    <>
      <section className="card">
        <div className="card-body">
          <Explain title="Was hier berechnet wird">
            Welle-Nabe-Verbindungen: Passfeder nach DIN 6892 (Methode B, Maße nach DIN 6885-1), Pressverband nach DIN 7190-1
            (Passung nach ISO 286, elastisch oder elastisch-plastisch, Fügen) und Profilwelle (Zahnwelle DIN 5480, Keilwelle
            DIN ISO 14) mit der mittleren Flankenpressung. Eine Verbindung wird an einer Last des Entwurfs angelegt (Lage und
            Drehmoment), am besten vor der Gestaltung: Das Modul schlägt die kleinste ausreichende Länge vor und überträgt die
            Verbindung in den Nabensitz. Die Kerbwirkung auf die Welle wird im Nachweis nach DIN 743 bewertet.
          </Explain>
          <Hinzufuegen
            quelle="aus Entwurf und Gestaltung"
            quelleFehlt={
              p.entwurf || p.gestaltung
                ? undefined
                : {
                    text: 'Verbindungen entstehen an den Lasten des Entwurfs.',
                    aktion: {
                      key: 'entwurf',
                      label: 'Entwurf anlegen',
                      onClick: () => {
                        set(entwurfAnlegen());
                        window.location.hash = href(p.id, 'entwurf');
                      },
                    },
                  }
            }
            vorschlaege={[
              ...lasten.map((x) => ({ key: x.id, label: `An ${x.name}`, title: `Nabe an der Last „${x.name}“ bei x = ${fmt(x.x)} mm; die Art lässt sich danach wählen`, onClick: () => neu(verbindungAnLast(p, x)) })),
              ...federn.map((x) => ({ key: x.id, label: x.name, title: 'Passfeder aus der Gestaltung übernehmen', onClick: () => neu(verbindungAusElement(p, x)) })),
            ]}
            frei={[{ key: 'eigen', label: 'Eigene Verbindung', onClick: () => neu(neueVerbindung(p)) }]}
          />
          {!liste.length && <p className="hint">Noch keine Verbindung angelegt.{p.entwurf ? ' Am einfachsten an einer Last mit Drehmoment, z. B. am Zahnrad oder an der Kupplung.' : ''}</p>}
        </div>
      </section>
      {liste.map(({ v, el }, i) => (
        <VerbindungKarte
          key={v.id}
          pruefstelle={stellen[i]}
          p={p}
          v={v}
          el={el}
          ansicht={ansicht[v.id]?.a ?? 'zu'}
          start={ansicht[v.id]?.start}
          setAnsicht={(a, start) => zeige(v.id, a, start)}
          i={i}
          n={liste.length}
          onChange={speichere}
          onPatch={set}
          onRemove={() => set({ verbindungen: gespeichert.filter((x) => x.id !== v.id) })}
          onVerschieben={(d) => set({ verbindungen: verschiebe(gespeichert, i, d) })}
          onDuplizieren={() => {
            // die Kopie ist nicht mit der Gestaltung verknüpft und übernimmt Durchmesser und Länge als eigene Werte
            const kopie: Verbindung = { ...structuredClone(v), id: uid(), name: kopieName(v.name), elementId: undefined, d: el?.d ?? v.d, l: el?.l ?? v.l };
            set({ verbindungen: fuegeEin(gespeichert, i, { ...kopie, fortschritt: undefined }) });
            zeige(kopie.id, 'bearbeiten');
          }}
        />
      ))}
    </>
  );
}
