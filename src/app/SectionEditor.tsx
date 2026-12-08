import { useState } from 'react';
import { ersterOffener, KompaktAnsicht, KompaktWert, NurGefuehrt, NurKompakt, Schrittfolge, useKompakt, type SchrittInfo } from './schritte';
import { fmtS } from './format';
import { Icon } from './Icons';
import { K1, type LoadType, type Notch } from '../core';
import { GroessenDiagramm, HaighDiagramm, KerbDiagramm, RauheitDiagramm } from './Diagrams';
import { Collapsible, Explain, Hilfe } from './help';
import { NotchSketch } from './Sketch';
import { KERB_BILD } from './Bilder';
import { fmt } from './format';
import { BEANSPRUCHUNG, KERBEN, VERLAEUFE, standardKerbe } from './labels';
import { belastungItems, DerivedBar, geometrieItems, oberflaecheItems } from './Derived';
import { Q_GEO_STD, Q_LAST_STD, Q_OFL_STD, berechne, deffWirksam, entwurfsLasten, geoFehler, gestaltungKerbstellen, gestaltungStellen, verknuepfteKerbstelle, mittelAmplitude, pruefeEingaben, werkstoff, wirksam, type LastEingabe, type Welle, type Querschnitt } from './model';
import { ermuedung } from './model';
import { querschnittBefunde, ResultView } from './ResultView';
import { LastverlaufDiagramme } from './Lastverlauf';
import { Hinweise, Checkbox, HerkunftWahl, NochEinzugeben, NumberField, SelectField, StandardLeiste, StandardTag, Uebernommen } from './ui';
import { Lastfaktoren, LastfaktorenAusEntwurf } from './Lastfaktoren';
import { RZ_TABELLE } from './tabellen';
import { href } from './navigation';
import { eintraege, gleich, istStandard, lies, markierer, ohne, type StandardMarke } from './standard';

export const SCHRITTE = ['Geometrie und Kerbe', 'Oberfläche', 'Belastung', 'Ergebnis'] as const;

/** Welche Schritte eines Querschnitts sind vollständig? */
export function schrittStatus(p: Welle, q: Querschnitt): boolean[] {
  const geo = geoFehler(p, q) === undefined && pruefeEingaben(p, wirksam(p, q)) === undefined;
  const ofl = q.oberflaeche.Rz > 0;
  const { result, fehler, unbelastet } = berechne(p, q);
  const last = !!result && (!fehler || !!unbelastet);
  const weiter = q.fortschritt ?? -1;
  return [geo && weiter >= 0, ofl && weiter >= 1, last && weiter >= 2, weiter >= 3 && geo && ofl && last];
}

/** Anzahl der ungeprüften Standardwerte je Schritt (nur sichtbare Eingaben) */
export function offeneStandards(p: Welle, q: Querschnitt): number[] {
  return offeneStandardFelder(p, q).map((f) => f.length);
}

/** Ungeprüfte Standardwerte je Schritt (nur sichtbare Eingaben) */
function offeneStandardFelder(p: Welle, q: Querschnitt): string[][] {
  const offen = (k: string) => istStandard(q.standard, k, lies(q, k));
  const geoEigen = !p.gestaltung || q.geoQuelle === 'eigen';
  const lastEigen = !(p.entwurf && q.lastQuelle === 'entwurf');
  const sichtbar = (k: string) => {
    const [, art, feld] = k.split('.');
    if (art === 'Mt' && p.art === 'achse') return false;
    const v = q.lasten[art as keyof Querschnitt['lasten']]?.verlauf;
    return feld !== 'wert' || (v !== 'keine' && v !== 'allgemein');
  };
  return [
    geoEigen ? Q_GEO_STD.filter(offen) : [],
    Q_OFL_STD.filter(offen),
    [...(lastEigen ? Q_LAST_STD.filter((k) => k === 'stossfaktor' || k === 'KA' || sichtbar(k)) : []), 'lastfall'].filter(offen),
    [],
  ];
}

/** Schritte eines Querschnitts mit Status und offenen Standardwerten, für geführte und kompakte Ansicht */
export function querschnittSchritte(p: Welle, q: Querschnitt): SchrittInfo[] {
  const status = schrittStatus(p, q);
  const offen = offeneStandards(p, q);
  return SCHRITTE.map((titel, i) => ({ titel, fertig: status[i], offen: offen[i] }));
}

