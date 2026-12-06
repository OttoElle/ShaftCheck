/**
 * Wellenprofil: die obere Konturhälfte als Folge von Linien und Kreisbögen, von der Mittellinie am linken Ende bis zur
 * Mittellinie am rechten Ende. Gemeinsame Grundlage für alle Skizzen und den STEP-Export, damit Übergangsradien, Fasen und
 * Radien an Außenkanten überall gleich aussehen.
 *
 * Koordinaten [x, r]: x axial vom linken Wellenende, r radial von der Mittellinie, beides in mm.
 */
import { innendurchmesserBei, kontur, ringnut, type Abschnitt, type Bohrungen } from './contour';

export type Punkt = [number, number];

/** Fase oder Radius an einer Außenkante (Wellenende oder Bundkante) */
export type Kante =
  /** Fase b × Winkel: b axial gemessen, Winkel zur Achse (Standard 45°) */
  | { kind: 'fase'; b: number; winkel?: number }
  | { kind: 'radius'; r: number };

export type ProfilSegment =
  | { typ: 'linie'; a: Punkt; b: Punkt }
  /** Kreisbogen von a nach b über den Punkt durch (Bogen höchstens 180°), Mittelpunkt m, Radius r */
  | { typ: 'bogen'; a: Punkt; b: Punkt; durch: Punkt; m: Punkt; r: number };

/** Kurzschreibweise einer Kante für Skizze und Bericht: „1×45°“ bzw. „R1“ */
export function kanteText(k: Kante): string {
  const f = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return k.kind === 'fase' ? `${f(k.b)}×${f(k.winkel ?? 45)}°` : `R${f(k.r)}`;
}

/** Richtwert für Fasen an Wellenenden und Bundkanten nach Durchmesser (übliche Werkstattpraxis, kein Normwert) */
export function faseRichtwert(d: number): number {
  return d <= 30 ? 1 : d <= 80 ? 1.5 : 2;
}

/**
 * An welchen Seiten ein Abschnitt eine Außenkante hat: am Wellenende oder wo der Nachbar dünner ist. Kegel und ihre
 * Nachbarseiten haben keine Kante (dort gibt es keine Stirnfläche).
 */
export function aussenkanten(abschnitte: Abschnitt[]): Map<string, { links: boolean; rechts: boolean }> {
  const k = kontur(abschnitte);
  const out = new Map<string, { links: boolean; rechts: boolean }>();
  k.forEach((s, i) => {
    const a = s.abschnitt;
    const v = k[i - 1];
    const n = k[i + 1];
    const kegel = a.art === 'kegel';
    out.set(a.id, {
      links: !kegel && (!v || (v.abschnitt.art !== 'kegel' && v.dr < s.dl)),
      rechts: !kegel && (!n || (n.abschnitt.art !== 'kegel' && n.dl < s.dr)),
    });
  });
  return out;
}

/** Ecke mit Rundung oder Fase; quelle nennt die Außenkante für Hinweise */
type Mod = { kind: 'radius'; r: number } | { kind: 'fase'; b: number; winkel: number };
interface Knoten {
  p: Punkt;
  mod?: Mod;
  /** Außenkante, aus der mod stammt (für den Hinweis, wenn sie nicht passt) */
  kante?: { abschnittId: string; seite: 'links' | 'rechts' };
  /** das Segment vom vorigen Knoten hierher ist ein Kreisbogen */
  bogen?: { durch: Punkt; m: Punkt; r: number };
}

/** Außenkante, die nicht in die Kontur passt: wirksam ist nur der Anteil faktor */
export interface KanteGekuerzt {
  abschnittId: string;
  seite: 'links' | 'rechts';
  faktor: number;
}

export interface Wellenprofil {
  segmente: ProfilSegment[];
  laenge: number;
  gekuerzt: KanteGekuerzt[];
}

const sub = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Punkt, b: Punkt): Punkt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Punkt, f: number): Punkt => [a[0] * f, a[1] * f];
const len = (a: Punkt) => Math.hypot(a[0], a[1]);
const norm = (a: Punkt): Punkt => {
  const l = len(a);
  return l > 0 ? [a[0] / l, a[1] / l] : [0, 0];
};
const gleich = (a: Punkt, b: Punkt) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

const TAN15 = Math.tan((15 * Math.PI) / 180);

/**
 * Profil der Welle. Mit `elemente` kommen die umlaufenden Nuten (Rundnut, Spitzkerbe, Sicherungsringnut) und die Form der
 * Freistiche hinzu (für den Volumenkörper); ohne bleibt es bei Absätzen, Übergangsradien und Außenkanten wie in den Skizzen.
 * Bohrungen begrenzen nur den Platz für Fasen an den Stirnflächen; das Innenprofil liefert bohrungsKontur.
 */
