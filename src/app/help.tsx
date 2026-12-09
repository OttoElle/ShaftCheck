import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useKompakt } from './schritte';

/**
 * Erklärungen: Hinweistexte liegen hinter kleinen ⓘ-Symbolen, Diagramme sind anfangs aufgeklappt.
 */

/** ⓘ-Symbol, das einen Hinweis aufklappt */
/** ausTab: nicht in der Tab-Reihenfolge (ⓘ an Eingabefeldern, damit Tab von Feld zu Feld springt) */
export function InfoButton({ open, onClick, ausTab }: { open: boolean; onClick: () => void; ausTab?: boolean }) {
  return (
    <button type="button" tabIndex={ausTab ? -1 : undefined} className={open ? 'info-btn open' : 'info-btn'} aria-expanded={open} aria-label="Erklärung anzeigen" title="Erklärung" onClick={onClick}>
      i
    </button>
  );
}

/** Auf/zu-Zustand eines ⓘ: schließt sich, sobald außerhalb des Bereichs (ref) geklickt wird */
export function useInfo<T extends HTMLElement = HTMLDivElement>() {
  const [open, setOpen] = useState(false);
  const [rechts, setRechts] = useState(false);
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    // Hinweis als Einblendung: am rechten Rand rechtsbündig, damit er nicht aus dem Fenster ragt
    const r = ref.current?.getBoundingClientRect();
    if (r) setRechts(r.left + 380 > window.innerWidth - 16);
    const zu = (ev: MouseEvent) => {
      if (ref.current && !ref.current.contains(ev.target as Node)) setOpen(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === 'Escape' && setOpen(false);
    document.addEventListener('click', zu);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('click', zu);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return { open, rechts, toggle: () => setOpen((o) => !o), ref };
}

/** Erklärtext hinter einem ⓘ */
export function Explain({ title, children }: { title?: ReactNode; children: ReactNode }) {
  const { open, toggle, ref } = useInfo();
  if (useKompakt()) return null;
  return (
    <div className="explain-compact" ref={ref}>
      <InfoButton open={open} onClick={toggle} />
      {title && (
        <span className="muted explain-titel" onClick={toggle}>
          {' '}
          {title}
        </span>
      )}
      {open && <div className="explain">{children}</div>}
    </div>
  );
}

/** ⓘ mit Einblendung, für Erklärungen außerhalb eines Eingabefelds (z. B. in Listenzeilen) */
export function InfoPop({ children }: { children: ReactNode }) {
  const { open, rechts, toggle, ref } = useInfo<HTMLSpanElement>();
  return (
    <span className="info-pop" ref={ref}>
      <InfoButton open={open} onClick={toggle} />
      {open && <div className={rechts ? 'hint pop rechts' : 'hint pop'}>{children}</div>}
    </span>
  );
}

/** Aufklappbarer Bereich (z. B. Diagramme), anfangs offen; zu = anfangs zugeklappt */
export function Collapsible({ summary, children, zu }: { summary: ReactNode; children: ReactNode; zu?: boolean }) {
  if (useKompakt()) return null;
  return (
    <details className="collapsible" open={!zu}>
      <summary>{summary}</summary>
      <div className="collapsible-body">{children}</div>
    </details>
  );
}

/**
 * Einheitliche Erklärung eines Eingabewerts hinter dem ⓘ: was gemeint ist, woher man den Wert bekommt und wofür das Tool
 * ihn braucht. Jede Zeile ist optional und soll ein kurzer Satz bleiben.
 */
export function Hilfe(props: { was?: ReactNode; woher?: ReactNode; wofuer?: ReactNode }) {
  return (
    <dl className="hilfe">
      {props.was && (
        <>
          <dt>Was</dt>
          <dd>{props.was}</dd>
        </>
      )}
      {props.woher && (
        <>
          <dt>Woher</dt>
          <dd>{props.woher}</dd>
        </>
      )}
      {props.wofuer && (
        <>
          <dt>Wofür</dt>
          <dd>{props.wofuer}</dd>
        </>
      )}
    </dl>
  );
}
