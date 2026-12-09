import { describe, expect, it } from 'vitest';
import { beispielBasis, berechne, betriebFehler, betriebTeil4, ermuedung, kerbstellenStatus, gestaltungGlatteStellen, querschnittAusKerbstelle, vorabAbhilfe, maxInnendurchmesser, diMaxFunktion, querschnittListe, rauheitFuer, entwurfsLasten, gestaltungKerbstellen, importiere, lastFehler, loeseEntwurf, normiere, rechenEingabe, neuerEntwurf, neueWelle, wirksam } from './model';
import { kerbstellen, mindestdurchmesser, type Abschnitt } from '../core';

/** Welle mit unvollständig gespeicherten Feldern */
const v1Projekt = {
  id: 'alt',
  name: 'Zwischenwelle',
  art: 'welle',
  werkstoffName: 'C45',
  eigenerWerkstoff: { name: 'eigener Werkstoff', group: 'verguetungsstahl', sigmaB: 700, sigmaS: 500 },
  deff: 60,
  di: 0,
  KV: 1,
  hardLayer: false,
  Smin: 1.2,
  querschnitte: [
    {
      id: 'q1',
      name: 'Lagersitz',
      x: 42.5,
      d: 45,
      notch: { kind: 'absatz', D: 55, r: 2 },
      oberflaeche: { Rz: 6.3 },
      lasten: {
        F: { verlauf: 'keine', wert: 0, mittel: 0, amplitude: 0 },
        Mb: { verlauf: 'umlaufend', wert: 250, mittel: 0, amplitude: 0 },
        Mt: { verlauf: 'statisch', wert: 400, mittel: 0, amplitude: 0 },
      },
      stossfaktor: 1.5,
      lastfall: 2,
    },
    { id: 'q2', name: 'Nut', d: 40, notch: { kind: 'passfeder', anzahl: 1 } },
  ],
  geaendert: '2026-11-29T10:00:00.000Z',
};

describe('Speichern und Laden', () => {
  it('ergänzt fehlende Felder und behält alle gespeicherten Werte', () => {
    const p = normiere(v1Projekt);
    expect(p.name).toBe('Zwischenwelle');
    expect(p.werkstoffName).toBe('C45');
    const [q1, q2] = p.querschnitte;
    expect(q1.x).toBe(42.5);
    expect(q1.d).toBe(45);
    expect(q1.lasten.Mt.wert).toBe(400);
    expect(q1.stossfaktor).toBe(1.5);
    expect(q1.lastQuelle).toBe('eigen');
    expect(q2.notch).toEqual({ kind: 'passfeder', anzahl: 1 });
    expect(q2.oberflaeche.Rz).toBeGreaterThan(0);
    expect(q2.lasten.Mb.verlauf).toBe('umlaufend');
  });

  it('lässt vollständige Wellen unverändert', () => {
    const p = beispielBasis();
    expect(normiere(JSON.parse(JSON.stringify(p)))).toEqual(JSON.parse(JSON.stringify(p)));
  });

  it('importiert eigene Dateien und lehnt ältere und fremde ab', () => {
    const p = importiere(JSON.stringify({ format: 'shaftcheck', version: 3, projekt: v1Projekt }));
    expect(p.id).not.toBe('alt');
    expect(p.querschnitte[0].x).toBe(42.5);
    expect(() => importiere(JSON.stringify({ format: 'din743-rechner', version: 1, projekt: v1Projekt }))).toThrow(/älteren Version/);
    expect(() => importiere('{"foo":1}')).toThrow();
  });
});

