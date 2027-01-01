// Generated snapshot for widelkiplacowe.pl MCP.
import { workYear } from './calendar.ts';
import { MIN_WAGE } from './macierzynski.ts';

const r2 = (v: number) => Math.round(v * 100) / 100;

export function nightRates(year: number) {
  const min = MIN_WAGE[year];
  return workYear(year).months.map(m => ({ year, month: m.month, label: m.name, hours: m.hours, base: r2(min / m.hours), rate: r2(min / m.hours * 0.2) }));
}