/** Eingabe eines Querschnitts in vier Schritten mit Schrittleiste links */
export function SectionWizard(props: {
  projekt: Welle;
  querschnitt: Querschnitt;
  onChange: (q: Querschnitt) => void;
  onConfirm: () => void;
  naechster?: string;
  /** Schritt beim Öffnen; ohne Angabe der erste offene */
  start?: number;
}) {
  const { projekt: p, querschnitt: q } = props;
  const schritte = querschnittSchritte(p, q);
  const [schritt, setSchrittRaw] = useState(() => props.start ?? ersterOffener(schritte));
  const setSchritt = (i: number) => {
    if (i > schritt && schritt > (q.fortschritt ?? -1)) props.onChange({ ...q, fortschritt: schritt });
    setSchrittRaw(i);
  };
  const set = (patch: Partial<Querschnitt>) => props.onChange({ ...q, ...patch });
  const offenSumme = schritte.reduce((a, s) => a + (s.offen ?? 0), 0);
  const { result, fehler, unbelastet } = berechne(p, q);

  return (
    <Schrittfolge
      schritte={schritte}
      aktiv={schritt}
      onWahl={setSchritt}
      fuss={
        schritt === SCHRITTE.length - 1 &&
        offenSumme > 0 && (
          <p className="std-summe">
            <span className="std-dot" /> {offenSumme === 1 ? 'Ein Standardwert ist' : `${offenSumme} Standardwerte sind`} noch ungeprüft.
          </p>
        )
      }
      abschluss={
        <button
          className="primary"
          disabled={!result || (!!fehler && !unbelastet)}
          onClick={() => {
            props.onChange({ ...q, fortschritt: 3 });
            props.onConfirm();
          }}
        >
          <Icon name="check" /> {props.naechster ? <>Fertig, weiter zu „{props.naechster}“</> : 'Fertig'}
        </button>
      }
    >
      {schritt === 0 && (
        <div className="field name-field">
          <label htmlFor={`qn-${q.id}`}>Bezeichnung des Querschnitts</label>
          <input id={`qn-${q.id}`} value={wirksam(p, q).name} onChange={(e) => props.onChange({ ...q, name: e.target.value, eigenerName: e.target.value.trim() !== '' })} />
        </div>
      )}
      <QuerschnittSchritt p={p} q={q} i={schritt} set={set} />
    </Schrittfolge>
  );
}

/** Kompaktansicht eines Querschnitts: je Schritt die Eingabefelder in einer Zeile */
export function QuerschnittKompakt(props: { projekt: Welle; querschnitt: Querschnitt; onChange: (q: Querschnitt) => void; onSchritt: (i: number) => void }) {
  const { projekt: p, querschnitt: q } = props;
  const set = (patch: Partial<Querschnitt>) => props.onChange({ ...q, ...patch });
  return <KompaktAnsicht schritte={querschnittSchritte(p, q).map((s, i) => ({ ...s, inhalt: <QuerschnittSchritt p={p} q={q} i={i} set={set} /> }))} onSchritt={props.onSchritt} />;
}

/** Inhalt eines Schritts; dieselbe Komponente zeichnet geführt und (im Kontext Kompakt) kompakt */
function QuerschnittSchritt({ p, q, i, set }: { p: Welle; q: Querschnitt; i: number; set: SetQ }) {
  const kompakt = useKompakt();
  const offenFelder = offeneStandardFelder(p, q);
  const std = markierer(q, q.standard, (patch) => set(patch as Partial<Querschnitt>));
  const { result, fehler, unbelastet } = berechne(p, q);
  // wirksame Werte (Geometrie aus der Gestaltung, Lasten aus dem Entwurf) für die Anzeige
  const qw = wirksam(p, q);
  const leiste = i < 3 && <StandardLeiste std={q.standard} obj={q} passt={(k) => offenFelder[i].includes(k)} setze={(standard) => set({ standard })} patch={(x) => set(x as Partial<Querschnitt>)} />;
  if (i === 0)
    return (
      <>
        {leiste}
        <GeometrieSchritt p={p} q={q} qw={qw} set={set} std={std} />
      </>
    );
  if (i === 1)
    return (
      <>
        {leiste}
        <OberflaecheSchritt p={p} q={qw} set={set} std={std} />
      </>
    );
  if (i === 2)
    return (
      <>
        {leiste}
        <BelastungSchritt p={p} q={qw} set={set} std={std} />
      </>
    );
  if (kompakt) return <ErgebnisZeile p={p} q={q} />;
  return result && !fehler ? (
    <ResultView
      result={result}
      art={p.art}
      kerbe={{ notch: qw.notch, d: qw.d }}
      diagramme={
        <Collapsible summary="Dauerfestigkeitsschaubild">
          <Explain title="So liest man das Schaubild">
            Die Kurve zeigt, welche Spannungsamplitude das Bauteil bei einer bestimmten Mittelspannung dauerhaft erträgt. Je
            weiter der rote Betriebspunkt unter der Kurve liegt, desto größer ist die Sicherheit. Bei großer Mittelspannung
            begrenzt die Fließgrenze die Kurve.
          </Explain>
          <div className="chart-grid">
            {(['b', 't', 'zd'] as LoadType[]).map((l) => (
              <HaighDiagramm key={l} result={result} load={l} />
            ))}
          </div>
        </Collapsible>
      }
    />
  ) : unbelastet ? (
    <Hinweise liste={[fehler!]} />
  ) : (
    <NochEinzugeben meldungen={[fehler]} />
  );
}

