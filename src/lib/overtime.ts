// Generated snapshot for widelkiplacowe.pl MCP.
import { workYear } from './calendar.ts';

const r2 = (v: number) => Math.round(v * 100) / 100;

export function overtimeMonths(years: number[]) {
  return years.flatMap(y => workYear(y).months.map(m => ({ year: y, month: m.month, label: m.name, hours: m.hours })));
}

export function overtime(pay: number, hours: number, h50: number, h100: number) {
  const rate = pay / hours;
  const per50 = r2(rate * 1.5), per100 = r2(rate * 2);
  const total = r2(per50 * h50 + per100 * h100);
  const normal = r2(r2(rate) * (h50 + h100));
  return { rate: r2(rate), per50, per100, normal, extra: r2(total - normal), total };
}
