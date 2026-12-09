/**
 * Modul Lagerung: Wälzlager an den Lagerstellen A und B, Lebensdauer nach DIN ISO 281 und statische Tragsicherheit nach DIN ISO 76.
 */
import { useState, type ReactNode } from 'react';
import {
  ANORDNUNG_NAME,
  BAUART_NAME,
  BAUARTEN,
  ISO_VG,
  KATALOGWERTE,
  S0_BETRIEB_NAME,
  SAUBERKEIT,
  ZUVERLAESSIGKEITEN,
  bezugsviskositaet,
  istRollenlager,
  type LagerDaten,
  type Sauberkeit,
} from '../core';
import { DerivedBar, type Derived } from './Derived';
import { fmt } from './format';
import { Explain, Hilfe } from './help';
import { Icon } from './Icons';
import { betriebsviskositaet, lagerErgebnis, lagerInGestaltung, lagerKriterien, lagersitz, lagerStandardPasst, lagerVorauswahl, lastzustaende, type Lagerauslegung, type LagerstellenErgebnis } from './lagerModel';
import type { Welle } from './model';
import { markierer, offeneStandardKeys } from './standard';
import { KompaktAnsicht, NurGefuehrt, SchrittKarte, Schrittfolge, useSchritt, type Ansicht, type SchrittInfo } from './schritte';
import { Lastfaktoren, LastfaktorenAusEntwurf } from './Lastfaktoren';
import { Hinweise, BildWahl, Checkbox, Field, NochEinzugeben, NumberField, SelectField, StandardLeiste, HerkunftWahl, PruefStatusKopf, Uebernommen, type Wertetabelle } from './ui';
import { href } from './navigation';
import { ANORDNUNG_BILD, LAGER_BILD, LAGER_GRUPPE } from './Bilder';
import { LebensdauerDiagramm } from './ergebnisDiagramme';
import { Ergebnis } from './ergebnis';
import { lagerPruefstellen } from './pruefstellen';
import { lagerBefunde } from './lagerBefund';

/** Verunreinigungsbeiwert eC als Auswahltabelle */
export const EC_TABELLE: Wertetabelle = {
  titel: 'Verunreinigungsbeiwert eC (Anhaltswerte)',
  ecke: 'Verunreinigungsgrad',
  spalten: [{ label: 'dm < 100 mm' }, { label: 'dm ≥ 100 mm' }],
  zeilen: (Object.keys(SAUBERKEIT) as Sauberkeit[]).map((k) => {
    const s = SAUBERKEIT[k];
    const w = (r: [number, number]) => (r[0] === r[1] ? r[0] : r);
    return { label: s.name, sub: s.info, werte: [w(s.klein), w(s.gross)] };
  }),
  hinweis: 'dm = (d + D)/2. Beim Anklicken eines Bereichs wird der untere, sichere Wert übernommen.',
  quelle: 'DIN ISO 281:2010-10, Tabelle 13.',
};

const KATALOG_LABEL: Record<string, ReactNode> = {
  f0: <>Beiwert f<sub>0</sub></>,
  alpha: 'Druckwinkel α',
  e: 'Grenzwert e',
  Y: 'Axialfaktor Y',
  Y1: <>Y<sub>1</sub> (F<sub>a</sub>/F<sub>r</sub> ≤ e)</>,
  Y2: <>Y<sub>2</sub> (F<sub>a</sub>/F<sub>r</sub> &gt; e)</>,
  Y0: <>statischer Axialfaktor Y<sub>0</sub></>,
};

const KATALOG_KURZ: Record<string, ReactNode> = {
  f0: <>f<sub>0</sub></>,
  alpha: 'α',
  e: 'e',
  Y: 'Y',
  Y1: <>Y<sub>1</sub></>,
  Y2: <>Y<sub>2</sub></>,
  Y0: <>Y<sub>0</sub></>,
};
const KATALOG_HINT: Record<string, ReactNode> = {
  f0: <Hilfe woher="Katalog beim jeweiligen Lager (meist 12 bis 16)." wofuer="Relative Axiallast f0·Fa/C0, aus der e und Y folgen (DIN ISO 281)." />,
  alpha: 'Nenndruckwinkel, z. B. 40° bei den Reihen 72 B und 73 B, 25° bei Spindellagern. X, Y und e folgen aus DIN ISO 281, Tabelle 3.',
  e: 'Aus dem Katalog beim jeweiligen Lager. Näherung aus dem Druckwinkel: e = 1,5·tan α.',
  Y: 'Aus dem Katalog. Näherung aus dem Druckwinkel: Y = 0,4·cot α.',
  Y1: 'Aus dem Katalog. Pendelkugellager: 0,42·cot α, Pendelrollenlager: 0,45·cot α.',
  Y2: 'Aus dem Katalog. Pendelkugellager: 0,65·cot α, Pendelrollenlager: 0,67·cot α.',
  Y0: 'Aus dem Katalog. Näherung: Kegelrollenlager 0,22·cot α, Pendellager 0,44·cot α (DIN ISO 76).',
};