/** Ergebnis in einer Zeile: Sicherheiten, bei nicht erfüllt die maßgebende Sicherheit */
function ErgebnisZeile({ p, q }: { p: Welle; q: Querschnitt }) {
  const { result, fehler } = berechne(p, q);
  if (!result || fehler) return <span className="kompakt-text fehlt">{fehler ?? 'Eingaben fehlen'}</span>;
  const S = ermuedung(result).S;
  const qw = wirksam(p, q);
  const befund = querschnittBefunde(result, p.art, { notch: qw.notch, d: qw.d })[0];
  return (
    <>
    <span className={befund ? 'kompakt-text nicht' : 'kompakt-text'}>
      {result.teil4 ? 'S' : <>S<sub>D</sub></>} = {fmtS(S)} · S<sub>F</sub> = {fmtS(result.SF)}
      {result.SA !== undefined && <> · S<sub>A</sub> = {fmtS(result.SA)}</>} · S<sub>min</sub> = {fmtS(result.Smin)}
    </span>
    {befund?.hilfen[0] && <span className="kompakt-hilfe">Hilft: {befund.hilfen[0]}</span>}
    </>
  );
}

type SetQ = (patch: Partial<Querschnitt>) => void;
type Std = (key: string, wert: unknown) => StandardMarke;

function festigkeiten(p: Welle) {
  const w = werkstoff(p);
  return { sigmaBd: K1(deffWirksam(p), w.group, 'B') * w.sigmaB, sigmaSd: K1(deffWirksam(p), w.group, 'S') * w.sigmaS };
}

function GeometrieSchritt({ p, q, qw, set, std }: { p: Welle; q: Querschnitt; qw: Querschnitt; set: SetQ; std: Std }) {
  if (!p.gestaltung) return <GeometrieEigen p={p} q={q} set={set} std={std} />;
  const ks = gestaltungKerbstellen(p);
  const naechste = () => {
    if (!ks.length) return undefined;
    const x = q.x ?? 0;
    return ks.reduce((b, k) => (Math.abs(k.x - x) < Math.abs(b.x - x) ? k : b), ks[0]).id;
  };
  return (
    <>
      <HerkunftWahl
        label="Herkunft Geometrie"
        value={q.geoQuelle}
        aus="gestaltung"
        eigen="eigen"
        modul="Gestaltung"
        detail="Kerbstelle wählen"
        was="Durchmesser, Bohrung, Kerbform, Lage x und Rauheit."
        onChange={(geoQuelle) =>
          set(
            geoQuelle === 'eigen'
              ? { geoQuelle, d: qw.d, di: qw.di, notch: qw.notch, x: qw.x, oberflaeche: qw.oberflaeche, standard: ohne(q.standard, [...Q_GEO_STD, ...Q_OFL_STD]) }
              : { geoQuelle, kerbstelle: q.kerbstelle && ks.some((k) => k.id === q.kerbstelle) ? q.kerbstelle : naechste() },
          )
        }
      />
      {q.geoQuelle === 'gestaltung' ? <GeometrieAusGestaltung p={p} q={q} qw={qw} set={set} /> : <GeometrieEigen p={p} q={q} set={set} std={std} />}
    </>
  );
}

