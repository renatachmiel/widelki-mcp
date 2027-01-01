// Generated snapshot for widelkiplacowe.pl MCP.
export const CPI: Record<number, number> = {
  2010: 102.6, 2011: 104.3, 2012: 103.7, 2013: 100.9, 2014: 100.0, 2015: 99.1, 2016: 99.4, 2017: 102.0, 2018: 101.6,
  2019: 102.3, 2020: 103.4, 2021: 105.1, 2022: 114.4, 2023: 111.4, 2024: 103.6, 2025: 103.6, 2026: 103.5,
};
export const WAGE: Record<number, number> = {
  2009: 3102.96, 2010: 3224.98, 2011: 3399.52, 2012: 3521.67, 2013: 3650.06, 2014: 3783.46, 2015: 3899.78, 2016: 4047.21, 2017: 4271.51,
  2018: 4585.03, 2019: 4918.17, 2020: 5167.47, 2021: 5662.53, 2022: 6346.15, 2023: 7155.48, 2024: 8181.72, 2025: 8903.56,
};
/** Ostatni odczyt płac: III kwartał 2026 (środek kwartału = połowa sierpnia). */
export const WAGE_NOW = { value: 9317.01, at: 2026 + 7.5 / 12, label: 'III kwartał 2026' };
export const FIRST = 2010;

export const SRC = {
  cpi: { name: 'GUS: Roczne wskaźniki cen towarów i usług konsumpcyjnych', url: 'https://stat.gov.pl/obszary-tematyczne/ceny-handel/wskazniki-cen/wskazniki-cen-towarow-i-uslug-konsumpcyjnych-pot-inflacja-/roczne-wskazniki-cen-towarow-i-uslug-konsumpcyjnych' },
  cpi26: { name: 'GUS: Wskaźniki cen w październiku 2026 r.', url: 'https://publikacje.new.stat.gov.pl/portal-publikacje/wskazniki-cen-towarow-i-uslug-konsumpcyjnych-w-pazdzierniku-2026-r' },
  wage: { name: 'GUS: Przeciętne miesięczne wynagrodzenie w gospodarce narodowej w latach 1950–2025', url: 'https://stat.gov.pl/obszary-tematyczne/rynek-pracy/pracujacy-zatrudnieni-wynagrodzenia-koszty-pracy/przecietne-miesieczne-wynagrodzenie-w-gospodarce-narodowej-w-latach-1950-2025,2,1.html' },
  checked: '2026-12-11',
};

type Pt = [number, number];
// Poziom cen: 2009 = 100 w połowie roku, każdy kolejny rok mnożony przez wskaźnik.
const cpiPts: Pt[] = (() => { const p: Pt[] = [[FIRST - 1 + 0.5, 100]]; for (let y = FIRST; CPI[y]; y++) p.push([y + 0.5, p[p.length - 1][1] * CPI[y] / 100]); return p; })();
const wagePts: Pt[] = [...Object.entries(WAGE).map(([y, v]) => [Number(y) + 0.5, v] as Pt), [WAGE_NOW.at, WAGE_NOW.value]];

function at(pts: Pt[], t: number) {
  let i = pts.findIndex(p => p[0] >= t);
  if (i === 0) return pts[0][1];
  if (i === -1) i = pts.length - 1; // po ostatnim punkcie: tempo z ostatniego odcinka
  const [t0, v0] = pts[i - 1], [t1, v1] = pts[i];
  return v0 * Math.pow(v1 / v0, (t - t0) / (t1 - t0));
}
/** 'RRRR-MM' albo data ISO → ułamek roku (środek miesiąca). */
export const yearOf = (iso: string) => Number(iso.slice(0, 4)) + (Number(iso.slice(5, 7)) - 0.5) / 12;

export const prices = (fromIso: string, toIso: string) => at(cpiPts, yearOf(toIso)) / at(cpiPts, yearOf(fromIso));
export const wages = (fromIso: string, toIso: string) => at(wagePts, yearOf(toIso)) / at(wagePts, yearOf(fromIso));
