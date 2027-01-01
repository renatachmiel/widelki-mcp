// Generated snapshot for widelkiplacowe.pl MCP.
import { T, employerCost, zusContrib, type Rates } from './b2b';
const r2 = (v: number) => Math.round(v * 100) / 100;

export interface ZlOpts { student?: boolean; under26?: boolean; sick?: boolean; pit2?: boolean }

/* Jedna umowa zlecenie, jedyny tytuł do ZUS: symulacja 12 miesięcy (limit 30-krotności E/R, miesięczny limit
   250% podstawy dobrowolnego chorobowego z art. 20 ust. 3 ustawy systemowej, ulga dla młodych). Zleceniodawca
   przez cały rok pobiera najniższą stawkę podatku, także po progu (art. 41 ust. 1 ustawy o PIT). Wyższy podatek
   wychodzi dopiero w zeznaniu rocznym: doplata = podatek z rocznej skali minus pobrane zaliczki (ujemna: zwrot). student = uczeń lub student do 26 lat (bez ZUS i zdrowotnej, ale z limitem ulgi PIT).
   under26 = ulga dla młodych (PIT 0 do t.youthLimit w roku). pit2 = złożony PIT-2 (t.pitReduce mniej podatku). */
export function zlecenie(gross: number, o: ZlOpts = {}, t: Rates = T) {
  const young = !!(o.student || o.under26);
  const sickBase = Math.min(gross, r2(2.5 * t.avgWageForecast));
  let cumER = 0, cumRev = 0, cumIncome = 0;
  const months: number[] = [];
  const tot = { social: 0, health: 0, pit: 0, net: 0, erCost: 0 };
  let thresholdMonth: number | null = null, youthMonth: number | null = null, zusCapMonth: number | null = null;
  for (let m = 1; m <= 12; m++) {
    let erBase = 0, social = 0, health = 0;
    if (!o.student) {
      erBase = Math.max(0, Math.min(gross, t.capER - cumER));
      if (erBase < gross && zusCapMonth === null) zusCapMonth = m;
      cumER += gross;
      social = r2(zusContrib(erBase, t.eeEmer) + zusContrib(erBase, t.eeRent) + (o.sick ? zusContrib(sickBase, t.eeChor) : 0));
      health = zusContrib(Math.max(0, gross - social), t.health);
    }
    const exempt = young ? Math.max(0, Math.min(gross, t.youthLimit - cumRev)) : 0;
    cumRev += gross;
    if (young && cumRev > t.youthLimit && youthMonth === null) youthMonth = m;
    const taxed = gross - exempt;
    const socialDed = exempt > 0 ? (gross > 0 ? social * taxed / gross : 0) : social;
    const kup = r2((taxed - socialDed) * 0.2);
    const base = Math.max(0, Math.round((Math.round(taxed * 100) - Math.round(socialDed * 100) - Math.round(kup * 100)) / 100));
    cumIncome += base;
    if (cumIncome > t.pitThreshold && thresholdMonth === null) thresholdMonth = m;
    const pit = Math.max(0, Math.round(base * t.pitLow - (o.pit2 ? t.pitReduce : 0)));
    const net = r2(gross - social - health - pit);
    const erCost = o.student ? gross : r2(employerCost(gross, t, erBase));
    months.push(net);
    tot.social += social; tot.health += health; tot.pit += pit; tot.net += net; tot.erCost += erCost;
  }
  const midTop = t.pitMid ? t.pitMidThreshold! : t.pitThreshold;
  const mid = Math.max(0, Math.min(cumIncome, midTop) - t.pitThreshold), high = Math.max(0, cumIncome - midTop);
  const yearPit = Math.max(0, Math.round((cumIncome - mid - high) * t.pitLow + mid * (t.pitMid ?? 0) + high * t.pitHigh - 12 * t.pitReduce));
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
    doplata: thresholdMonth ? yearPit - tot.pit : 0,
    youthMonth,
    zusCapMonth,
  };
}
export function ekwiwalent(monthly: number, days: number, fte = 1, t: Rates = T) {
  const coef = r2(Math.round(t.workdaysUoP / 12 * 100) / 100 * fte);
  const daily = r2(monthly / coef);
  return { coef, daily, hourly: r2(daily / 8), total: r2(daily * days) };
}
