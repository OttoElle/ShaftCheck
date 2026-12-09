/**
 * Ordnerstruktur der App: Welleübersicht → Welle mit ihren Modulen → Modul in Bearbeitung.
 * Hier liegen die Übersichtskarten der Module und die Liste der Wellen.
 */
import { useState, type ReactNode } from 'react';
import { kontur } from '../core';
import { entwurfKennwerte, istDynamisch, lagerMax } from './EntwurfView';
import { fmt } from './format';
import { gestaltungAnlegen, gestaltungHinweisTexte, gestaltungLoeschen } from './GestaltungView';
import { Icon, type IconName } from './Icons';
import { kerbLabel, ZEIT_LABEL } from './labels';
import {
  deffWirksam,
  exportiere,
  gestaltungKerbstellen,
  loeseEntwurf,
  entwurfAnlegen,
  werkstoff,
  querschnittListe,
  type Welle,
} from './model';
import { Auslastung, AuslastungBalken, StatusBadge } from './ui';
import { pruefstellen, STATUS_TEXT, zusammenfassung, type Pruefstelle } from './pruefstellen';
import { BAUART_NAME } from '../core';
import { lagerungAnlegen } from './lagerModel';
import { ART_NAME, verbindungen, verbindungenAnlegen } from './passfederModel';
import { verformungAnlegen, verformungsDaten } from './verformungModel';
import { allgemeinText, spezifikationAnlegen, spezifikationsDaten, spezifikationZahlen } from './spezifikationModel';
import { WellenSilhouette, WellenUmriss } from './WellenUmriss';
import { href, type Modul } from './navigation';
export { href, type Modul };


export const MODULE: { key: Modul; titel: string; icon: IconName; optional?: boolean; zweck?: string }[] = [
  { key: 'grunddaten', titel: 'Grunddaten', icon: 'welle' },
  { key: 'entwurf', titel: 'Entwurf', icon: 'entwurf', optional: true, zweck: 'Lager und Lasten eintragen, Schnittgrößen und Mindestdurchmesser d′ erhalten' },
  { key: 'lagerung', titel: 'Lagerung', icon: 'lager', optional: true, zweck: 'Lebensdauer und statische Sicherheit der Wälzlager' },
  { key: 'verbindungen', titel: 'Welle-Nabe-Verbindungen', icon: 'verbindung', optional: true, zweck: 'Passfeder, Pressverband oder Profilwelle auslegen' },
  { key: 'gestaltung', titel: 'Gestaltung', icon: 'gestaltung', optional: true, zweck: 'Wellenkontur festlegen; die Kerbstellen für den Nachweis entstehen daraus' },
  { key: 'verformung', titel: 'Verformung', icon: 'verformung', optional: true, zweck: 'Durchbiegung, Neigung in den Lagern, Verdrehung und biegekritische Drehzahl' },
  { key: 'nachweis', titel: 'Nachweis', icon: 'nachweis' },
  { key: 'spezifikation', titel: 'Spezifikation', icon: 'spezifikation', optional: true, zweck: 'Toleranzen für die Zeichnung: was einzeln toleriert werden muss und was die Allgemeintoleranz zulässt' },
];

export const modulTitel = (m: Modul) => MODULE.find((x) => x.key === m)!.titel;


function angelegt(p: Welle, m: Modul) {
  return m === 'entwurf' ? !!p.entwurf : m === 'gestaltung' ? !!p.gestaltung : m === 'lagerung' ? !!p.lagerung : m === 'verbindungen' ? !!p.verbindungen : m === 'verformung' ? !!p.verformung : m === 'spezifikation' ? !!p.spezifikation : true;
}

