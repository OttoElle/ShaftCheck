import { createContext, useContext, type ReactNode } from 'react';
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
  /** Schritt erledigt (Haken in der Schrittleiste) */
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
  const fertig = schritte.filter((s) => s.fertig).length;
  return (
    <div className="wizard">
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
              <button className={[i === aktiv ? 'active' : '', s.fertig ? 'done' : ''].join(' ')} onClick={() => props.onWahl(i)}>
                <span className="step-nr">{s.fertig ? '✓' : i + 1}</span>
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