export function wellenprofil(abschnitte: Abschnitt[], opts: { elemente?: boolean; bohrungen?: Bohrungen } = {}): Wellenprofil {
  const k = kontur(abschnitte);
  if (!k.length) return { segmente: [], laenge: 0, gekuerzt: [] };
  const laenge = k[k.length - 1].x1;
  const kanten = aussenkanten(abschnitte);
  const kn: Knoten[] = [];
  const push = (q: Knoten) => {
    const last = kn[kn.length - 1];
    if (last && gleich(last.p, q.p) && !q.bogen) {
      // gleicher Punkt: Eigenschaften zusammenführen (z. B. Abschnittsgrenze ohne Absatz)
      if (q.mod) {
        last.mod = q.mod;
        last.kante = q.kante;
      }
      return;
    }
    kn.push(q);
  };
  const kanteMod = (a: Abschnitt, seite: 'links' | 'rechts'): Pick<Knoten, 'mod' | 'kante'> => {
    const kt = a.kanten?.[seite];
    if (!kt || !kanten.get(a.id)?.[seite]) return {};
    if (kt.kind === 'fase' && kt.b > 0) return { mod: { kind: 'fase', b: kt.b, winkel: kt.winkel ?? 45 }, kante: { abschnittId: a.id, seite } };
    if (kt.kind === 'radius' && kt.r > 0) return { mod: { kind: 'radius', r: kt.r }, kante: { abschnittId: a.id, seite } };
    return {};
  };

  const diL = innendurchmesserBei(opts.bohrungen, laenge, 0);
  const diR = innendurchmesserBei(opts.bohrungen, laenge, laenge);
  push({ p: [0, 0] });
  if (diL > 0 && diL < k[0].dl) push({ p: [0, diL / 2] });

  k.forEach((s, i) => {
    const a = s.abschnitt;
    const R = a.d / 2;
    const v = k[i - 1];
    // Anfang des Abschnitts (bei einem Absatz von links: obere Ecke der Stufe)
    if (!v) push({ p: [s.x0, s.dl / 2], ...kanteMod(a, 'links') });
    else if (v.dr < s.dl) push({ p: [s.x0, s.dl / 2], ...kanteMod(a, 'links') });

    // umlaufende Nuten auf der Mantellinie
    if (opts.elemente && a.art !== 'kegel') {
      const nuten = a.elemente
        .filter((e) => e.kind === 'rundnut' || e.kind === 'spitzkerbe' || e.kind === 'sicherungsring')
        .sort((u, w) => u.xRel - w.xRel);
      for (const e of nuten) {
        const xm = s.x0 + e.xRel;
        if (e.kind === 'rundnut') {
          if (!(e.t > 0) || !(e.r > 0)) continue;
          if (e.t < e.r) {
            // flache Rundnut: ein Kreisbogen mit Radius r, Mittelpunkt r − t über dem Nutgrund
            const c = Math.sqrt(e.r * e.r - (e.r - e.t) * (e.r - e.t));
            push({ p: [xm - c, R] });
            push({ p: [xm + c, R], bogen: { durch: [xm, R - e.t], m: [xm, R - e.t + e.r], r: e.r } });
          } else {
            // tiefe Rundnut: Flanken und Halbkreis im Grund (zwei Viertelkreise)
            push({ p: [xm - e.r, R] });
            push({ p: [xm - e.r, R - e.t], mod: { kind: 'radius', r: e.r } });
            push({ p: [xm + e.r, R - e.t], mod: { kind: 'radius', r: e.r } });
            push({ p: [xm + e.r, R] });
          }
        } else if (e.kind === 'spitzkerbe') {
          if (!(e.t > 0)) continue;
          // Flankenwinkel 60°
          const w = e.t * Math.tan((30 * Math.PI) / 180);
          push({ p: [xm - w, R] });
          push({ p: [xm, R - e.t] });
          push({ p: [xm + w, R] });
        } else {
          const n = ringnut(e, a.d);
          if (!(n.t > 0) || !(n.m > 0)) continue;
          push({ p: [xm - n.m / 2, R] });
          push({ p: [xm - n.m / 2, R - n.t], mod: n.r > 0 ? { kind: 'radius', r: n.r } : undefined });
          push({ p: [xm + n.m / 2, R - n.t], mod: n.r > 0 ? { kind: 'radius', r: n.r } : undefined });
          push({ p: [xm + n.m / 2, R] });
        }
      }
    }

    // Ende des Abschnitts und Übergang zum rechten Nachbarn
    const n = k[i + 1];
    const ra = s.dr / 2;
    if (!n) {
      push({ p: [s.x1, ra], ...kanteMod(a, 'rechts') });
      return;
    }
    const rn = n.dl / 2;
    const absatz = rn !== ra && a.art !== 'kegel' && n.abschnitt.art !== 'kegel';
    if (!absatz) {
      push({ p: [s.x1, ra] });
      return;
    }
    const u = a.uebergang;
    const kehle: Mod | undefined = u.r > 0 ? { kind: 'radius', r: u.r } : undefined;
    const freistich = opts.elemente && u.kind === 'freistich' && u.t > 0;
    if (rn > ra) {
      // Absatz nach oben: Kehle unten links der Stufe, Außenkante oben am rechten Nachbarn
      if (freistich) {
        const L = u.t / TAN15 + Math.max(u.r, 0);
        push({ p: [s.x1 - L, ra] });
        push({ p: [s.x1 - L + u.t / TAN15, ra - u.t] });
        push({ p: [s.x1, ra - u.t], mod: kehle });
      } else push({ p: [s.x1, ra], mod: kehle });
      // die obere Ecke setzt der rechte Nachbar als seinen Anfang
    } else {
      // Absatz nach unten: Außenkante oben am linken Abschnitt, Kehle unten rechts der Stufe
      push({ p: [s.x1, ra], ...kanteMod(a, 'rechts') });
      if (freistich) {
        const L = u.t / TAN15 + Math.max(u.r, 0);
        push({ p: [s.x1, rn - u.t], mod: kehle });
        push({ p: [s.x1 + L - u.t / TAN15, rn - u.t] });
        push({ p: [s.x1 + L, rn] });
      } else push({ p: [s.x1, rn], mod: kehle });
    }
  });

  const last = k[k.length - 1];
  if (diR > 0 && diR < last.dr) push({ p: [laenge, diR / 2] });
  push({ p: [laenge, 0] });

  return { ...ecken(kn), laenge };
}

