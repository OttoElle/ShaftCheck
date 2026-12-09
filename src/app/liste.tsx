import type { ReactNode } from 'react';
import { Icon } from './Icons';

/** Element i um d Plätze verschieben */
export function verschiebe<T>(liste: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= liste.length) return liste;
  const neu = [...liste];
  [neu[i], neu[j]] = [neu[j], neu[i]];
  return neu;
}

/** Kopie von Element i direkt dahinter einfügen */
export function fuegeEin<T>(liste: T[], i: number, neu: T): T[] {
  return [...liste.slice(0, i + 1), neu, ...liste.slice(i + 1)];
}

/** Name einer Kopie: „Zahnrad 1“ → „Zahnrad 1 (Kopie)“ */
export const kopieName = (name: string) => (/\(Kopie\)$/.test(name) ? name : `${name} (Kopie)`);

/**
 * Werkzeuge eines Listenelements, in allen Modulen gleich und in gleicher Reihenfolge: verschieben, einfügen,
 * duplizieren, einklappen, löschen. Nicht übergebene Werkzeuge entfallen.
 */
export function ListenWerkzeug(props: {
  /** Bezeichnung für Tooltips, z. B. „Last“ oder „Abschnitt“ */
  was: string;
  i: number;
  n: number;
  /** Abschnitte der Welle liegen nebeneinander (links/rechts), andere Listen untereinander */
  waagrecht?: boolean;
  onVerschieben?: (d: -1 | 1) => void;
  onEinfuegen?: () => void;
  onDuplizieren?: () => void;
  zu?: boolean;
  onEinklappen?: () => void;
  onLoeschen?: () => void;
}) {
  const { was, i, n } = props;
  return (
    <span className="listen-werkzeug">
      {props.onVerschieben && (
        <>
          <button type="button" onClick={() => props.onVerschieben!(-1)} disabled={i === 0} title={`${was} nach ${props.waagrecht ? 'links' : 'oben'}`}>
            <Icon name={props.waagrecht ? 'left' : 'up'} />
          </button>
          <button type="button" onClick={() => props.onVerschieben!(1)} disabled={i >= n - 1} title={`${was} nach ${props.waagrecht ? 'rechts' : 'unten'}`}>
            <Icon name={props.waagrecht ? 'right' : 'down'} />
          </button>
        </>
      )}
      {props.onEinfuegen && (
        <button type="button" onClick={props.onEinfuegen} title={`Neuen ${was} dahinter einfügen`}>
          <Icon name="plus" />
        </button>
      )}
      {props.onDuplizieren && (
        <button type="button" onClick={props.onDuplizieren} title={`${was} duplizieren`}>
          <Icon name="copy" />
        </button>
      )}
      {props.onEinklappen && (
        <button type="button" className={props.zu ? 'klapp zu' : 'klapp'} onClick={props.onEinklappen} aria-expanded={!props.zu} title={props.zu ? 'Aufklappen' : 'Einklappen'}>
          <Icon name="right" />
        </button>
      )}
      {props.onLoeschen && (
        <button type="button" className="danger" onClick={props.onLoeschen} title={`${was} löschen`}>
          <Icon name="trash" />
        </button>
      )}
    </span>
  );
}

export interface Hinzu {
  key: string;
  label: ReactNode;
  title?: string;
  onClick: () => void;
}

/**
 * Hinzufügen in allen Listen gleich: zuerst Vorschläge aus anderen Modulen (Lasten, Elemente, Kerbstellen),
 * dann die freien Arten.
 */
export function Hinzufuegen(props: {
  vorschlaege?: Hinzu[];
  quelle?: string;
  /** Die Quelle der Vorschläge fehlt (z. B. keine Gestaltung): kurzer Satz und Knopf, der sie anlegt */
  quelleFehlt?: { text: ReactNode; aktion: Hinzu };
  frei: Hinzu[];
}) {
  const v = props.vorschlaege ?? [];
  const knopf = (x: Hinzu, primaer?: boolean) => (
    <button key={x.key} className={primaer ? 'vorschlag' : undefined} title={x.title} onClick={x.onClick}>
      <Icon name="plus" /> {x.label}
    </button>
  );
  return (
    <div className="hinzufuegen">
      {v.length > 0 && (
        <div className="hinzu-zeile">
          <span className="hinzu-titel">{props.quelle ? `Vorschläge ${props.quelle}` : 'Vorschläge'}</span>
          <div className="actions">{v.map((x) => knopf(x, true))}</div>
        </div>
      )}
      {!v.length && props.quelleFehlt && (
        <div className="hinzu-zeile">
          <span className="hinzu-titel">Vorschläge</span>
          <span className="hint">{props.quelleFehlt.text}</span>
          <div className="actions">{knopf(props.quelleFehlt.aktion, true)}</div>
        </div>
      )}
      <div className="hinzu-zeile">
        <span className="hinzu-titel">{v.length ? 'Frei' : 'Hinzufügen'}</span>
        <div className="actions">{props.frei.map((x) => knopf(x))}</div>
      </div>
    </div>
  );
}
