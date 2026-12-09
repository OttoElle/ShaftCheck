import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { fmt } from './format';
import { STATUS_TEXT, type PruefStatus } from './labels';
import { istAusdruck, merkeTerm, rechne, termFuer } from './rechnen';
import { Hilfe, InfoButton, useInfo } from './help';
import { useKompakt } from './schritte';
import { geaenderteStandardKeys, offeneStandardKeys, ohne, zuruecksetzen, type StandardMarke, type Standardwerte } from './standard';

/** Kennzeichnung eines noch nicht geprüften Standardwerts; ein Klick übernimmt den Wert bewusst */
export function StandardTag({ marke }: { marke?: StandardMarke }) {
  if (!marke?.aktiv) return null;
  return (
    <button type="button" tabIndex={-1} className="std-tag" title="Standardwert, noch nicht geprüft. Klicken, um ihn zu übernehmen." onClick={marke.ok}>
      Std
    </button>
  );
}

/** Schaltfläche ↺ auf dem Feldrahmen, wenn der Wert vom Standardwert abweicht */
export function ZurueckKnopf({ marke }: { marke?: StandardMarke }) {
  if (!marke?.zurueck) return null;
  const { text, setze } = marke.zurueck;
  return (
    <button type="button" tabIndex={-1} className="std-zurueck" title={`Auf den Standardwert${text ? ` (${text})` : ''} zurücksetzen`} aria-label="Auf Standardwert zurücksetzen" onClick={setze}>
      ↺ Std
    </button>
  );
}

/** Kennzeichnung eines Felds, das leer bleiben darf */
export const Optional = () => (
  <span className="optional" title="optional, darf leer bleiben">
    opt.
  </span>
);

/**
 * Leiste über einem Abschnitt: ungeprüfte Standardwerte übernehmen und geänderte Werte auf den Standard zurücksetzen.
 * `obj`/`patch` werden für das Zurücksetzen gebraucht; ohne `patch` gibt es nur „Alle übernehmen“.
 */
export function StandardLeiste(props: {
  std: Standardwerte | undefined;
  obj: object;
  passt?: (key: string) => boolean;
  setze: (std: Standardwerte) => void;
  patch?: (patch: Record<string, unknown>) => void;
}) {
  const kompakt = useKompakt();
  const offen = offeneStandardKeys(props.std, props.obj, props.passt);
  const geaendert = props.patch ? geaenderteStandardKeys(props.std, props.obj, props.passt) : [];
  if (kompakt || (!offen.length && !geaendert.length)) return null;
  return (
    <div className={offen.length ? 'std-leiste' : 'std-leiste ruhig'}>
      {offen.length > 0 && (
        <>
          <span>{offen.length === 1 ? 'Ein Standardwert' : `${offen.length} Standardwerte`} (gelb umrandet) noch nicht geprüft.</span>
          <button type="button" className="link-btn" title="Alle Standardwerte in diesem Abschnitt als geprüft übernehmen" onClick={() => props.setze(ohne(props.std, offen))}>
            Alle übernehmen
          </button>
        </>
      )}
      {geaendert.length > 0 && (
        <button
          type="button"
          className="link-btn std-alle-zurueck"
          title="Alle geänderten Werte in diesem Abschnitt auf ihren Standardwert zurücksetzen"
          onClick={() => props.patch!(zuruecksetzen(props.obj, props.std, geaendert))}
        >
          ↺ {geaendert.length === 1 ? 'Einen geänderten Wert' : `${geaendert.length} geänderte Werte`} auf Standard zurücksetzen
        </button>
      )}
    </div>
  );
}

/**
 * Eingabefeld in allen Modulen gleich: Bezeichnung mit ⓘ darüber, Einheit rechts im Feld, Status auf dem Rahmen
 * (Std = ungeprüfter Standardwert, ↺ Std = zurücksetzen, opt. = darf leer bleiben, Tab. = Wert aus Tabelle, aus … = übernommen).
 */