function GeometrieAusGestaltung({ p, q, qw, set }: { p: Welle; q: Querschnitt; qw: Querschnitt; set: SetQ }) {
  const ks = gestaltungStellen(p).map(({ k }) => k);
  const kennung = new Map(gestaltungStellen(p).map(({ k, kennung }) => [k.id, kennung]));
  const k = verknuepfteKerbstelle(p, q);
  const n = qw.notch;
  const kompakt = useKompakt();
  return (
    <>
      <SelectField
        label="Kerbstelle"
        value={k?.id ?? ''}
        options={[...(k ? [] : [{ value: '', label: 'bitte wählen' }]), ...ks.map((x) => ({ value: x.id, label: `${kennung.get(x.id)} ${x.name} (x = ${fmt(x.x, 1)} mm)` }))]}
        onChange={(kerbstelle) => kerbstelle && set({ kerbstelle })}
      />
      {!k ? (
        <Hinweise liste={[{ art: 'warn', text: geoFehler(p, q) }]} />
      ) : kompakt ? (
        <KompaktWert quelle="Gestaltung">{kerbKurz(n, qw.d)}</KompaktWert>
      ) : (
        <>
          <h3>Abmessungen aus der Gestaltung</h3>
          <div className="geo-layout">
            <div className="source-box">
              <table>
                <tbody>
                  <tr><td>Kerbform</td><td>{KERBEN.find((x) => x.kind === n.kind)?.label}</td></tr>
                  <tr><td>Durchmesser d</td><td className="num">{fmt(qw.d)} mm</td></tr>
                  {'D' in n && <tr><td>großer Durchmesser D</td><td className="num">{fmt(n.D)} mm</td></tr>}
                  {'r' in n && <tr><td>Radius r</td><td className="num">{fmt(n.r)} mm</td></tr>}
                  {n.kind === 'rechtecknut' && <tr><td>Nutbreite m</td><td className="num">{fmt(n.m)} mm</td></tr>}
                  {n.kind === 'querbohrung' && <tr><td>Bohrungsdurchmesser d<sub>L</sub></td><td className="num">{fmt(n.dL)} mm</td></tr>}
                  {n.kind === 'passfeder' && <tr><td>Anzahl Passfedern</td><td className="num">{n.anzahl}</td></tr>}
                  <tr><td>Lage x</td><td className="num">{fmt(qw.x, 1)} mm</td></tr>
                  {(qw.di ?? 0) > 0 && <tr><td>Innendurchmesser d<sub>i</sub> (Bohrung)</td><td className="num">{fmt(qw.di)} mm</td></tr>}
                </tbody>
              </table>
              {k.bereich && (
                <p className="hint">
                  Die Kerbe reicht von x = {fmt(k.bereich[0], 1)} bis {fmt(k.bereich[1], 1)} mm. Nachgewiesen wird die Stelle mit dem größten
                  Biegemoment{p.entwurf ? '' : ' (ohne Entwurf: das rechte Ende)'}.
                </p>
              )}
              <p className="hint">Ändern kannst du die Maße in der Gestaltung.</p>
            </div>
            <NotchSketch notch={n} d={qw.d} />
          </div>
          {qw.d > 0 && (
            <Collapsible summary="Diagramme zu Kerbe und Größeneinfluss">
              <div className="chart-grid">
                <KerbDiagramm notch={n} d={qw.d} {...festigkeiten(p)} />
                <GroessenDiagramm d={qw.d} />
              </div>
            </Collapsible>
          )}
          <AbgeleitetGeo p={p} q={qw} />
        </>
      )}
    </>
  );
}