/** Kurzinfo eines Moduls für die Kopfzeile */
function modulMeta(p: Welle, m: Modul): ReactNode {
  if (m === 'grunddaten') {
    const w = werkstoff(p);
    return (
      <>
        {w.name} · d<sub>eff</sub> {fmt(deffWirksam(p))} mm{!p.gestaltung && p.di > 0 && <> · d<sub>i</sub> {fmt(p.di)} mm</>}{p.drehzahl ? <> · n {fmt(p.drehzahl)} 1/min</> : null}
      </>
    );
  }
  if (m === 'entwurf') {
    const e = p.entwurf;
    if (!e) return 'nicht angelegt';
    const { ergebnis, fehler } = loeseEntwurf(e);
    if (!ergebnis) return fehler;
    const kw = entwurfKennwerte(p, e, ergebnis);
    return (
      <>
        {e.lasten.length} Lasten · M<sub>b,max</sub> {fmt(Math.abs(kw.Mb.v), 1)} Nm · d′<sub>max</sub> {fmt(kw.d.v, 1)} mm
      </>
    );
  }
  if (m === 'gestaltung') {
    const g = p.gestaltung;
    if (!g) return 'nicht angelegt';
    const l = g.abschnitte.reduce((s, a) => s + a.l, 0);
    return (
      <>
        {g.abschnitte.length} Abschnitte · L {fmt(l, 1)} mm · {gestaltungKerbstellen(p).length} Kerbstellen{maxAuslastung(p, m)}
      </>
    );
  }
  if (m === 'lagerung') {
    const l = p.lagerung;
    if (!l) return 'nicht angelegt';
    const name = (k: 'A' | 'B') => l[k].bezeichnung || BAUART_NAME[l[k].bauart];
    return (
      <>
        {name('A')} · {name('B')}{maxAuslastung(p, m)}
      </>
    );
  }
  if (m === 'verbindungen') {
    if (!p.verbindungen) return 'nicht angelegt';
    const n = p.verbindungen.length;
    if (!n) return 'keine Verbindung';
    return (
      <>
        {n} Verbindung{n === 1 ? '' : 'en'}{maxAuslastung(p, m)}
      </>
    );
  }
  if (m === 'verformung') {
    if (!p.verformung) return 'nicht angelegt';
    const r = verformungsDaten(p).ergebnis;
    if (!r) return 'unvollständig';
    return (
      <>
        {verformungsDaten(p).mitLasten && <>f<sub>max</sub> {fmt(r.fMax, 3)} mm · </>}n<sub>krit</sub> {fmt(r.nKrit, 0)} 1/min{maxAuslastung(p, m)}
      </>
    );
  }
  if (m === 'spezifikation') {
    if (!p.spezifikation) return 'nicht angelegt';
    const d = spezifikationsDaten(p);
    if (!d.eigenschaften.length) return d.fehler;
    const z = spezifikationZahlen(d);
    return (
      <>
        {allgemeinText(p.spezifikation, p)} · {z.einzeln} einzeln{z.vorschlaege ? ` (${z.vorschlaege} ungeprüft)` : ''}{z.funktion ? ` · ${z.funktion} offen` : ''} · {z.allgemein} allgemein
      </>
    );
  }
  const n = p.querschnitte.length;
  if (!n) return 'keine Querschnitte';
  return (
    <>
      {n} Querschnitt{n === 1 ? '' : 'e'}{maxAuslastung(p, m)}
    </>
  );
}

/** Prüfstellen eines Moduls (RWDR gehören zur Gestaltung) */
const PRUEF_MODUL: Partial<Record<Modul, Pruefstelle['modul']>> = { grunddaten: 'grunddaten', lagerung: 'lagerung', verbindungen: 'verbindungen', gestaltung: 'gestaltung', verformung: 'verformung', nachweis: 'nachweis' };
function modulPruefstellen(p: Welle, m: Modul): Pruefstelle[] {
  const k = PRUEF_MODUL[m];
  return k && angelegt(p, m) ? pruefstellen(p).filter((x) => x.modul === k) : [];
}

/** Status eines Moduls aus seinen Prüfstellen, auf allen Karten gleich */
function ModulStatus({ p, m }: { p: Welle; m: Modul }) {
  const s = zusammenfassung(modulPruefstellen(p, m));
  return <StatusBadge status={s.status} anzahl={s.anzahl} n={s.n} />;
}

/** Hinweise eines Moduls, die kein Nachweis sind (Gestaltungsregeln, d′ unterschritten): als Marke auf der Karte */
function modulHinweise(p: Welle, m: Modul): string[] {
  return m === 'gestaltung' ? gestaltungHinweisTexte(p) : [];
}

function HinweisMarke({ p, m }: { p: Welle; m: Modul }) {
  const h = modulHinweise(p, m);
  if (!h.length) return null;
  return (
    <span className="badge std" title={h.join('\n')}>
      {h.length} Hinweis{h.length === 1 ? '' : 'e'}
    </span>
  );
}

