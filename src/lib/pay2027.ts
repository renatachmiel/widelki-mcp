// Generated snapshot for widelkiplacowe.pl MCP.
import { T, uop, type Rates, type UopOpts } from './b2b';
import { Y2027, PIT2027 } from './y2027';

const base2027 = { ...T, year: 2027, minWage: Y2027.minWage, avgWageForecast: Y2027.avgWageForecast, capER: Y2027.zusCap };

/* Skala z dzisiejszych przepisów: 12% do 120 000 zł, 32% powyżej. */
export const T2027_OLD: Rates = { ...base2027 };
/* Skala z ustawy (druk 3293): 12% do 130 000 zł, 24% do 150 000 zł, 32% powyżej. */
export const T2027_NEW: Rates = { ...base2027, pitThreshold: PIT2027.t1, pitMid: PIT2027.mid, pitMidThreshold: PIT2027.t2 };
/* To, co obowiązuje: nowa skala dopiero po publikacji ustawy. */
export const T2027: Rates = PIT2027.inForce ? T2027_NEW : T2027_OLD;

export const uop2027 = (g: number, o: Omit<UopOpts, 't'> = {}) => uop(g, { ...o, t: T2027 });
/* Ile więcej na rękę (średnio w miesiącu) da nowa skala, gdy ustawa wejdzie w życie. */
export const pitGain = (g: number, o: Omit<UopOpts, 't'> = {}) =>
  Math.round((uop(g, { ...o, t: T2027_NEW }).net - uop(g, { ...o, t: T2027_OLD }).net) * 100) / 100;
export const PIT_PENDING = !PIT2027.inForce && !PIT2027.vetoed;