describe('Lasten aus dem Entwurf', () => {
  const p = {
    ...normiere(v1Projekt),
    entwurf: {
      xA: 0,
      xB: 200,
      festlager: 'A' as const,
      KA: 1.5,
      stossfaktor: 2,
      umlaufend: true,
      SD: 4,
      lasten: [
        { id: 'k', art: 'moment' as const, name: 'Kupplung', x: -50, T: 100, zeit: 'schwellend' as const },
        { id: 'f', art: 'kraft' as const, name: 'Kraft', x: 100, Fy: 1000, Fz: 0, Fa: 0, r: 0, phi: 0 },
        { id: 'm', art: 'moment' as const, name: 'Abtrieb', x: 100, T: -100, zeit: 'schwellend' as const },
      ],
    },
  };

  it('liest die Nennwerte Mb, Mt und F an der Stelle x ab und gibt KA mit', () => {
    const r = entwurfsLasten(p, 50);
    if ('fehler' in r) throw new Error(r.fehler);
    expect(r.lasten.Mb.verlauf).toBe('umlaufend');
    expect(r.lasten.Mb.wert).toBeCloseTo(25, 6);
    expect(r.lasten.Mt).toMatchObject({ verlauf: 'schwellend' });
    expect(r.lasten.Mt.wert).toBeCloseTo(100, 6); // schwellend: Höchstwert 100
    expect(r.KA).toBe(1.5);
    expect(r.lasten.F.verlauf).toBe('keine');
    expect(r.stossfaktor).toBe(2);
  });

  it('nutzt die Entwurfslasten nur bei gewählter Herkunft und meldet fehlendes x', () => {
    const q = { ...p.querschnitte[0], lastQuelle: 'entwurf' as const, x: 50 };
    expect(wirksam(p, q).lasten.Mb.wert).toBeCloseTo(25, 6);
    expect(wirksam(p, q).KA).toBe(1.5);
    // gerechnet wird mit KA · Nennwert
    expect(rechenEingabe(p, q).loads.Mb.a).toBeCloseTo(37.5, 6);
    expect(wirksam(p, { ...q, lastQuelle: 'eigen' }).lasten.Mb.wert).toBe(250);
    expect(rechenEingabe(p, { ...q, lastQuelle: 'eigen', KA: 1.2 }).loads.Mb.a).toBeCloseTo(300, 6);
    expect(lastFehler(p, { ...q, x: undefined })).toMatch(/Lage x/);
    // ohne Entwurf gelten die eigenen Werte
    expect(wirksam({ ...p, entwurf: undefined }, q).lasten.Mb.wert).toBe(250);
    expect(lastFehler({ ...p, entwurf: undefined }, q)).toBeUndefined();
  });
});

describe('Zeitverlauf der Entwurfslasten', () => {
  const basis = normiere(v1Projekt);
  const projekt = (zeitKurbel: 'statisch' | 'wechselnd', umlaufend = true) => ({
    ...basis,
    entwurf: {
      xA: 0,
      xB: 200,
      festlager: 'A' as const,
      KA: 1,
      stossfaktor: 1,
      umlaufend,
      SD: 4,
      lasten: [
        // Kurbel: konstante senkrechte Kraft, wechselndes Drehmoment
        { id: 'f', art: 'kraft' as const, name: 'Kurbelkraft', x: 100, Fy: 2000, Fz: 0, Fa: 0, r: 0, phi: 0 },
        { id: 't', art: 'moment' as const, name: 'Kurbelmoment', x: 100, T: 300, zeit: zeitKurbel },
        { id: 'a', art: 'moment' as const, name: 'Abtrieb', x: 250, T: -300, zeit: zeitKurbel },
      ],
    },
  });

  it('Kurbel: Umlaufbiegung aus konstanter Kraft, rein wechselndes Drehmoment', () => {
    const r = entwurfsLasten(projekt('wechselnd'), 150);
    if ('fehler' in r) throw new Error(r.fehler);
    expect(r.lasten.Mb.verlauf).toBe('umlaufend');
    expect(r.lasten.Mb.wert).toBeCloseTo(50, 6); // 1000 N Lagerkraft · 50 mm
    expect(r.lasten.Mt.verlauf).toBe('wechselnd');
    expect(r.lasten.Mt.wert).toBeCloseTo(300, 6);
  });

  it('statische Lasten bleiben statisch, stillstehende Achse ohne Umlaufbiegung', () => {
    const r = entwurfsLasten(projekt('statisch', false), 150);
    if ('fehler' in r) throw new Error(r.fehler);
    expect(r.lasten.Mb.verlauf).toBe('statisch');
    expect(r.lasten.Mb.wert).toBeCloseTo(50, 6);
    expect(r.lasten.Mt).toMatchObject({ verlauf: 'statisch' });
  });
});