/** höchste Auslastung eines Moduls als Zusatz in der Kopfzeile */
function maxAuslastung(p: Welle, m: Modul): ReactNode {
  const a = zusammenfassung(modulPruefstellen(p, m)).auslastung;
  return a === undefined ? null : <> · max. Auslastung <Auslastung wert={a} /></>;
}

/** Zeilen der Prüfstellen eines Moduls für die aufgeklappte Karte */
function pruefZeilen(p: Welle, m: Modul, info: (x: Pruefstelle, i: number) => ReactNode): [ReactNode, ReactNode][] {
  return modulPruefstellen(p, m).map((x, i) => [
    `${x.kennung}${x.name && x.name !== x.kennung ? ` · ${x.name}` : ''}`,
    <>
      {info(x, i)}
      {x.auslastung !== undefined && <> · {x.kriterium ? `${x.kriterium} ` : ''}<Auslastung wert={x.auslastung} /></>} <StatusBadge status={x.status} />
    </>,
  ]);
}

/** Ausführlichere Übersicht eines Moduls im aufgeklappten Zustand */
function modulDetails(p: Welle, m: Modul): [ReactNode, ReactNode][] {
  if (m === 'grunddaten') {
    const w = werkstoff(p);
    return [
      ['Bauteil', <>{p.art === 'welle' ? 'Welle' : 'Achse'}{p.di > 0 && <>, hohl d<sub>i</sub> = {fmt(p.di)} mm</>}</>],
      ['Werkstoff', <>{w.name}, σ<sub>B</sub> {fmt(w.sigmaB)} / σ<sub>S</sub> {fmt(w.sigmaS)} N/mm²</>],
      [<>d<sub>eff</sub></>, `${fmt(deffWirksam(p))} mm${p.deffQuelle === 'gestaltung' && p.gestaltung ? ' (aus Gestaltung)' : ''}`],
      ['Oberfläche', <>K<sub>V</sub> = {fmt(p.KV)}{p.hardLayer ? ', harte Randschicht' : ''}</>],
      ['Betrieb', <>{p.drehzahl ? `n = ${fmt(p.drehzahl)} 1/min, ` : 'Drehzahl fehlt, '}L<sub>h</sub> = {fmt(p.Lh, 0)} h{p.lastkollektiv ? `, Lastkollektiv mit ${p.lastkollektiv.length} Stufen` : ''}</>],
    ];
  }
  if (m === 'entwurf') {
    const e = p.entwurf!;
    const { ergebnis } = loeseEntwurf(e);
    const rows: [ReactNode, ReactNode][] = [
      ['Lager', `A bei ${fmt(e.xA)} mm, B bei ${fmt(e.xB)} mm, Festlager ${e.festlager}`],
      ['Lasten', e.lasten.length ? e.lasten.map((l) => `${l.name} (x = ${fmt(l.x)}, ${ZEIT_LABEL[l.zeit ?? 'statisch'].split(' ')[0]})`).join(', ') : 'keine'],
      ['Faktoren', <>K<sub>A</sub> = {fmt(e.KA)}, S für d′ = {fmt(e.SD)}{e.umlaufend ? ', Umlaufbiegung' : ''}</>],
    ];
    if (ergebnis) {
      const A = lagerMax(ergebnis, 'A');
      const B = lagerMax(ergebnis, 'B');
      const lage = (n: 1 | 2) => (istDynamisch(e) ? ` (Lage ${n})` : '');
      rows.push(['Lagerkräfte', <>F<sub>A</sub> = {fmt(A.radial, 0)} N{lage(A.lage)}, F<sub>B</sub> = {fmt(B.radial, 0)} N{lage(B.lage)}, axial {fmt(Math.max(Math.abs(A.axial), Math.abs(B.axial)), 0)} N</>]);
    }
    return rows;
  }
  if (m === 'gestaltung') {
    const g = p.gestaltung!;
    const b = g.bohrungen;
    return [
      ['Kontur', kontur(g.abschnitte).map(({ abschnitt: a }) => `Ø${fmt(a.d)}×${fmt(a.l)}`).join(' · ') || 'leer'],
      ['Bohrungen', [b?.links && 'von links', b?.rechts && 'von rechts'].filter(Boolean).join(', ') || 'keine'],
      ['Kerbstellen', gestaltungKerbstellen(p).map((k, i) => `K${i + 1} ${kerbLabel(k.notch.kind)}`).join(', ') || 'keine'],
      ...pruefZeilen(p, m, () => 'Radial-Wellendichtring'),
    ];
  }
  if (m === 'lagerung') {
    const l = p.lagerung!;
    return pruefZeilen(p, m, (_x, i) => {
      const k = i === 0 ? 'A' : 'B';
      return `${BAUART_NAME[l[k].bauart]}, d = ${fmt(l[k].d)} mm`;
    });
  }
  if (m === 'verbindungen') {
    const liste = verbindungen(p);
    return pruefZeilen(p, m, (_x, i) => {
      const { v, el } = liste[i];
      return `${ART_NAME[v.art]}, d = ${fmt(el?.d ?? v.d)} mm, l = ${fmt(el?.l ?? v.l)} mm`;
    });
  }
  if (m === 'verformung') {
    const d = verformungsDaten(p);
    const v = p.verformung!;
    return [
      ['Lager', d.eingabe ? `A bei ${fmt(d.eingabe.xA)} mm, B bei ${fmt(d.eingabe.xB)} mm (${d.lagerQuelle === 'entwurf' ? 'Entwurf' : 'Lagersitze'})` : (d.fehler ?? '–')],
      ['Zusatzmassen', v.zusatzmassen.length ? v.zusatzmassen.map((z) => `${z.name} ${fmt(z.m)} kg`).join(', ') : 'keine'],
      ...pruefZeilen(p, m, () => ''),
    ];
  }
  if (m === 'spezifikation') {
    const s = p.spezifikation!;
    const d = spezifikationsDaten(p);
    const z = spezifikationZahlen(d);
    return [
      ['Allgemeintoleranz', s.system === '22081' ? allgemeinText(s, p) : `${allgemeinText(s, p)}, Längsmaße ${s.bemassung === 'kette' ? 'als Kette' : 'ab linkem Ende'}`],
      ['Bezüge', d.lagerA && d.lagerB ? `A–B aus den Lagersitzen ${d.lagerA.name} und ${d.lagerB.name}${d.bezugC ? ', C an der Festlagerschulter' : ''}` : (d.fehler ?? '–')],
      ['Eigenschaften', `${z.gesamt}: ${z.einzeln} einzeln angegeben (${z.vorschlaege} davon ungeprüfte Vorschläge), ${z.funktion} offen, ${z.norm} nach eigener Norm, ${z.allgemein} allgemein`],
    ];
  }
  const liste = querschnittListe(p);
  return pruefZeilen(p, m, (x, i) => (liste[i] ? `${kerbLabel(liste[i].w.notch.kind)}, d = ${fmt(liste[i].w.d)} mm` : x.fehler));
}

