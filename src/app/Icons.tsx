/** Kleine Strich-Icons (24er Raster, currentColor), ohne externe Abhängigkeit */
const PFADE = {
  plus: 'M12 5v14M5 12h14',
  import: 'M12 3v12M7 10l5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  export: 'M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  report: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
  print: 'M6 9V3h12v6M6 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-2M6 14h12v7H6z',
  check: 'M5 12l5 5 9-10',
  left: 'M15 6l-6 6 6 6',
  verwerfen: 'M9 14l-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-3',
  right: 'M9 6l6 6-6 6',
  welle: 'M3 10h4V8h4v-1h4v1h4v2h2v4h-2v2h-4v1h-4v-1H7v-2H3z',
  entwurf: 'M3 20h18M4 16l4-6 4 3 4-7 4 5',
  gestaltung: 'M3 9h4V7h6v2h8v6h-8v2H7v-2H3zM10 7v10',
  nachweis: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
  oeffnen: 'M5 12h14M13 6l6 6-6 6',
  info: 'M12 8h.01M11 12h1v5h1',
  lager: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 4.5v1.5M12 18v1.5M4.5 12h1.5M18 12h1.5',
  verbindung: 'M3 9h18v6H3zM8 9V6h8v3M8 15v3h8v-3M10 9v6',
  verformung: 'M3 8q9 9 18 0M3 8v4M21 8v4M1.5 12h3M19.5 12h3',
  spezifikation: 'M2 8h20v8H2zM9 8v8M15.5 8v8M3.5 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M11 12h3M17.5 10.5l2 3',
  cad: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  fase: 'M4 20V9l5-5h11',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
} as const;

export type IconName = keyof typeof PFADE;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PFADE[name]} />
    </svg>
  );
}