describe('Zahnrad mit wechselndem Drehmoment', () => {
  it('Radialkraft zeigt in beiden Extremzuständen zur Radmitte', async () => {
    const { einzellasten } = await import('./model');
    const e = {
      xA: 0, xB: 200, festlager: 'A' as const, KA: 1, stossfaktor: 1, umlaufend: true, SD: 4,
      lasten: [{ id: 'z', art: 'zahnrad' as const, name: 'Z', x: 100, d: 100, beta: 0, alphaN: 20, flanke: 'rechts' as const, phi: 0, T: 100, zeit: 'wechselnd' as const }],
    };
    const [plus] = einzellasten(e, '+');
    const [minus] = einzellasten(e, '-');
    expect(plus.Fy).toBeLessThan(0);
    expect(minus.Fy).toBeCloseTo(plus.Fy, 9); // radial unverändert
    expect(minus.Fz).toBeCloseTo(-plus.Fz, 9); // Umfangskraft kehrt um
  });
});

describe('Geometrie aus der Gestaltung', () => {
  const basis = normiere(v1Projekt);
  const entwurf = {
    xA: 20, xB: 220, festlager: 'A' as const, KA: 1, stossfaktor: 1, umlaufend: true, SD: 4,
    lasten: [
      { id: 'f', art: 'kraft' as const, name: 'Rad', x: 120, Fy: 2000, Fz: 0, Fa: 0, r: 0, phi: 0 },
      { id: 'm1', art: 'moment' as const, name: 'An', x: 0, T: 200 },
      { id: 'm2', art: 'moment' as const, name: 'Ab', x: 120, T: -200 },
    ],
  };

  it('eine neue Gestaltung beginnt mit dem linken Wellenende, mindestens so dick wie d′', async () => {
    const { neueGestaltung, dStrichFunktion } = await import('./model');
    const p = { ...basis, entwurf };
    const g = neueGestaltung(p);
    expect(g.abschnitte).toHaveLength(1);
    expect(g.abschnitte[0].art).toBe('wellenende');
    const ds = dStrichFunktion(p)!;
    for (let x = 20; x <= 220; x += 10) expect(g.abschnitte[0].d).toBeGreaterThanOrEqual(ds(x) - 1e-6);
  });

  it('verknüpfter Querschnitt übernimmt d, Kerbe und x und die Lasten an dieser Stelle', async () => {
    const { gestaltungKerbstellen } = await import('./model');
    const p = { ...basis, entwurf, gestaltung: beispielBasis().gestaltung };
    const k = gestaltungKerbstellen(p).find((kk) => kk.notch.kind === 'passfeder')!;
    const q = { ...basis.querschnitte[0], geoQuelle: 'gestaltung' as const, kerbstelle: k.id, lastQuelle: 'entwurf' as const, d: 1, x: 0 };
    const w = wirksam(p, q);
    expect(w.d).toBe(k.d);
    expect(w.notch).toEqual(k.notch);
    expect(w.x).toBe(k.x);
    const l = entwurfsLasten(p, k.x);
    if ('fehler' in l) throw new Error(l.fehler);
    expect(w.lasten.Mb.wert).toBeCloseTo(l.lasten.Mb.wert, 9);
  });

  it('Passfedernuten mit Lastangriff im Nutbereich werden mit Torsion nachgewiesen (Zahnrad und Kupplung)', () => {
    const p = beispielBasis();
    const nuten = gestaltungKerbstellen(p).filter((kk) => kk.notch.kind === 'passfeder');
    expect(nuten).toHaveLength(2);
    for (const k of nuten) {
      const l = entwurfsLasten(p, k.x);
      if ('fehler' in l) throw new Error(l.fehler);
      expect(Math.abs(l.schnitt.T)).toBeCloseTo(200, 6);
    }
    // Ritzel bei x = 200 liegt in der Nut 185 … 215: maßgebend ist der Lastangriffspunkt selbst (größtes M_b mit vollem T)
    expect(nuten[1].x).toBeCloseTo(200, 6);
  });

  it('meldet eine verlorene Kerbstelle und ignoriert die Verknüpfung ohne Gestaltung', async () => {
    const { neueGestaltung, geoFehler } = await import('./model');
    const p = { ...basis, gestaltung: neueGestaltung(basis) };
    const q = { ...basis.querschnitte[0], geoQuelle: 'gestaltung' as const, kerbstelle: 'gibt-es-nicht' };
    expect(geoFehler(p, q)).toMatch(/nicht mehr/);
    expect(geoFehler(basis, q)).toBeUndefined();
    expect(wirksam(basis, q).d).toBe(q.d);
  });
});