/** Ein Modul anlegen (gleich auf Wellenseite und in der Modulleiste); undefined, wenn eine Voraussetzung fehlt */
export function modulAnlegen(p: Welle, m: Modul): Partial<Welle> | undefined {
  switch (m) {
    case 'entwurf':
      return entwurfAnlegen();
    case 'gestaltung':
      return gestaltungAnlegen(p);
    case 'lagerung':
      return lagerungAnlegen(p);
    case 'verbindungen':
      return verbindungenAnlegen();
    case 'verformung':
      return verformungAnlegen(p);
    case 'spezifikation':
      return p.gestaltung ? spezifikationAnlegen() : undefined;
    default:
      return undefined;
  }
}

const ANLEGEN_TITEL: Partial<Record<Modul, (p: Welle) => string | undefined>> = {
  lagerung: (p) => (p.entwurf ? 'Lagerkräfte aus dem Entwurf, Bohrungen aus den Lagersitzen' : undefined),
  verbindungen: () => 'Verbindungen an den Lasten des Entwurfs oder aus der Gestaltung',
  verformung: () => 'Braucht die Kontur aus der Gestaltung; Lager und Lasten kommen aus dem Entwurf',
  spezifikation: (p) => (p.gestaltung ? 'Toleranzen aus der Kontur der Gestaltung' : 'Braucht zuerst eine Gestaltung'),
  gestaltung: () => 'Beginnt mit dem linken Wellenende; weitere Abschnitte fügst du rechts an',
};

