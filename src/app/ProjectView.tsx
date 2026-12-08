import { useState } from 'react';
import { Icon } from './Icons';
import { BetriebGrunddaten, NachweisEinstellungenAbschnitt } from './BetriebView';
import { K1, MATERIALS, MATERIAL_GROUP_LABELS, type MaterialGroup } from '../core';
import { K1Diagramm } from './Diagrams';
import { DerivedBar, werkstoffItems } from './Derived';
import { groessterDurchmesser } from './GestaltungView';
import { NachweisSkizze, SicherheitsUebersicht } from './NachweisSkizze';
import { KV_TABELLE } from './tabellen';
import { fmt, fmtS } from './format';
import { Collapsible, Explain, Hilfe } from './help';
import { kerbLabel, VERLAEUFE } from './labels';
import { berechne, deffWirksam, ermuedung, kerbstellenStatus, querschnittAusKerbstelle, querschnittListe, mittelAmplitude, neuerQuerschnitt, querschnittStandard, uid, werkstoff, wirksam, type Welle, type Querschnitt } from './model';
import { SCHRITTE, SectionWizard } from './SectionEditor';
import { Hinweise, Checkbox, Field, HerkunftWahl, NumberField, SelectField, StandardLeiste, PruefStatusKopf, Uebernommen } from './ui';
import { querschnittPruefstellen, type Pruefstelle } from './pruefstellen';
import { Hinzufuegen, ListenWerkzeug } from './liste';
import { href } from './navigation';
import { WellenWerkstoffTabelle } from './werkstoffWahl';
import { Bereiche, Kopf } from './bereiche';

import { markierer } from './standard';

const GRUPPEN = Object.keys(MATERIAL_GROUP_LABELS) as MaterialGroup[];

type Ansicht = 'zu' | 'uebersicht' | 'bearbeiten';

/** true, wenn der Standardwert auf der Wellenseite gerade als Eingabe zu sehen ist */
function welleSichtbar(p: Welle, k: string): boolean {
  if (k.startsWith('eigenerWerkstoff.')) return p.werkstoffName === 'eigener';
  if (k === 'lastkollektiv') return !!p.lastkollektiv;
  return true;
}

/** true, wenn der Standardwert der Nachweis-Einstellungen gerade als Eingabe zu sehen ist */
function einstellungSichtbar(p: Welle, k: string): boolean {
  const e = p.nachweis;
  if (k === 'Smin' || k === 'ermuedung') return true;
  if (e.ermuedung !== 'teil4') return false;
  if (k === 'NL') return e.NLQuelle === 'eigen';
  if (k === 'parameter.DM') return !!p.lastkollektiv;
  return true;
}