/** Eingabe eines Lagers */
function LagerEingabe(props: {
  k: 'A' | 'B';
  p: Welle;
  lager: LagerDaten;
  onChange: (l: LagerDaten) => void;
  std: (key: string, wert: unknown) => ReturnType<ReturnType<typeof markierer>>;
  rolle: string;
  erweitert: boolean;
  onKopie?: () => void;
  /** Zielwerte aus der Vorauswahl (C, C0), unter der Bauart */
  ziel?: ReactNode;
}) {
  const { lager: l, onChange } = props;
  const set = (patch: Partial<LagerDaten>) => onChange({ ...l, ...patch });
  const sitz = lagersitz(props.p, props.k);
  const kN = (v: number) => v / 1000;
  return (
    <div className="lager-spalte">
      <NurGefuehrt>
      <div className="lager-kopf">
        <h3>
          Lager {props.k} <span className="muted">{props.rolle}</span>
        </h3>
        <div className="actions">
          <PruefStatusKopf {...lagerPruefstellen(props.p)[props.k === 'A' ? 0 : 1]} />
          {props.onKopie && (
            <button onClick={props.onKopie} title="Bauart und Katalogwerte von Lager A übernehmen">
              <Icon name="copy" /> wie A
            </button>
          )}
        </div>
      </div>
      </NurGefuehrt>
      <BildWahl
        label="Bauart"
        value={l.bauart}
        options={BAUARTEN.map((b) => ({ value: b, label: BAUART_NAME[b], bild: LAGER_BILD[b], gruppe: LAGER_GRUPPE[b] }))}
        onChange={(bauart) => set({ bauart, ...(bauart === 'schraegkugel' && l.alpha === undefined ? { alpha: 40 } : {}) })}
      />
      {props.ziel}
      <Field label="Kurzzeichen" kurz="Typ" optional hint={<Hilfe was="Lagerbezeichnung, z. B. 6208, 7208 B, NU 208, 30208, 22208 E." woher="Katalog des Herstellers (z. B. SKF, Schaeffler); unter dieser Bezeichnung stehen alle Werte darunter." wofuer="Nur zur Dokumentation im Bericht." />}>
        {(id) => <input id={id} value={l.bezeichnung} onChange={(e) => set({ bezeichnung: e.target.value })} placeholder="z. B. 6208" />}
      </Field>
      <div className="grid three">
        <NumberField
          label="Bohrung d"
          kurz="d"
          unit="mm"
          value={l.d}
          onChange={(d) => set({ d })}
          hint={<Hilfe woher={sitz ? `Lagersitz „${sitz.name}“ der Gestaltung: d = ${fmt(sitz.d)} mm, l = ${fmt(sitz.l)} mm.` : 'Wellendurchmesser am Lagersitz; Lagerbohrungen ab 20 mm in Schritten von 5 mm.'} />}
        />
        <NumberField label="Außen-Ø D" kurz="D" unit="mm" value={l.D || undefined} onChange={(D) => set({ D })} hint={<Hilfe woher="Katalog." wofuer="Gehäusebohrung und mittlerer Durchmesser für die Schmierung." />} />
        <NumberField label="Breite B" kurz="B" optional unit="mm" value={l.B || undefined} onChange={(B) => set({ B })} hint={<Hilfe woher="Katalog." wofuer="Länge des Lagersitzes bei der Übernahme in die Gestaltung." />} />
      </div>
      <div className="grid three">
        <NumberField label="dyn. Tragzahl C" kurz="C" unit="kN" value={l.C ? kN(l.C) : undefined} onChange={(v) => set({ C: v * 1000 })} hint={<Hilfe woher="Katalog." wofuer="Lebensdauer: L10 = (C/P)^p." />} />
        <NumberField label={<>stat. Tragzahl C<sub>0</sub></>} kurz={<>C<sub>0</sub></>} unit="kN" value={l.C0 ? kN(l.C0) : undefined} onChange={(v) => set({ C0: v * 1000 })} hint={<Hilfe woher="Katalog." wofuer={<>Statische Tragsicherheit S<sub>0</sub> = C<sub>0</sub>/P<sub>0</sub>.</>} />} />
        {props.erweitert && (
          <NumberField
            label={<>C<sub>u</sub> (P<sub>u</sub>)</>}
            kurz={<>C<sub>u</sub></>}
            unit="kN"
            value={l.Cu ? kN(l.Cu) : undefined}
            onChange={(v) => set({ Cu: v * 1000 })}
            hint={
              <Hilfe
                was="Last, unterhalb der die Laufbahn nicht mehr ermüdet."
                woher={<>Katalog. DIN ISO 281 nennt sie C<sub>u</sub>, die Hersteller (SKF, Schaeffler) meist P<sub>u</sub>; es ist derselbe Wert.</>}
                wofuer={<>Beiwert a<sub>ISO</sub> der erweiterten Lebensdauer L<sub>nmh</sub>.</>}
              />
            }
          />
        )}
      </div>
      {KATALOGWERTE[l.bauart].length > 0 && (
        <div className="grid three">
          {KATALOGWERTE[l.bauart].map((key) => (
            <NumberField
              key={key}
              label={KATALOG_LABEL[key]}
              kurz={KATALOG_KURZ[key]}
              unit={key === 'alpha' ? '°' : undefined}
              value={l[key]}
              onChange={(v) => set({ [key]: v })}
              hint={KATALOG_HINT[key]}
              standard={key === 'f0' ? props.std(`${props.k}.f0`, l.f0) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type LSchritt = 'lasten' | 'anf' | 'A' | 'B' | 'ergebnis';
const L_SCHRITTE: LSchritt[] = ['lasten', 'anf', 'A', 'B', 'ergebnis'];
const L_TITEL: Record<LSchritt, string> = { lasten: 'Lasten', anf: 'Anforderungen', A: 'Lager A', B: 'Lager B', ergebnis: 'Ergebnis' };
/** Schritt, in dem ein Standardwert der Lagerung eingegeben wird */
function lSchrittVon(k: string): LSchritt {
  if (k.startsWith('A.')) return 'A';
  if (k.startsWith('B.')) return 'B';
  if (['anordnung', 'festlager', 'KA', 'stossfaktor'].includes(k)) return 'lasten';
  return 'anf';
}
/** leere Katalogwerte eines Lagers */
function leereLagerwerte(l: NonNullable<Welle['lagerung']>, k: 'A' | 'B'): string[] {
  return [!(l[k].C > 0) && 'C', !(l[k].C0 > 0) && 'C0', !(l[k].D > 0) && 'D', l.rechnung === 'erweitert' && !(l[k].Cu > 0) && 'Cu'].filter(Boolean) as string[];
}

function lagerSchritte(p: Welle): SchrittInfo[] {
  const l = p.lagerung!;
  const offen = offeneStandardKeys(l.standard, l, lagerStandardPasst(p, l));
  const r = lagerErgebnis(p);
  const weiter = l.fortschritt ?? -1;
  // vollständig: Lasten mit Drehzahl, Lager ohne leere Katalogwerte und ohne Fehler, Ergebnis berechnet
  const vollstaendig = (id: LSchritt) =>
    id === 'A' || id === 'B' ? !leereLagerwerte(l, id).length && !r?.[id].fehler.length : id === 'lasten' ? p.drehzahl! > 0 : id === 'ergebnis' ? !!r && !r.fehler : true;
  return L_SCHRITTE.map((id, i) => ({ titel: L_TITEL[id], fertig: weiter >= i && vollstaendig(id), offen: offen.filter((k) => lSchrittVon(k) === id).length }));
}

/** Bearbeitungsseite des Moduls Lager (setzt eine angelegte Lagerung voraus): eine Schrittkarte, nach „Fertig“ kompakt */
export function LagerSeite({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const l = p.lagerung!;
  const setL = (patch: Partial<Lagerauslegung>) => set({ lagerung: { ...l, ...patch } });
  const fertig = (l.fortschritt ?? -1) >= L_SCHRITTE.length - 1;
  const [ansicht, setAnsicht] = useState<{ a: Ansicht; start?: number }>(() => ({ a: fertig ? 'kompakt' : 'bearbeiten' }));
  const schritte = lagerSchritte(p);
  const stellen = lagerPruefstellen(p);
  const massgebend = stellen.reduce((b, x) => ((x.auslastung ?? 0) > (b.auslastung ?? 0) ? x : b), stellen[0]);
  const r = lagerErgebnis(p);
  return (
    <SchrittKarte
      ansicht={ansicht.a}
      setAnsicht={(a) => setAnsicht({ a })}
      zuklappbar={false}
      fertig={fertig}
      kopf={
        <>
          <span className="fold-title">Lagerung</span>
          <span className="fold-meta">{[ANORDNUNG_NAME[l.anordnung], l.A.bezeichnung, l.B.bezeichnung].filter(Boolean).join(' · ')}</span>
        </>
      }
      status={massgebend && <PruefStatusKopf {...massgebend} />}
      kompakt={<KompaktAnsicht schritte={schritte.map((x, i) => ({ ...x, inhalt: <LagerSchritt p={p} set={set} id={L_SCHRITTE[i]} /> }))} onSchritt={(i) => setAnsicht({ a: 'bearbeiten', start: i })} />}
      gefuehrt={
        <LagerGefuehrt key={ansicht.start ?? -1} schritte={schritte} start={ansicht.start} fortschritt={l.fortschritt} setFortschritt={(fortschritt) => setL({ fortschritt })} fertigOk={!!r && !r.fehler} onFertig={() => setAnsicht({ a: 'kompakt' })}>
          {(i) => <LagerSchritt p={p} set={set} id={L_SCHRITTE[i]} />}
        </LagerGefuehrt>
      }
    />
  );
}

function LagerGefuehrt(props: { schritte: SchrittInfo[]; start?: number; fortschritt?: number; setFortschritt: (n: number) => void; fertigOk: boolean; onFertig: () => void; children: (i: number) => ReactNode }) {
  const [aktiv, setAktiv] = useSchritt(props.schritte, props.fortschritt, props.setFortschritt, props.start);
  return (
    <Schrittfolge
      schritte={props.schritte}
      aktiv={aktiv}
      onWahl={setAktiv}
      abschluss={
        <button
          className="primary"
          disabled={!props.fertigOk}
          onClick={() => {
            props.setFortschritt(props.schritte.length - 1);
            props.onFertig();
          }}
        >
          <Icon name="check" /> Fertig
        </button>
      }
    >
      {props.children(aktiv)}
    </Schrittfolge>
  );
}

/** Inhalt eines Lagerschritts; dieselbe Komponente zeichnet geführt und (im Kontext Kompakt) kompakt */
function LagerSchritt({ p, set, id }: { p: Welle; set: (patch: Partial<Welle>) => void; id: LSchritt }) {
  const l = p.lagerung!;
  const setL = (patch: Partial<Lagerauslegung>) => set({ lagerung: { ...l, ...patch } });
  const std = markierer(l, l.standard, (patch) => setL(patch as Partial<Lagerauslegung>));
  const r = lagerErgebnis(p);
  const ausEntwurf = l.lastQuelle === 'entwurf' && !!p.entwurf;
  const festlager = ausEntwurf ? p.entwurf!.festlager : l.festlager;
  const rolle = (k: 'A' | 'B') => (l.anordnung === 'festlos' ? (festlager === k ? 'Festlager' : 'Loslager') : ANORDNUNG_NAME[l.anordnung].replace('angestellt in ', ''));
  const lz = lastzustaende(p, l);
  const sm = l.schmierung;
  const setS = (patch: Partial<Lagerauslegung['schmierung']>) => setL({ schmierung: { ...sm, ...patch } });
  const kollektivDa = !!p.lastkollektiv;
  const erweitert = l.rechnung === 'erweitert';
  const passt = lagerStandardPasst(p, l);
  const leiste = id !== 'ergebnis' && <StandardLeiste std={l.standard} obj={l} passt={(k) => passt(k) && lSchrittVon(k) === id} setze={(standard) => setL({ standard })} patch={(x) => setL(x as Partial<Lagerauslegung>)} />;

  if (id === 'lasten')
    return (
      <>
        <Explain title="Was hier berechnet wird">
          Für die beiden Lagerstellen A und B werden die äquivalente Belastung, die nominelle Lebensdauer L10h und auf Wunsch,
          mit Schmierung und Ermüdungsgrenzbelastung Cu, die erweiterte Lebensdauer Lnmh nach DIN ISO 281 berechnet, dazu die statische
          Tragsicherheit S0 nach DIN ISO 76. Die Lagerkräfte kommen aus dem Entwurf, die Bohrungen aus den Lagersitzen der
          Gestaltung. Tragzahlen und Kennwerte stehen im Wälzlagerkatalog des Herstellers.
        </Explain>
        {leiste}
        <div className="grid three">
          <BildWahl
            label="Anordnung"
            value={l.anordnung}
            breit
            options={(['festlos', 'O', 'X'] as const).map((a) => ({ value: a, label: ANORDNUNG_NAME[a], bild: ANORDNUNG_BILD[a] }))}
            onChange={(anordnung) => setL({ anordnung })}
            standard={std('anordnung', l.anordnung)}
            hint={<Hilfe was="Fest-/Loslagerung: ein Lager nimmt die ganze Axialkraft. Angestellt (O oder X): zwei Schrägkugel- oder Kegelrollenlager stützen sich gegenseitig." woher="Lagerungskonzept der Konstruktion." wofuer="Aufteilung der Axialkraft und innere Axialkräfte; in O-Anordnung stützt A gegen +x, in X-Anordnung B." />}
          />
          {p.entwurf && (
            <HerkunftWahl label="Herkunft Lagerkräfte" value={l.lastQuelle} aus="entwurf" eigen="eigen" modul="Entwurf" onChange={(lastQuelle) => setL({ lastQuelle })} />
          )}
          {ausEntwurf && l.anordnung === 'festlos' && <Uebernommen label="Festlager" wert={`Lager ${festlager}`} quelle="Entwurf" href={href(p.id, 'entwurf')} />}
          {!ausEntwurf && l.anordnung === 'festlos' && (
            <SelectField
              label="Festlager"
              value={l.festlager}
              options={[
                { value: 'A', label: 'Lager A' },
                { value: 'B', label: 'Lager B' },
              ]}
              onChange={(festlager) => setL({ festlager })}
            />
          )}
          <Uebernommen label="Drehzahl n" feld="drehzahl" kurz="n" unit="1/min" wert={p.drehzahl ? fmt(p.drehzahl) : undefined} quelle="Grunddaten" href={href(p.id, 'grunddaten')} hint={<Hilfe wofuer="Umrechnung der Lebensdauer in Stunden." />} />
          {ausEntwurf && <LastfaktorenAusEntwurf welleId={p.id} werte={p.entwurf!} />}
        </div>
        {ausEntwurf ? (
          (lz.zustaende.length > 1 || lz.fehler) && (
            <Hinweise liste={[lz.fehler ? { art: 'warn', text: lz.fehler } : `Veränderliche Lasten aus dem Entwurf, über eine Periode mit ${lz.zustaende.length} Stützstellen gemittelt.`]} />
          )
        ) : (
          <div className="grid three">
            <NumberField label={<>Radialkraft F<sub>rA</sub></>} kurz={<>F<sub>rA</sub></>} unit="N" value={l.eigen.FrA} min={0} onChange={(FrA) => setL({ eigen: { ...l.eigen, FrA } })} />
            <NumberField label={<>Radialkraft F<sub>rB</sub></>} kurz={<>F<sub>rB</sub></>} unit="N" value={l.eigen.FrB} min={0} onChange={(FrB) => setL({ eigen: { ...l.eigen, FrB } })} />
            <NumberField
              label={<>Axialkraft K<sub>a</sub></>}
              kurz={<>K<sub>a</sub></>}
              unit="N"
              value={l.eigen.Ka}
              onChange={(Ka) => setL({ eigen: { ...l.eigen, Ka } })}
              hint={<Hilfe was="Summe der äußeren Axialkräfte auf die Welle, positiv in +x-Richtung (von A nach B)." woher="Zum Beispiel Axialkraft aus Schrägverzahnung." />}
            />
            <Lastfaktoren werte={l} onChange={setL} std={std} />
          </div>
        )}

      </>
    );
  if (id === 'anf')
    return (
      <>
        {leiste}
        <div className="grid three">
          <SelectField
            label="Lebensdauer"
            value={l.rechnung}
            options={[
              { value: 'nominell', label: 'nominell L10h' },
              { value: 'erweitert', label: 'erweitert Lnmh, mit Schmierung' },
            ]}
            onChange={(rechnung) => setL({ rechnung })}
            standard={std('rechnung', l.rechnung)}
            hint={
              <Hilfe
                was="Nominell: nur aus Tragzahl und Last. Erweitert: zusätzlich Schmierfilm (Viskosität), Sauberkeit und Ermüdungsgrenzbelastung Cu."
                woher="Aufgabenstellung. In Übungen reicht oft L10h; die erweiterte Rechnung braucht Ölsorte, Temperatur und Cu aus dem Katalog."
                wofuer="Welche Lebensdauer mit der geforderten verglichen wird (DIN ISO 281)."
              />
            }
          />
          <Uebernommen label={<>Lebensdauer L<sub>h</sub></>} feld="Lh" kurz={<>L<sub>h</sub></>} unit="h" wert={fmt(p.Lh, 0)} quelle="Grunddaten" href={href(p.id, 'grunddaten')} hint={<Hilfe wofuer="Grenze für den Nachweis der Lebensdauer." />} />
          <SelectField
            label="Zuverlässigkeit"
            kurz="Zuverl."
            value={l.zuverlaessigkeit}
            options={ZUVERLAESSIGKEITEN.map((z) => ({ value: z, label: `${fmt(z)} %${z === 90 ? ' (L10)' : ''}` }))}
            onChange={(zuverlaessigkeit) => setL({ zuverlaessigkeit })}
            standard={std('zuverlaessigkeit', l.zuverlaessigkeit)}
            hint={<Hilfe was="Wahrscheinlichkeit, dass ein Lager die Lebensdauer erreicht." woher="Üblich 90 % (L10); höher nur bei besonderen Anforderungen." wofuer={<>Beiwert a<sub>1</sub> (DIN ISO 281).</>} />}
          />
          <SelectField
            label="Betriebsart (statisch)"
            kurz="Betrieb"
            value={l.s0Betrieb}
            options={(['normal', 'leise', 'stoss'] as const).map((b) => ({ value: b, label: S0_BETRIEB_NAME[b] }))}
            onChange={(s0Betrieb) => setL({ s0Betrieb })}
            standard={std('s0Betrieb', l.s0Betrieb)}
            hint={<Hilfe woher="Anforderung an den Lauf; bei Getrieben meist „normaler Lauf“." wofuer={<>Geforderte statische Tragsicherheit S<sub>0</sub> (DIN ISO 76).</>} />}
          />
        </div>
        {erweitert && (
        <div className="grid three">
          <SelectField
            label="Viskosität"
            value={sm.eingabe}
            options={[
              { value: 'vg', label: 'Ölsorte und Temperatur' },
              { value: 'nu', label: 'direkt' },
            ]}
            onChange={(eingabe) => setS({ eingabe })}
          />
          {sm.eingabe === 'vg' ? (
            <>
              <SelectField
                label="Ölsorte"
                kurz="Öl"
                value={sm.vg}
                options={ISO_VG.map(([vg]) => ({ value: vg, label: `ISO VG ${vg}` }))}
                onChange={(vg) => setS({ vg })}
                standard={std('schmierung.vg', sm.vg)}
                hint={<Hilfe was="Viskositätsklasse des Öls, bei Fett die Grundölviskosität." woher="Getriebehersteller oder Aufgabenstellung; Industriegetriebe meist ISO VG 220 oder 320." wofuer="Betriebsviskosität und damit die erweiterte Lebensdauer." />}
              />
              <NumberField label="Betriebstemperatur" kurz="t" unit="°C" value={sm.t} onChange={(t) => setS({ t })} standard={std('schmierung.t', sm.t)} hint={<Hilfe was="Temperatur des Lagers im Betrieb." woher="Ohne Angabe 70 °C für Getriebe." wofuer="Umrechnung der Ölviskosität." />} />
            </>
          ) : (
            <NumberField label="Betriebsviskosität ν" kurz="ν" unit="mm²/s" value={sm.nu} min={0} onChange={(nu) => setS({ nu })} hint={<Hilfe was="Kinematische Viskosität bei Betriebstemperatur." woher="Datenblatt des Schmierstoffs (Viskosität-Temperatur-Diagramm)." />} />
          )}
          <NumberField
            label={<>Verunreinigung e<sub>C</sub></>}
            kurz={<>e<sub>C</sub></>}
            value={sm.eC}
            min={0}
            onChange={(eC) => setS({ eC })}
            tabelle={EC_TABELLE}
            standard={std('schmierung.eC', sm.eC)}
            hint={<Hilfe was="Einfluss von Partikeln im Schmierstoff." woher="Tabelle (Etikett TAB. am Feld); normale Sauberkeit mit Feinfilter oder gefettet mit Deckscheiben: 0,5 bis 0,6." wofuer={<>Beiwert a<sub>ISO</sub> der erweiterten Lebensdauer.</>} />}
          />
        </div>
        )}
        <div className="lager-optionen">
          {erweitert && <Checkbox label="EP-Zusätze im Öl" checked={sm.ep} onChange={(ep) => setS({ ep })} hint={<Hilfe woher="Datenblatt des Öls; Getriebeöle der Klasse CLP haben sie meist." wofuer={<>Darf bei geringer Viskosität a<sub>ISO</sub> verbessern (DIN ISO 281).</>} />} />}
          {kollektivDa && <Checkbox label="Lastkollektiv verwenden" checked={l.kollektiv} onChange={(kollektiv) => setL({ kollektiv })} />}
        </div>
        {erweitert && sm.eingabe === 'vg' && <DerivedBar titel="Schmierung" items={[{ key: 'nu', sym: 'ν', wert: betriebsviskositaet(sm), digits: 1, einheit: 'mm²/s', info: `ISO VG ${sm.vg} bei ${fmt(sm.t)} °C, Näherung für Mineralöl` }]} />}

      </>
    );
  if (id === 'A' || id === 'B')
    return (
      <>
        {leiste}
        <LagerEingabe
          k={id}
          p={p}
          lager={l[id]}
          rolle={rolle(id)}
          erweitert={erweitert}
          std={std}
          onChange={(neu) => setL({ [id]: neu })}
          onKopie={id === 'B' ? () => setL({ B: { ...l.A, d: l.B.d, bezeichnung: l.A.bezeichnung } }) : undefined}
          ziel={<Vorauswahl p={p} k={id} />}
        />
      </>
    );
  return (
    <>
        {!r ? null : r.fehler ? (
          <FehlendeLagerwerte p={p} r={r} />
        ) : (
          <>
            <Ergebnis
              kriterien={[...lagerKriterien(r, 'A'), ...lagerKriterien(r, 'B')]}
              befunde={lagerBefunde(l, r)}
              berechnet={
                <>
                  <LagerTabelle l={l} r={r} />
                  {(['A', 'B'] as const).map((k) => (
                    <DerivedBar key={k} titel={`Lager ${k}`} items={lagerItems(r[k], r.n)} />
                  ))}
                </>
              }
              diagramme={
                <div className="diagramm-klein">
                  <LebensdauerDiagramm p={p} />
                </div>
              }
              hinweise={[
                ...(l.anordnung !== 'festlos'
                  ? [
                      `Innere Axialkräfte im Zustand mit der größten Axialkraft: ${fmt(r.axial.innenA, 0)} N an A, ${fmt(r.axial.innenB, 0)} N an B. Lager ${r.axial.I} nimmt die äußere Axialkraft auf; ${
                        r.axial.fall === 1 ? `es trägt sie zusammen mit der inneren Axialkraft von Lager ${r.axial.I === 'A' ? 'B' : 'A'}.` : `Lager ${r.axial.I === 'A' ? 'B' : 'A'} wird durch die innere Axialkraft von Lager ${r.axial.I} belastet.`
                      }`,
                    ]
                  : []),
                ...r.A.hinweise.map((h) => `Lager A: ${h}`),
                ...r.B.hinweise.map((h) => `Lager B: ${h}`),
              ]}
            />
          </>
        )}
      <NurGefuehrt>{p.gestaltung && <GestaltungUebernahme p={p} set={set} />}</NurGefuehrt>
    </>
  );
}

function LagerTabelle({ l, r }: { l: Lagerauslegung; r: NonNullable<ReturnType<typeof lagerErgebnis>> }) {
  const z = (k: 'A' | 'B') => r[k];
  const zeile = (label: ReactNode, f: (s: LagerstellenErgebnis) => ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      <td className="num">{f(z('A'))}</td>
      <td className="num">{f(z('B'))}</td>
    </tr>
  );
  return (
    <div className="table-wrap">
      <table className="values lager-tabelle">
        <thead>
          <tr>
            <th />
            <th className="num">Lager A{l.A.bezeichnung && ` (${l.A.bezeichnung})`}</th>
            <th className="num">Lager B{l.B.bezeichnung && ` (${l.B.bezeichnung})`}</th>
          </tr>
        </thead>
        <tbody>
          {zeile(<>F<sub>r</sub> / F<sub>a</sub> in N</>, (s) => `${fmt(s.Fr, 0)} / ${fmt(s.Fa, 0)}`)}
          {zeile('X / Y', (s) => `${fmt(s.aequivalent.X, 2)} / ${fmt(s.aequivalent.Y, 2)}`)}
          {zeile(<>P<sub>eq</sub> in N</>, (s) => fmt(s.leben?.Peq, 0))}
          {zeile(<>C / C<sub>erf</sub> in kN</>, (s) => (s.leben ? `${fmt(s.lager.C / 1000, 1)} / ${fmt((s.leben.Peq * ((r.LhSoll * 60 * r.n) / 1e6 / s.leben.a1) ** (1 / s.leben.p)) / 1000, 1)}` : '–'))}
          {zeile(<>L<sub>10h</sub> in h</>, (s) => fmt(s.leben?.L10h, 0))}
          {zeile(<>L<sub>nmh</sub> in h</>, (s) => (s.leben?.Lnmh !== undefined ? fmt(s.leben.Lnmh, 0) : '–'))}
        </tbody>
      </table>
    </div>
  );
}

/** Rechenwerte einer Lagerstelle für die Leiste „Daraus berechnet“ */
export function lagerItems(s: LagerstellenErgebnis, n: number): Derived[] {
  const L = s.leben!;
  const a = s.aequivalent;
  const rolle = istRollenlager(s.lager.bauart);
  const items: Derived[] = [
    {
      key: 'P',
      sym: 'P',
      wert: a.P,
      digits: 0,
      einheit: 'N',
      formel: <>X·F<sub>r</sub> + Y·F<sub>a</sub> = {fmt(a.X, 2)}·{fmt(s.Fr, 0)} + {fmt(a.Y, 2)}·{fmt(s.Fa, 0)}</>,
      info: <>größte Belastung, e = {Number.isFinite(a.e) ? fmt(a.e, 2) : '–'}{a.relativ !== undefined ? <>, f<sub>0</sub>·F<sub>a</sub>/C<sub>0</sub> = {fmt(a.relativ, 2)}</> : null}; K<sub>A</sub> enthalten</>,
      quelle: 'DIN ISO 281, Gl. (3) bzw. (14), Tabellen 3 und 8',
    },
    {
      key: 'Peq',
      sym: <>P<sub>eq</sub></>,
      wert: L.Peq,
      digits: 0,
      einheit: 'N',
      formel: <>(Σ q<sub>i</sub>·P<sub>i</sub><sup>p</sup>)<sup>1/p</sup></>,
      info: 'über alle Lastzustände und Kollektivstufen gemittelt; bei konstanter Last gleich P',
      quelle: 'Roloff/Matek Gl. 14.9',
    },
    {
      key: 'L10h',
      sym: <>L<sub>10h</sub></>,
      wert: L.L10h,
      digits: 0,
      einheit: 'h',
      formel: <>10⁶/(60·n) · (C/P<sub>eq</sub>)<sup>p</sup> = 10⁶/(60·{fmt(n)}) · ({fmt(s.lager.C, 0)}/{fmt(L.Peq, 0)})<sup>{rolle ? '10/3' : '3'}</sup></>,
      quelle: `DIN ISO 281, Gl. (${rolle ? '16' : '4'})`,
    },
  ];
  if (L.Lnmh !== undefined) {
    items.push(
      { key: 'nu1', sym: <>ν<sub>1</sub></>, wert: L.nu1, digits: 1, einheit: 'mm²/s', formel: n < 1000 ? <>45 000·n<sup>−0,83</sup>·d<sub>m</sub><sup>−0,5</sup></> : <>4 500·n<sup>−0,5</sup>·d<sub>m</sub><sup>−0,5</sup></>, info: <>d<sub>m</sub> = (d + D)/2 = {fmt(L.dm, 1)} mm</>, quelle: `DIN ISO 281, Gl. (${n < 1000 ? '28' : '29'})` },
      { key: 'kappa', sym: 'κ', wert: L.kappa, digits: 2, formel: <>ν/ν<sub>1</sub></>, info: L.kappaRechnung !== L.kappa ? `gerechnet mit κ = ${fmt(L.kappaRechnung, 2)}` : undefined, quelle: 'DIN ISO 281, Gl. (27)' },
      { key: 'aiso', sym: <>a<sub>ISO</sub></>, wert: L.aISO, digits: 2, formel: <>f(e<sub>C</sub>·C<sub>u</sub>/P<sub>eq</sub> = {fmt(L.x, 3)}; κ = {fmt(L.kappaRechnung, 2)})</>, info: 'bei Peq; bei mehreren Laststufen wird je Stufe gerechnet', quelle: `DIN ISO 281, Gl. (${rolle ? '34' : '31'}) bis (${rolle ? '36' : '33'})` },
      { key: 'a1', sym: <>a<sub>1</sub></>, wert: L.a1, digits: 3, quelle: 'DIN ISO 281, Tabelle 12' },
      { key: 'Lnmh', sym: <>L<sub>nmh</sub></>, wert: L.Lnmh, digits: 0, einheit: 'h', formel: <>a<sub>1</sub>·a<sub>ISO</sub>·L<sub>10h</sub></>, info: 'mehrere Laststufen: 1/Lnm = Σ qi/Lnm,i', quelle: 'DIN ISO 281, Gl. (23); Roloff/Matek Gl. 14.12' },
    );
  }
  items.push({
    key: 'S0',
    sym: <>S<sub>0</sub></>,
    wert: s.statisch.S0,
    digits: 2,
    formel: <>C<sub>0</sub>/P<sub>0</sub>, P<sub>0</sub> = max({fmt(s.statisch.X0, 2)}·{fmt(s.statisch.Fr, 0)} + {fmt(s.statisch.Y0, 2)}·{fmt(s.statisch.Fa, 0)}; F<sub>r</sub>) = {fmt(s.statisch.P0, 0)} N</>,
    info: <>mit der Höchstlast; Richtwert S<sub>0</sub> ≥ {fmt(s.statisch.S0min)}</>,
    quelle: 'DIN ISO 76, Gl. (5), (6), (13), (19); Tabellen 4 und 5',
  });
  return items;
}

/** Erforderliche Tragzahlen für die Auswahl im Katalog, bevor Lagerdaten eingegeben sind */
/** Zielwerte der Vorauswahl für ein Lager: C und C0, die das Katalogslager mindestens haben muss */
function Vorauswahl({ p, k }: { p: Welle; k: 'A' | 'B' }) {
  const v = lagerVorauswahl(p);
  if (!v) return null;
  const z = v[k];
  // κ vorab mit geschätztem Teilkreis d_m ≈ 1,45·d (Mittel aus Bohrung und Außendurchmesser üblicher Reihen)
  const n = p.drehzahl ?? 0;
  const nu = betriebsviskositaet(p.lagerung!.schmierung);
  const d = lagersitz(p, k)?.d ?? p.lagerung![k].d;
  const dm = 1.45 * d;
  const kappa = p.lagerung!.rechnung === 'erweitert' && d > 0 ? nu / bezugsviskositaet(n, dm) : Infinity;
  return (
    <NurGefuehrt>
      <div className="lager-ziel">
        Gesucht: C ≥ {fmt(z.Cerf / 1000, 1)} kN · C<sub>0</sub> ≥ {fmt(z.C0erf / 1000, 1)} kN{d > 0 && <> · d = {fmt(d)} mm</>}
        <Explain>
          Im Katalog das kleinste Lager der gewählten Bauart mit passender Bohrung, C ≥ C<sub>erf</sub> und C<sub>0</sub> ≥ C<sub>0,erf</sub> suchen und eintragen.
          C<sub>erf</sub> = F<sub>r,eq</sub>·(L<sub>req</sub>/a<sub>1</sub>)<sup>1/p</sup> mit F<sub>r,eq</sub> = {fmt(z.FrEq, 0)} N, p = {z.p === 3 ? '3' : '10/3'} und L<sub>req</sub> = 60·n·L<sub>h</sub>/10⁶ = {fmt(z.L10req, 1)}·10⁶ Umdrehungen;
          C<sub>0,erf</sub> = S<sub>0</sub>·F<sub>r</sub> mit der Höchstlast. Nur aus der Radialkraft und ohne a<sub>ISO</sub>: Bei Axialkraft (hier bis {fmt(z.FaMax, 0)} N) ist P größer, dann ein Lager mit Reserve wählen.
        </Explain>
      </div>
      {kappa < 1 && (
        <Hinweise
          liste={[
            {
              art: 'warn',
              text: (
                <>
                  Schmierfilm voraussichtlich zu dünn, κ ≈ {fmt(kappa, 2)} (n = {fmt(n)} 1/min, d<sub>m</sub> ≈ {fmt(dm, 0)} mm geschätzt, ν = {fmt(nu, 1)} mm²/s). a<sub>ISO</sub> mindert die Lebensdauer
                  dann deutlich unter L<sub>10h</sub>; C mit Reserve wählen oder zäheres Öl vorsehen.
                </>
              ),
            },
          ]}
        />
      )}
    </NurGefuehrt>
  );
}

/** Überträgt Bohrung und Breite der Lager auf die Lagersitze der Gestaltung */
function GestaltungUebernahme({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const { patch, geaendert } = lagerInGestaltung(p);
  const sitze = (['A', 'B'] as const).filter((k) => lagersitz(p, k));
  if (!sitze.length) return <p className="hint">Die Gestaltung hat an den Lagerstellen keinen Abschnitt „Lagersitz“.</p>;
  if (!patch) return null;
  return (
    <div className="actions">
      <button
        onClick={() => set(patch)}
        title={`Ändert in der Gestaltung: ${geaendert.join('; ')}. Lagersitze werden nur verlängert, nie gekürzt.`}
      >
        <Icon name="gestaltung" /> Maße in die Gestaltung übernehmen
      </button>
      <span className="hint">{geaendert.join('; ')}</span>
    </div>
  );
}

/**
 * Statt einer Fehlerzeile je leerem Feld: eine Zeile „Noch einzugeben“ mit den fehlenden Katalogwerten.
 * Echte Widersprüche (z. B. D kleiner als d) bleiben als Warnung stehen.
 */
function FehlendeLagerwerte({ p, r }: { p: Welle; r: NonNullable<ReturnType<typeof lagerErgebnis>> }) {
  const l = p.lagerung!;
  const leer = (k: 'A' | 'B') => leereLagerwerte(l, k);
  const fehlt: string[] = [];
  if (!(p.drehzahl! > 0)) fehlt.push('Drehzahl n');
  for (const k of ['A', 'B'] as const) if (leer(k).length) fehlt.push(`Lager ${k}: ${leer(k).join(', ')}`);
  const istLeer = (k: 'A' | 'B', f: string) =>
    (f.includes('Tragzahl C ') && !(l[k].C > 0)) || (f.includes('Tragzahl C0') && !(l[k].C0 > 0)) || (f.includes('Außendurchmesser') && !(l[k].D > 0)) || f.includes('Cu fehlt');
  const rest = [
    ...(r.fehler !== 'Die Lagerdaten sind unvollständig.' && r.fehler !== 'Die Drehzahl n fehlt.' ? [r.fehler!] : []),
    ...r.A.fehler.filter((f) => !istLeer('A', f)).map((f) => `Lager A: ${f}`),
    ...r.B.fehler.filter((f) => !istLeer('B', f)).map((f) => `Lager B: ${f}`),
  ];
  return <NochEinzugeben fehlt={fehlt} meldungen={rest} />;
}
