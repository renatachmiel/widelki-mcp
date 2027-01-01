// Generated snapshot for widelkiplacowe.pl MCP.
import { T } from './b2b.ts';
import { Y2027 } from './y2027.ts';
import { EE, r2e as r2 } from './l4.ts';
export const MIN_WAGE: Record<number, number> = { 2026: T.minWage, 2027: Y2027.minWage };
export const LATEST_MIN_WAGE_YEAR = Math.max(...Object.keys(MIN_WAGE).map(Number));
export const WEEKS = { maternity: 20, parental: 32, other: 9 };
export const FLOOR = 1000; // świadczenie rodzicielskie, art. 17c ust. 5 ustawy o świadczeniach rodzinnych

/* Miesięczny zasiłek na rękę: 12% od kwoty zaokrąglonej do złotych, minus 300 zł przy PIT-2, potem dopłata do 1000 zł. */
function netBeforeFloor(benefit: number, pit2 = true) {
  const pit = Math.max(0, Math.round(Math.round(benefit) * T.pitLow - (pit2 ? T.pitReduce : 0)));
  return r2(benefit - pit);
}

export function onHand(benefit: number, pit2 = true) {
  return Math.max(netBeforeFloor(benefit, pit2), FLOOR);
}

export function macierzynski(gross: number, year = 2026, fullTime = true) {
  const minWage = MIN_WAGE[year] ?? (year >= LATEST_MIN_WAGE_YEAR ? MIN_WAGE[LATEST_MIN_WAGE_YEAR] : T.minWage);
  const minBase = fullTime ? r2(minWage * (1 - EE)) : 0;
  const base = Math.max(r2(gross * (1 - EE)), minBase);
  const g100 = r2(base), g70 = r2(base * 0.7), g815 = r2(base * 0.815);
  const n100 = onHand(g100), rawN70 = netBeforeFloor(g70), n70 = Math.max(rawN70, FLOOR), n815 = onHand(g815);
  const m = (weeks: number) => weeks * 7 / 30; // tydzień w miesiącach po 30 dni, jak w kadrach
  const year100 = r2(n100 * m(WEEKS.maternity) + n70 * m(WEEKS.parental));
  const year815 = r2(n815 * m(WEEKS.maternity + WEEKS.parental));
  return { base, minBase, fullTime, lifted: base > r2(gross * (1 - EE)), g100, g70, g815, n100, n70, n815, year100, year815, floored: rawN70 < FLOOR };
}
