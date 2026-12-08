/**
 * Lastfaktoren (Anwendungsfaktor K_A und Faktor für die Maximalbelastung), in allen Modulen gleich:
 * eigene Eingabe mit gleicher Hilfe und Tabelle oder übernommen aus dem Entwurf.
 */
import { fmt } from './format';
import { Hilfe } from './help';
import { href } from './navigation';
import type { StandardMarke } from './standard';
import { KA_TABELLE } from './tabellen';
import { NumberField, Uebernommen } from './ui';

export interface Faktoren {
  KA: number;
  stossfaktor: number;
}

const KA_LABEL = (
  <>
    Anwendungsfaktor K<sub>A</sub>
  </>
);
const STOSS_LABEL = 'Faktor Maximallast';
const KA_KURZ = (
  <>
    K<sub>A</sub>
  </>
);
const STOSS_KURZ = 'Max.-Faktor';

export const KA_HILFE = (
  <Hilfe
    was="Faktor für Stöße und Ungleichförmigkeit von Antrieb und Arbeitsmaschine."
    woher="Aufgabenstellung oder Tabelle (Etikett TAB. am Feld)."
    wofuer={<>Eingegeben werden Nennlasten; gerechnet wird mit K<sub>A</sub>·Nennlast.</>}
  />
);
export const STOSS_HILFE = (
  <Hilfe
    was={<>Seltene Höchstlast (z. B. Anfahren, Blockieren) geteilt durch die K<sub>A</sub>-fache Last.</>}
    woher="Aufgabenstellung; beim Elektromotor etwa Anlauf- zu Nennmoment aus dem Motorkatalog (oft 2 bis 3)."
    wofuer="Statische Nachweise: bleibende Verformung, statische Lagersicherheit, Fließen in Welle-Nabe-Verbindungen."
  />
);

/** Eingabe der Lastfaktoren (eigene Lasten) */
export function Lastfaktoren(props: { werte: Faktoren; onChange: (patch: Partial<Faktoren>) => void; std?: (feld: string, wert: unknown) => StandardMarke | undefined }) {
  const { werte: w, onChange, std } = props;
  return (
    <>
      <NumberField label={KA_LABEL} kurz={KA_KURZ} value={w.KA} min={1} onChange={(KA) => onChange({ KA })} tabelle={KA_TABELLE} standard={std?.('KA', w.KA)} hint={KA_HILFE} />
      <NumberField label={STOSS_LABEL} kurz={STOSS_KURZ} value={w.stossfaktor} min={1} onChange={(stossfaktor) => onChange({ stossfaktor })} standard={std?.('stossfaktor', w.stossfaktor)} hint={STOSS_HILFE} />
    </>
  );
}

/** Lastfaktoren aus dem Entwurf (Lasten aus dem Entwurf übernommen) */
export function LastfaktorenAusEntwurf({ welleId, werte }: { welleId: string; werte: Faktoren }) {
  const h = href(welleId, 'entwurf');
  return (
    <>
      <Uebernommen label={KA_LABEL} kurz={KA_KURZ} wert={fmt(werte.KA)} quelle="Entwurf" href={h} hint={KA_HILFE} />
      <Uebernommen label={STOSS_LABEL} kurz={STOSS_KURZ} wert={fmt(werte.stossfaktor)} quelle="Entwurf" href={h} hint={STOSS_HILFE} />
    </>
  );
}