function GeometrieEigen({ p, q, set, std }: { p: Welle; q: Querschnitt; set: SetQ; std: Std }) {
  const n = q.notch;
  const info = KERBEN.find((k) => k.kind === n.kind)!;
  const setN = (patch: Partial<Notch>) => set({ notch: { ...n, ...patch } as Notch });
  const dLabel =
    n.kind === 'rundnut' || n.kind === 'rechtecknut' ? 'Kerbgrunddurchmesser d' : n.kind === 'freistich' ? 'Durchmesser im Freistichgrund d' : n.kind === 'keilwelle' ? 'Fußkreisdurchmesser d' : 'Durchmesser d';

  const waehle = (kind: Notch['kind']) => {
    if (kind === n.kind) return;
    // Werte, die beim Wechsel neu vorbelegt werden, sind Standardwerte; übernommene behalten ihren Stand
    const neu = standardKerbe(kind, q.d, n);
    const pfade = Q_GEO_STD.filter((pf) => pf.startsWith('notch.') && pf !== 'notch.kind' && !gleich(lies({ notch: n }, pf), lies({ notch: neu }, pf)));
    set({ notch: neu, standard: { ...ohne(q.standard, ['notch.kind']), ...eintraege({ notch: neu }, pfade) } });
  };
  return (
    <>
      <NurKompakt>
        <SelectField label="Kerbform" value={n.kind} options={KERBEN.map((k) => ({ value: k.kind, label: k.label }))} onChange={waehle} standard={std('notch.kind', n.kind)} />
      </NurKompakt>
      <NurGefuehrt>
      <h3 className="std-head">Kerbform <StandardTag marke={std('notch.kind', n.kind)} /></h3>
      <div className="kerb-grid" role="radiogroup" aria-label="Kerbform">
        {KERBEN.map((k) => (
          <button
            key={k.kind}
            role="radio"
            aria-checked={k.kind === n.kind}
            className={k.kind === n.kind ? 'kerb active' : 'kerb'}
            onClick={() => waehle(k.kind)}
          >
            {KERB_BILD[k.kind]}
            <span>{k.label}</span>
          </button>
        ))}
      </div>
      <Explain title={`Zur Kerbform ${info.label}`}>
        {info.beschreibung} <span className="ref">{info.quelle}</span>
      </Explain>
      </NurGefuehrt>

      <h3>Abmessungen</h3>
      <div className="geo-layout">
      <div className="grid">
        <NumberField label={dLabel} kurz="d" unit="mm" value={q.d} min={0} onChange={(d) => set({ d })} standard={std('d', q.d)} hint={<Hilfe was="Durchmesser im Nachweisquerschnitt, bei Nuten im Kerbgrund." woher="Zeichnung oder Gestaltung." wofuer="Nennspannungen und geometrischer Größeneinfluss." />} />
        {'D' in n && <NumberField label="großer Durchmesser D" kurz="D" unit="mm" value={n.D} min={0} onChange={(D) => setN({ D })} standard={std('notch.D', n.D)} hint={<Hilfe was="Durchmesser des größeren Nachbarabschnitts." woher="Zeichnung oder Gestaltung." wofuer={`Kerbtiefe t = (D − d)/2 = ${fmt((n.D - q.d) / 2)} mm für die Formzahl.`} />} />}
        {'r' in n && <NumberField label={n.kind === 'rechtecknut' ? 'Radius im Nutgrund r' : 'Kerbradius r'} kurz="r" unit="mm" value={n.r} min={0} onChange={(r) => setN({ r })} standard={std('notch.r', n.r)} hint={<Hilfe woher="Zeichnung; bei Sicherungsringnuten aus DIN 471, sonst Richtwert d/20 bis d/10." wofuer="Formzahl: je kleiner der Radius, desto stärker die Kerbe." />} />}
        {n.kind === 'rechtecknut' && <NumberField label="Nutbreite m" kurz="m" unit="mm" value={n.m} min={0} onChange={(m) => setN({ m })} standard={std('notch.m', n.m)} hint={<Hilfe woher="Zeichnung; bei Sicherungsringnuten DIN 471." />} />}
        {n.kind === 'querbohrung' && <NumberField label={<>Bohrung d<sub>L</sub></>} unit="mm" value={n.dL} min={0} onChange={(dL) => setN({ dL })} standard={std('notch.dL', n.dL)} hint={<Hilfe woher="Zeichnung." wofuer="Verhältnis dL/d bestimmt die Kerbwirkung." />} />}
        {n.kind === 'passfeder' && (
          <SelectField label="Anzahl Passfedern" kurz="Anzahl" value={n.anzahl} options={[{ value: 1, label: 'eine' }, { value: 2, label: 'zwei' }]} onChange={(anzahl) => setN({ anzahl })} standard={std('notch.anzahl', n.anzahl)} />
        )}
        {n.kind === 'keilwelle' && (
          <SelectField
            label="Profil"
            value={n.profil}
            options={[
              { value: 'keilwelle', label: 'Keilwelle' },
              { value: 'kerbzahnwelle', label: 'Kerbzahnwelle' },
              { value: 'zahnwelle', label: 'Zahnwelle (Evolvente)' },
            ]}
            onChange={(profil) => setN({ profil })}
            standard={std('notch.profil', n.profil)}
          />
        )}
        <NumberField label="Lage x" kurz="x" optional unit="mm" value={q.x} onChange={(x) => set({ x })} hint={<Hilfe woher="Zeichnung, gemessen vom linken Wellenende wie im Entwurf." wofuer="Lasten aus dem Entwurf an dieser Stelle und Lage in der Skizze." />} />
      </div>
      <NurGefuehrt>
        <NotchSketch notch={n} d={q.d} />
      </NurGefuehrt>
      </div>
      {(n.kind === 'formzahl' || n.kind === 'kerbwirkungszahl') && <EigeneWerte q={q} set={set} std={std} />}
      {q.d > 0 && (
        <Collapsible summary="Diagramme zu Kerbe und Größeneinfluss">
          <div className="chart-grid">
            <KerbDiagramm notch={n} d={q.d} {...festigkeiten(p)} />
            <GroessenDiagramm d={q.d} />
          </div>
        </Collapsible>
      )}
      <AbgeleitetGeo p={p} q={q} />
    </>
  );
}

