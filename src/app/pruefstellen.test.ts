import { describe, expect, it } from 'vitest';
import { beispielWelle } from './beispiel';
import { grunddatenPruefstellen, offenePruefstellen, pruefstellen, zusammenfassung } from './pruefstellen';
import { neueWelle } from './model';

describe('Prüfstellen', () => {
  it('sammelt Lager, Verbindungen und Querschnitte des Beispiels mit Status und Auslastung', () => {
    const p = beispielWelle();
    const liste = pruefstellen(p);
    expect(liste.filter((x) => x.modul === 'lagerung').map((x) => x.kennung)).toEqual(['Lager A', 'Lager B']);
    expect(liste.filter((x) => x.modul === 'verbindungen').length).toBe(p.verbindungen?.length ?? 0);
    expect(liste.filter((x) => x.modul === 'nachweis').length).toBe(p.querschnitte.length + offenePruefstellen(p).length);
    for (const x of liste) {
      if (x.status === 'unvollstaendig') continue;
      expect(x.auslastung).toBeGreaterThan(0);
      // erfüllt heißt Auslastung höchstens 100 %
      expect(x.status === 'nicht').toBe(x.auslastung! > 1 + 1e-9);
    }
  });

  it('Beispiel ist eine Musterlösung: alles erfüllt, keine offenen Standardwerte, keine offenen knappen Stellen', () => {
    const p = beispielWelle();
    const liste = pruefstellen(p);
    expect(zusammenfassung(liste).status).toBe('erfuellt');
    expect(liste.every((x) => x.offeneStandards === 0)).toBe(true);
    expect(p.verbindungen).toHaveLength(2);
    expect(offenePruefstellen(p)).toEqual([]);
  });

  it('knappe Stellen ohne Querschnitt machen den Nachweis unvollständig und können maßgebend sein', () => {
    const b = beispielWelle();
    // ohne Querschnitte und mit höherem S_min wird die Passfedernut am Ritzel (vorab S ≈ 2) knapp
    const p = { ...b, querschnitte: [], nachweis: { ...b.nachweis, Smin: 1.5 } };
    const offen = offenePruefstellen(p);
    expect(offen.map((x) => x.name)).toContain('Nabensitz Ritzel: Passfedernut');
    expect(offen.every((x) => x.status === 'unvollstaendig' && x.auslastung! > 1 / 1.5 - 1e-9)).toBe(true);
    const z = zusammenfassung(pruefstellen(p).filter((x) => x.modul === 'nachweis'));
    expect(z.status).toBe('unvollstaendig');
  });

  it('Grunddaten: fehlende Drehzahl nur, wenn ein Modul sie braucht; offene Standardwerte zählen zum Gesamtstatus', () => {
    const b = beispielWelle();
    expect(grunddatenPruefstellen(b)).toEqual([]);
    expect(grunddatenPruefstellen({ ...b, drehzahl: undefined })[0]).toMatchObject({ status: 'unvollstaendig', fehler: 'Drehzahl fehlt' });
    const neu = neueWelle();
    expect(grunddatenPruefstellen({ ...neu, drehzahl: undefined })[0]?.status).toBe('standard');
    expect(zusammenfassung(pruefstellen(neu)).status).toBe('standard');
  });

  it('fasst mit dem schlechtesten Status und der höchsten Auslastung zusammen', () => {
    const basis = { modul: 'nachweis' as const, name: '', offeneStandards: 0 };
    const s = zusammenfassung([
      { ...basis, kennung: 'K1', status: 'erfuellt', auslastung: 0.5 },
      { ...basis, kennung: 'K2', status: 'standard', auslastung: 0.8 },
      { ...basis, kennung: 'K3', status: 'standard', auslastung: 0.7 },
    ]);
    expect(s).toMatchObject({ n: 3, status: 'standard', anzahl: 2, auslastung: 0.8 });
    expect(s.massgebend?.kennung).toBe('K2');
    expect(zusammenfassung([]).status).toBeUndefined();
  });
});

describe('nicht abgedeckt', () => {
  it('ein rechnerisch erfüllter Querschnitt außerhalb von DIN 743 bekommt kein „erfüllt“', async () => {
    const { querschnittPruefstellen } = await import('./pruefstellen');
    const p = beispielWelle();
    const q = { ...p.querschnitte[0], geoQuelle: 'eigen' as const, kerbstelle: undefined, d: 60, notch: { kind: 'querbohrung' as const, dL: 4 }, di: 20 };
    const ps = querschnittPruefstellen({ ...p, querschnitte: [q] })[0];
    expect(ps.status).toBe('nichtAbgedeckt');
  });
});

describe('unbelastete Querschnitte', () => {
  it('ohne Moment und Kraft aus dem Entwurf: „unbelastet“ statt „unvollständig“', async () => {
    const { querschnittPruefstellen } = await import('./pruefstellen');
    const p = beispielWelle();
    const q = { ...p.querschnitte[0], geoQuelle: 'eigen' as const, kerbstelle: undefined, x: 0 };
    const ps = querschnittPruefstellen({ ...p, querschnitte: [q] })[0];
    expect(ps.status).toBe('unbelastet');
    // eigene Lasten, die fehlen, bleiben unvollständig
    const leer = { ...q, lastQuelle: 'eigen' as const, lasten: { ...q.lasten, Mb: { ...q.lasten.Mb, verlauf: 'keine' as const }, Mt: { ...q.lasten.Mt, verlauf: 'keine' as const }, F: { ...q.lasten.F, verlauf: 'keine' as const } } };
    expect(querschnittPruefstellen({ ...p, querschnitte: [leer] })[0].status).toBe('unvollstaendig');
  });
});
