import { useEffect, useMemo, useRef, useState } from 'react';
import { springeZuFeld } from './app/ui';
import { Icon } from './app/Icons';
import { DrehLogo, Logo } from './app/Logo';
import { Explain } from './app/help';
import { Geltungsbereich } from './app/Geltungsbereich';
import { importiere, laden, neueWelle, pflegeStandard, speichern, type Welle } from './app/model';
import { NachweisSeite, WelleSeite } from './app/ProjectView';
import { EntwurfSeite } from './app/EntwurfView';
import { GestaltungSeite } from './app/GestaltungView';
import { href, MODULE, ModulAktionen, ModulKopf, ModulLeiste, WellenListe, WellenSeite, type Modul } from './app/Module';
import { Report } from './app/Report';
import { LagerSeite } from './app/LagerView';
import { VerformungSeite } from './app/VerformungView';
import { SpezifikationSeite } from './app/SpezifikationView';
import { VerbindungenSeite } from './app/VerbindungenView';
import { beispielWelle } from './app/beispiel';

type Route = { pid?: string; modul?: Modul; qid?: string; bericht?: boolean };

/** Navigation über den URL-Hash: #/p/<welle>[/<modul>[/<querschnitt>]] bzw. #/p/<welle>/bericht */
function useRoute(): [Route, (pid?: string) => void] {
  const parse = (): Route => {
    const m = window.location.hash.match(/^#\/p\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?/);
    if (!m) return {};
    const [, pid, teil, rest] = m;
    if (teil === 'bericht') return { pid, bericht: true };
    if (teil === 'q') return { pid, modul: 'nachweis', qid: rest };
    if (teil && MODULE.some((x) => x.key === teil)) return { pid, modul: teil as Modul, qid: rest };
    return { pid };
  };
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (pid?: string) => {
    window.location.hash = pid ? href(pid) : '#/';
  };
  return [route, go];
}

export default function App() {
  const [wellen, setWellen] = useState<Welle[]>(laden);
  const [route, go] = useRoute();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fehler, setFehler] = useState<string>();

  useEffect(() => speichern(wellen), [wellen]);

  const projekt = wellen.find((p) => p.id === route.pid);

  const update = (p: Welle) =>
    setWellen((list) => list.map((x) => (x.id === p.id ? { ...pflegeStandard(x, p), geaendert: new Date().toISOString() } : x)));
  const neu = () => {
    const p = neueWelle(`Welle ${wellen.length + 1}`);
    setWellen([...wellen, p]);
    window.location.hash = href(p.id, 'grunddaten');
  };
  const onImport = async (file: File) => {
    try {
      const p = importiere(await file.text());
      setWellen((list) => [...list, p]);
      setFehler(undefined);
      go(p.id);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="layout">
      <header className={projekt ? 'topbar no-print' : 'topbar gross no-print'}>
        {projekt ? (
          <a className="brand" href="#/">
            <Logo hoehe={28} />
            <span className="brand-sub">Wellen und Achsen</span>
          </a>
        ) : (
          <div className="brand">
            <DrehLogo hoehe={50} />
            <span className="brand-sub">Entwurf, Gestaltung und Festigkeitsnachweis von Wellen und Achsen mit Lagern und Welle-Nabe-Verbindungen</span>
          </div>
        )}
        {projekt && <nav className="crumbs" aria-label="Pfad">
          <span>/</span>
          <a href="#/">Wellen</a>
          <span>/</span>
          <a href={href(projekt.id)} aria-current={!route.modul && !route.bericht ? 'page' : undefined} className={!route.modul && !route.bericht ? 'crumb-aktiv' : undefined}>
            {projekt.name || 'Unbenannt'}
          </a>
          <span className="ml-trenner">/</span>
          {/* dritter Pfadteil = Modulleiste: alle Module mit Status, das offene hervorgehoben */}
          <ModulLeiste p={projekt} aktiv={route.modul} bericht={route.bericht} set={(patch) => update({ ...projekt, ...patch })} />
        </nav>}
      </header>

      <main className="content">
        {projekt && route.bericht ? (
          <Report projekt={projekt} onChange={update} />
        ) : projekt && route.modul ? (
          <ModulInhalt key={projekt.id + route.modul + (route.qid ?? '')} p={projekt} modul={route.modul} qid={route.qid} onChange={update} />
        ) : projekt ? (
          <WellenSeite
            p={projekt}
            set={(patch) => update({ ...projekt, ...patch })}
            onDelete={() => {
              setWellen(wellen.filter((p) => p !== projekt));
              go();
            }}
          />
        ) : (
          <div className="home">
            <section className="intro">
              <div className="actions">
                <button className="primary" onClick={neu}>
                  <Icon name="plus" /> Neue Welle
                </button>
                <button
                  onClick={() => {
                    const p = beispielWelle();
                    setWellen([...wellen, p]);
                    window.location.hash = href(p.id);
                  }}
                  title="Ritzelwelle, in der jedes Modul ausgefüllt ist, zum Ausprobieren"
                >
                  <Icon name="welle" /> Beispiel laden
                </button>
                <button onClick={() => fileRef.current?.click()}>
                  <Icon name="import" /> Datei importieren
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImport(f);
                    e.target.value = '';
                  }}
                />
              </div>
              {fehler && <p className="error">{fehler}</p>}
              {route.pid && (
                <ul className="notes">
                  <li className="warn">
                    Die Welle aus diesem Link ist in diesem Browser nicht gespeichert. Wellen liegen nur im Browser, in dem sie angelegt
                    wurden. Zum Weitergeben dort „Exportieren“ wählen und die Datei hier mit „Datei importieren“ öffnen.
                  </li>
                </ul>
              )}
            </section>
            {wellen.length > 0 ? (
              <>
                <h2 className="liste-titel">Wellen</h2>
                <WellenListe wellen={wellen} onChange={update} onDelete={(p) => setWellen((list) => list.filter((x) => x.id !== p.id))} />
              </>
            ) : (
              <Ablauf />
            )}
            <div className="home-info">
              <Geltungsbereich />
              <Explain title="Wo die Daten liegen">
                Wellen werden nur in diesem Browser gespeichert. Mit „Exportieren“ kannst du sie als Datei sichern oder weitergeben.
              </Explain>
            </div>
          </div>
        )}
      </main>
      <footer className="footer no-print">
        Berechnung nach DIN 743-1 bis -4, DIN ISO 281, DIN ISO 76, DIN 6892, DIN 7190-1 und Roloff/Matek. Ohne Gewähr; die Ergebnisse ersetzen keine
        fachkundige Prüfung.
      </footer>
    </div>
  );
}