function EigeneWerte({ q, set, std }: { q: Querschnitt; set: SetQ; std: Std }) {
  const n = q.notch;
  const loads: LoadType[] = ['zd', 'b', 't'];
  if (n.kind === 'formzahl') {
    return (
      <>
        <div className="grid three">
          {loads.map((l) => (
            <NumberField key={'a' + l} label={`α ${BEANSPRUCHUNG[l]}`} value={n.alpha[l]} min={1} standard={std(`notch.alpha.${l}`, n.alpha[l])} onChange={(v) => set({ notch: { ...n, alpha: { ...n.alpha, [l]: v } } })} />
          ))}
          {loads.map((l) => (
            <NumberField key={'g' + l} label={`G′ ${BEANSPRUCHUNG[l]}`} unit="1/mm" value={n.G[l]} min={0} standard={std(`notch.G.${l}`, n.G[l])} onChange={(v) => set({ notch: { ...n, G: { ...n.G, [l]: v } } })} />
          ))}
        </div>
        <Checkbox label="Umlaufende Kerbe (γF)" checked={n.umlaufend} standard={std('notch.umlaufend', n.umlaufend)} onChange={(umlaufend) => set({ notch: { ...n, umlaufend } })} hint={<Hilfe was="Die Kerbe läuft um den ganzen Umfang (Umdrehungskerbe)." wofuer={<>Erhöhungsfaktor γ<sub>F</sub> der Fließgrenze (DIN 743-1).</>} />} />
      </>
    );
  }
  if (n.kind === 'kerbwirkungszahl') {
    return (
      <>
        <div className="grid three">
          {loads.map((l) => (
            <NumberField key={l} label={`β ${BEANSPRUCHUNG[l]}`} value={n.beta[l]} min={1} standard={std(`notch.beta.${l}`, n.beta[l])} onChange={(v) => set({ notch: { ...n, beta: { ...n.beta, [l]: v } } })} />
          ))}
        </div>
        <Checkbox label="Umlaufende Kerbe (γF)" checked={n.umlaufend} standard={std('notch.umlaufend', n.umlaufend)} onChange={(umlaufend) => set({ notch: { ...n, umlaufend } })} hint={<Hilfe was="Die Kerbe läuft um den ganzen Umfang (Umdrehungskerbe)." wofuer={<>Erhöhungsfaktor γ<sub>F</sub> der Fließgrenze (DIN 743-1).</>} />} />
      </>
    );
  }
  return null;
}

function OberflaecheSchritt({ p, q, set, std }: { p: Welle; q: Querschnitt; set: SetQ; std: Std }) {
  const exp = ['passfeder', 'pressverband', 'keilwelle'].includes(q.notch.kind);
  // mit einer Kerbstelle der Gestaltung verknüpft: Rauheit des Abschnitts (Zeichnungsangabe oder nach Art)
  const k = verknuepfteKerbstelle(p, q);
  const Rz = wirksam(p, q).oberflaeche.Rz;
  const hilfe = <Hilfe was="Gemittelte Rautiefe der Oberfläche im Kerbgrund." woher="Zeichnung. Steht dort Ra, gilt etwa Rz ≈ 4 bis 7·Ra (z. B. Ra 0,8 → Rz 4 bis 6,3). Ohne Angabe die Tabelle nach Bearbeitung." wofuer={<>Rauheitsfaktor K<sub>F</sub> senkt die Dauerfestigkeit.</>} />;
  return (
    <>
      <h3>Oberflächenrauheit im Kerbgrund</h3>
      <div className="grid">
        {k ? (
          <Uebernommen label={<>Rautiefe R<sub>z</sub></>} kurz={<>R<sub>z</sub></>} unit="µm" wert={fmt(Rz)} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={hilfe} />
        ) : (
          <NumberField label={<>Rautiefe R<sub>z</sub></>} kurz={<>R<sub>z</sub></>} unit="µm" value={q.oberflaeche.Rz} min={0} onChange={(Rz) => set({ oberflaeche: { Rz } })} tabelle={RZ_TABELLE} standard={std('oberflaeche.Rz', q.oberflaeche.Rz)} hint={hilfe} />
        )}
      </div>
      {exp && <p className="hint">Für diese Kerbform ist die Rauheit bereits in den Kerbwirkungszahlen enthalten (K<sub>F</sub> = 1, DIN 743-2, Abschnitt 7).</p>}
      <Explain title="Warum die Rauheit zählt">
        Raue Oberflächen wirken wie viele kleine Kerben und senken die Dauerfestigkeit. Der Einfluss wächst mit der Festigkeit des
        Werkstoffs. Oberflächenverfestigung und Randschicht werden für das ganze Bauteil in den Grunddaten festgelegt.
      </Explain>
      {!exp && (
        <Collapsible summary="Diagramm zum Rauheitsfaktor">
          <RauheitDiagramm Rz={Rz} sigmaBd={festigkeiten(p).sigmaBd} />
        </Collapsible>
      )}
      <Abgeleitet p={p} q={q} build={oberflaecheItems} />
    </>
  );
}

