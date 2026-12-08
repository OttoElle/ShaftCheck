/** Navigation über den URL-Hash: #/p/<welle>[/<modul>[/<querschnitt>]] bzw. #/p/<welle>/bericht */
export type Modul = 'grunddaten' | 'entwurf' | 'gestaltung' | 'nachweis' | 'lagerung' | 'verbindungen' | 'verformung' | 'spezifikation';

export function href(pid: string, modul?: Modul | 'bericht', qid?: string) {
  return `#/p/${pid}${modul ? `/${modul}` : ''}${qid ? `/${qid}` : ''}`;
}
