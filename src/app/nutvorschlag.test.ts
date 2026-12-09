import { describe, expect, it } from 'vitest';
import { nutVorschlagLaenge } from './GestaltungView';

describe('Nutvorschlag am Nabensitz', () => {
  it('größte Vorzugslänge mit 5 mm Abstand je Seite, länger als die Nutbreite', () => {
    expect(nutVorschlagLaenge(40, 42)).toBe(28);
    expect(nutVorschlagLaenge(60, 42)).toBe(50);
    // zu kurzer Sitz: kein Vorschlag statt einer Nut, die kürzer als ihre Breite ist
    expect(nutVorschlagLaenge(20, 42)).toBeUndefined();
  });
});
