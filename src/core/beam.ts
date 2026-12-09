/**
 * Entwurfsrechnung einer Welle als statisch bestimmter Balken auf zwei Lagern.
 *
 * Koordinaten: x entlang der Wellenachse (mm, vom linken Wellenende), y und z quer dazu.
 * Kräfte in N, Momente in Nm, Längen in mm.
 *
 * Vorzeichen:
 * - Kräfte und Momente als Vektoren im rechtshändigen x-y-z-System.
 * - Biegemoment in der Ebene y (Kräfte Fy) bzw. z (Kräfte Fz), jeweils aus den Lasten links vom Schnitt:
 *   M(x) = Σ (x − xi)·Fi + r·Fa (Hebel der Axialkraft in dieser Ebene).
 * - Längskraft N(x) > 0 bedeutet Zug, Torsionsmoment T(x) ist das Moment um +x, das der linke Teil überträgt.
 *
 * Gewichtskräfte, Streckenlasten und Querkraftschub werden nicht berücksichtigt (übliche Vereinfachung für
 * die Festigkeitsrechnung von Getriebewellen).
 */

/** Lagerung: zwei Lager an xA und xB, eins davon Festlager (nimmt die Axialkraft auf) */
export interface Lagerung {
  xA: number;
  xB: number;
  festlager: 'A' | 'B';
}

/**
 * Allgemeine Einzellast an der Stelle x. Der Angriffspunkt liegt im Abstand r unter dem Winkel phi
 * (Grad, von +y nach +z gemessen) neben der Achse; das ist nur für den Hebel der Kräfte von Bedeutung.
 */
export interface Einzellast {
  x: number;
  /** Querkraft in y-Richtung in N */
  Fy: number;
  /** Querkraft in z-Richtung in N */
  Fz: number;
  /** Axialkraft in +x-Richtung in N */
  Fa: number;
  /** Abstand des Angriffspunkts von der Achse in mm */
  r: number;
  /** Lage des Angriffspunkts in Grad, 0° = +y, 90° = +z */
  phi: number;
  /** zusätzliches äußeres Drehmoment um +x in Nm (z. B. Kupplung) */
  T: number;
}

/** Zahnrad (außenverzahntes Stirnrad) auf der Welle */
export interface Zahnrad {
  x: number;
  /** Teilkreisdurchmesser in mm */
  d: number;
  /** Schrägungswinkel in Grad (0 = Geradverzahnung) */
  beta: number;
  /** Normaleingriffswinkel in Grad (meist 20) */
  alphaN: number;
  /** Flankenrichtung des Rades auf dieser Welle */
  flanke: 'rechts' | 'links';
  /** Lage des Eingriffspunkts in Grad, 0° = +y, 90° = +z */
  phi: number;
  /** Drehmoment um +x, das über dieses Rad in die Welle eingeleitet wird (Nm); abgegebenes Moment negativ */
  T: number;
}

