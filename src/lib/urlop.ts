// Generated snapshot for widelkiplacowe.pl MCP.
export const SCHOOLS = [
  { id: 'brak', label: 'Brak albo podstawowa (0 lat)', years: 0 },
  { id: 'zaw2', label: 'Zawodowa 2-letnia (2 lata)', years: 2 },
  { id: 'zaw', label: 'Zawodowa 3-letnia (3 lata)', years: 3 },
  { id: 'lo', label: 'Liceum (4 lata)', years: 4 },
  { id: 'tech4', label: 'Technikum 4-letnie (4 lata)', years: 4 },
  { id: 'tech', label: 'Technikum 5-letnie (5 lat)', years: 5 },
  { id: 'pol', label: 'Szkoła policealna (6 lat)', years: 6 },
  { id: 'wyz', label: 'Studia (8 lat)', years: 8 },
] as const;

export const ETATY = [
  { id: '1/1', label: 'Cały etat', n: 1, d: 1 },
  { id: '7/8', label: '7/8 etatu', n: 7, d: 8 },
  { id: '4/5', label: '4/5 etatu', n: 4, d: 5 },
  { id: '3/4', label: '3/4 etatu', n: 3, d: 4 },
  { id: '1/2', label: '1/2 etatu', n: 1, d: 2 },
  { id: '1/4', label: '1/4 etatu', n: 1, d: 4 },
] as const;

export interface Urlop { staz: number; base: number; year: number; months: number; now: number; hours: number; nowHours: number; toFull: number }

/** work: lata pracy, school: lata za szkołę, n/d: etat, months: miesiące pracy w tej firmie w danym roku (1–12). */
export function urlop(work: number, school: number, n: number, d: number, months = 12): Urlop {
  const rawStaz = work + school;
  const base = rawStaz >= 10 - 1e-9 ? 26 : 20;              // art. 154 § 1
  const rounded = Math.round(rawStaz * 100) / 100;
  const staz = base === 20 && rounded >= 10 ? 9.99 : rounded;
  const year = Math.ceil(base * n / d - 1e-9);              // art. 154 § 2: część etatu, w górę do pełnego dnia
  const now = Math.min(year, Math.ceil(year * months / 12 - 1e-9)); // art. 155²a i 155³
  const toFull = base === 26 ? 0 : Math.max(0.01, Math.round((10 - staz) * 100) / 100);
  return { staz, base, year, months, now, hours: year * 8, nowHours: now * 8, toFull };
}