/** Allgemeine Daten der Welle: Bauteil, Werkstoff, Wärmebehandlung, Oberfläche */
export function WelleSeite({ p, set }: { p: Welle; set: (patch: Partial<Welle>) => void }) {
  const w = werkstoff(p);
  const std = markierer(p, p.standard, (patch) => set(patch as Partial<Welle>));
  const ew = p.eigenerWerkstoff;
  const deff = deffWirksam(p);
  const hilfeDeff = (
    <Hilfe
      was="Durchmesser, mit dem das Rohteil wärmebehandelt (vergütet, gehärtet) wurde."
      woher="Rohteil bei der Wärmebehandlung, bei Ritzelwellen mindestens der Kopfkreis. Ohne genauere Kenntnis der größte Durchmesser der Gestaltung (dort ist ein Ritzel meist nur als Teilkreis eingetragen)."
      wofuer={<>Große Querschnitte härten schlechter durch: K<sub>1</sub> = {fmt(K1(deff, w.group, 'B'))} (σ<sub>B</sub>) und {fmt(K1(deff, w.group, 'S'))} (σ<sub>S</sub>) mindern die Festigkeit.</>}
    />
  );
  return (
    <section className="card">
      <Bereiche schluessel="grunddaten">
            <StandardLeiste std={p.standard} obj={p} passt={(k) => welleSichtbar(p, k)} setze={(standard) => set({ standard })} patch={(x) => set(x as Partial<Welle>)} />
            <Kopf titel="Bauteil" info={`${p.art === 'welle' ? 'Welle' : 'Achse'}${p.di > 0 ? ` · hohl, di = ${fmt(p.di)} mm` : ''}`} />
            <div className="grid">
              <div className="field">
                <label htmlFor="pname">Bezeichnung</label>
                <input id="pname" value={p.name} onChange={(e) => set({ name: e.target.value })} />
              </div>
          <SelectField
            label="Art"
            value={p.art}
            options={[
              { value: 'welle', label: 'Welle (Biegung und Torsion)' },
              { value: 'achse', label: 'Achse (keine Torsion)' },
            ]}
            onChange={(art) => set({ art })}
            standard={std('art', p.art)}
            hint={<Hilfe was="Eine Welle überträgt ein Drehmoment, eine Achse trägt nur Biegung (umlaufend oder stehend)." wofuer="Bei einer Achse entfallen Torsion und Torsionsnachweis." />}
          />
          {p.gestaltung ? (
            <Uebernommen label={<>Innendurchmesser d<sub>i</sub></>} wert={p.gestaltung.bohrungen?.links || p.gestaltung.bohrungen?.rechts ? 'Bohrungen je Stelle' : 'Vollwelle'} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={<Hilfe was="Mit Gestaltung gelten deren Bohrungen an jeder Stelle (Innenkontur)." wofuer="Widerstandsmomente im Nachweis." />} />
          ) : (
            <NumberField
              label={<>Innendurchmesser d<sub>i</sub></>}
              unit="mm"
              value={p.di}
              min={0}
              onChange={(di) => set({ di })}
              standard={std('di', p.di)}
              hint={<Hilfe was="Bohrung einer Hohlwelle; 0 für Vollwelle." woher="Zeichnung. Mit Gestaltung werden die Bohrungen dort eingegeben." wofuer="Widerstandsmomente im Nachweis." />}
            />
          )}
        </div>
            <Kopf titel="Werkstoff und Wärmebehandlung" info={`${p.werkstoffName === 'eigener' ? p.eigenerWerkstoff.name || 'eigener Werkstoff' : p.werkstoffName} · deff ${fmt(deff)} mm`} />
        <div className="grid">
          <Field
            label="Werkstoff"
            standard={std('werkstoffName', p.werkstoffName)}
            tabelle={(schliessen) => (
              <WellenWerkstoffTabelle
                aktiv={p.werkstoffName}
                onWahl={(werkstoffName) => {
                  set({ werkstoffName });
                  schliessen();
                }}
              />
            )}
            hint={<Hilfe was="Wellenwerkstoff mit Mindestfestigkeiten nach DIN 743-3." woher="Aufgabenstellung oder Zeichnung. Üblich sind C45 oder 42CrMo4 (vergütet) und 16MnCr5 (einsatzgehärtet). Fehlt er, „Eigener Werkstoff“ mit Werten aus dem Werkstoffblatt." wofuer="Festigkeitswerte für den Nachweis, Streckgrenze auch für Passfeder und Pressverband." />}
          >
            {(id) => (
              <div className="field-stack">
              <select id={id} value={p.werkstoffName} onChange={(e) => set({ werkstoffName: e.target.value })}>
                {GRUPPEN.map((g) => (
                  <optgroup key={g} label={MATERIAL_GROUP_LABELS[g]}>
                    {MATERIALS.filter((m) => m.group === g).map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="eigener">Eigener Werkstoff …</option>
              </select>
              <p className="hint">
                σ<sub>B</sub> = {fmt(w.sigmaB)} N/mm², σ<sub>S</sub> = {fmt(w.sigmaS)} N/mm² für den Bezugsdurchmesser (DIN 743-3, Anhang A).
              </p>
              </div>
            )}
          </Field>
          {p.gestaltung && (
            <HerkunftWahl label={<>Herkunft d<sub>eff</sub></>} value={p.deffQuelle} aus="gestaltung" eigen="eigen" modul="Gestaltung" detail="größter Durchmesser" onChange={(deffQuelle) => set(deffQuelle === 'eigen' ? { deffQuelle, deff: deff } : { deffQuelle })} />
          )}
          {p.gestaltung && p.deffQuelle === 'gestaltung' ? (
            <Uebernommen label={<>Wärmebeh.-Ø d<sub>eff</sub></>} unit="mm" wert={fmt(deff)} quelle="Gestaltung" href={href(p.id, 'gestaltung')} hint={hilfeDeff} />
          ) : (
            <NumberField
              label={<>Wärmebeh.-Ø d<sub>eff</sub></>}
              unit="mm"
              value={p.deff}
              min={0}
              onChange={(deff) => set({ deff, deffQuelle: 'eigen' })}
              standard={std('deff', p.deff)}
              hint={hilfeDeff}
            />
          )}
        </div>
        {(() => {
          const g = groessterDurchmesser(p);
          return g && deff < g.d - 0.05 ? (
            <Hinweise
              liste={[
                {
                  art: 'warn',
                  text: (
                    <>
                      d<sub>eff</sub> = {fmt(deff)} mm ist kleiner als der größte Durchmesser {g.quelle === 'Entwurf' ? <>(d′ = {fmt(g.d, 1)} mm im Entwurf)</> : <>der Gestaltung ({fmt(g.d)} mm)</>}. Der Wärmebehandlungsdurchmesser sollte mindestens so groß sein.
                    </>
                  ),
                },
              ]}
            />
          ) : null;
        })()}
        <Collapsible summary="Diagramm zum technologischen Größeneinfluss">
          <Explain title="Warum K₁ die Festigkeit mindert">
            Große Querschnitte lassen sich beim Vergüten oder Härten weniger gut durchhärten. Die Festigkeitswerte aus DIN 743-3
            gelten für den Bezugsdurchmesser und werden deshalb mit K<sub>1</sub> abgemindert.
          </Explain>
          <K1Diagramm deff={deff} group={w.group} />
        </Collapsible>
        {p.werkstoffName === 'eigener' && (
          <div className="grid sub">
            <div className="field">
              <label htmlFor="ewn">Name</label>
              <input id="ewn" value={p.eigenerWerkstoff.name} onChange={(e) => set({ eigenerWerkstoff: { ...p.eigenerWerkstoff, name: e.target.value } })} />
            </div>
            <SelectField
              label="Werkstoffgruppe"
              value={p.eigenerWerkstoff.group}
              options={GRUPPEN.map((g) => ({ value: g, label: MATERIAL_GROUP_LABELS[g] }))}
              onChange={(group) => set({ eigenerWerkstoff: { ...p.eigenerWerkstoff, group } })}
              standard={std('eigenerWerkstoff.group', ew.group)}
              hint={<Hilfe woher="Werkstoffblatt oder Norm des Werkstoffs." wofuer={<>Gleichung für K<sub>1</sub>(d<sub>eff</sub>).</>} />}
            />
            <NumberField label={<>Zugfestigkeit σ<sub>B</sub>(d<sub>B</sub>)</>} unit="N/mm²" value={p.eigenerWerkstoff.sigmaB} min={0} onChange={(sigmaB) => set({ eigenerWerkstoff: { ...p.eigenerWerkstoff, sigmaB } })} standard={std('eigenerWerkstoff.sigmaB', ew.sigmaB)} hint={<Hilfe was={<>Mindestzugfestigkeit für den Bezugsdurchmesser d<sub>B</sub> (meist 16 mm).</>} woher="Werkstoffnorm, Tabelle der mechanischen Eigenschaften." />} />
            <NumberField label={<>Streckgrenze σ<sub>S</sub>(d<sub>B</sub>)</>} unit="N/mm²" value={p.eigenerWerkstoff.sigmaS} min={0} onChange={(sigmaS) => set({ eigenerWerkstoff: { ...p.eigenerWerkstoff, sigmaS } })} standard={std('eigenerWerkstoff.sigmaS', ew.sigmaS)} hint={<Hilfe was={<>Mindeststreckgrenze (R<sub>e</sub> oder R<sub>p0,2</sub>) für den Bezugsdurchmesser.</>} woher="Werkstoffnorm, Tabelle der mechanischen Eigenschaften." />} />
          </div>
        )}
        <div className="grid">
          <NumberField
            label={<>Verfestigung K<sub>V</sub></>}
            value={p.KV}
            min={1}
            onChange={(KV) => set({ KV })}
            standard={std('KV', p.KV)}
            tabelle={KV_TABELLE}
            hint={<Hilfe was="Steigerung der Dauerfestigkeit durch Randschichtbehandlung; 1 ohne Behandlung." woher="Tabelle (Etikett TAB. am Feld) nach Verfahren: Nitrieren, Einsatzhärten, Festwalzen, Kugelstrahlen." wofuer="Erhöht die Bauteil-Wechselfestigkeit aller Querschnitte." />}
          />
          <div className="field">
            <span className="label">Randschicht</span>
            <Checkbox label="harte Randschicht" checked={p.hardLayer} onChange={(hardLayer) => set({ hardLayer })} standard={std('hardLayer', p.hardLayer)} hint={<Hilfe was="Einsatzgehärtet, nitriert, induktiv- oder flammgehärtet." woher="Wärmebehandlungsangabe der Zeichnung." wofuer="Zusätzlich wird gegen Anriss unter der harten Randschicht nachgewiesen (DIN 743-1)." />} />
            {p.hardLayer && (
              <NumberField
                label={<>σ<sub>B,Rand</sub></>}
                unit="N/mm²"
                value={p.sigmaBRand}
                min={0}
                onChange={(sigmaBRand) => set({ sigmaBRand })}
                hint={<Hilfe woher="Aus der Randhärte: bei 700 bis 800 HV etwa 2300 N/mm², nitriert mindestens 1700 N/mm² (DIN 743-1, 5.3)." wofuer="Anrissnachweis an der Oberfläche." />}
              />
            )}
          </div>
        </div>
      <DerivedBar items={werkstoffItems(w, deff)} />
      <Kopf titel="Betrieb" info={`${p.drehzahl ? `n = ${fmt(p.drehzahl)} 1/min · ` : ''}Lh = ${fmt(p.Lh, 0)} h${p.lastkollektiv ? ' · Lastkollektiv' : ''}`} />
      <BetriebGrunddaten p={p} set={set} />
      </Bereiche>
    </section>
  );
}

export function NachweisSeite(props: {
  projekt: Welle;
  onChange: (p: Welle) => void;
  initialOffen?: string;
}) {
  const p = props.projekt;
  const set = (patch: Partial<Welle>) => props.onChange({ ...p, ...patch });
  const [ansicht, setAnsicht] = useState<Record<string, Ansicht>>(() => {
    const init: Record<string, Ansicht> = {};
    if (props.initialOffen) init[props.initialOffen] = 'bearbeiten';
    return init;
  });
  const zeige = (id: string, a: Ansicht, exklusiv = false) =>
    setAnsicht((s) => {
      const next: Record<string, Ansicht> = exklusiv ? {} : { ...s };
      next[id] = a;
      return next;
    });

  const addQuerschnitt = () => {
    const last = p.querschnitte[p.querschnitte.length - 1];
    const q0 = { ...neuerQuerschnitt(p.querschnitte.length + 1, last?.d ?? 40), ...(p.entwurf ? { lastQuelle: 'entwurf' as const } : {}) };
    const q = { ...q0, standard: querschnittStandard(q0) };
    set({ querschnitte: [...p.querschnitte, q] });
    zeige(q.id, 'bearbeiten', true);
    scrollZu(q.id);
  };
  const updateQ = (q: Querschnitt) => set({ querschnitte: p.querschnitte.map((x) => (x.id === q.id ? q : x)) });
  const duplicate = (q: Querschnitt) => {
    const copy = { ...structuredClone(q), id: uid(), name: `${q.name} (Kopie)`, fortschritt: undefined };
    const i = p.querschnitte.indexOf(q);
    set({ querschnitte: [...p.querschnitte.slice(0, i + 1), copy, ...p.querschnitte.slice(i + 1)] });
    zeige(copy.id, 'bearbeiten', true);
    scrollZu(copy.id);
  };
  const remove = (q: Querschnitt) => {
    if (window.confirm(`„${q.name}“ löschen?`)) set({ querschnitte: p.querschnitte.filter((x) => x !== q) });
  };


  /** nächster Querschnitt nach Nr. i, der noch nicht erfüllt ist (danach wieder von vorn) */
  const liste = querschnittListe(p);
  const stellen = querschnittPruefstellen(p);
  const naechsterOffen = (i: number) => {
    const n = liste.length;
    for (let k = 1; k < n; k++) {
      const j = (i + k) % n;
      if (stellen[j].status !== 'erfuellt') return { id: liste[j].q.id, name: liste[j].w.name };
    }
    return undefined;
  };

  // Querschnitte aus Kerbstellen der Gestaltung anlegen; der erste wird geöffnet
  // Kerbstellen und (knappe) glatte Stellen der Gestaltung, wie in Gestaltung und Skizze
  const sichtbar = kerbstellenStatus(p);
  const kerbstellen = sichtbar.map((st) => st.k);
  const kennung = new Map(sichtbar.map((st) => [st.k.id, st.kennung]));
  const kerbIndex = (id: string) => kennung.get(id) ?? '';
  const offeneKerbstellen = kerbstellen.filter((k) => !p.querschnitte.some((q) => q.geoQuelle === 'gestaltung' && q.kerbstelle === k.id));
  const anlegen = (ks: typeof kerbstellen) => {
    const neu = ks.map((k, n) => querschnittAusKerbstelle(p, k, p.querschnitte.length + 1 + n));
    if (!neu.length) return;
    set({ querschnitte: [...p.querschnitte, ...neu] });
    zeige(neu[0].id, 'bearbeiten', true);
    scrollZu(neu[0].id);
  };

  const e = p.nachweis;
  const setE = (patch: Partial<Welle['nachweis']>) => set({ nachweis: { ...e, ...patch } });
  return (
    <div className="project">
      <section className="card">
        <Bereiche schluessel="nachweis-einstellungen">
          <StandardLeiste std={e.standard} obj={e} passt={(k) => einstellungSichtbar(p, k)} setze={(standard) => setE({ standard })} patch={(x) => setE(x as Partial<Welle['nachweis']>)} />
          <Kopf titel="Einstellungen" info={`Smin ${fmtS(e.Smin)} · ${e.ermuedung === 'teil4' ? (p.lastkollektiv ? 'Lastkollektiv' : 'Zeitfestigkeit') + ' (DIN 743-4)' : 'Dauerfestigkeit'}`} />
          <NachweisEinstellungenAbschnitt p={p} set={set} />
        </Bereiche>
      </section>
      <NachweisSkizze
        p={p}
        onOeffnen={(id) => {
          zeige(id, 'bearbeiten', true);
          scrollZu(id);
        }}
        onAnlegen={(kid) => {
          const k = kerbstellen.find((x) => x.id === kid);
          if (k) anlegen([k]);
        }}
      />
      <SicherheitsUebersicht
        p={p}
        onOeffnen={(id) => {
          zeige(id, 'bearbeiten', true);
          scrollZu(id);
        }}
      />
      {p.querschnitte.length > 0 && (
        <Explain title="Welche Querschnitte nachzuweisen sind">
          Nachzuweisen sind alle Stellen, an denen Kerbe und Belastung zusammentreffen: Absätze an Lager- und Zahnradsitzen,
          Passfedernuten, Sicherungsringnuten und Stellen mit großem Biegemoment.
        </Explain>
      )}

      {liste.map(({ q, kennung }, i) => (
        <QuerschnittKarte
          key={q.id}
          kennung={kennung}
          pruefstelle={stellen[i]}
          p={p}
          q={q}
          ansicht={ansicht[q.id] ?? 'zu'}
          setAnsicht={(a) => zeige(q.id, a, a === 'bearbeiten')}
          onChange={updateQ}
          naechster={naechsterOffen(i)?.name}
          onConfirm={() => {
            const n = naechsterOffen(i);
            if (n) {
              zeige(n.id, 'bearbeiten', true);
              scrollZu(n.id);
            } else {
              zeige(q.id, 'zu');
              scrollZu(q.id);
            }
          }}
          onDuplicate={() => duplicate(q)}
          onRemove={() => remove(q)}
        />
      ))}

      <Hinzufuegen
        quelle="aus den Kerbstellen der Gestaltung"
        vorschlaege={[
          ...offeneKerbstellen.map((k) => ({ key: k.id, label: `${kerbIndex(k.id)} ${k.name}`, title: `${k.art === 'glatt' ? 'ohne Kerbe' : kerbLabel(k.notch.kind)} bei x = ${fmt(k.x, 1)} mm`, onClick: () => anlegen([k]) })),
          ...(offeneKerbstellen.length > 1 ? [{ key: 'alle', label: `Alle ${offeneKerbstellen.length} offenen Stellen`, onClick: () => anlegen(offeneKerbstellen) }] : []),
        ]}
        frei={[{ key: 'frei', label: p.querschnitte.length === 0 ? 'Freier Querschnitt' : 'Weiterer freier Querschnitt', onClick: addQuerschnitt }]}
      />
    </div>
  );
}

function scrollZu(id: string) {
  setTimeout(() => document.getElementById(`qs-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
}

function QuerschnittKarte(props: {
  kennung: string;
  pruefstelle: Pruefstelle;
  p: Welle;
  q: Querschnitt;
  ansicht: Ansicht;
  setAnsicht: (a: Ansicht) => void;
  onChange: (q: Querschnitt) => void;
  onConfirm: () => void;
  naechster?: string;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const { p, q, ansicht } = props;
  const offen = ansicht !== 'zu';

  return (
    <section id={`qs-${q.id}`} className={`card fold qs ${ansicht}`}>
      <div className="fold-head-row">
        <button className="fold-head" aria-expanded={offen} onClick={() => props.setAnsicht(offen ? 'zu' : 'uebersicht')}>
          <span className="chevron" aria-hidden>▸</span>
          <span className={`k-tag ${props.pruefstelle.status}`}>{props.kennung}</span>
          <span className="fold-title">{wirksam(p, q).name}</span>
          <span className="fold-meta">
            {kerbLabel(wirksam(p, q).notch.kind)}, d = {fmt(wirksam(p, q).d)} mm{q.geoQuelle === 'gestaltung' && p.gestaltung ? ' · aus Gestaltung' : ''}
          </span>
        </button>
        <div className="qs-status">
          <PruefStatusKopf {...props.pruefstelle} />
          {ansicht !== 'bearbeiten' && (
            <button className="primary" onClick={() => props.setAnsicht('bearbeiten')}>
              <Icon name="oeffnen" /> Öffnen
            </button>
          )}
          <ListenWerkzeug was="Querschnitt" i={0} n={1} onDuplizieren={props.onDuplicate} onLoeschen={props.onRemove} />
        </div>
      </div>

      {ansicht === 'uebersicht' && (
        <div className="fold-body">
          <Uebersicht p={p} q={q} />
        </div>
      )}
      {ansicht === 'bearbeiten' && (
        <div className="fold-body">
          <SectionWizard projekt={p} querschnitt={q} onChange={props.onChange} onConfirm={props.onConfirm} naechster={props.naechster} />
        </div>
      )}
    </section>
  );
}

function Uebersicht({ p, q: qEingabe }: { p: Welle; q: Querschnitt }) {
  const q = wirksam(p, qEingabe);
  const n = q.notch;
  const { result, fehler } = berechne(p, q);
  const masse: string[] = [`d = ${fmt(q.d)} mm`];
  if ('D' in n) masse.push(`D = ${fmt(n.D)} mm`);
  if ('r' in n) masse.push(`r = ${fmt(n.r)} mm`);
  if (n.kind === 'rechtecknut') masse.push(`m = ${fmt(n.m)} mm`);
  if (n.kind === 'querbohrung') masse.push(`dL = ${fmt(n.dL)} mm`);
  if (n.kind === 'passfeder') masse.push(`${n.anzahl} Passfeder${n.anzahl === 2 ? 'n' : ''}`);
  const lasten = (['Mb', 'Mt', 'F'] as const)
    .filter((k) => (k !== 'Mt' || p.art === 'welle') && q.lasten[k].verlauf !== 'keine')
    .map((k) => {
      const { m, a } = mittelAmplitude(q.lasten[k]);
      const v = VERLAEUFE.find((x) => x.v === q.lasten[k].verlauf)?.label;
      const unit = k === 'F' ? 'N' : 'Nm';
      return `${k === 'Mb' ? 'Mb' : k === 'Mt' ? 'Mt' : 'F'}: ${fmt(m, 1)} ± ${fmt(a, 1)} ${unit} (${v})`;
    });
  const items: [string, string][] = [
    [SCHRITTE[0], `${kerbLabel(n.kind)}; ${masse.join(', ')}`],
    [SCHRITTE[1], `Rz = ${fmt(q.oberflaeche.Rz)} µm`],
    [SCHRITTE[2], (q.lastQuelle === 'entwurf' && p.entwurf ? 'aus Entwurf: ' : '') + (lasten.length ? `${lasten.join('; ')}; KA = ${fmt(q.KA)}; Fall ${q.lastfall}${q.stossfaktor !== 1 ? `, Faktor Maximalbelastung ${fmt(q.stossfaktor)}` : ''}` : 'keine Lasten')],
    [
      SCHRITTE[3],
      result && !fehler
        ? `${result.teil4 ? 'S' : 'SD'} = ${fmtS(ermuedung(result).S)}, SF = ${fmtS(result.SF)}${result.SA !== undefined ? `, SA = ${fmtS(result.SA)}` : ''} (Smin = ${fmtS(result.Smin)})`
        : (fehler ?? ''),
    ],
  ];
  return (
    <dl className="overview">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
