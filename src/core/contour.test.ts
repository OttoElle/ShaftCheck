import { describe, expect, it } from 'vitest';
import { bohrungsKontur, din471, ohneNutVorschlag, gestaltungshinweise, kegelUebergang, profilBereich, profilBeginn, abschnittsLaengeAendern, kerbeEntschaerfen, radiusHinweis, groessterDurchmesser, innendurchmesserBei, kerbstellen, glatteStellen, kontur, type Abschnitt } from './index';

const ab = (id: string, d: number, l: number, extra: Partial<Abschnitt> = {}): Abschnitt => ({
  id,
  art: 'zylinder',
  name: id,
  d,
  l,
  elemente: [],
  uebergang: { kind: 'absatz', r: 2 },
  ...extra,
});

const welle = [
  ab('Zapfen', 40, 50, { uebergang: { kind: 'absatz', r: 2 }, elemente: [{ id: 'Zapfen:passfeder:0', kind: 'passfeder', anzahl: 1, xRel: 5, laenge: 40 }] }),
  ab('Lager', 45, 20, { art: 'lagersitz', uebergang: { kind: 'freistich', r: 0.6, t: 0.3 } }),
  ab('Bund', 55, 10),
  ab('Nabe', 50, 60, { art: 'nabensitz', elemente: [{ id: 'Nabe:pressverband:0', kind: 'pressverband', xRel: 0, laenge: 60 }, { id: 'Nabe:sicherungsring:1', kind: 'sicherungsring', xRel: 55, m: 2.15, t: 1.5, r: 0.2 }] }),
  ab('Ende', 50, 30, { elemente: [{ id: 'Ende:querbohrung:0', kind: 'querbohrung', xRel: 15, dL: 6 }] }),
];

describe('Kontur', () => {
  it('Lage der Abschnitte und größter Durchmesser', () => {
    const k = kontur(welle);
    expect(k.map((s) => [s.x0, s.x1])).toEqual([[0, 50], [50, 70], [70, 80], [80, 140], [140, 170]]);
    expect(groessterDurchmesser(welle)).toBe(55);
  });
});