/** Rundungen und Fasen an den Knoten ausführen; passen sie nicht auf die angrenzenden Strecken, werden sie anteilig verkleinert */
function ecken(kn: Knoten[]): { segmente: ProfilSegment[]; gekuerzt: KanteGekuerzt[] } {
  const N = kn.length;
  // Bedarf je Knoten auf der Strecke davor (vor) und danach (nach)
  const bedarf = kn.map((q, i) => {
    if (!q.mod || i === 0 || i === N - 1 || q.bogen || kn[i + 1].bogen) return { vor: 0, nach: 0 };
    const u1 = norm(sub(kn[i - 1].p, q.p));
    const u2 = norm(sub(kn[i + 1].p, q.p));
    const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
    const theta = Math.acos(cos);
    if (theta < 1e-6 || Math.PI - theta < 1e-6) return { vor: 0, nach: 0 };
    if (q.mod.kind === 'radius') {
      const tl = q.mod.r / Math.tan(theta / 2);
      return { vor: tl, nach: tl };
    }
    // Fase: b auf der axialen Strecke, b·tan(Winkel) auf der anderen
    const quer = q.mod.b * Math.tan((q.mod.winkel * Math.PI) / 180);
    const axial1 = Math.abs(u1[0]) >= Math.abs(u1[1]);
    return axial1 ? { vor: q.mod.b, nach: quer } : { vor: quer, nach: q.mod.b };
  });
  // Faktor je Strecke j (Knoten j → j+1)
  const fStrecke = kn.slice(0, -1).map((q, j) => {
    const l = len(sub(kn[j + 1].p, q.p));
    const s = bedarf[j].nach + bedarf[j + 1].vor;
    return s > l + 1e-12 ? l / s : 1;
  });
  const faktor = kn.map((_, i) => Math.min(i > 0 ? fStrecke[i - 1] : 1, i < N - 1 ? fStrecke[i] : 1));

  const gekuerzt: KanteGekuerzt[] = [];
  const pts: { p: Punkt; bogen?: Knoten['bogen'] }[] = [];
  kn.forEach((q, i) => {
    const b = bedarf[i];
    if (!q.mod || !(b.vor > 0)) {
      pts.push({ p: q.p, bogen: q.bogen });
      return;
    }
    const f = faktor[i];
    if (q.kante && f < 1 - 1e-6) gekuerzt.push({ ...q.kante, faktor: f });
    const u1 = norm(sub(kn[i - 1].p, q.p));
    const u2 = norm(sub(kn[i + 1].p, q.p));
    const t1 = add(q.p, mul(u1, b.vor * f));
    const t2 = add(q.p, mul(u2, b.nach * f));
    pts.push({ p: t1 });
    if (q.mod.kind === 'fase') {
      pts.push({ p: t2 });
      return;
    }
    const r = q.mod.r * f;
    const bis = norm(add(u1, u2));
    const theta = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    const m = add(q.p, mul(bis, r / Math.sin(theta / 2)));
    const durch = add(m, mul(norm(sub(q.p, m)), r));
    pts.push({ p: t2, bogen: { durch, m, r } });
  });

  const segmente: ProfilSegment[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1].p;
    const { p: b, bogen } = pts[i];
    if (gleich(a, b)) continue;
    segmente.push(bogen ? { typ: 'bogen', a, b, durch: bogen.durch, m: bogen.m, r: bogen.r } : { typ: 'linie', a, b });
  }
  return { segmente, gekuerzt };
}

