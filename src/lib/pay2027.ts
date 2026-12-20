// Generated snapshot for widelkiplacowe.pl MCP.
import { T, T27, T27_OLD, T27_NEW, uop, type Rates, type UopOpts } from './b2b';
import { PIT2027 } from './y2027';

/* Skala z dzisiejszych przepisów: 12% do 120 000 zł, 32% powyżej. */
export const T2027_OLD: Rates = T27_OLD;
/* Skala z ustawy (druk 3293): 12% do 130 000 zł, 24% do 150 000 zł, 32% powyżej. */
export const T2027_NEW: Rates = T27_NEW;
/* To, co obowiązuje: nowa skala dopiero po publikacji ustawy. */
export const T2027: Rates = T27;

export const uop2027 = (g: number, o: Omit<UopOpts, 't'> = {}) => uop(g, { ...o, t: T2027 });
/* Ile więcej na rękę (średnio w miesiącu) da nowa skala, gdy ustawa wejdzie w życie. */
export const pitGain = (g: number, o: Omit<UopOpts, 't'> = {}) =>
  Math.round((uop(g, { ...o, t: T2027_NEW }).net - uop(g, { ...o, t: T2027_OLD }).net) * 100) / 100;
export const PIT_PENDING = !PIT2027.inForce && !PIT2027.vetoed;
