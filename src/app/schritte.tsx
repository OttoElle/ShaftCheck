import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icons';

/**
 * Gemeinsamer Baustein für Karten mit Schritten (Querschnitt, später Verbindung, Lagerung, Spezifikation):
 * - geführt: Schrittleiste links, ein Schritt mit allen Erklärungen, Weiter/Zurück
 * - kompakt: je Schritt eine Zeile mit den Eingabefeldern derselben Schritt-Komponenten, ohne Zubehör
 * Die Kompaktansicht ist keine zweite Eingabeliste: Die Schritt-Komponenten werden im Kontext `Kompakt` gezeichnet,
 * dort machen sich Felder klein und ⓘ, Kacheln, Tabellen, Diagramme und Erklärungen blenden sich selbst aus.
 */
export const Kompakt = createContext(false);
export const useKompakt = () => useContext(Kompakt);

/** Inhalt nur in der geführten Ansicht (Skizzen, Tabellen, Erklärungen) */
export function NurGefuehrt({ children }: { children: ReactNode }) {
  return useKompakt() ? null : <>{children}</>;
}

/** Inhalt nur in der Kompaktansicht (z. B. eine Zeile Text statt einer Tabelle) */
export function NurKompakt({ children }: { children: ReactNode }) {
  return useKompakt() ? <>{children}</> : null;
}

/** Übernommener oder berechneter Wert in der Kompaktansicht: Bezeichnung und Wert als Text */
export function KompaktWert({ label, children, quelle }: { label?: ReactNode; children: ReactNode; quelle?: string }) {
  return (
    <span className="kompakt-feld kompakt-wert">
      {label && <span className="kompakt-label">{label}</span>}
      <span className="wert">{children}</span>
      {quelle && <span className="kompakt-quelle">{quelle}</span>}
    </span>
  );
}

export interface SchrittInfo {
  titel: string;
  /** Schritt durchlaufen und vollständig (Haken in der Schrittleiste, sofern keine Standardwerte offen sind) */
  fertig: boolean;
  /** Anzahl ungeprüfter Standardwerte (gelber Punkt) */
  offen?: number;
}

/** Erster noch nicht erledigter Schritt, sonst der erste */
export function ersterOffener(schritte: SchrittInfo[]): number {
  const i = schritte.findIndex((s) => !s.fertig);
  return i < 0 ? 0 : i;
}

