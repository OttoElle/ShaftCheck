# ShaftCheck

Web-App für den Festigkeitsnachweis von Wellen und Achsen nach **DIN 743-1 bis -3** (Ausgaben 2012-12 bzw. 2024-07).
Online: https://ottoelle.github.io/ShaftCheck/

Gedacht für Studium und Konstruktionsübungen. Jede Welle oder Achse hat Grunddaten und wird in Modulen bearbeitet
(Navigation: Wellen → Welle → Modul). Die optionalen Module lassen sich in beliebiger Reihenfolge anlegen; was ein Modul
von einem anderen übernimmt, ist im Feld gekennzeichnet.

| Modul | Inhalt |
| --- | --- |
| **Grunddaten** | Bauteilart, Werkstoff, Hohlwelle, deff, Randschicht, Betriebsdaten |
| **Entwurf** (optional) | Lagerstellen, Zahnräder, Kräfte und Momente mit zeitlichem Verlauf; Lagerkräfte, Schnittgrößenverläufe und Richtdurchmesser d′ nach Roloff/Matek |
| **Lagerung** (optional) | Wälzlager A und B: Lebensdauer (DIN ISO 281) und statische Tragsicherheit (DIN ISO 76) |
| **Verbindungen** (optional) | Welle-Nabe-Verbindungen: Passfeder (DIN 6892), Pressverband (DIN 7190-1), Profilwelle |
| **Gestaltung** (optional) | Wellenabsätze mit Passfedern, Pressverbänden, Sicherungsringnuten, Querbohrungen, Gewinden und Bohrungen; daraus Kontur, Kerbstellen, glatte Stellen und Gestaltungshinweise; vorläufige Sicherheiten S_D/S_F je Stelle mit Entwurfslasten und Standardwerten (mit nötigem d bzw. r), Richtwerte d′ und di′max; Radial-Wellendichtringe (DIN 3760); Fasen und Radien an Außenkanten; Export als STEP (AP242, mm) oder STL |
| **Verformung** (optional) | Biegelinie, Durchbiegung und Neigung in den Lagern, Verdrehwinkel, biegekritische Drehzahl (Rayleigh) mit Zusatzmassen; Kontur aus der Gestaltung, Lager und Lasten aus dem Entwurf |
| **Spezifikation** (optional) | Toleranzlandkarte für die Zeichnung: je Eigenschaft der Welle, ob eine Funktion eine Einzelangabe verlangt oder welche Abweichung die Allgemeintoleranz (ISO 22081 oder ISO 2768) zulässt; Bezüge A–B und C aus den Lagersitzen; Vorschläge für Passungen, Form-, Lauf- und Nuttoleranzen aus Lagerung, Welle-Nabe-Verbindung und RWDR; jeder Abschnitt in Schritten (Maß, Form, Lage, Oberfläche, Elemente) mit Skizze der aktuellen Angabe; Beispiel einer realen Form im Form-Schritt |
| **Nachweis** | beliebig viele kritische Querschnitte, Schritt für Schritt nach DIN 743-1 bis -4; Geometrie aus der Gestaltung und Lasten aus dem Entwurf lassen sich übernehmen |

Dazu kommt ein druckbarer Bericht mit vollständigem Rechengang (PDF über den Browser). Wellen liegen im Browser und
lassen sich als Datei (`.shaftcheck.json`) exportieren und importieren.

### Begriffe im Code

| Oberfläche | Code |
| --- | --- |
| Welle (Liste: Wellen) | Typ `Welle`, `neueWelle()`; Route `#/p/<id>/<modul>` |
| Grunddaten | Felder direkt an `Welle`, Modulschlüssel `grunddaten` |
| Entwurf, Lagerstellen A/B | `Welle.entwurf` (`Entwurf`), Modulschlüssel `entwurf` |
| Lagerung | `Welle.lagerung` (`Lagerauslegung`), Modulschlüssel `lagerung` |
| Verbindungen | `Welle.verbindungen` (`Verbindung[]`), Modulschlüssel `verbindungen` |
| Gestaltung, Abschnitt, Element | `Welle.gestaltung`, `Abschnitt`, `Element` (jeweils mit `id`) |
| Verformung, Zusatzmasse | `Welle.verformung` (`VerformungEinstellungen`), Modulschlüssel `verformung` |
| Spezifikation | `Welle.spezifikation` (`SpezifikationEinstellungen`), Modulschlüssel `spezifikation`; Eigenschaften in `core/gps.ts`, Vorschläge in `app/spezifikationVorschlaege.ts`, Realgestalt in `core/realgestalt.ts`, Schritte in `app/SpezifikationSchritte.tsx` |
| Nachweis, Querschnitt | `Welle.querschnitte` (`Querschnitt[]`), Modulschlüssel `nachweis` |
| Standardwert | `standard` am jeweiligen Objekt (Welle, Entwurf, Lagerauslegung, Verbindung, Verformung, Querschnitt), Pfade relativ zu diesem Objekt |
| Prüfstelle (Lager A, V1, D1, F1, K1/Q1) | `pruefstellen.ts`: Status, maßgebendes Kriterium, Auslastung; Modulkarten, Seiten und Bericht lesen nur diese Liste |

### Gemeinsame Bausteine

Jedes Modul baut aus denselben Teilen, statt eigene Lösungen einzuführen:

| Baustein | Datei | Zweck |
| --- | --- | --- |
| `Uebernommen`, `HerkunftWahl` | `ui.tsx` | Wert aus einem anderen Modul anzeigen bzw. zwischen „aus Modul“ und „eigene Eingabe“ wählen |
| `StandardLeiste`, `markierer` | `ui.tsx`, `standard.ts` | vorbelegte, noch ungeprüfte Werte kennzeichnen und übernehmen |
| `Lastfaktoren`, `LastfaktorenAusEntwurf` | `Lastfaktoren.tsx` | Anwendungsfaktor K_A und Faktor der Maximalbelastung; Lasten werden immer als Nennwerte gespeichert |
| `Kriterium` (`mindestens`, `hoechstens`, `pruefung`) | `kriterien.ts` | Ist, Soll, Auslastung und maßgebendes Kriterium in allen Modulen |
| `Ergebnis`, `KriterienTabelle` | `ergebnis.tsx` | Ergebnisblock in fester Reihenfolge: Kriterien → Befunde → berechnet → Diagramme → Hinweise |
| `Hinweise`, `StatusBadge`, `Auslastung` | `ui.tsx` | Hinweise und Status überall gleich |
| `Hinzufuegen`, `ListenWerkzeug` | `liste.tsx` | Listen: zuerst Vorschläge aus anderen Modulen, dann freie Arten; Werkzeuge je Element |
| `Hilfe` | `help.tsx` | ⓘ-Text jedes Felds nach was / woher / wofür |
| `WellenKontur`, `LagerZeichen`, `KerbTag` | `wellenZeichnung.tsx` | alle Wellenzeichnungen aus denselben Teilen |

> Die Norm selbst ist nicht Teil dieses Repositorys. Für die Anwendung sollte DIN 743 vorliegen.
> Die Ergebnisse ersetzen keine Prüfung durch eine fachkundige Person.

## Rechenkern

| Bereich | Umfang |
| --- | --- |
| DIN 743-1 | Nennspannungen (Voll- und Hohlwelle), Gesamteinflussfaktor, Bauteil-Wechselfestigkeit, Mittelspannungseinfluss für Fall 1 und Fall 2 einschließlich Druckbereich (Anhang A), Sicherheit gegen Dauerbruch, bleibende Verformung und Anriss bei harter Randschicht |
| DIN 743-2 | Formzahlen und Spannungsgefälle für Absatz, Absatz mit Freistich, Rundnut und Querbohrung; Stützzahl; experimentelle Kerbwirkungszahlen für Passfeder, Pressverband, Keil-/Kerbzahn-/Zahnwelle, Spitzkerbe und Rechtecknut (Sicherungsring); K1, K2, K3, KF; eigene Formzahlen oder Kerbwirkungszahlen |
| DIN 743-3 | Wechselfestigkeiten aus σB; Werkstoffkennwerte der Tabellen A.1 bis A.5 |
| Entwurf | Balken auf zwei Lagern (zwei Ebenen, Axialkräfte mit Hebel), Zahnkräfte von Stirnrädern, Vergleichsmoment und Richtdurchmesser |
| Gestaltung | Kontur aus Abschnitten, Übersetzung der Kerbstellen in die Kerbformen der DIN 743-2; Stellen außerhalb des Geltungsbereichs (Gewinde, innere Kerben, dünne Wand, Querbohrung in Hohlwelle, Grenzen der Formzahlgleichungen) erhalten den Status „nicht abgedeckt“ statt „erfüllt“ |
| CAD-Export | Ein gemeinsames Wellenprofil aus Linien und Bögen (`src/core/profil.ts`) speist alle Skizzen und den Export. Der Volumenkörper entsteht im Browser mit [replicad](https://replicad.xyz) und OpenCascade (WebAssembly, LGPL-2.1), das erst beim ersten Export in einem Web Worker nachgeladen wird (`src/app/cad/`). Passfedernuten (Form A, DIN 6885-1) und Querbohrungen werden abgezogen, die Längsnut im Gewinde vereinfacht; Profilwellen fehlen noch |
| Verformung | Biegelinie abgesetzter Wellen in zwei Ebenen (numerische Integration von M/EI), Neigung, Verdrehwinkel, biegekritische Drehzahl nach Rayleigh |
| Spezifikation | Allgemeintoleranzen nach ISO 22081 (Flächenprofil zum Bezugssystem, allgemeines Größenmaß, Regeln D1/D3) mit Werten aus E DIN 2769:2026-09 (Tabellen 1 und 4) oder DIN ISO 2768-1 (Tabellen 1 bis 3), Tolerierungsgrundsatz ISO 8015, Größenmaße und Hüllbedingung nach ISO 14405-1, Bezüge nach ISO 5459, Form- und Lauftoleranzen nach ISO 1101, Wellentoleranzen für Wälzlager nach Roloff/Matek TB 14-8, Passfedernuten nach DIN 6885-1 |

Zeit- und Betriebsfestigkeit (DIN 743-4) mit Lastkollektiv und Miner-Regel ist enthalten. Die Tests rechnen alle drei Beispiele aus DIN 743 Beiblatt 1:2024-07 nach.

```ts
import { berechneQuerschnitt, findMaterial } from './src/core';

const r = berechneQuerschnitt({
  d: 50, di: 0, deff: 50,
  notch: { kind: 'passfeder', anzahl: 1 },
  material: findMaterial('42CrMo4')!,
  surface: { Rz: 12.5, KV: 1, hardLayer: false },
  loads: {
    F: { m: 0, a: 0, max: 0 },
    Mb: { m: 0, a: 1200, max: 1800 },   // Nm
    Mt: { m: 3000, a: 0, max: 4500 },   // Nm
  },
  loadCase: 1,
});
r.SD; // 1,27 Sicherheit gegen Dauerbruch
r.SF; // 2,57 Sicherheit gegen bleibende Verformung
```

Einheiten: Längen in mm, Spannungen in N/mm², Kräfte in N, Momente in Nm.

## Entwicklung

```bash
npm install
npm test        # Tests
npm run lint    # Lint
npm run dev     # Entwicklungsserver
npm run build   # Produktionsbuild
```