describe('Gewinde im Nachweis', () => {
  it('verknüpfter Querschnitt am Gewindegrund lässt sich berechnen', async () => {
    const { berechne } = await import('./model');
    const basis = normiere(v1Projekt);
    const p = {
      ...basis,
      gestaltung: {
        abschnitte: [
          { id: 'g', art: 'gewinde' as const, name: 'Gewinde', d: 30, l: 20, elemente: [], uebergang: { kind: 'absatz' as const, r: 1 }, gewinde: { P: 1.5, laengsnut: false } },
          { id: 'l', art: 'lagersitz' as const, name: 'Lager', d: 35, l: 20, elemente: [], uebergang: { kind: 'absatz' as const, r: 1 } },
        ],
      },
    };
    const q = { ...basis.querschnitte[0], geoQuelle: 'gestaltung' as const, kerbstelle: 'g:gewinde' };
    const r = berechne(p, q);
    expect(r.result?.SD).toBeGreaterThan(0);
  });
});

describe('Referenz: Abtriebswelle mit Kurbeln (Konstruktionsübung)', () => {
  // Kurbelkräfte konstant und senkrecht, Rad mit wechselndem Drehmoment (T ~ cos φ), Eingriff waagerecht.
  // x ab Kurbel 1: Kurbel 1 bei 0, Lager A bei 120, Rad bei 276, Lager B bei 350, Kurbel 2 bei 470.
  const entwurf = (T: number) => ({
    xA: 120, xB: 350, festlager: 'B' as const, KA: 1, stossfaktor: 1, umlaufend: true, SD: 4,
    lasten: [
      { id: 'k1', art: 'kraft' as const, name: 'Kurbel 1', x: 0, Fy: -52630, Fz: 0, Fa: 0, r: 0, phi: 0 },
      { id: 'k2', art: 'kraft' as const, name: 'Kurbel 2', x: 470, Fy: -52630, Fz: 0, Fa: 0, r: 0, phi: 0 },
      { id: 'rad', art: 'zahnrad' as const, name: 'Rad', x: 276, d: 761, beta: 0, alphaN: 20, flanke: 'rechts' as const, phi: 90, T, zeit: 'wechselnd' as const },
      { id: 't1', art: 'moment' as const, name: 'Kurbel 1', x: 0, T: -T / 2, zeit: 'wechselnd' as const },
      { id: 't2', art: 'moment' as const, name: 'Kurbel 2', x: 470, T: -T / 2, zeit: 'wechselnd' as const },
    ],
  });
  const kN = (v: number) => v / 1000;

  it('Lagerkräfte und Biegemomente bei 0°, 90° und 180° wie in der Handrechnung', async () => {
    const { loeseEntwurf } = await import('./model');
    const l = loeseEntwurf(entwurf(75785)).ergebnis!;
    // welche Lage φ = 0° entspricht, hängt vom Vorzeichen ab: 0° ist die Lage, in der Ft nach unten zeigt (A_y groß)
    const [l0, l180] = l.spitze.lager.A.radial > l.minus.lager.A.radial ? [l.spitze, l.minus] : [l.minus, l.spitze];
    expect(kN(l0.lager.A.radial)).toBeCloseTo(119.02, 1);
    expect(kN(l0.lager.B.radial)).toBeCloseTo(194.05, 1);
    expect(kN(l180.lager.A.radial)).toBeCloseTo(25.98, 1);
    expect(kN(l180.lager.B.radial)).toBeCloseTo(96.01, 1);
    expect(l0.amStelle(276).Mb / 1).toBeCloseTo(5176, -1);
    expect(l180.amStelle(276).Mb).toBeCloseTo(16713, -1);
    expect(l0.amStelle(120).Mb).toBeCloseTo(6315, -1);
    expect(l180.amStelle(350).Mb).toBeCloseTo(6315, -1);
    expect(Math.abs(l0.amStelle(200).T)).toBeCloseTo(37892.5, 0);
    // 90°: Drehmoment und Zahnkräfte null, nur die Kurbelkräfte
    const l90 = loeseEntwurf(entwurf(0)).ergebnis!.spitze;
    expect(kN(l90.lager.A.radial)).toBeCloseTo(52.63, 2);
    expect(kN(l90.lager.B.radial)).toBeCloseTo(52.63, 2);
    expect(l90.amStelle(276).Mb).toBeCloseTo(6315, -1);
  });

  it('Eingabe in der 0°- oder der 180°-Lage liefert dieselben Nachweislasten und denselben Richtdurchmesser', async () => {
    const { entwurfsLasten, richtdurchmesser, alpha0An, loeseEntwurf } = await import('./model');
    const basis = normiere(v1Projekt);
    const ergebnisse = [75785, -75785].map((T) => {
      const e = entwurf(T);
      const p = { ...basis, entwurf: e };
      const r = entwurfsLasten(p, 276);
      if ('fehler' in r) throw new Error(r.fehler);
      const l = loeseEntwurf(e).ergebnis!;
      const a0 = alpha0An(e, l, 276);
      const d = Math.max(richtdurchmesser(p, e, l.spitze.amStelle(276), a0), richtdurchmesser(p, e, l.minus.amStelle(276), a0));
      return { Mb: r.lasten.Mb.wert, Mt: r.lasten.Mt, d };
    });
    expect(ergebnisse[0].Mb).toBeCloseTo(16713, -1);
    expect(ergebnisse[1].Mb).toBeCloseTo(ergebnisse[0].Mb, 6);
    expect(ergebnisse[1].d).toBeCloseTo(ergebnisse[0].d, 6);
    expect(Math.abs(ergebnisse[1].Mt.wert)).toBeCloseTo(Math.abs(ergebnisse[0].Mt.wert), 6);
  });
});