/** Leerzustand der Startseite: der Ablauf in drei Schritten, solange noch keine Welle angelegt ist */
function Ablauf() {
  return (
    <ol className="ablauf" aria-label="So funktioniert es">
      <li>
        <span className="nr">1</span>
        <Icon name="welle" size={22} />
        <span>Welle anlegen: Werkstoff und Betrieb</span>
      </li>
      <li>
        <span className="nr">2</span>
        <span className="icons" aria-hidden>
          {MODULE.filter((m) => m.optional).map((m) => <Icon key={m.key} name={m.icon} size={22} />)}
        </span>
        <span>Module nach Bedarf anlegen</span>
      </li>
      <li>
        <span className="nr">3</span>
        <span className="icons" aria-hidden><Icon name="nachweis" size={22} /><Icon name="report" size={22} /></span>
        <span>Querschnitte nachweisen, Bericht drucken</span>
      </li>
    </ol>
  );
}

/** Inhalt einer Modulseite: Kopf mit Pfad zurück zur Welle, darunter nur dieses Modul */
function ModulInhalt({ p, modul, qid, onChange }: { p: Welle; modul: Modul; qid?: string; onChange: (p: Welle) => void }) {
  const set = (patch: Partial<Welle>) => onChange({ ...p, ...patch });
  const fehlt = (modul === 'entwurf' && !p.entwurf) || (modul === 'gestaltung' && !p.gestaltung) || (modul === 'lagerung' && !p.lagerung) || (modul === 'verbindungen' && !p.verbindungen) || (modul === 'verformung' && !p.verformung) || (modul === 'spezifikation' && !p.spezifikation);
  // Stand beim Öffnen, für „Verwerfen“
  const [start] = useState(p);
  const [runde, setRunde] = useState(0);
  // dritter Teil des Pfads: in den übrigen Modulen ein Feld, zu dem gesprungen wird (z. B. …/grunddaten/drehzahl)
  useEffect(() => {
    if (!qid || modul === 'nachweis') return;
    const t = setTimeout(() => springeZuFeld(qid), 80);
    return () => clearTimeout(t);
  }, [qid, modul]);
  const ohneZeit = (x: Welle) => JSON.stringify({ ...x, geaendert: '' });
  const geaendert = useMemo(() => ohneZeit(p) !== ohneZeit(start), [p, start]);
  const aktionen = (
    <ModulAktionen
      p={p}
      geaendert={geaendert}
      onVerwerfen={() => {
        onChange(start);
        setRunde((r) => r + 1);
      }}
    />
  );
  return (
    <div className="project" key={runde}>
      <ModulKopf p={p} m={modul}>{aktionen}</ModulKopf>
      {fehlt ? (
        <p className="hint">Dieses Modul ist für die Welle nicht angelegt. <a href={href(p.id)}>Zur Welle</a></p>
      ) : modul === 'grunddaten' ? (
        <WelleSeite p={p} set={set} />
      ) : modul === 'entwurf' ? (
        <EntwurfSeite p={p} set={set} />
      ) : modul === 'gestaltung' ? (
        <GestaltungSeite
          p={p}
          set={set}
          onQuerschnittAnlegen={(qs) => {
            set({ querschnitte: [...p.querschnitte, ...qs] });
            window.location.hash = href(p.id, 'nachweis', qs[0].id);
          }}
          onQuerschnittOeffnen={(id) => {
            window.location.hash = href(p.id, 'nachweis', id);
          }}
        />
      ) : modul === 'lagerung' ? (
        <LagerSeite p={p} set={set} />
      ) : modul === 'verbindungen' ? (
        <VerbindungenSeite p={p} set={set} />
      ) : modul === 'verformung' ? (
        <VerformungSeite p={p} set={set} />
      ) : modul === 'spezifikation' ? (
        <SpezifikationSeite p={p} set={set} />
      ) : (
        <NachweisSeite projekt={p} onChange={onChange} initialOffen={qid} />
      )}
      <div className="modul-fuss actions">{aktionen}</div>
    </div>
  );
}