function SchnittgroessenZeile(props: { titel: string; sym: string; einheit: string; last: LastEingabe; onChange: (l: LastEingabe) => void; verlaeufe: typeof VERLAEUFE; std: (feld: string, wert: unknown) => StandardMarke }) {
  const l = props.last;
  const hilfe = VERLAEUFE.find((v) => v.v === l.verlauf)?.hilfe;
  const { m, a } = mittelAmplitude(l);
  return (
    <div className="last">
      <h4>{props.titel}</h4>
      <div className="grid">
        <SelectField label="Verlauf" kurz={props.sym} value={l.verlauf} options={props.verlaeufe.map((v) => ({ value: v.v, label: v.label }))} onChange={(verlauf) => props.onChange({ ...l, verlauf })} hint={hilfe} standard={props.std('verlauf', l.verlauf)} />
        {l.verlauf === 'allgemein' ? (
          <>
            <NumberField label="Mittelwert" kurz={`${props.sym}m`} unit={props.einheit} value={l.mittel} onChange={(mittel) => props.onChange({ ...l, mittel })} hint={<Hilfe was="Zeitlicher Mittelwert der Schnittgröße in diesem Querschnitt." />} />
            <NumberField label="Amplitude" kurz={`${props.sym}a`} unit={props.einheit} value={l.amplitude} min={0} onChange={(amplitude) => props.onChange({ ...l, amplitude })} hint={<Hilfe was="Halbe Schwingbreite um den Mittelwert." />} />
          </>
        ) : l.verlauf !== 'keine' ? (
          <NumberField label={l.verlauf === 'umlaufend' ? 'Moment' : 'Größtwert'} kurz="=" unit={props.einheit} value={l.wert} onChange={(wert) => props.onChange({ ...l, wert })} standard={props.std('wert', l.wert)} hint={<Hilfe was="Nennwert der Schnittgröße an dieser Stelle der Welle, ohne K_A." woher="Biegemoment- und Torsionsverlauf, z. B. aus dem Entwurf oder einer eigenen Rechnung." />} />
        ) : null}
      </div>
      {l.verlauf !== 'keine' && (
        <p className="hint">
          Mittelwert {fmt(m)} {props.einheit}, Amplitude {fmt(a)} {props.einheit}
        </p>
      )}
    </div>
  );
}

function BelastungSchritt({ p, q, set, std }: { p: Welle; q: Querschnitt; set: SetQ; std: Std }) {
  const stdL = (k: string) => (feld: string, wert: unknown) => std(`lasten.${k}.${feld}`, wert);
  const setL = (k: keyof Querschnitt['lasten']) => (l: LastEingabe) => set({ lasten: { ...q.lasten, [k]: l } });
  const ohneUmlauf = VERLAEUFE.filter((v) => v.v !== 'umlaufend');
  const kompakt = useKompakt();
  return (
    <>
      <Explain title="Welche Lasten gesucht sind">
        Gesucht sind die Schnittgrößen im Querschnitt, also Biegemoment, Torsionsmoment und Längskraft an dieser Stelle der Welle.
        Bei einer drehenden Welle mit ruhender Querkraft (z. B. Zahnkraft) ist das Biegemoment eine Umlaufbiegung, also eine reine
        Wechselbelastung.
      </Explain>
      {p.entwurf && (
        <HerkunftWahl
          label="Herkunft Lasten"
          value={q.lastQuelle}
          aus="entwurf"
          eigen="eigen"
          modul="Entwurf"
          detail="an x"
          was="Mb, Mt und F an der Lage x des Querschnitts."
          onChange={(lastQuelle) =>
            // beim Wechsel auf eigene Werte die aktuellen Entwurfswerte als Startwerte übernehmen
            set(lastQuelle === 'eigen' ? { lastQuelle, lasten: wirksam(p, q).lasten, KA: wirksam(p, q).KA, stossfaktor: wirksam(p, q).stossfaktor, standard: ohne(q.standard, Q_LAST_STD) } : { lastQuelle })
          }
        />
      )}
      {!p.entwurf && q.lastQuelle === 'entwurf' && (
        <Hinweise liste={[{ art: 'warn', text: 'Der Entwurf dieser Welle wurde gelöscht. Es gelten die zuletzt eingegebenen eigenen Werte.' }]} />
      )}
      {p.entwurf && q.lastQuelle === 'entwurf' ? (
        <EntwurfsLastenAnzeige p={p} q={q} />
      ) : (
        <>
          <SchnittgroessenZeile titel="Biegemoment Mb" sym="Mb" einheit="Nm" last={q.lasten.Mb} onChange={setL('Mb')} verlaeufe={VERLAEUFE} std={stdL('Mb')} />
          {p.art === 'welle' ? (
            <SchnittgroessenZeile titel="Torsionsmoment Mt" sym="Mt" einheit="Nm" last={q.lasten.Mt} onChange={setL('Mt')} verlaeufe={ohneUmlauf} std={stdL('Mt')} />
          ) : (
            <p className="hint">Achse: Torsion wird nicht berücksichtigt.</p>
          )}
          <SchnittgroessenZeile titel="Längskraft F (Druck negativ)" sym="F" einheit="N" last={q.lasten.F} onChange={setL('F')} verlaeufe={ohneUmlauf} std={stdL('F')} />
        </>
      )}

      <Collapsible summary="Zeitlicher Verlauf über eine Periode">
        <LastverlaufDiagramme p={p} q={q} />
      </Collapsible>

      <h3>Lastfaktoren und Beanspruchungsfall</h3>
      <div className="grid">
        {p.entwurf && q.lastQuelle === 'entwurf' ? <LastfaktorenAusEntwurf welleId={p.id} werte={p.entwurf} /> : <Lastfaktoren werte={q} onChange={set} std={std} />}
        <SelectField
          label="Beanspruchungsfall"
          kurz="Fall"
          value={q.lastfall}
          options={
            kompakt
              ? [
                  { value: 2, label: '2' },
                  { value: 1, label: '1' },
                ]
              : [
                  { value: 2, label: 'Fall 2: Verhältnis Mittel-/Ausschlagspannung konstant' },
                  { value: 1, label: 'Fall 1: Mittelspannung konstant' },
                ]
          }
          onChange={(lastfall) => set({ lastfall })}
          standard={std('lastfall', q.lastfall)}
          hint={<Hilfe was="Wie sich Mittel- und Ausschlagspannung bei Überlast verhalten." woher="Fall 2, wenn alle Lasten gemeinsam steigen, bei Getriebewellen üblich. Im Zweifel Fall 2 bei nicht negativer Mittelspannung (DIN 743-1, 4.3)." wofuer="Ertragbare Amplitude im Dauerfestigkeitsschaubild." />}
        />
      </div>
      <AbgeleitetLast p={p} q={q} />
    </>
  );
}