describe('Zwischenspeicher', () => {
  it('gleicher Entwurf liefert dasselbe Ergebnis, geänderter Entwurf wird neu gelöst', () => {
    const e = beispielBasis().entwurf!;
    expect(loeseEntwurf(e)).toBe(loeseEntwurf(e));
    const e2 = { ...e, xB: e.xB + 10 };
    expect(loeseEntwurf(e2)).not.toBe(loeseEntwurf(e));
    expect(loeseEntwurf(e2).ergebnis!.spitze.lager.B.radial).not.toBeCloseTo(loeseEntwurf(e).ergebnis!.spitze.lager.B.radial, 6);
  });
  it('Kerbstellen folgen Änderungen an Gestaltung und Entwurf', () => {
    const b = beispielBasis();
    const p = { ...neueWelle(), entwurf: b.entwurf!, gestaltung: b.gestaltung! };
    const ks = gestaltungKerbstellen(p);
    expect(gestaltungKerbstellen({ ...p })).toBe(ks);
    expect(gestaltungKerbstellen({ ...p, entwurf: { ...p.entwurf!, xA: p.entwurf!.xA + 5 } })).not.toBe(ks);
    expect(gestaltungKerbstellen({ ...p, gestaltung: { ...p.gestaltung, abschnitte: p.gestaltung.abschnitte.slice(1) } })).not.toBe(ks);
  });
});

describe('Neue Projekte und Beispiel', () => {
  it('ein neuer Entwurf hat keine Lasten', () => {
    expect(neuerEntwurf().lasten).toHaveLength(0);
  });
  it('das Beispielprojekt hat Entwurf, Gestaltung und einen verknüpften Querschnitt, der rechnet', () => {
    const p = beispielBasis();
    expect(p.entwurf!.lasten.length).toBeGreaterThan(0);
    expect(p.gestaltung!.abschnitte.length).toBeGreaterThan(0);
    expect(p.querschnitte).toHaveLength(1);
    const w = wirksam(p, p.querschnitte[0]);
    expect(w.d).toBeGreaterThan(0);
  });
  it('Übergänge am Lagersitz bekommen kleine Radien', () => {
    const p = beispielBasis();
    const ab = p.gestaltung!.abschnitte;
    ab.forEach((a, i) => {
      const n = ab[i + 1];
      if (n && (a.art === 'lagersitz' || n.art === 'lagersitz')) expect(a.uebergang.r).toBeLessThanOrEqual(2);
    });
  });
});

describe('Rauheit nach Art', () => {
  it('Übergang nimmt den kleineren Abschnitt, Elemente ihren eigenen', () => {
    const mk = (id: string, art: Abschnitt['art'], d: number): Abschnitt => ({ id, art, name: id, d, l: 20, elemente: [], uebergang: { kind: 'absatz', r: 1 } });
    const ab = [mk('a', 'lagersitz', 40), mk('b', 'zylinder', 50), mk('c', 'dichtung', 45)];
    const ks = kerbstellen(ab);
    expect(rauheitFuer(ab, ks.find((k) => k.id === 'a:uebergang')!)).toBe(3.2);
    expect(rauheitFuer(ab, ks.find((k) => k.id === 'b:uebergang')!)).toBe(3.2);
    expect(rauheitFuer([mk('a', 'zylinder', 40), mk('b', 'zylinder', 50)], kerbstellen([mk('a', 'zylinder', 40), mk('b', 'zylinder', 50)])[0])).toBe(16);
  });
});