export interface Zahnkraefte {
  /** Beträge in N */
  Ft: number;
  Fr: number;
  Fa: number;
  /** Kräfte als Einzellast im Wellensystem */
  last: Einzellast;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Zahnkräfte eines Stirnrads: Ft = 2T/d, Fr = Ft·tan αn / cos β, Fa = Ft·tan β.
 * Die Umfangskraft wirkt so, dass sie das Moment T in die Welle einleitet, die Radialkraft zeigt zur Radmitte,
 * die Richtung der Axialkraft folgt aus Flankenrichtung und Drehmomentrichtung.
 */
export function zahnkraefte(z: Zahnrad): Zahnkraefte {
  const r = z.d / 2;
  const tanB = Math.tan(rad(z.beta));
  // vorzeichenbehaftete Umfangskraft in Richtung e_phi (T in Nm, r in mm)
  const ft = (z.T * 1000) / r;
  const Ft = Math.abs(ft);
  const Fr = (Ft * Math.tan(rad(z.alphaN))) / Math.cos(rad(z.beta));
  // Kraft senkrecht zur Flankenlinie: rechtssteigend s = (cos β, +sin β) in (x, phi) ⇒ Fa = −ft·tan β
  const fa = (z.flanke === 'rechts' ? -1 : 1) * ft * tanB;
  const c = Math.cos(rad(z.phi));
  const s = Math.sin(rad(z.phi));
  // e_r = (c, s), e_phi = (−s, c) in (y, z); Radialkraft zeigt zur Radmitte (−e_r)
  const Fy = -s * ft - c * Fr;
  const Fz = c * ft - s * Fr;
  return {
    Ft,
    Fr,
    Fa: Math.abs(fa),
    last: { x: z.x, Fy, Fz, Fa: fa, r, phi: z.phi, T: 0 },
  };
}

/** Momente einer Einzellast um ihren Achspunkt: Mx (Torsion) und Hebelmomente der Axialkraft je Ebene */
function hebel(l: Einzellast) {
  const ry = l.r * Math.cos(rad(l.phi));
  const rz = l.r * Math.sin(rad(l.phi));
  return {
    /** Moment um +x in Nm */
    Mx: (ry * l.Fz - rz * l.Fy) / 1000 + l.T,
    /** Sprung des Biegemoments in Ebene y bzw. z in Nm */
    My: (ry * l.Fa) / 1000,
    Mz: (rz * l.Fa) / 1000,
  };
}

export interface Lagerkraefte {
  A: { y: number; z: number; axial: number; radial: number };
  B: { y: number; z: number; axial: number; radial: number };
}

export interface Schnittgroessen {
  /** Querkräfte in N */
  Qy: number;
  Qz: number;
  /** Biegemomente je Ebene und resultierend in Nm */
  Mby: number;
  Mbz: number;
  Mb: number;
  /** Torsionsmoment in Nm */
  T: number;
  /** Längskraft in N (Zug positiv) */
  N: number;
}

export interface Balkenergebnis {
  lager: Lagerkraefte;
  /** alle Lasten einschließlich Lagerreaktionen als Einzellasten, nach x sortiert */
  lasten: Einzellast[];
  /** Schnittgrößen links (x − 0) und rechts (x + 0) der Stelle x */
  links: (x: number) => Schnittgroessen;
  rechts: (x: number) => Schnittgroessen;
  /** ungünstigere Seite je Größe (Beträge), für den Nachweis an der Stelle x */
  amStelle: (x: number) => Schnittgroessen;
  /** Stellen mit Sprüngen (Lasten, Lager) */
  stellen: number[];
  /** Summe der äußeren Drehmomente in Nm; sollte 0 sein */
  restmoment: number;
  hinweise: string[];
}

const leer = (x: number): Einzellast => ({ x, Fy: 0, Fz: 0, Fa: 0, r: 0, phi: 0, T: 0 });

/** Löst den Balken: Lagerkräfte und Schnittgrößenverläufe */
export function balken(lagerung: Lagerung, lasten: Einzellast[]): Balkenergebnis {
  const { xA, xB } = lagerung;
  if (!(Number.isFinite(xA) && Number.isFinite(xB)) || xA === xB) {
    throw new Error('Die beiden Lager müssen an verschiedenen Stellen liegen.');
  }
  const hinweise: string[] = [];
  // Gleichgewicht je Ebene: FA + FB = −ΣF, FA·xA + FB·xB = Σ(Hebel·Fa·1000 − x·F)
  const reaktion = (F: (l: Einzellast) => number, M: (l: Einzellast) => number) => {
    let S = 0;
    let Q = 0;
    for (const l of lasten) {
      S += F(l);
      Q += M(l) * 1000 - l.x * F(l);
    }
    const FB = (Q + S * xA) / (xB - xA);
    return { FA: -S - FB, FB };
  };
  const ry = reaktion((l) => l.Fy, (l) => hebel(l).My);
  const rz = reaktion((l) => l.Fz, (l) => hebel(l).Mz);
  const sumFa = lasten.reduce((s, l) => s + l.Fa, 0);
  const axA = lagerung.festlager === 'A' ? -sumFa : 0;
  const axB = lagerung.festlager === 'B' ? -sumFa : 0;

  const lagerA: Einzellast = { ...leer(xA), Fy: ry.FA, Fz: rz.FA, Fa: axA };
  const lagerB: Einzellast = { ...leer(xB), Fy: ry.FB, Fz: rz.FB, Fa: axB };
  const alle = [...lasten, lagerA, lagerB].sort((a, b) => a.x - b.x);

  const restmoment = lasten.reduce((s, l) => s + hebel(l).Mx, 0);
  if (Math.abs(restmoment) > 1e-6 * Math.max(1, ...lasten.map((l) => Math.abs(hebel(l).Mx)))) {
    hinweise.push(
      `Die eingeleiteten und abgegebenen Drehmomente heben sich nicht auf (Rest ${restmoment.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Nm). ` +
        'Prüfe Vorzeichen und Beträge der Drehmomente.',
    );
  }
  const xmin = Math.min(...alle.map((l) => l.x));
  const xmax = Math.max(...alle.map((l) => l.x));

  const auswerten = (x: number, inklusive: boolean): Schnittgroessen => {
    let Qy = 0, Qz = 0, Mby = 0, Mbz = 0, T = 0, N = 0;
    for (const l of alle) {
      if (l.x > x || (l.x === x && !inklusive)) continue;
      const h = hebel(l);
      Qy += l.Fy;
      Qz += l.Fz;
      Mby += ((x - l.x) * l.Fy) / 1000 + h.My;
      Mbz += ((x - l.x) * l.Fz) / 1000 + h.Mz;
      T -= h.Mx;
      N -= l.Fa;
    }
    // Rundungsrauschen jenseits der äußersten Last abschneiden
    if (x > xmax || (x === xmax && inklusive)) Mby = Mbz = Qy = Qz = N = 0;
    if (x < xmin) Mby = Mbz = 0;
    // Im Momentenverlauf ist T das übertragene Moment (Vorzeichen des linken Teils)
    return { Qy, Qz, Mby, Mbz, Mb: Math.hypot(Mby, Mbz), T, N };
  };
  const links = (x: number) => auswerten(x, false);
  const rechts = (x: number) => auswerten(x, true);
  const amStelle = (x: number): Schnittgroessen => {
    const a = links(x);
    const b = rechts(x);
    const max = (u: number, v: number) => (Math.abs(u) >= Math.abs(v) ? u : v);
    return {
      Qy: max(a.Qy, b.Qy),
      Qz: max(a.Qz, b.Qz),
      Mby: max(a.Mby, b.Mby),
      Mbz: max(a.Mbz, b.Mbz),
      Mb: Math.max(a.Mb, b.Mb),
      T: max(a.T, b.T),
      N: max(a.N, b.N),
    };
  };

  const kraft = (l: Einzellast) => ({ y: l.Fy, z: l.Fz, axial: l.Fa, radial: Math.hypot(l.Fy, l.Fz) });
  return {
    lager: { A: kraft(lagerA), B: kraft(lagerB) },
    lasten: alle,
    links,
    rechts,
    amStelle,
    stellen: [...new Set(alle.map((l) => l.x))].sort((a, b) => a - b),
    restmoment,
    hinweise,
  };
}

/** Punkte für die Darstellung der Verläufe: gleichmäßig verteilt plus beide Seiten jeder Sprungstelle */
export function verlaufsPunkte(e: Balkenergebnis, von: number, bis: number, n = 200) {
  const xs = new Set<number>();
  for (let i = 0; i <= n; i++) xs.add(von + ((bis - von) * i) / n);
  for (const s of e.stellen) if (s >= von && s <= bis) xs.add(s);
  const pts: { x: number; s: Schnittgroessen }[] = [];
  for (const x of [...xs].sort((a, b) => a - b)) {
    if (e.stellen.includes(x)) {
      pts.push({ x, s: e.links(x) }, { x, s: e.rechts(x) });
    } else pts.push({ x, s: e.rechts(x) });
  }
  return pts;
}

/**
 * Vergleichsmoment nach der Gestaltänderungsenergiehypothese (Roloff/Matek Gl. 11.7):
 * Mv = √(Mb² + 0,75·(α0·T)²), α0 = σb,zul / (1,73·τt,zul) ≈ 0,7 / 1,0 / 1,5.
 */
export function vergleichsmoment(Mb: number, T: number, alpha0: number): number {
  return Math.sqrt(Mb ** 2 + 0.75 * (alpha0 * T) ** 2);
}

/**
 * Mindestdurchmesser (Richtwert) aus dem Vergleichsmoment (Roloff/Matek Gl. 11.8/11.9):
 * d' = ∛(32·Mv / (π·σb,zul·(1 − k⁴))), k = di/da. Mv in Nm, σb,zul in N/mm², Ergebnis in mm.
 */
export function mindestdurchmesser(Mv: number, sigmaZul: number, k = 0): number {
  if (!(sigmaZul > 0)) return NaN;
  return Math.cbrt((32 * Math.abs(Mv) * 1000) / (Math.PI * sigmaZul * (1 - k ** 4)));
}
