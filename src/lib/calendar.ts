// Generated snapshot for widelkiplacowe.pl MCP.
export const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
export const add = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);

/* Wielkanoc (algorytm Meeusa/Jonesa/Butchera). */
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
  return day(y, month, dd);
}

export interface Holiday { date: string; name: string; dow: number }

const HOLIDAY_CACHE_MIN_YEAR = 2025;
const HOLIDAY_CACHE_MAX_YEAR = 2100;
const holidaysCache = new Map<number, readonly Readonly<Holiday>[]>();
const holidayDatesCache = new Map<number, ReadonlySet<string>>();

function isCachedHolidayYear(y: number): boolean {
  return Number.isInteger(y) && y >= HOLIDAY_CACHE_MIN_YEAR && y <= HOLIDAY_CACHE_MAX_YEAR;
}

function computeHolidays(y: number): readonly Readonly<Holiday>[] {
  const e = easter(y);
  const list: [Date, string][] = [
    [day(y, 1, 1), 'Nowy Rok'], [day(y, 1, 6), 'Trzech Króli'],
    [e, 'Wielkanoc'], [add(e, 1), 'Poniedziałek Wielkanocny'],
    [day(y, 5, 1), 'Święto Pracy'], [day(y, 5, 3), 'Święto Konstytucji 3 Maja'],
    [add(e, 49), 'Zielone Świątki'], [add(e, 60), 'Boże Ciało'],
    [day(y, 8, 15), 'Wniebowzięcie NMP'], [day(y, 11, 1), 'Wszystkich Świętych'],
    [day(y, 11, 11), 'Narodowe Święto Niepodległości'],
    [day(y, 12, 24), 'Wigilia'], [day(y, 12, 25), 'Boże Narodzenie, pierwszy dzień'], [day(y, 12, 26), 'Boże Narodzenie, drugi dzień'],
  ];
  // Trzech Króli wolne od 2011 r., Wigilia od 2025 r. (wcześniejsze lata liczymy bez nich)
  return Object.freeze(
    list
      .filter(([d]) => !(iso(d).endsWith('-01-06') && y < 2011) && !(iso(d).endsWith('-12-24') && y < 2025))
      .map(([d, name]) => Object.freeze({ date: iso(d), name, dow: d.getUTCDay() }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  );
}

function cachedHolidays(y: number): readonly Readonly<Holiday>[] {
  if (!isCachedHolidayYear(y)) return computeHolidays(y);
  let cached = holidaysCache.get(y);
  if (cached === undefined) {
    cached = computeHolidays(y);
    holidaysCache.set(y, cached);
  }
  return cached;
}

export function holidays(y: number): Holiday[] {
  return cachedHolidays(y).map(h => ({ date: h.date, name: h.name, dow: h.dow }));
}

export function holidayDates(y: number): ReadonlySet<string> {
  if (!isCachedHolidayYear(y)) return new Set(computeHolidays(y).map(h => h.date));
  let cached = holidayDatesCache.get(y);
  if (cached === undefined) {
    cached = new Set(cachedHolidays(y).map(h => h.date));
    holidayDatesCache.set(y, cached);
  }
  return cached;
}

export const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
export const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const DOW = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

export interface MonthWork { month: number; name: string; days: number; hours: number; weekdays: number; holidays: Holiday[] }

export function workYear(y: number) {
  const hol = holidays(y);
  const months: MonthWork[] = [];
  for (let m = 1; m <= 12; m++) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let weekdays = 0;
    for (let d = 1; d <= last; d++) { const w = day(y, m, d).getUTCDay(); if (w >= 1 && w <= 5) weekdays++; }
    const mh = hol.filter(h => Number(h.date.slice(5, 7)) === m);
    const minus = mh.filter(h => h.dow !== 0).length; // święto w dzień roboczy albo w sobotę
    const days = weekdays - minus;
    months.push({ month: m, name: MONTHS[m - 1], days, hours: days * 8, weekdays, holidays: mh });
  }
  const days = months.reduce((s, x) => s + x.days, 0);
  return {
    year: y, months, holidays: hol, days, hours: days * 8,
    saturdays: hol.filter(h => h.dow === 6),   // za święto w sobotę firma daje inny dzień wolny
    sundays: hol.filter(h => h.dow === 0),
  };
}