describe('Querschnittsliste und Kerbstellen-Status', () => {
  it('verknüpfte Querschnitte tragen die K-Nummer, freie Q; Sortierung nach x; Name folgt der Kerbstelle', () => {
    const p0 = beispielBasis();
    const ks = gestaltungKerbstellen(p0);
    const frei = { ...neueWelle().querschnitte[0], ...p0.querschnitte[0], id: 'frei', geoQuelle: 'eigen' as const, kerbstelle: undefined, x: 1 };
    const p = { ...p0, querschnitte: [...p0.querschnitte, frei] };
    const liste = querschnittListe(p);
    expect(liste[0].kennung).toBe('Q1');
    const k = liste[1];
    expect(k.kennung).toBe(`K${ks.findIndex((x) => x.id === p0.querschnitte[0].kerbstelle) + 1}`);
    expect(k.w.name).toBe(ks.find((x) => x.id === p0.querschnitte[0].kerbstelle)!.name);
    const eigen = { ...p, querschnitte: [{ ...p0.querschnitte[0], name: 'Mein Name', eigenerName: true }] };
    expect(querschnittListe(eigen)[0].w.name).toBe('Mein Name');
  });
  it('Status: angelegt, sonst vorläufige Sicherheit', () => {
    const p = beispielBasis();
    const st = kerbstellenStatus(p);
    expect(st.filter((s) => s.status === 'angelegt')).toHaveLength(1);
    expect(st.filter((s) => s.status !== 'angelegt').every((s) => s.s === undefined || s.s > 0)).toBe(true);
    const streng = { ...p, nachweis: { ...p.nachweis, Smin: 50 } };
    expect(kerbstellenStatus(streng).some((s) => s.status === 'nicht')).toBe(true);
    const knapp = { ...p, nachweis: { ...p.nachweis, Smin: Math.min(...st.filter((s) => s.s !== undefined).map((s) => s.s!)) / 1.2 } };
    expect(kerbstellenStatus(knapp).some((s) => s.status === 'kritisch')).toBe(true);
  });
  it('glatte Stellen: immer gerechnet, aufgeführt nur wenn knapp; Querschnitt daran trägt G', () => {
    const p = beispielBasis();
    const alle = gestaltungGlatteStellen(p);
    expect(alle.length).toBeGreaterThan(0);
    expect(alle.every((k) => k.notch.kind === 'none' && k.art === 'glatt')).toBe(true);
    // mit üblichem S_min ist im Beispiel keine glatte Stelle knapp
    expect(kerbstellenStatus(p).some((s) => s.k.art === 'glatt')).toBe(false);
    const streng = { ...p, nachweis: { ...p.nachweis, Smin: 50 } };
    const g = kerbstellenStatus(streng).filter((s) => s.k.art === 'glatt');
    expect(g.length).toBe(alle.length);
    expect(g.every((s) => s.kennung.startsWith('G') && s.status === 'nicht')).toBe(true);
    const q = querschnittAusKerbstelle(p, alle[0], 9);
    const mit = { ...p, querschnitte: [...p.querschnitte, q] };
    expect(querschnittListe(mit).find((x) => x.q.id === q.id)?.kennung).toBe('G1');
    expect(kerbstellenStatus(mit).find((s) => s.k.id === alle[0].id)?.status).toBe('angelegt');
  });
  it('Abhilfe: der vorgeschlagene Durchmesser erreicht S_min', () => {
    const p = beispielBasis();
    const st0 = kerbstellenStatus(p).filter((s) => s.s !== undefined);
    const m = st0.reduce((a, b) => (b.s! < a.s! ? b : a));
    const streng = { ...p, nachweis: { ...p.nachweis, Smin: m.s! * 1.3 } };
    const st = kerbstellenStatus(streng).find((s) => s.k.id === m.k.id)!;
    const h = vorabAbhilfe(streng, st);
    expect(h.d).toBeGreaterThan(st.k.d);
    const q = { ...querschnittAusKerbstelle(streng, { ...st.k, d: h.d!, notch: 'D' in st.k.notch ? { ...st.k.notch, D: st.k.notch.D + h.d! - st.k.d } : st.k.notch }, 1), geoQuelle: 'eigen' as const, kerbstelle: undefined, di: st.k.di };
    const r = berechne(streng, q).result!;
    expect(Math.min(ermuedung(r).S, r.SF)).toBeGreaterThanOrEqual(streng.nachweis.Smin * (1 - 1e-6));
  });
  it('di′max ist die Umkehrung von d′', () => {
    const d = mindestdurchmesser(800, 60, 0.5);
    expect(maxInnendurchmesser(800, 60, d)).toBeCloseTo(0.5 * d, 6);
    expect(maxInnendurchmesser(800, 60, mindestdurchmesser(800, 60) * 0.99)).toBe(0);
    const p = beispielBasis();
    expect(diMaxFunktion(p)!(100)).toBeGreaterThan(0);
  });
});