describe('Kerbstellen', () => {
  const ks = kerbstellen(welle);
  const by = (id: string) => ks.find((k) => k.id === id)!;

  it('Absatz: kleiner und großer Durchmesser, Radius, Lage an der Kante', () => {
    expect(by('Zapfen:uebergang')).toMatchObject({ x: 50, d: 40, notch: { kind: 'absatz', D: 45, r: 2 } });
    // Absatz nach unten (55 → 50) wird ebenfalls erkannt
    expect(by('Bund:uebergang')).toMatchObject({ x: 80, d: 50, notch: { kind: 'absatz', D: 55 } });
  });

  it('Freistich: Durchmesser im Freistichgrund', () => {
    expect(by('Lager:uebergang')).toMatchObject({ x: 70, d: 44.4, notch: { kind: 'freistich', D: 55, r: 0.6 } });
  });

  it('kein Übergang bei gleichem Durchmesser', () => {
    expect(ks.find((k) => k.id === 'Nabe:uebergang')).toBeUndefined();
  });

  it('Elemente: Passfeder mit Bereich, Pressverband, Sicherungsringnut, Querbohrung', () => {
    expect(by('Zapfen:passfeder:0')).toMatchObject({ bereich: [5, 45], d: 40, notch: { kind: 'passfeder', anzahl: 1 } });
    expect(by('Nabe:pressverband:0:links')).toMatchObject({ x: 80, bereich: [80, 140], notch: { kind: 'pressverband' } });
    expect(by('Nabe:pressverband:0:rechts')).toMatchObject({ x: 140, bereich: [80, 140], notch: { kind: 'pressverband' } });
    expect(by('Nabe:sicherungsring:1')).toMatchObject({ x: 135, d: 47, notch: { kind: 'rechtecknut', D: 50, r: 0.2, m: 2.15 } });
    expect(by('Ende:querbohrung:0')).toMatchObject({ x: 155, d: 50, notch: { kind: 'querbohrung', dL: 6 } });
  });

  it('wählt bei ausgedehnten Kerben die Stelle mit dem größten Moment', () => {
    const mb = (x: number) => 1000 - Math.abs(x - 20) * 10; // Maximum bei x = 20
    const k = kerbstellen(welle, mb);
    expect(k.find((s) => s.id === 'Zapfen:passfeder:0')!.x).toBeCloseTo(20, 6);
  });

  it('prüft Lastangriffspunkte zwischen den Rasterpunkten mit (Sprung von T an einem Zahnrad)', () => {
    // Passfedernut 5 … 45; das Moment wird bei x = 17,3 eingeleitet (kein Rasterpunkt) und ist nur dort am größten
    const mb = Object.assign((x: number) => (Math.abs(x - 17.3) < 1e-9 ? 500 : 100), { stellen: [17.3, 200] });
    const k = kerbstellen(welle, mb);
    expect(k.find((s) => s.id === 'Zapfen:passfeder:0')!.x).toBeCloseTo(17.3, 6);
  });

  it('ist nach x sortiert', () => {
    const xs = ks.map((k) => k.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });
});

describe('Gestaltungshinweise', () => {
  it('meldet D/d > 1,4, kleine Radien und Passfedernut am Absatz', () => {
    const h = gestaltungshinweise([
      ab('A', 30, 40, { uebergang: { kind: 'absatz', r: 0.5 }, elemente: [{ id: 'pf', kind: 'passfeder', anzahl: 1, xRel: 10, laenge: 30 }] }),
      ab('B', 50, 20),
    ]).map((x) => x.text);
    expect(h.some((t) => t.includes('D/d'))).toBe(true);
    expect(h.some((t) => t.includes('d/20'))).toBe(true);
    expect(h.some((t) => t.includes('Passfedernut reicht bis an den Absatz'))).toBe(true);
  });
  it('Radiushinweis berücksichtigt die Absatzhöhe', () => {
    // d = 165, D = 170: t = 2,5 mm < d/20 = 8,25 mm; r = 2,5 ist ausgeschöpft, kein Hinweis
    const flach = (r: number) => gestaltungshinweise([ab('A', 165, 40, { uebergang: { kind: 'absatz', r } }), ab('B', 170, 40)]).map((x) => x.text);
    expect(flach(2.5).some((t) => t.includes('r ='))).toBe(false);
    expect(flach(1.25).some((t) => t.includes('r ='))).toBe(false);
    expect(flach(0.5).some((t) => t.includes('t/2 = 1,25'))).toBe(true);
    expect(radiusHinweis(1, 40, 60)).toContain('d/20 = 2');
    expect(radiusHinweis(2, 40, 60)).toBeUndefined();
  });
  it('Befund schlägt Kegel vor, wenn der Radius ausgeschöpft ist', () => {
    expect(kerbeEntschaerfen({ kind: 'absatz', D: 170, r: 1.25 }, 165)).toContain('Kegel');
    expect(kerbeEntschaerfen({ kind: 'absatz', D: 60, r: 1 }, 40)).toContain('r = 2 mm');
  });
  it('keine Hinweise für eine saubere Welle', () => {
    expect(gestaltungshinweise([ab('A', 40, 40), ab('B', 45, 20), ab('C', 40, 40)])).toEqual([]);
  });
});

describe('Hohlwelle und Montageregeln', () => {
  const w = [
    ab('Ende', 30, 20, { uebergang: { kind: 'absatz', r: 2 } }),
    ab('Lager', 35, 20, { art: 'lagersitz', uebergang: { kind: 'absatz', r: 3 } }),
    ab('Bund', 40, 20),
  ];

  it('Innendurchmesser aus Bohrungen von beiden Enden', () => {
    const b = { links: { stufen: [{ di: 12, tiefe: 10 }, { di: 8, tiefe: 10 }], grund: 'spitze' as const }, rechts: { stufen: [{ di: 10, tiefe: 5 }], grund: 'flach' as const } };
    expect(innendurchmesserBei(b, 60, 5)).toBe(12);
    expect(innendurchmesserBei(b, 60, 10)).toBe(12); // an der Stufe der größere
    expect(innendurchmesserBei(b, 60, 15)).toBe(8);
    expect(innendurchmesserBei(b, 60, 30)).toBe(0);
    expect(innendurchmesserBei(b, 60, 57)).toBe(10);
    const ks = kerbstellen(w, undefined, b);
    expect(ks.find((k) => k.x === 20)!.di).toBe(8);
  });

  it('Radius größer als die Absatzhöhe wird gemeldet', () => {
    const h = gestaltungshinweise(w).map((x) => x.text).join('\n');
    expect(h).toMatch(/Lager \/ Bund: Der Radius r = 3 mm passt nicht/);
    expect(h).not.toMatch(/Ende \/ Lager: Der Radius/);
  });

  it('Abschnitt außerhalb des Lagersitzes darf nicht dicker sein', () => {
    const v = [ab('Ende', 40, 20), ab('Lager', 35, 20, { art: 'lagersitz' }), ab('Bund', 45, 20)];
    expect(gestaltungshinweise(v).some((x) => /Ende: Ø40 ist größer als der Lagersitz/.test(x.text))).toBe(true);
  });

  it('dünne Wand an einem Absatz wird gemeldet', () => {
    const b = { links: { stufen: [{ di: 30, tiefe: 30 }], grund: 'flach' as const } };
    expect(gestaltungshinweise(w, b).some((x) => /\(D − di\)\/\(2t\)/.test(x.text))).toBe(true);
  });
});

describe('Außengewinde', () => {
  it('Gewindegrund als Umdrehungskerbe im Kerndurchmesser, Längsnut als Nut', () => {
    const w = [ab('Gewinde', 30, 20, { art: 'gewinde', gewinde: { P: 1.5, laengsnut: true } }), ab('Lager', 35, 20, { art: 'lagersitz' })];
    const ks = kerbstellen(w);
    const g = ks.find((k) => k.id === 'Gewinde:gewinde')!;
    expect(g.d).toBeCloseTo(30 - 1.22687 * 1.5, 6);
    expect(g.notch).toMatchObject({ kind: 'rundnut', D: 30 });
    expect((g.notch as { r: number }).r).toBeCloseTo(0.2165, 3);
    expect(ks.find((k) => k.id === 'Gewinde:sicherungsnut')!.notch).toEqual({ kind: 'passfeder', anzahl: 1 });
  });
});

describe('Sicherungsring nach DIN 471', () => {
  it('liefert die Nutmaße für genormte Durchmesser', () => {
    const z = din471(40)!;
    expect(z.m).toBe(1.85);
    expect(z.t).toBeCloseTo(1.25, 6);
    expect(z.r).toBeCloseTo(0.175, 6);
    expect(z.n).toBe(3.8);
    expect(din471(40, 'schwer')!.m).toBe(2.65);
    expect(din471(41)).toBeUndefined();
  });
  it('Kerbstelle nutzt die Normmaße und folgt dem Durchmesser', () => {
    const ab = (d: number): Abschnitt[] => [{ id: 'a', art: 'zylinder', name: 'A', d, l: 50, elemente: [{ id: 's', kind: 'sicherungsring', xRel: 25, m: 9, t: 9, r: 9, norm: 'regel' }], uebergang: { kind: 'absatz', r: 1 } }];
    const k40 = kerbstellen(ab(40)).find((k) => k.id === 's')!;
    expect(k40.d).toBeCloseTo(37.5, 6);
    const k50 = kerbstellen(ab(50)).find((k) => k.id === 's')!;
    expect(k50.d).toBeCloseTo(47, 6);
  });
  it('meldet ungenormte Durchmesser und zu kurzen Bund', () => {
    const h = gestaltungshinweise([{ id: 'a', art: 'zylinder', name: 'A', d: 41, l: 50, elemente: [{ id: 's', kind: 'sicherungsring', xRel: 25, m: 2, t: 1, r: 0.2, norm: 'regel' }], uebergang: { kind: 'absatz', r: 1 } }]);
    expect(h.some((x) => x.text.includes('keinen Sicherungsring'))).toBe(true);
    const h2 = gestaltungshinweise([{ id: 'a', art: 'zylinder', name: 'A', d: 40, l: 50, elemente: [{ id: 's', kind: 'sicherungsring', xRel: 48, m: 2, t: 1, r: 0.2, norm: 'regel' }], uebergang: { kind: 'absatz', r: 1 } }]);
    expect(h2.some((x) => x.text.includes('n = 3,8'))).toBe(true);
  });
});

describe('Bohrerwinkel', () => {
  it('Spitze und Stufenabsatz kegelig mit dem gewählten Winkel', () => {
    const pts = bohrungsKontur({ stufen: [{ di: 20, tiefe: 30 }, { di: 10, tiefe: 20 }], grund: 'spitze', winkel: 90 }, 200, 'links');
    // 90°: Kegellänge = Radiusänderung
    expect(pts).toEqual([[0, 10], [30, 10], [35, 5], [50, 5], [55, 0]]);
    const alt = bohrungsKontur({ stufen: [{ di: 10, tiefe: 10 }], grund: 'spitze' }, 100, 'links');
    expect(alt[alt.length - 1][0]).toBeCloseTo(10 + 5 / Math.tan((59 * Math.PI) / 180), 6);
  });
});

describe('Profilwelle als Element', () => {
  it('Kerbstelle mit Fußkreis im Profilbereich, Auslauf im Abschnitt geprüft', () => {
    const a: Abschnitt[] = [{ id: 'p', art: 'wellenende', name: 'P', d: 40, l: 50, elemente: [{ id: 'p:keilwelle:0', kind: 'keilwelle', profil: 'zahnwelle', xRel: 5, laenge: 30, df: 35, auslauf: 10 }], uebergang: { kind: 'absatz', r: 1 } }];
    const k = kerbstellen(a).find((x) => x.id === 'p:keilwelle:0')!;
    expect(k.d).toBe(35);
    expect(k.bereich).toEqual([5, 35]);
    expect(gestaltungshinweise(a).some((h) => h.text.includes('Profil'))).toBe(false);
    const zuLang: Abschnitt[] = [{ ...a[0], elemente: [{ id: 'p:keilwelle:0', kind: 'keilwelle', profil: 'zahnwelle', xRel: 5, laenge: 40, df: 35, auslauf: 10 }] }];
    expect(gestaltungshinweise(zuLang).some((h) => h.text.includes('ragt mit Auslauf 5 mm über'))).toBe(true);
  });
  it('Wellenende nur am Anfang oder Ende', () => {
    const mk = (id: string, art: Abschnitt['art']): Abschnitt => ({ id, art, name: id, d: 40, l: 20, elemente: [], uebergang: { kind: 'absatz', r: 1 } });
    expect(gestaltungshinweise([mk('a', 'wellenende'), mk('b', 'zylinder'), mk('c', 'wellenende')]).some((h) => h.text.includes('Wellenende muss'))).toBe(false);
    expect(gestaltungshinweise([mk('a', 'zylinder'), mk('b', 'wellenende'), mk('c', 'zylinder')]).some((h) => h.text.includes('Wellenende muss'))).toBe(true);
  });
});

describe('Rundnut und Spitzkerbe', () => {
  it('Kerbstellen mit Kerbgrunddurchmesser', () => {
    const a: Abschnitt[] = [{ id: 'z', art: 'zylinder', name: 'Z', d: 40, l: 40, elemente: [{ id: 'z:rundnut:0', kind: 'rundnut', xRel: 10, t: 2, r: 1.5 }, { id: 'z:spitzkerbe:1', kind: 'spitzkerbe', xRel: 30, t: 1 }], uebergang: { kind: 'absatz', r: 1 } }];
    const ks = kerbstellen(a);
    expect(ks.find((k) => k.id === 'z:rundnut:0')).toMatchObject({ x: 10, d: 36, notch: { kind: 'rundnut', D: 40, r: 1.5 } });
    expect(ks.find((k) => k.id === 'z:spitzkerbe:1')).toMatchObject({ x: 30, d: 38, notch: { kind: 'spitzkerbe' } });
  });
});

describe('Kegel', () => {
  it('flacher Kegel verbindet die Nachbarn ohne Kerbstelle', () => {
    const a = [ab('a', 40, 30), ab('k', 0, 20, { art: 'kegel' }), ab('b', 50, 30)];
    const k = kontur(a);
    expect([k[1].dl, k[1].dr, k[1].abschnitt.d]).toEqual([40, 50, 40]);
    expect(kerbstellen(a).filter((s) => s.notch.kind === 'absatz')).toHaveLength(0);
    expect(gestaltungshinweise(a).filter((h) => h.abschnittId === 'k')).toHaveLength(0);
  });
  it('steiler Kegel zählt als Absatz am kleinen Ende', () => {
    const a = [ab('a', 40, 30), ab('k', 0, 4, { art: 'kegel', uebergang: { kind: 'absatz', r: 2 } }), ab('b', 50, 30)];
    const ks = kerbstellen(a);
    expect(ks).toHaveLength(1);
    expect(ks[0]).toMatchObject({ x: 30, d: 40, notch: { kind: 'absatz', D: 50, r: 2 } });
  });
  it('Kegel am Wellenende ist ein Fehler', () => {
    const a = [ab('k', 0, 4, { art: 'kegel' }), ab('b', 50, 30)];
    expect(gestaltungshinweise(a).some((h) => h.abschnittId === 'k' && h.text.includes('Nachbarabschnitt'))).toBe(true);
  });
});

describe('Schräger Übergang (Kegel)', () => {
  const welle = [ab('A', 40, 60, { art: 'zylinder' }), ab('B', 50, 30, { art: 'lagersitz' })];
  it('fügt einen flachen Kegel ein, ohne die Lage der Nachbarn zu ändern', () => {
    const w = kegelUebergang(welle, 0, true, { id: 'k', name: 'Kegel A' });
    expect(w.map((a) => a.art)).toEqual(['zylinder', 'kegel', 'lagersitz']);
    // t = 5 mm, 30° → l = ⌈5/tan 30°⌉ = 9 mm
    expect(w[1].l).toBe(9);
    expect(w[0].l).toBe(51);
    const k = kontur(w);
    expect(k[2].x0).toBe(60);
    expect(kerbstellen(w).some((x) => x.abschnittId === 'k')).toBe(false);
    expect(kerbstellen(w).some((x) => x.id.endsWith(':uebergang'))).toBe(false);
  });
  it('entfernt ihn wieder und gibt die Länge zurück', () => {
    const w = kegelUebergang(kegelUebergang(welle, 0, true, { id: 'k', name: 'Kegel A' }), 0, false, { id: '', name: '' });
    expect(w).toEqual(welle);
  });
});

describe('Profilwelle: Auslauf zur Wellenmitte', () => {
  it('links am rechten Wellenende, rechts am linken', () => {
    expect(profilBereich({ xRel: 10, laenge: 30, auslauf: 8 }, 200, 50, 250)).toEqual({ p0: 210, p1: 240, links: true, a0: 202, a1: 210 });
    expect(profilBereich({ xRel: 0, laenge: 30, auslauf: 8 }, 0, 50, 250)).toEqual({ p0: 0, p1: 30, links: false, a0: 30, a1: 38 });
  });
  it('Profilbeginn wird an beiden Wellenenden vom wellenendseitigen Rand gemessen', () => {
    // rechtes Wellenende 680…800, Profil 100 mm bündig am Wellenende, Auslauf 20 mm zur Mitte
    expect(profilBeginn({ xRel: 20, laenge: 100 }, 120, true)).toBe(0);
    expect(profilBeginn({ xRel: 0, laenge: 100 }, 120, true)).toBe(20);
    expect(profilBeginn({ xRel: 5, laenge: 100 }, 120, false)).toBe(5);
    const w = [ab('A', 50, 680), ab('E', 165, 120, { elemente: [{ id: 'p', kind: 'keilwelle', profil: 'zahnwelle', xRel: 20, laenge: 100, df: 145.2, auslauf: 20 }] })];
    expect(gestaltungshinweise(w).some((h) => h.text.includes('ragt'))).toBe(false);
    // Kerbstelle am Profilende zur Wellenmitte hin, nicht am Wellenende
    expect(kerbstellen(w).find((k) => k.id === 'p')!.x).toBe(700);
    expect(kerbstellen(w, () => 0).find((k) => k.id === 'p')!.x).toBe(700);
    // längerer Abschnitt: Profil bleibt am Wellenende
    expect((abschnittsLaengeAendern(w[1], 130, 680, 800).elemente[0] as { xRel: number }).xRel).toBe(30);
    expect((abschnittsLaengeAendern(w[0], 700, 0, 800).l)).toBe(700);
  });
  it('meldet einen Auslauf, der über den Abschnitt ragt', () => {
    const w = [ab('A', 50, 200), ab('B', 40, 40, { elemente: [{ id: 'p', kind: 'keilwelle', profil: 'zahnwelle', xRel: 0, laenge: 40, df: 36, auslauf: 6 }] })];
    expect(gestaltungshinweise(w).some((h) => h.text.includes('hier links') && h.text.includes('6 mm'))).toBe(true);
  });
});

describe('Glatte Stellen und innere Kerben', () => {
  // Biegemoment wie ein Balken auf zwei Stützen mit Last in der Mitte (Maximum bei x = 100)
  const mb = (x: number) => Math.max(0, 100 - Math.abs(x - 100));
  const sv = (x: number, d: number, di: number) => (mb(x) * 32 * d) / (Math.PI * (d ** 4 - di ** 4));
  it('wählt je Abschnitt die am höchsten beanspruchte Stelle außerhalb der Kerben', () => {
    const w = [ab('A', 40, 60), ab('B', 30, 80), ab('C', 40, 60)];
    const ks = kerbstellen(w);
    const g = glatteStellen(w, sv, undefined, ks);
    const b = g.find((k) => k.abschnittId === 'B')!;
    expect(b.x).toBeCloseTo(100, 6);
    expect(b).toMatchObject({ d: 30, di: 0, notch: { kind: 'none' }, art: 'glatt' });
    // nicht auf einer Kerbe: die Absätze liegen bei 60 und 140
    expect(g.every((k) => ks.every((kk) => Math.abs(kk.x - k.x) >= 0.5))).toBe(true);
  });
  it('Gewinde und Kerbbereiche zählen nicht als glatt', () => {
    const w = [ab('A', 40, 200, { elemente: [{ id: 'pf', kind: 'passfeder', anzahl: 1, xRel: 0, laenge: 200 }] })];
    expect(glatteStellen(w, sv, undefined, kerbstellen(w))).toHaveLength(0);
  });
  it('Bohrungsgrund und Absatz in der Bohrung als innere Kerben, nicht am anderen Ende einer Durchgangsbohrung', () => {
    const w = [ab('A', 40, 200)];
    const bo = { links: { stufen: [{ di: 20, tiefe: 30 }, { di: 10, tiefe: 40 }], grund: 'flach' as const } };
    const g = glatteStellen(w, sv, bo, []).filter((k) => k.art === 'bohrung');
    expect(g.map((k) => [k.x, k.di])).toEqual([[30, 20], [70, 10]]);
    expect(g.every((k) => !!k.grenze)).toBe(true);
    expect(glatteStellen(w, sv, { links: { stufen: [{ di: 20, tiefe: 200 }], grund: 'flach' } }, []).filter((k) => k.art === 'bohrung')).toHaveLength(0);
  });
  it('Gewinde ist als nicht abgedeckt gekennzeichnet', () => {
    const ks = kerbstellen([ab('M', 30, 20, { art: 'gewinde', gewinde: { P: 1.5, laengsnut: true } }), ab('B', 40, 20)]);
    expect(ks.filter((k) => k.id === 'M:gewinde' || k.id === 'M:sicherungsnut').map((k) => !!k.grenze)).toEqual([true, true]);
  });
});

describe('Testbericht 2026-12-08', () => {
  it('Lagersitz mit Übermaß: Pressverband-Kerbe an beiden Ringkanten, abwählbar', () => {
    const w = [ab('W', 40, 30), ab('L', 45, 20, { art: 'lagersitz' }), ab('B', 55, 10)];
    const ids = (a: Abschnitt[]) => kerbstellen(a).filter((k) => k.abschnittId === 'L' && k.notch.kind === 'pressverband').map((k) => k.id);
    expect(ids(w)).toEqual(['L:lager:links', 'L:lager:rechts']);
    expect(ids([w[0], { ...w[1], presssitz: false }, w[2]])).toEqual([]);
    // ein angelegter Pressverband ersetzt die Lager-Kerbe
    expect(ids([w[0], { ...w[1], elemente: [{ id: 'pv', kind: 'pressverband', xRel: 0, laenge: 20 }] }, w[2]])).toEqual(['pv:links', 'pv:rechts']);
  });

  it('Gewindekerbe am Auslauf zur Wellenmitte, auch bei gleichem Moment', () => {
    const w = [ab('M', 30, 20, { art: 'gewinde', gewinde: { P: 1.5, laengsnut: true } }), ab('B', 40, 60)];
    expect(kerbstellen(w).find((k) => k.id === 'M:gewinde')!.x).toBe(20);
    expect(kerbstellen(w, () => 0).find((k) => k.id === 'M:gewinde')!.x).toBe(20);
    const r = [ab('B', 40, 60), ab('M', 30, 20, { art: 'gewinde', gewinde: { P: 1.5, laengsnut: false } })];
    expect(kerbstellen(r, () => 0).find((k) => k.id === 'M:gewinde')!.x).toBe(60);
  });

  it('entfernt nur die unbearbeitete vorgeschlagene Passfedernut', () => {
    const el: Abschnitt['elemente'] = [
      { id: 'a', kind: 'passfeder', anzahl: 1, xRel: 5, laenge: 30, vorschlag: true },
      { id: 'b', kind: 'passfeder', anzahl: 1, xRel: 5, laenge: 30 },
    ];
    expect(ohneNutVorschlag(el).map((e) => e.id)).toEqual(['b']);
  });
});
