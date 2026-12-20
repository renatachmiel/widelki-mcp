// Generated snapshot for widelkiplacowe.pl MCP.
import { T } from './b2b';
const r2 = (v: number) => Math.round(v * 100) / 100;

export interface ZlOpts { student?: boolean; under26?: boolean; sick?: boolean; pit2?: boolean }

/* Jedna umowa zlecenie, jedyny tytuł do ZUS: symulacja 12 miesięcy (limit 30-krotności E/R, ulga dla młodych
   do 85 528 zł i próg PIT 120 000 zł). student = uczeń lub student do 26 lat (bez ZUS i zdrowotnej, ale z limitem
   ulgi PIT). under26 = ulga dla młodych (PIT 0 do 85 528 zł w roku). pit2 = złożony PIT-2 (300 zł mniej podatku). */
export function zlecenie(gross: number, o: ZlOpts = {}) {
  const young = !!(o.student || o.under26);
  let cumER = 0, cumRev = 0, cumIncome = 0;
  const months: number[] = [];
  const tot = { social: 0, health: 0, pit: 0, net: 0, erCost: 0 };
  let thresholdMonth: number | null = null, youthMonth: number | null = null, zusCapMonth: number | null = null;
  for (let m = 1; m <= 12; m++) {
    let erBase = 0, social = 0, health = 0;
    if (!o.student) {
      erBase = Math.max(0, Math.min(gross, T.capER - cumER));
      if (erBase < gross && zusCapMonth === null) zusCapMonth = m;
      cumER += gross;
      social = r2(r2(erBase * (T.eeEmer + T.eeRent)) + (o.sick ? r2(gross * T.eeChor) : 0));
      health = r2((gross - social) * T.health);
    }
    const exempt = young ? Math.max(0, Math.min(gross, T.youthLimit - cumRev)) : 0;
    cumRev += gross;
    if (young && cumRev > T.youthLimit && youthMonth === null) youthMonth = m;
    const taxed = gross - exempt;
    const socialDed = exempt > 0 ? (gross > 0 ? social * taxed / gross : 0) : social;
    const kup = r2((taxed - socialDed) * 0.2);
    const base = Math.max(0, Math.round((Math.round(taxed * 100) - Math.round(socialDed * 100) - Math.round(kup * 100)) / 100));
    const low = Math.max(0, Math.min(base, T.pitThreshold - cumIncome));
    const high = base - low;
    if (high > 0 && thresholdMonth === null) thresholdMonth = m;
    cumIncome += base;
    const pit = Math.max(0, Math.round(low * T.pitLow + high * T.pitHigh - (o.pit2 ? T.pitReduce : 0)));
    const net = r2(gross - social - health - pit);
    const fp = !o.student && gross >= T.minWage ? r2(gross * T.erFp) : 0;
    const erCost = o.student ? gross : r2(gross + r2(erBase * T.erEmer) + r2(erBase * T.erRent) + r2(gross * T.erWyp) + fp + r2(gross * T.erFgsp));
    months.push(net);
    tot.social += social; tot.health += health; tot.pit += pit; tot.net += net; tot.erCost += erCost;
  }
  const avg = (v: number) => r2(v / 12);
  return {
    gross,
    social: avg(tot.social),
    health: avg(tot.health),
    pit: avg(tot.pit),
    net: avg(tot.net),
    erCost: avg(tot.erCost),
    months,
    firstMonthNet: months[0],
    thresholdMonth,
    youthMonth,
    zusCapMonth,
  };
}