describe('Betrieb nach DIN 743-4', () => {
  const mit = (p: ReturnType<typeof beispielBasis>, patch: Partial<ReturnType<typeof beispielBasis>['nachweis']>) => ({ ...p, nachweis: { ...p.nachweis, ermuedung: 'teil4' as const, ...patch } });
  it('Lastspielzahl aus Drehzahl und Lebensdauer der Grunddaten, Kollektivanteile werden zu Lastspielen', () => {
    const p = { ...mit(beispielBasis(), {}), drehzahl: 100, Lh: 1000, lastkollektiv: [{ faktor: 1, anteil: 1 }, { faktor: 0.5, anteil: 3 }] };
    const b = betriebTeil4(p)!;
    expect(b.NL).toBe(6e6);
    expect(b.art).toBe('kollektiv');
    expect(b.stufen.map((s) => s.n)).toEqual([1.5e6, 4.5e6]);
    expect(betriebTeil4({ ...p, nachweis: { ...p.nachweis, ermuedung: 'teil1' } })).toBeUndefined();
    expect(betriebFehler({ ...p, drehzahl: undefined })).toMatch(/Drehzahl/);
  });
  it('Kollektiv mindert die Sicherheit nicht unter Teil 1 bei Σn ≥ ND, Zeitfestigkeit erhöht sie', () => {
    const p0 = beispielBasis();
    const q = p0.querschnitte[0];
    const teil1 = berechne(p0, q).result!;
    const koll = berechne({ ...mit(p0, { NLQuelle: 'eigen', NL: 1e4 + 1e8 }), lastkollektiv: [{ faktor: 1, anteil: 1e4 }, { faktor: 0.5, anteil: 1e8 }] }, q).result!;
    expect(koll.teil4!.S).toBeGreaterThan(teil1.SD);
    expect(ermuedung(koll).S).toBe(koll.teil4!.S);
    const zeit = berechne(mit(p0, { NLQuelle: 'eigen', NL: 1e5 }), q).result!;
    expect(zeit.teil4!.S).toBeGreaterThan(teil1.SD);
    expect(ermuedung(zeit).ref).toBe('DIN 743-4, Gl. (15)');
  });
  it('leeres Kollektiv ist ein Eingabefehler', () => {
    const p0 = beispielBasis();
    const r = berechne({ ...mit(p0, { NLQuelle: 'eigen', NL: 1e6 }), lastkollektiv: [] }, p0.querschnitte[0]);
    expect(r.fehler).toMatch(/Lastkollektiv/);
  });
});

describe('Drehmomente ausgleichen', () => {
  it('die gewählte Last übernimmt den Rest (Moment und Zahnrad)', async () => {
    const { momentAusgleichen } = await import('./model');
    const e0 = beispielBasis().entwurf!;
    const e = { ...e0, lasten: e0.lasten.map((l) => (l.art === 'moment' ? { ...l, T: 400 } : l)) };
    expect(loeseEntwurf(e).ergebnis!.spitze.restmoment).not.toBeCloseTo(0, 3);
    for (const l of e.lasten) {
      const neu = momentAusgleichen(e, l.id);
      expect(loeseEntwurf(neu).ergebnis!.spitze.restmoment).toBeCloseTo(0, 3);
    }
    const anKupplung = momentAusgleichen(e, e.lasten.find((l) => l.art === 'moment')!.id);
    expect((anKupplung.lasten.find((l) => l.art === 'moment') as { T: number }).T).toBeCloseTo(200, 6);
  });
});