/** Volumen des Drehkörpers unter dem Profil (Guldin), ohne Bohrungen; für Kontrollen und die Masse */
export function profilVolumen(segmente: ProfilSegment[]): number {
  // Fläche·Schwerpunktabstand über Polygonzug mit fein unterteilten Bögen: V = 2π · ∫ r dA = π · Σ (Trapez) r² dx
  let v = 0;
  const strecke = (a: Punkt, b: Punkt) => {
    // ∫ π r² dx für linear veränderliches r
    v += (Math.PI * (b[0] - a[0]) * (a[1] * a[1] + a[1] * b[1] + b[1] * b[1])) / 3;
  };
  for (const s of segmente) {
    if (s.typ === 'linie') strecke(s.a, s.b);
    else {
      const w0 = Math.atan2(s.a[1] - s.m[1], s.a[0] - s.m[0]);
      const wd = Math.atan2(s.durch[1] - s.m[1], s.durch[0] - s.m[0]);
      let w1 = Math.atan2(s.b[1] - s.m[1], s.b[0] - s.m[0]);
      // Drehsinn so wählen, dass der Bogen durch „durch“ läuft
      const zwischen = (w: number, x0: number, x1: number) => {
        const d1 = ((x1 - x0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        const dw = ((w - x0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        return dw <= d1;
      };
      if (zwischen(wd, w0, w1)) w1 = w0 + ((((w1 - w0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      else w1 = w0 - ((((w0 - w1) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      const n = 64;
      let p: Punkt = s.a;
      for (let j = 1; j <= n; j++) {
        const w = w0 + ((w1 - w0) * j) / n;
        const q: Punkt = j === n ? s.b : [s.m[0] + s.r * Math.cos(w), s.m[1] + s.r * Math.sin(w)];
        strecke(p, q);
        p = q;
      }
    }
  }
  return v;
}

/** Hinweise zu Außenkanten, die nicht in die Kontur passen (Stirnfläche oder Abschnitt zu kurz, Bohrung, Übergangsradius) */
export function kantenHinweise(abschnitte: Abschnitt[], bohrungen?: Bohrungen): { abschnittId: string; text: string }[] {
  const f = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  const { gekuerzt } = wellenprofil(abschnitte, { bohrungen });
  return gekuerzt.flatMap(({ abschnittId, seite, faktor }) => {
    const a = abschnitte.find((x) => x.id === abschnittId);
    const kt = a?.kanten?.[seite];
    if (!a || !kt) return [];
    const max = kt.kind === 'fase' ? `b ≈ ${f(Math.floor(kt.b * faktor * 10) / 10)} mm` : `r ≈ ${f(Math.floor(kt.r * faktor * 10) / 10)} mm`;
    return [{ abschnittId, text: `${a.name}: ${kt.kind === 'fase' ? 'Die Fase' : 'Der Radius'} ${seite} (${kanteText(kt)}) passt nicht auf die Stirnfläche oder den Abschnitt, möglich ist etwa ${max}. Gezeichnet und exportiert wird der kleinere Wert.` }];
  });
}

/**
 * Vorschlag für eine Fase an einer Außenkante: am Wellenende der Richtwert nach Durchmesser, an einer Bundkante höchstens
 * die Hälfte dessen, was neben dem Übergangsradius von der Stirnfläche bleibt (damit eine Anlagefläche bleibt).
 * undefined, wenn die Stirnfläche dafür zu klein ist.
 */
export function faseVorschlag(abschnitte: Abschnitt[], id: string, seite: 'links' | 'rechts', bohrungen?: Bohrungen): number | undefined {
  const k = kontur(abschnitte);
  const i = k.findIndex((s) => s.abschnitt.id === id);
  if (i < 0) return undefined;
  const s = k[i];
  const a = s.abschnitt;
  const n = seite === 'links' ? k[i - 1] : k[i + 1];
  const laenge = k[k.length - 1].x1;
  // nutzbare Höhe der Stirnfläche
  let h: number;
  if (!n) h = (a.d - innendurchmesserBei(bohrungen, laenge, seite === 'links' ? 0 : laenge)) / 2;
  else {
    const kehle = (seite === 'links' ? n.abschnitt : a).uebergang.r;
    h = (a.d - n.abschnitt.d) / 2 - Math.max(0, kehle);
    h = h / 2;
  }
  const b = Math.min(faseRichtwert(a.d), Math.floor(h * 10) / 10, a.l / 3);
  return b >= 0.2 ? b : undefined;
}