/** Farbe des Statuspunkts in der Modulleiste, wie die Status-Etiketten */
function punktKlasse(p: Welle, m: Modul): string {
  const st = zusammenfassung(modulPruefstellen(p, m)).status;
  if (st) return st === 'erfuellt' || st === 'unbelastet' ? 'ok' : st === 'nicht' ? 'fail' : st === 'standard' ? 'std' : st === 'nichtAbgedeckt' ? 'na' : 'open';
  return modulHinweise(p, m).length ? 'hinweis' : '';
}

/**
 * Modulleiste im Pfad der Kopfzeile: Wellen / ‹Welle› / Module … · Bericht. Ersetzt den dritten Pfadteil, damit es nur
 * eine Navigation gibt. Nicht angelegte Module sind grau; ein Klick legt sie an und öffnet sie.
 */
export function ModulLeiste({ p, aktiv, bericht, set }: { p: Welle; aktiv?: Modul; bericht?: boolean; set: (patch: Partial<Welle>) => void }) {
  return (
    <div className="modulleiste" role="list">
      {MODULE.map((m) => {
        const da = angelegt(p, m.key);
        const neu = da ? undefined : modulAnlegen(p, m.key);
        const st = da ? punktKlasse(p, m.key) : '';
        const z = da ? zusammenfassung(modulPruefstellen(p, m.key)) : undefined;
        const tip = !da ? (neu ? `${m.titel} anlegen` : ANLEGEN_TITEL[m.key]?.(p)) : z?.status ? `${m.titel}: ${z.n > 1 && z.status !== 'erfuellt' ? `${z.anzahl} ` : ''}${STATUS_TEXT[z.status]}` : st === 'hinweis' ? `${m.titel}: ${modulHinweise(p, m.key).length} Hinweise` : m.titel;
        const klasse = ['ml-eintrag', m.key === aktiv && !bericht ? 'aktiv' : '', da ? '' : 'leer'].filter(Boolean).join(' ');
        const inhalt = (
          <>
            <Icon name={m.icon} size={15} />
            <span className="ml-name">{m.titel === 'Welle-Nabe-Verbindungen' ? 'Verbindungen' : m.titel}</span>
            {da ? st && <i className={`ml-punkt ${st}`} aria-hidden /> : <span className="ml-plus" aria-hidden>+</span>}
          </>
        );
        return da ? (
          <a key={m.key} role="listitem" className={klasse} href={href(p.id, m.key)} title={tip} aria-current={m.key === aktiv && !bericht ? 'page' : undefined}>
            {inhalt}
          </a>
        ) : (
          <button
            key={m.key}
            role="listitem"
            type="button"
            className={klasse}
            title={tip}
            disabled={!neu}
            onClick={() => {
              set(neu!);
              window.location.hash = href(p.id, m.key);
            }}
          >
            {inhalt}
          </button>
        );
      })}
      <a className={['ml-eintrag ml-bericht', bericht ? 'aktiv' : ''].filter(Boolean).join(' ')} href={href(p.id, 'bericht')} title="Bericht" aria-current={bericht ? 'page' : undefined}>
        <Icon name="report" size={15} />
        <span className="ml-name">Bericht</span>
      </a>
    </div>
  );
}

