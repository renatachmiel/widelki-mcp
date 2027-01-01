// Generated snapshot for widelkiplacowe.pl MCP.
import { T27 as TN } from './b2b.ts';
import { odprawa } from './odprawa.ts';
export type Staz = 'lt2' | '2to8' | 'gt8';
export const MONTHS: Record<Staz, number> = { lt2: 1, '2to8': 2, gt8: 3 };

export function odprawaZw(pay: number, staz: Staz, rate = 0.12, minWage = TN.minWage) {
  const months = MONTHS[staz];
  const cap = 15 * minWage;
  const full = Math.round(pay * months * 100) / 100;
  const capped = full > cap;
  const o = odprawa(capped ? cap : full, 1, rate);
  return { months, cap, capped, ...o };
}