/** Geführte Ansicht: Schrittleiste links, Inhalt des aktiven Schritts und Weiter/Zurück */
export function Schrittfolge(props: {
  schritte: SchrittInfo[];
  aktiv: number;
  onWahl: (i: number) => void;
  /** Knopf im letzten Schritt (z. B. „Fertig“) */
  abschluss: ReactNode;
  /** Zeile über den Weiter/Zurück-Knöpfen (z. B. Summe offener Standardwerte) */
  fuss?: ReactNode;
  children: ReactNode;
}) {
  const { schritte, aktiv } = props;
  const n = schritte.length;
  // Haken nur für vollständige Schritte ohne ungeprüfte Standardwerte; sonst Nummer (und gelber Punkt)
  const erledigt = (s: SchrittInfo) => s.fertig && !(s.offen ?? 0);
  const fertig = schritte.filter(erledigt).length;
  // Beim Schrittwechsel an den Anfang der Karte, wenn er oberhalb des Bildschirms liegt (z. B. nach „Weiter“ unten)
  const ref = useRef<HTMLDivElement>(null);
  const erster = useRef(true);
  useEffect(() => {
    if (erster.current) {
      erster.current = false;
      return;
    }
    const el = ref.current?.closest('.card') ?? ref.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [aktiv]);
  return (
    <div className="wizard" ref={ref}>
      <nav className="stepper" aria-label="Schritte">
        <div className="progress" aria-label={`${fertig} von ${n} Schritten erledigt`}>
          <div className="progress-bar" style={{ width: `${(fertig / n) * 100}%` }} />
        </div>
        <div className="progress-text muted">
          {fertig} von {n} erledigt
        </div>
        <ol>
          {schritte.map((s, i) => (
            <li key={s.titel}>
              <button className={[i === aktiv ? 'active' : '', erledigt(s) ? 'done' : ''].join(' ')} onClick={() => props.onWahl(i)}>
                <span className="step-nr">{erledigt(s) ? '✓' : i + 1}</span>
                <span>{s.titel}</span>
                {(s.offen ?? 0) > 0 && <span className="std-dot" title={`${s.offen} ungeprüfte Standardwerte`} />}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="wizard-body">
        {props.children}
        {props.fuss}
        <div className="step-nav">
          <button disabled={aktiv === 0} onClick={() => props.onWahl(aktiv - 1)}>
            <Icon name="left" /> Zurück
          </button>
          {aktiv < n - 1 ? (
            <button className="primary" onClick={() => props.onWahl(aktiv + 1)}>
              Weiter: {schritte[aktiv + 1].titel} <Icon name="right" />
            </button>
          ) : (
            props.abschluss
          )}
        </div>
      </div>
    </div>
  );
}

/** Kompaktansicht: je Schritt eine Zeile; ein Klick auf den Schrittnamen öffnet diesen Schritt geführt */
export function KompaktAnsicht({ schritte, onSchritt }: { schritte: (SchrittInfo & { inhalt: ReactNode })[]; onSchritt: (i: number) => void }) {
  return (
    <Kompakt.Provider value={true}>
      <div className="kompakt">
        {schritte.map((s, i) => (
          <div className="kompakt-zeile" key={s.titel}>
            <button type="button" className="kompakt-schritt" title={`„${s.titel}“ geführt öffnen`} onClick={() => onSchritt(i)}>
              {s.titel}
              {(s.offen ?? 0) > 0 && <span className="std-dot" title={`${s.offen} ungeprüfte Standardwerte`} />}
              <span className="kompakt-pfeil" aria-hidden>
                ↗
              </span>
            </button>
            <div className="kompakt-felder">{s.inhalt}</div>
          </div>
        ))}
      </div>
    </Kompakt.Provider>
  );
}

/** Zustand einer Schrittkarte: zugeklappt, kompakt (nur Felder) oder geführt in Schritten */
export type Ansicht = 'zu' | 'kompakt' | 'bearbeiten';

/**
 * Aktiver Schritt der geführten Ansicht. Beim Weitergehen wird der verlassene Schritt als erledigt gemerkt
 * (fortschritt = höchster erledigter Schritt); ohne Start beginnt die Ansicht beim ersten offenen Schritt.
 */
export function useSchritt(schritte: SchrittInfo[], fortschritt: number | undefined, setFortschritt: (n: number) => void, start?: number): [number, (i: number) => void] {
  const [aktiv, setAktiv] = useState(() => Math.min(start ?? ersterOffener(schritte), schritte.length - 1));
  const a = Math.min(aktiv, schritte.length - 1);
  return [
    a,
    (i: number) => {
      if (i > a && a > (fortschritt ?? -1)) setFortschritt(a);
      setAktiv(i);
    },
  ];
}

/**
 * Karte mit Schritten, in allen Modulen gleich: Kopfzeile (Kennung, Name, Kurzinfo, Status) und darunter kompakt oder
 * geführt. Ein Klick auf die Kopfzeile öffnet abgeschlossene Karten kompakt, alle anderen geführt.
 */
export function SchrittKarte(props: {
  id?: string;
  className?: string;
  ansicht: Ansicht;
  setAnsicht: (a: Ansicht) => void;
  /** einmal mit „Fertig“ abgeschlossen */
  fertig: boolean;
  /** Inhalt der Kopfzeile links (Kennung, Name, Kurzinfo) */
  kopf: ReactNode;
  /** Status rechts in der Kopfzeile */
  status?: ReactNode;
  /** Werkzeuge rechts (Kopieren, Löschen …) */
  werkzeug?: ReactNode;
  /** false: die Karte lässt sich nicht zuklappen (einzige Karte eines Moduls) */
  zuklappbar?: boolean;
  kompakt: ReactNode;
  gefuehrt: ReactNode;
}) {
  const { ansicht, fertig } = props;
  const zuklappbar = props.zuklappbar !== false;
  const offen = ansicht !== 'zu';
  return (
    <section id={props.id} className={['card fold qs schrittkarte', ansicht, props.className, zuklappbar ? '' : 'fest'].filter(Boolean).join(' ')}>
      <div className="fold-head-row">
        <button
          className="fold-head"
          aria-expanded={offen}
          onClick={() => {
            if (offen) {
              if (zuklappbar) props.setAnsicht('zu');
            } else props.setAnsicht(fertig ? 'kompakt' : 'bearbeiten');
          }}
        >
          {zuklappbar && (
            <span className="chevron" aria-hidden>
              ▸
            </span>
          )}
          {props.kopf}
        </button>
        <div className="qs-status">
          {props.status}
          {ansicht === 'bearbeiten' ? (
            fertig && (
              <button onClick={() => props.setAnsicht('kompakt')} title="Nur die Eingabefelder, ohne Erklärungen">
                Kompakt
              </button>
            )
          ) : (
            <button className={fertig ? undefined : 'primary'} onClick={() => props.setAnsicht('bearbeiten')} title="Schritt für Schritt mit Erklärungen">
              Schritte
            </button>
          )}
          {props.werkzeug}
        </div>
      </div>
      {ansicht === 'kompakt' && <div className="fold-body kompakt-body">{props.kompakt}</div>}
      {ansicht === 'bearbeiten' && <div className="fold-body">{props.gefuehrt}</div>}
    </section>
  );
}