/** Übersichtskarte eines Moduls auf der Wellenseite */
function ModulKarte({ p, m, set }: { p: Welle; m: (typeof MODULE)[number]; set: (patch: Partial<Welle>) => void }) {
  const [offen, setOffen] = useState(false);
  const da = angelegt(p, m.key);
  const anlegen = (patch: Partial<Welle>) => {
    set(patch);
    window.location.hash = href(p.id, m.key);
  };
  return (
    <section className={['card fold modul', offen && da ? 'open' : '', da ? '' : 'leer'].filter(Boolean).join(' ')}>
      <div className="fold-head-row">
        <button className="fold-head" aria-expanded={offen} disabled={!da} onClick={() => setOffen(!offen)}>
          <span className="chevron" aria-hidden>▸</span>
          <span className="modul-icon"><Icon name={m.icon} size={18} /></span>
          <span className="fold-title">{m.titel}</span>
          <span className="fold-meta">{da ? modulMeta(p, m.key) : m.zweck}</span>
        </button>
        <div className="qs-status">
          {da && <HinweisMarke p={p} m={m.key} />}
          <ModulStatus p={p} m={m.key} />
          {da ? (
            <a className="button" href={href(p.id, m.key)}>
              <Icon name="oeffnen" /> Öffnen
            </a>
          ) : (
            <button onClick={() => anlegen(modulAnlegen(p, m.key)!)} disabled={!modulAnlegen(p, m.key)} title={ANLEGEN_TITEL[m.key]?.(p)}>
              <Icon name="plus" /> Anlegen
            </button>
          )}
        </div>
      </div>
      {offen && da && (
        <div className="fold-body">
          <dl className="overview">
            {modulDetails(p, m.key).map(([k, v], i) => (
              <div key={i}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {m.optional && (
            <div className="fold-actions">
              <button
                className="danger"
                onClick={() => {
                  if (!window.confirm(m.key === 'lagerung' ? 'Lager löschen?' : m.key === 'verbindungen' ? 'Welle-Nabe-Verbindungen löschen?' : m.key === 'verformung' ? 'Verformung löschen?' : m.key === 'spezifikation' ? 'Spezifikation löschen?' : `${m.titel} löschen? Verknüpfte Querschnitte behalten ihre zuletzt übernommenen Werte.`)) return;
                  set(m.key === 'entwurf' ? { entwurf: undefined } : m.key === 'lagerung' ? { lagerung: undefined } : m.key === 'verbindungen' ? { verbindungen: undefined } : m.key === 'verformung' ? { verformung: undefined } : m.key === 'spezifikation' ? { spezifikation: undefined } : gestaltungLoeschen(p));
                  setOffen(false);
                }}
              >
                <Icon name="trash" /> {m.titel} löschen
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Wellenseite: Kopf mit Aktionen und die Karten der Module */
export function WellenSeite({ p, set, onDelete }: { p: Welle; set: (patch: Partial<Welle>) => void; onDelete: () => void }) {
  return (
    <div className="project">
      <div className="project-head">
        <h1>{p.name || 'Unbenannt'}</h1>
        <div className="actions">
          <a className="button primary" href={href(p.id, 'bericht')}>
            <Icon name="report" /> Bericht
          </a>
          <button onClick={() => exportiere(p)} title="Als Datei speichern">
            <Icon name="export" /> Exportieren
          </button>
          <button className="danger" onClick={() => window.confirm(`„${p.name}“ löschen?`) && onDelete()} title="Welle löschen">
            <Icon name="trash" />
          </button>
        </div>
      </div>
      <WellenUmriss p={p} href={href(p.id, 'gestaltung')} />
      {MODULE.map((m) => (
        <ModulKarte key={m.key} p={p} m={m} set={set} />
      ))}
    </div>
  );
}

/** Kopf einer Modulseite */
export function ModulKopf({ p, m, children }: { p: Welle; m: Modul; children?: ReactNode }) {
  const info = MODULE.find((x) => x.key === m)!;
  return (
    <div className="project-head">
      <h1 className="modul-titel">
        <Icon name={info.icon} size={22} /> {info.titel}
        <span className="muted modul-welle">{p.name}</span>
      </h1>
      <div className="actions">{children}</div>
    </div>
  );
}

/** Fertig und Verwerfen: Eingaben werden sofort gespeichert, „Verwerfen“ stellt den Stand beim Öffnen wieder her */
export function ModulAktionen({ p, geaendert, onVerwerfen }: { p: Welle; geaendert: boolean; onVerwerfen: () => void }) {
  return (
    <>
      <button
        disabled={!geaendert}
        title="Alle Änderungen seit dem Öffnen dieser Seite zurücknehmen"
        onClick={() => {
          if (window.confirm('Alle Änderungen seit dem Öffnen dieser Seite verwerfen?')) onVerwerfen();
        }}
      >
        <Icon name="verwerfen" /> Verwerfen
      </button>
      <a className="button primary" href={href(p.id)} title="Änderungen sind gespeichert, zurück zur Welle">
        <Icon name="check" /> Fertig
      </a>
    </>
  );
}

/** Startseite: alle Wellen als Karten mit Skizze, maßgebender Auslastung und angelegten Modulen */
export function WellenListe(props: {
  wellen: Welle[];
  onChange: (p: Welle) => void;
  onDelete: (p: Welle) => void;
}) {
  const [umbenennen, setUmbenennen] = useState<string>();
  const sortiert = [...props.wellen].sort((a, b) => b.geaendert.localeCompare(a.geaendert));
  return (
    <div className="wellen-karten">
      {sortiert.map((p) => (
        <WellenKarte key={p.id} p={p} umbenennen={umbenennen === p.id} setUmbenennen={(an) => setUmbenennen(an ? p.id : undefined)} onChange={props.onChange} onDelete={props.onDelete} />
      ))}
    </div>
  );
}

function WellenKarte({ p, umbenennen, setUmbenennen, onChange, onDelete }: {
  p: Welle;
  umbenennen: boolean;
  setUmbenennen: (an: boolean) => void;
  onChange: (p: Welle) => void;
  onDelete: (p: Welle) => void;
}) {
  const s = zusammenfassung(pruefstellen(p));
  const m = s.massgebend;
  const skizze = WellenSilhouette({ p, breite: 420, dickeMax: 64 });
  const l = p.gestaltung?.abschnitte.reduce((x, a) => x + a.l, 0);
  return (
    <section className="card wellen-karte">
      <div className="wk-kopf">
        {umbenennen ? (
          <form
            className="umbenennen"
            onSubmit={(e) => {
              e.preventDefault();
              setUmbenennen(false);
            }}
          >
            <input autoFocus aria-label="Name" value={p.name} onChange={(e) => onChange({ ...p, name: e.target.value })} onBlur={() => setUmbenennen(false)} />
          </form>
        ) : (
          <h3>
            <a className="wk-link" href={href(p.id)}>{p.name || 'Unbenannt'}</a>
          </h3>
        )}
        <StatusBadge status={s.status} anzahl={s.anzahl} n={s.n} />
      </div>
      <div className="wk-meta">
        {werkstoff(p).name}
        {l ? <> · L {fmt(l, 0)} mm</> : null}
        {p.drehzahl ? <> · n {fmt(p.drehzahl)} 1/min</> : null}
      </div>
      <div className={skizze ? 'wk-skizze' : 'wk-skizze leer'} title={skizze ? undefined : 'Noch keine Kontur (Gestaltung)'}>
        {skizze ?? <Icon name="welle" size={40} />}
      </div>
      <div className="wk-auslastung" title={m ? `maßgebend: ${m.kennung}${m.name && m.name !== m.kennung ? ` ${m.name}` : ''}${m.kriterium ? `, ${m.kriterium}` : ''}` : undefined}>
        <AuslastungBalken wert={s.auslastung} status={s.status} />
        <span className="wk-wert">
          {m ? (
            <>
              <Auslastung wert={s.auslastung} /> <span className="muted">{m.kennung}{m.name && m.name !== m.kennung ? ` ${m.name}` : ''}</span>
            </>
          ) : (
            <span className="muted">kein Nachweis</span>
          )}
        </span>
      </div>
      <div className="wk-fuss">
        <span className="wk-module">
          {MODULE.filter((x) => x.optional).map((x) => {
            const da = angelegt(p, x.key);
            return (
              <span key={x.key} className={da ? 'an' : 'aus'} title={`${x.titel}${da ? '' : ': nicht angelegt'}`}>
                <Icon name={x.icon} size={15} />
              </span>
            );
          })}
        </span>
        <span className="wk-datum" title="zuletzt geändert">{new Date(p.geaendert).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
        <span className="wk-aktionen">
          <button className="icon-btn" title="Umbenennen" aria-label="Umbenennen" onClick={() => setUmbenennen(true)}>
            <Icon name="edit" size={15} />
          </button>
          <button className="icon-btn" title="Exportieren" aria-label="Exportieren" onClick={() => exportiere(p)}>
            <Icon name="export" size={15} />
          </button>
          <button className="icon-btn danger" title="Löschen" aria-label="Löschen" onClick={() => window.confirm(`„${p.name}“ löschen?`) && onDelete(p)}>
            <Icon name="trash" size={15} />
          </button>
        </span>
      </div>
    </section>
  );
}