export function Field(props: {
  label: ReactNode;
  /** kurze Bezeichnung für die Kompaktansicht */
  kurz?: ReactNode;
  unit?: string;
  hint?: ReactNode;
  /** Tabelle zum Auswählen des Werts; wird über eine kleine Schaltfläche aufgeklappt */
  tabelle?: (schliessen: () => void) => ReactNode;
  /** Markierung, solange der Wert ein ungeprüfter Standardwert ist */
  standard?: StandardMarke;
  /** darf leer bleiben */
  optional?: boolean;
  /** weitere Etiketten auf dem Rahmen (z. B. Quelle eines übernommenen Werts) */
  tags?: ReactNode;
  /** Sprungziel für Links aus anderen Modulen (#/p/<welle>/<modul>/<anker>) */
  anker?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  const { open, rechts, toggle, ref } = useInfo();
  const [tabOffen, setTabOffen] = useState(false);
  const showHint = props.hint && open;
  const unitStil = props.unit ? ({ '--unit-ch': props.unit.length } as CSSProperties) : undefined;
  if (useKompakt()) {
    return (
      <span className={['kompakt-feld', props.standard?.aktiv ? 'std' : ''].filter(Boolean).join(' ')}>
        <label className="kompakt-label" htmlFor={id}>
          {props.kurz ?? props.label}
        </label>
        <span className={props.unit ? 'eingabe mit-unit' : 'eingabe'} style={unitStil}>
          {props.children(id)}
          {props.unit && <span className="unit">{props.unit}</span>}
        </span>
      </span>
    );
  }
  return (
    <div id={props.anker ? ankerId(props.anker) : undefined} className={['field', tabOffen ? 'field-wide' : '', props.standard?.aktiv ? 'std' : ''].filter(Boolean).join(' ')} ref={ref}>
      <div className="field-label">
        <label htmlFor={id}>{props.label}</label>
        {props.hint && <InfoButton open={open} onClick={toggle} ausTab />}
      </div>
      <div className="field-input">
        <span className={props.unit ? 'eingabe mit-unit' : 'eingabe'} style={unitStil}>
          {props.children(id)}
          {props.unit && <span className="unit">{props.unit}</span>}
          <span className="rahmen-tags">
            {props.tags}
            {props.optional && <Optional />}
            {props.tabelle && (
              <button type="button" tabIndex={-1} className={tabOffen ? 'table-btn open' : 'table-btn'} aria-expanded={tabOffen} title="Wert aus Tabelle wählen" onClick={() => setTabOffen(!tabOffen)}>
                Tab.
              </button>
            )}
            <ZurueckKnopf marke={props.standard} />
            <StandardTag marke={props.standard} />
          </span>
        </span>
      </div>
      {showHint && <div className={rechts ? 'hint pop rechts' : 'hint pop'}>{props.hint}</div>}
      {tabOffen && props.tabelle && <div className="table-pick">{props.tabelle(() => setTabOffen(false))}</div>}
    </div>
  );
}

/** DOM-id eines Sprungziels (Field-Prop `anker`) */
export const ankerId = (anker: string) => `feld-${anker}`;

/** Springt zum Feld mit diesem Anker, setzt den Fokus hinein und hebt es kurz hervor */
export function springeZuFeld(anker: string) {
  const el = document.getElementById(ankerId(anker));
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
  el.classList.add('angesprungen');
  setTimeout(() => el.classList.remove('angesprungen'), 2000);
  return true;
}

/**
 * Feldzustand „übernommen“: Der Wert gehört einem anderen Modul (z. B. den Grunddaten) und wird hier nur angezeigt.
 * Das Etikett nennt die Quelle und führt dorthin; fehlt der Wert, sagt das Feld, wo er einzugeben ist.
 */
export function Uebernommen(props: { label: ReactNode; kurz?: ReactNode; wert?: ReactNode; unit?: string; quelle: string; href?: string; feld?: string; hint?: ReactNode }) {
  const fehlt = props.wert === undefined || props.wert === '';
  // mit Feld: direkt zum Eingabefeld im Quellmodul
  const ziel = props.href && props.feld ? `${props.href}/${props.feld}` : props.href;
  if (useKompakt())
    return (
      <span className="kompakt-feld kompakt-wert">
        <span className="kompakt-label">{props.kurz ?? props.label}</span>
        <span className={fehlt ? 'wert fehlt' : 'wert'}>{fehlt ? ziel ? <a href={ziel}>fehlt</a> : 'fehlt' : <>{props.wert}{props.unit && <> {props.unit}</>}</>}</span>
        <a className="kompakt-quelle" href={ziel}>{props.quelle}</a>
      </span>
    );
  return (
    <Field
      label={props.label}
      unit={fehlt ? undefined : props.unit}
      hint={props.hint}
      tags={
        <a className="quelle-tag" href={ziel} title={`Wert aus ${props.quelle}; dort ändern`}>
          aus {props.quelle}
        </a>
      }
    >
      {(id) => (
        <span id={id} className={fehlt ? 'uebernommen-wert fehlt' : 'uebernommen-wert'}>
          {fehlt ? ziel ? <a href={ziel}>fehlt, in {props.quelle} eingeben</a> : `fehlt, in ${props.quelle} eingeben` : props.wert}
        </span>
      )}
    </Field>
  );
}

/**
 * Baustein „Herkunft“: Ein Wert kommt aus einem anderen Modul und folgt dessen Änderungen, oder er wird selbst eingegeben.
 * Gleicher Text in allen Modulen; beim Wechsel auf „eigene Eingabe“ übernimmt der Aufrufer den zuletzt übernommenen Wert.
 */
export function HerkunftWahl<T extends string>(props: { label: ReactNode; value: T; aus: T; eigen: T; modul: string; detail?: string; onChange: (v: T) => void; was?: ReactNode }) {
  const kompakt = useKompakt();
  return (
    <SelectField
      label={props.label}
      kurz="Herkunft"
      value={props.value}
      options={[
        { value: props.aus, label: kompakt ? props.modul : `aus ${props.modul}${props.detail ? ` (${props.detail})` : ''}` },
        { value: props.eigen, label: kompakt ? 'eigen' : 'eigene Eingabe' },
      ]}
      onChange={props.onChange}
      hint={<Hilfe was={props.was} wofuer={<>Aus {props.modul}: Der Wert wird übernommen und folgt Änderungen dort. Eigene Eingabe: von Hand, ausgehend vom zuletzt übernommenen Wert.</>} />}
    />
  );
}

/** Ein Tabellenwert: Zahl oder Bereich [von, bis] */
export type TabWert = number | [number, number];

export interface Wertetabelle {
  titel: string;
  quelle: string;
  /** Beschriftung der Zeilen- und Spaltenköpfe */
  ecke: string;
  spalten: { label: string; sub?: string }[];
  zeilen: { label: string; sub?: string; werte: (TabWert | null)[] }[];
  /** Hinweis unter der Tabelle */
  hinweis?: string;
}

/** zuletzt angeklickte Zelle je Tabelle (gilt für die Sitzung) */
const GEWAEHLT = new Map<string, string>();

/** Tabelle, in der man den passenden Wert anklickt (bei Bereichen wird der untere, sichere Wert übernommen) */
function TabellenWahl(props: { tabelle: Wertetabelle; wert: number | undefined; onWahl: (v: number) => void }) {
  const t = props.tabelle;
  const wahl = (v: TabWert) => (Array.isArray(v) ? v[0] : v);
  // Mehrere Zellen können denselben Wert haben: markiert wird die zuletzt angeklickte, sonst nur die erste passende
  const zellen = t.zeilen.flatMap((z, zi) => z.werte.map((v, si) => ({ key: `${zi}:${si}`, v }))).filter((c) => c.v !== null && wahl(c.v) === props.wert);
  const gemerkt = GEWAEHLT.get(t.titel);
  const aktiv = zellen.find((c) => c.key === gemerkt)?.key ?? zellen[0]?.key;
  return (
    <div className="pick-table">
      <div className="pick-title">{t.titel}</div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t.ecke}</th>
              {t.spalten.map((s) => (
                <th key={s.label} className="pick-col">
                  {s.label}
                  {s.sub && <div className="pick-sub">{s.sub}</div>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.zeilen.map((z, zi) => (
              <tr key={z.label}>
                <th scope="row">
                  {z.label}
                  {z.sub && <div className="pick-sub">{z.sub}</div>}
                </th>
                {z.werte.map((v, i) => (
                  <td key={i} className="num">
                    {v === null ? (
                      '–'
                    ) : (
                      <button
                        type="button"
                        className={aktiv === `${zi}:${i}` ? 'pick-cell active' : 'pick-cell'}
                        onClick={() => {
                          GEWAEHLT.set(t.titel, `${zi}:${i}`);
                          props.onWahl(wahl(v));
                        }}
                      >
                        {Array.isArray(v) ? `${fmt(v[0])} … ${fmt(v[1])}` : fmt(v, 2)}
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {t.hinweis && <p className="hint">{t.hinweis}</p>}
      <p className="pick-source">{t.quelle}</p>
    </div>
  );
}

/** Große runde Zahlen als Zehnerpotenz (10⁸, 2,5·10⁶), sonst mit Dezimalkomma; die Darstellung ist wieder eingebbar */
export function zeigeZahl(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6 && Number.isFinite(a)) {
    const k = Math.floor(Math.log10(a));
    const m = +(v / 10 ** k).toPrecision(3);
    const hoch = String(k).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]);
    if (Math.abs(m * 10 ** k - v) <= a * 1e-12) return Math.abs(m) === 1 ? `${m < 0 ? '-' : ''}10${hoch}` : `${fmt(m, 2)}·10${hoch}`;
  }
  return fmt(v, 6);
}

/** Zahleneingabe mit deutschem Dezimalkomma */
export function NumberField(props: {
  label: ReactNode;
  kurz?: ReactNode;
  value: number | undefined;
  onChange: (v: number) => void;
  unit?: string;
  hint?: ReactNode;
  min?: number;
  /** Auswahltabelle für den Wert */
  tabelle?: Wertetabelle;
  standard?: StandardMarke;
  optional?: boolean;
  anker?: string;
}) {
  const zeige = (v: number | undefined) => (v === undefined ? '' : zeigeZahl(v));
  const [text, setText] = useState(zeige(props.value));
  const [fokus, setFokus] = useState(false);
  useEffect(() => {
    if (fokus) return;
    if (props.value !== undefined && rechne(text) !== props.value) setText(zeige(props.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value]);
  const v = rechne(text);
  const invalid = text.trim() !== '' && (Number.isNaN(v) || (props.min !== undefined && v < props.min));
  return (
    <Field
      label={props.label}
      kurz={props.kurz}
      unit={props.unit}
      hint={props.hint}
      standard={props.standard}
      optional={props.optional}
      anker={props.anker}
      tabelle={
        props.tabelle
          ? (schliessen) => (
              <TabellenWahl
                tabelle={props.tabelle!}
                wert={props.value}
                onWahl={(v) => {
                  props.onChange(v);
                  schliessen();
                }}
              />
            )
          : undefined
      }
    >
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          className={invalid ? 'invalid' : undefined}
          value={text}
          title={fokus ? undefined : termFuer(props.value) ? `= ${termFuer(props.value)}` : undefined}
          onFocus={() => {
            setFokus(true);
            const t = termFuer(props.value);
            if (t && rechne(t) === props.value) setText(t);
          }}
          onBlur={() => {
            setFokus(false);
            const n = rechne(text);
            if (Number.isNaN(n)) return;
            if (istAusdruck(text)) merkeTerm(text, n);
            setText(zeige(n));
          }}
          onChange={(e) => {
            setText(e.target.value);
            const n = rechne(e.target.value);
            if (!Number.isNaN(n)) props.onChange(n);
          }}
        />
      )}
    </Field>
  );
}

export function SelectField<T extends string | number>(props: {
  label: ReactNode;
  kurz?: ReactNode;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hint?: ReactNode;
  standard?: StandardMarke;
  optional?: boolean;
  /** Auswahl aus einer Tabelle (Etikett TAB. am Feld) */
  tabelle?: (schliessen: () => void) => ReactNode;
}) {
  return (
    <Field label={props.label} kurz={props.kurz} hint={props.hint} standard={props.standard} optional={props.optional} tabelle={props.tabelle}>
      {(id) => (
        <select
          id={id}
          value={String(props.value)}
          onChange={(e) => {
            const o = props.options.find((x) => String(x.value) === e.target.value);
            if (o) props.onChange(o.value);
          }}
        >
          {props.options.map((o) => (
            <option key={String(o.value)} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** Auswahl als Kacheln mit Prinzipskizze (statt einer Klappliste) */
export function BildWahl<T extends string>(props: {
  label: ReactNode;
  value: T;
  /** gruppe: Kacheln mit gleicher Gruppe stehen unter einer gemeinsamen Überschrift */
  options: { value: T; label: string; bild: ReactNode; title?: string; gruppe?: string }[];
  onChange: (v: T) => void;
  hint?: ReactNode;
  standard?: StandardMarke;
  /** über die ganze Zeile des Rasters */
  breit?: boolean;
  kurz?: ReactNode;
}) {
  const { open, rechts, toggle, ref } = useInfo();
  if (useKompakt()) return <SelectField label={props.label} kurz={props.kurz} value={props.value} options={props.options} onChange={props.onChange} standard={props.standard} />;
  return (
    <div className={['field', props.breit ? 'field-wide' : '', props.standard?.aktiv ? 'std' : ''].filter(Boolean).join(' ')} ref={ref}>
      <div className="field-label">
        <span className="bild-label">{props.label}</span>
        {props.hint && <InfoButton open={open} onClick={toggle} ausTab />}
        <ZurueckKnopf marke={props.standard} />
        <StandardTag marke={props.standard} />
      </div>
      <div className="bild-wahl" role="radiogroup">
        {props.options.map((o, i) => [
          o.gruppe && o.gruppe !== props.options[i - 1]?.gruppe && (
            <span key={`g:${o.gruppe}`} className="bild-gruppe">
              {o.gruppe}
            </span>
          ),
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === props.value}
            className={o.value === props.value ? 'bild-kachel active' : 'bild-kachel'}
            title={o.title ?? o.label}
            onClick={() => o.value !== props.value && props.onChange(o.value)}
          >
            {o.bild}
            <span>{o.label}</span>
          </button>,
        ])}
      </div>
      {props.hint && open && <div className={rechts ? 'hint pop rechts' : 'hint pop'}>{props.hint}</div>}
    </div>
  );
}

export function Checkbox(props: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; standard?: StandardMarke; hint?: ReactNode }) {
  const { open, rechts, toggle, ref } = useInfo<HTMLSpanElement>();
  if (useKompakt())
    return (
      <label className={props.standard?.aktiv ? 'kompakt-feld checkbox std' : 'kompakt-feld checkbox'}>
        <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
        {props.label}
      </label>
    );
  return (
    <span className={props.standard?.aktiv ? 'checkbox-row std' : 'checkbox-row'} ref={ref}>
      <label className="checkbox">
        <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
        {props.label}
      </label>
      {props.hint && <InfoButton open={open} onClick={toggle} ausTab />}
      <ZurueckKnopf marke={props.standard} />
      <StandardTag marke={props.standard} />
      {props.hint && open && <div className={rechts ? 'hint pop rechts' : 'hint pop'}>{props.hint}</div>}
    </span>
  );
}

export function Badge(props: { ok: boolean; children: ReactNode }) {
  return <span className={props.ok ? 'badge ok' : 'badge fail'}>{props.children}</span>;
}

/** Status einer Prüfstelle oder eines Moduls, überall gleich dargestellt; bei mehreren Prüfstellen mit Anzahl */
export function StatusBadge(props: { status?: PruefStatus; anzahl?: number; n?: number }) {
  const { status, anzahl = 1, n = 1 } = props;
  if (!status) return null;
  const klasse = status === 'erfuellt' ? 'badge ok' : status === 'nicht' ? 'badge fail' : status === 'standard' ? 'badge std' : status === 'nichtAbgedeckt' ? 'badge na' : status === 'unbelastet' ? 'badge ok' : 'badge open';
  const text = STATUS_TEXT[status];
  return <span className={klasse}>{n > 1 && status !== 'erfuellt' ? `${anzahl} ${status === 'standard' ? 'mit Standardwerten' : text}` : text}</span>;
}

export type Hinweis = { art: 'info' | 'warn'; text: ReactNode } | string;

/** Hinweise in einer Form (statt eigener Listen je Modul); ein Text ohne Art ist eine Information */
export function Hinweise({ liste }: { liste: Hinweis[] }) {
  const kompakt = useKompakt();
  const h = liste.map((x) => (typeof x === 'string' ? { art: 'info' as const, text: x } : x)).filter((x) => !kompakt || x.art === 'warn');
  if (!h.length) return null;
  return (
    <ul className="notes">
      {h.map((x, i) => (
        <li key={i} className={x.art}>
          {x.text}
        </li>
      ))}
    </ul>
  );
}

/** Kopfzeilen-Status einer Prüfstelle: maßgebende Auslastung und Status */
export function PruefStatusKopf(props: { status: PruefStatus; auslastung?: number; kriterium?: string }) {
  return (
    <>
      {props.auslastung !== undefined && (
        <span className="s-val" title={props.kriterium ? `maßgebend: ${props.kriterium}` : undefined}>
          <Auslastung wert={props.auslastung} />
        </span>
      )}
      <StatusBadge status={props.status} />
    </>
  );
}

/** Auslastung in Prozent (Soll / Ist der maßgebenden Sicherheit) */
export function Auslastung({ wert }: { wert?: number }) {
  if (wert === undefined || !Number.isFinite(wert)) return null;
  return <span className={wert > 1 + 1e-9 ? 'auslastung zu-hoch' : 'auslastung'}>{fmt(100 * wert, 0)} %</span>;
}

/** Auslastung als Balken (Ampel): grün bis 100 %, rot darüber, grau ohne Nachweis; der Balken endet bei 100 % */
export function AuslastungBalken({ wert, status }: { wert?: number; status?: PruefStatus }) {
  const da = wert !== undefined && Number.isFinite(wert);
  const klasse = !da || status === 'unvollstaendig' ? 'offen' : wert > 1 + 1e-9 ? 'zu-hoch' : status === 'nichtAbgedeckt' ? 'na' : 'ok';
  return (
    <span className={`auslastung-balken ${klasse}`} aria-hidden>
      <span style={{ width: `${da ? Math.min(1, Math.max(0, wert)) * 100 : 0}%` }} />
    </span>
  );
}

/** Meldungen der Rechenkerne, die nur ein leeres Feld bedeuten („… fehlt.“, „… muss größer als 0 sein.“) → Feldname */
export function fehlendesFeld(meldung: string): string | undefined {
  const m = /^(?:(.+?): )?(?:(?:Der|Die|Das) )?(.+?) (?:fehlt|fehlen|(?:muss|müssen) größer als 0 sein)\.$/.exec(meldung.trim());
  if (!m) return undefined;
  return m[1] ? `${m[1]}: ${m[2]}` : m[2];
}

/**
 * Einheitliche Meldungsliste aller Module: leere Pflichtfelder gesammelt in einer Zeile „Noch einzugeben“,
 * echte Widersprüche (z. B. D kleiner als d) einzeln als Warnung.
 */
export function NochEinzugeben(props: { fehlt?: string[]; meldungen?: (string | undefined | false | null)[] }) {
  const fehlt = [...(props.fehlt ?? [])];
  const warnungen: string[] = [];
  for (const m of props.meldungen ?? []) {
    if (!m) continue;
    const f = fehlendesFeld(m);
    if (f) fehlt.push(f);
    else warnungen.push(m);
  }
  const eindeutig = [...new Set(fehlt)];
  const kompakt = useKompakt();
  if (!eindeutig.length && !warnungen.length) return null;
  if (kompakt) return <span className="kompakt-text fehlt">{[...(eindeutig.length ? [`Noch einzugeben: ${eindeutig.join(' · ')}`] : []), ...new Set(warnungen)].join(' · ')}</span>;
  return (
    <ul className="notes">
      {eindeutig.length > 0 && <li className="info noch-einzugeben">Noch einzugeben: {eindeutig.join(' · ')}</li>}
      {[...new Set(warnungen)].map((w) => (
        <li key={w} className="warn">{w}</li>
      ))}
    </ul>
  );
}

/** Zeile einer Auswahltabelle: ganze Zeile anklickbar, z. B. ein Werkstoff mit Kennwerten und Eignung */
export interface Auswahlzeile<T> {
  key: string;
  /** Zwischenüberschrift; Zeilen mit gleicher Gruppe stehen zusammen */
  gruppe?: string;
  zellen: ReactNode[];
  /** wofür die Zeile geeignet ist (letzte Spalte) */
  eignung?: ReactNode;
  /** häufig gewählt: kleiner Stern */
  ueblich?: boolean;
  wert: T;
}

/**
 * Auswahl aus einer Tabelle mit ganzen Zeilen (Werkstoffe, Normprofile, Passungen). Gemeinsamer Baustein aller Module;
 * die Spalten liefert der Aufrufer, die Eignung steht immer in der letzten Spalte.
 */
export function ZeilenWahl<T>(props: {
  titel: string;
  quelle?: string;
  spalten: { label: ReactNode; num?: boolean }[];
  zeilen: Auswahlzeile<T>[];
  aktiv?: string;
  onWahl: (wert: T) => void;
  hinweis?: ReactNode;
}) {
  const n = props.spalten.length + (props.zeilen.some((z) => z.eignung) ? 1 : 0);
  return (
    <div className="pick-table zeilen-wahl">
      <div className="pick-title">{props.titel}</div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {props.spalten.map((s, i) => (
                <th key={i} className={s.num ? 'num' : undefined}>{s.label}</th>
              ))}
              {n > props.spalten.length && <th>geeignet für</th>}
            </tr>
          </thead>
          <tbody>
            {props.zeilen.map((z, i) => [
              z.gruppe && z.gruppe !== props.zeilen[i - 1]?.gruppe && (
                <tr key={`g:${z.gruppe}`} className="zeilen-gruppe">
                  <th colSpan={n}>{z.gruppe}</th>
                </tr>
              ),
              <tr
                key={z.key}
                className={z.key === props.aktiv ? 'zeile active' : 'zeile'}
                tabIndex={0}
                onClick={() => props.onWahl(z.wert)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    props.onWahl(z.wert);
                  }
                }}
              >
                {z.zellen.map((c, j) => (
                  <td key={j} className={props.spalten[j]?.num ? 'num' : undefined}>
                    {c}
                    {j === 0 && z.ueblich && <span className="ueblich" title="häufig verwendet"> ★</span>}
                  </td>
                ))}
                {n > props.spalten.length && <td className="eignung">{z.eignung}</td>}
              </tr>,
            ])}
          </tbody>
        </table>
      </div>
      {props.hinweis && <p className="hint">{props.hinweis}</p>}
      {props.quelle && <p className="pick-source">{props.quelle}</p>}
    </div>
  );
}

export interface MindestZeile {
  key: string;
  label: ReactNode;
  einheit?: string;
  vorhanden: ReactNode;
  /** nötiger Wert; fehlt er, ist die Größe allein nicht ausreichend */
  noetig?: ReactNode;
  ok: boolean;
  /** Übernahme des nötigen Werts oder Verweis, wo er geändert wird */
  aktion?: ReactNode;
  hinweis?: ReactNode;
}

/**
 * Baustein „Mindestwerte“: je Größe der nötige Wert, wenn alle anderen Eingaben bleiben, wie sie sind.
 * Gemeinsam für alle Module, die eine Auslegung rückwärts anbieten (zuerst Welle-Nabe-Verbindungen).
 */
export function Mindestwerte(props: { zeilen: MindestZeile[]; titel?: ReactNode }) {
  if (useKompakt() || !props.zeilen.length) return null;
  return (
    <div className="mindestwerte">
      <p className="mindestwerte-titel">
        {props.titel ?? 'Mindestwerte'} <span className="muted">· jeweils eine Größe gesucht, alle anderen Eingaben fest</span>
      </p>
      <div className="table-wrap">
        <table className="values">
          <thead>
            <tr>
              <th>Größe</th>
              <th className="num">vorhanden</th>
              <th className="num">nötig</th>
              <th />
              <th>Hinweis</th>
            </tr>
          </thead>
          <tbody>
            {props.zeilen.map((z) => (
              <tr key={z.key} className={z.ok ? undefined : 'zu-klein'}>
                <th scope="row">
                  {z.label}
                  {z.einheit && <span className="muted"> in {z.einheit}</span>}
                </th>
                <td className="num">{z.vorhanden}</td>
                <td className="num">
                  <b>{z.noetig ?? '–'}</b>
                </td>
                <td>{z.ok ? <Badge ok>reicht</Badge> : z.noetig !== undefined ? <Badge ok={false}>zu klein</Badge> : <Badge ok={false}>nicht erreichbar</Badge>} {z.aktion}</td>
                <td className="muted">{z.hinweis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