function EntwurfsLastenAnzeige({ p, q }: { p: Welle; q: Querschnitt }) {
  const r = entwurfsLasten(p, q.x);
  const kompakt = useKompakt();
  if ('fehler' in r) return kompakt ? <span className="kompakt-text fehlt">{r.fehler}</span> : <NochEinzugeben meldungen={[r.fehler]} />;
  if (kompakt) return <KompaktWert quelle="Entwurf">{lastenKurz(p, r.lasten)}</KompaktWert>;
  const zeile = (titel: string, l: LastEingabe, einheit: string) => {
    const v = VERLAEUFE.find((x) => x.v === l.verlauf)?.label ?? l.verlauf;
    return (
      <tr>
        <td>{titel}</td>
        <td className="num">{l.verlauf === 'keine' ? '0' : fmt(l.wert, 1)} {einheit}</td>
        <td>{l.verlauf === 'keine' ? 'keine' : v}</td>
      </tr>
    );
  };
  return (
    <div className="source-box">
      <div>
        Nennwerte aus dem Entwurf an x = {fmt(q.x)} mm
        {' '}(M<sub>b</sub> = {fmt(r.schnitt.Mb, 1)} Nm, T = {fmt(Math.abs(r.schnitt.T), 1)} Nm, N = {fmt(r.schnitt.N, 0)} N):
      </div>
      <table>
        <tbody>
          {zeile('Biegemoment Mb', r.lasten.Mb, 'Nm')}
          {p.art === 'welle' && zeile('Torsionsmoment Mt', r.lasten.Mt, 'Nm')}
          {zeile('Längskraft F', r.lasten.F, 'N')}
        </tbody>
      </table>
      <p className="hint">Liegt x genau an einer Last, gilt der ungünstigere Wert links oder rechts davon.</p>
    </div>
  );
}

function Abgeleitet({ p, q, build }: { p: Welle; q: Querschnitt; build: typeof oberflaecheItems }) {
  const { result } = berechne(p, q);
  if (!result) return null;
  return <DerivedBar items={build(p, q, result)} />;
}

function AbgeleitetGeo({ p, q }: { p: Welle; q: Querschnitt }) {
  return <Abgeleitet p={p} q={q} build={geometrieItems} />;
}

function AbgeleitetLast({ p, q }: { p: Welle; q: Querschnitt }) {
  return <Abgeleitet p={p} q={q} build={(pp, _q, r) => belastungItems(pp, r)} />;
}

/** Kerbform und Maße in einer Zeile (Kompaktansicht) */
function kerbKurz(n: Notch, d: number): string {
  const m: string[] = [KERBEN.find((x) => x.kind === n.kind)?.label ?? n.kind, `d ${fmt(d)}`];
  if ('D' in n) m.push(`D ${fmt(n.D)}`);
  if ('r' in n) m.push(`r ${fmt(n.r)}`);
  if (n.kind === 'rechtecknut') m.push(`m ${fmt(n.m)}`);
  if (n.kind === 'querbohrung') m.push(`dL ${fmt(n.dL)}`);
  if (n.kind === 'passfeder') m.push(`${n.anzahl}×`);
  return m.join(' · ') + ' mm';
}

/** Schnittgrößen in einer Zeile (Kompaktansicht) */
export function lastenKurz(p: Welle, lasten: Querschnitt['lasten']): string {
  const teile = (['Mb', 'Mt', 'F'] as const)
    .filter((k) => (k !== 'Mt' || p.art === 'welle') && lasten[k].verlauf !== 'keine')
    .map((k) => {
      const { m, a } = mittelAmplitude(lasten[k]);
      return `${k} ${fmt(m, 0)} ± ${fmt(a, 0)} ${k === 'F' ? 'N' : 'Nm'}`;
    });
  return teile.length ? teile.join(' · ') : 'keine Lasten';
}
