// Generated snapshot for widelkiplacowe.pl MCP.
import { Y2027, PIT2027 } from './y2027.ts';
export const T = {
  "year": 2026,
  "minWage": 4806,
  "avgWageForecast": 9420,
  "capER": 282600,
  "avgWageQ4": 9228.64,
  "eeEmer": 0.0976,
  "eeRent": 0.015,
  "eeChor": 0.0245,
  "health": 0.09,
  "kup": 250,
  "kupFar": 300,
  "pitReduce": 300,
  "youthLimit": 85528,
  "ppkEe": 0.02,
  "ppkEr": 0.015,
  "erEmer": 0.0976,
  "erRent": 0.065,
  "erWyp": 0.0167,
  "erFp": 0.0245,
  "erFgsp": 0.001,
  "pitLow": 0.12,
  "pitHigh": 0.32,
  "pitThreshold": 120000,
  "freeReduce": 3600,
  "linear": 0.19,
  "zEmer": 0.1952,
  "zRent": 0.08,
  "zChor": 0.0245,
  "zWyp": 0.0167,
  "zFp": 0.0245,
  "healthLinear": 0.049,
  "healthMin": 432.54,
  "linearHealthDeductCap": 14100,
  "weekdays": 261,
  "holidaysWeekday": 8,
  "workdaysUoP": 251
};
const base27 = {
  ...T, year: 2027, minWage: Y2027.minWage, avgWageForecast: Y2027.avgWageForecast, capER: Y2027.zusCap,
  healthMin: Y2027.healthMin, linearHealthDeductCap: Y2027.linearHealthDeductCap,
  weekdays: 261, holidaysWeekday: 8, workdaysUoP: 251,
};
/* Skala z dzisiejszych przepisów (12% do 120 000 zł, potem 32%) i skala z ustawy z druku 3293 (po wejściu w życie). */
export const T27_OLD: Rates = { ...base27 };
export const T27_NEW: Rates = { ...base27, pitThreshold: PIT2027.t1, pitMid: PIT2027.mid, pitMidThreshold: PIT2027.t2 };
export const T27: Rates = PIT2027.inForce ? T27_NEW : T27_OLD;
const r2 = (v: number) => Math.round(v * 100) / 100;

// Podstawa w groszach, stawka w punktach bazowych. Każdą składkę ZUS zaokrąglamy osobno (§ 20 ust. 1, Dz.U. 2022 poz. 1771).
export const zusContrib = (base: number, rate: number) =>
  Math.round(Math.round(base * 100) * Math.round(rate * 10_000) / 10_000) / 100;

/* Składki społeczne pracownika: emerytalna, rentowa i chorobowa zaokrąglane osobno w groszach. */
export const employeeSocial = (gross: number, erBase = gross, t: Rates = T) =>
  r2(zusContrib(erBase, t.eeEmer) + zusContrib(erBase, t.eeRent) + zusContrib(gross, t.eeChor));

/* Podstawa zaliczki w pełnych złotych (art. 63 § 1 Ordynacji podatkowej), liczona w groszach. */
export const taxBase = (rev: number, social: number, kup: number) => Math.max(0, Math.round((Math.round(rev * 100) - Math.round(social * 100) - Math.round(kup * 100)) / 100));

/* Składka zdrowotna pracownika na etacie: 9%, ale nie więcej niż zaliczka na podatek policzona po staremu, według przepisów
   z 31 grudnia 2021 (17% i 43,76 zł kwoty zmniejszającej, bez ulgi dla młodych): art. 83 ust. 1, 2a i 2b ustawy o świadczeniach
   zdrowotnych. Obniża składkę tylko przy małej części etatu, poniżej ok. 1250 zł brutto. Na zleceniu z kosztami 20%
   stara zaliczka (13,6% bez kwoty zmniejszającej) jest zawsze wyższa niż 9%, więc tam nie ma czego obniżać.
   income = podstawa zdrowotnej, base = podstawa zaliczki w pełnych złotych od całego przychodu z tej firmy (bez ulgi dla młodych). */
export const employeeHealth = (income: number, base: number, t: Rates = T) =>
  Math.min(zusContrib(Math.max(0, income), t.health), Math.max(0, r2(base * 0.17 - 43.76)));

/* Miesięczny koszt firmy bez PPK: pensja + składki firmy, każda zaokrąglona osobno, jak w dokumentach ZUS.
   erBase = podstawa emerytalnej i rentowej po rocznym limicie 30-krotności. Fundusz Pracy dopiero od najniższej krajowej. */
export const employerCost = (gross: number, t: Rates = T, erBase = gross) =>
  gross + zusContrib(erBase, t.erEmer) + zusContrib(erBase, t.erRent)
  + zusContrib(gross, t.erWyp) + zusContrib(gross, t.erFgsp)
  + (gross >= t.minWage ? zusContrib(gross, t.erFp) : 0);

export type Zus = 'full' | 'pref' | 'start';
export type Form = 'ryczalt' | 'liniowy' | 'skala';

export type Rates = typeof T & { pitMid?: number; pitMidThreshold?: number };
/* Opcje umowy o pracę. `t` = zestaw stawek (domyślnie 2026, stawki 2027 w src/lib/pay2027.ts). */
/* under26 = ulga dla młodych: przychód do youthLimit w roku bez podatku (od stycznia, wypłaty przed 26. urodzinami). */
export interface UopOpts { kupFar?: boolean; ppk?: boolean; under26?: boolean; t?: Rates }
export interface B2bOpts { form: Form; ryczaltRate: number; zus: Zus; sick: boolean; costs: number; unpaidDays: number }

export const B2B_DEFAULTS: B2bOpts = { form: 'ryczalt', ryczaltRate: 0.12, zus: 'full', sick: true, costs: 300, unpaidDays: 28 };

/* Umowa o pracę: 12 miesięcy przy stałej pensji (limit 30-krotności i próg 120 000 zł). */
export function uop(gross: number, o: UopOpts = {}) {
  const t = o.t ?? T;
  let cumER = 0, cumIncome = 0, cumRev = 0;
  const months: number[] = [];
  let tot = { net: 0, pit: 0, social: 0, health: 0, ppk: 0, erCost: 0, pension: 0 };
  let thresholdMonth: number | null = null, youthMonth: number | null = null;
  for (let m = 1; m <= 12; m++) {
    const erBase = Math.max(0, Math.min(gross, t.capER - cumER));
    cumER += gross;
    const social = employeeSocial(gross, erBase, t);
    const ppkEr = o.ppk ? zusContrib(gross, t.ppkEr) : 0;
    const ppkEe = o.ppk ? zusContrib(Math.max(0, gross), t.ppkEe) : 0;
    // Ulga dla młodych: zwolniona część przychodu (pensja + wpłata firmy do PPK) do limitu w roku.
    // Od części zwolnionej nie odlicza się składek (proporcja), a koszty tylko do wysokości części opodatkowanej (art. 22 ust. 3b).
    const rev = gross + ppkEr;
    const health = employeeHealth(gross - social, taxBase(rev, social, o.kupFar ? t.kupFar : t.kup), t);
    const exempt = o.under26 ? Math.max(0, Math.min(rev, t.youthLimit - cumRev)) : 0;
    cumRev += rev;
    const taxed = rev - exempt;
    const socialDed = exempt > 0 ? social * taxed / rev : social;
    const kup = Math.min(o.kupFar ? t.kupFar : t.kup, taxed);
    // Podstawa w groszach przed zaokrągleniem do złotych (art. 63 § 1 Ordynacji podatkowej).
    const base = Math.max(0, Math.round((Math.round(taxed * 100) - Math.round(socialDed * 100) - Math.round(kup * 100)) / 100));
    // Skala: 12% do progu, opcjonalnie stawka środkowa (24% od 130 000 do 150 000 zł w ustawie na 2027), potem 32%.
    const midTop = t.pitMid ? t.pitMidThreshold! : t.pitThreshold;
    const low = Math.max(0, Math.min(base, t.pitThreshold - cumIncome));
    const mid = t.pitMid ? Math.max(0, Math.min(base - low, midTop - Math.max(cumIncome, t.pitThreshold))) : 0;
    const high = base - low - mid;
    if (base - low > 0 && thresholdMonth === null) thresholdMonth = m;
    cumIncome += base;
    const pit = Math.max(0, Math.round(low * t.pitLow + mid * (t.pitMid ?? 0) + high * t.pitHigh - t.pitReduce));
    // youthMonth = pierwszy miesiąc, w którym przy uldze firma pobiera zaliczkę.
    if (o.under26 && pit > 0 && youthMonth === null) youthMonth = m;
    const net = r2(gross - social - health - pit - ppkEe);
    const erCost = employerCost(gross, t, erBase) + ppkEr;
    months.push(net);
    tot.net += net; tot.pit += pit; tot.social += social; tot.health += health; tot.ppk += ppkEe; tot.erCost += erCost;
    tot.pension += erBase * (t.eeEmer + t.erEmer);
  }
  const avg = (v: number) => r2(v / 12);
  return {
    gross, months, thresholdMonth, youthMonth,
    net: avg(tot.net), pit: avg(tot.pit), social: avg(tot.social), health: avg(tot.health), ppk: avg(tot.ppk),
    erCost: avg(tot.erCost), pension: avg(tot.pension),
    sickPay: r2(gross * (1 - 0.1371) * 0.8),
  };
}

/* Wypłata na rękę w pierwszym miesiącu roku (styczeń, przed narastającymi limitami z kolejnych miesięcy). */
function uopFirstMonthNet(gross: number, o: UopOpts = {}) {
  const t = o.t ?? T;
  const erBase = Math.max(0, Math.min(gross, t.capER));
  const social = employeeSocial(gross, erBase, t);
  const ppkEr = o.ppk ? zusContrib(gross, t.ppkEr) : 0;
  const ppkEe = o.ppk ? zusContrib(Math.max(0, gross), t.ppkEe) : 0;
  const rev = gross + ppkEr;
  const health = employeeHealth(gross - social, taxBase(rev, social, o.kupFar ? t.kupFar : t.kup), t);
  const exempt = o.under26 ? Math.max(0, Math.min(rev, t.youthLimit)) : 0;
  const taxed = rev - exempt;
  const socialDed = exempt > 0 ? social * taxed / rev : social;
  const kup = Math.min(o.kupFar ? t.kupFar : t.kup, taxed);
  const base = Math.max(0, Math.round((Math.round(taxed * 100) - Math.round(socialDed * 100) - Math.round(kup * 100)) / 100));
  const midTop = t.pitMid ? t.pitMidThreshold! : t.pitThreshold;
  const low = Math.max(0, Math.min(base, t.pitThreshold));
  const mid = t.pitMid ? Math.max(0, Math.min(base - low, midTop - Math.max(0, t.pitThreshold))) : 0;
  const high = base - low - mid;
  const pit = Math.max(0, Math.round(low * t.pitLow + mid * (t.pitMid ?? 0) + high * t.pitHigh - t.pitReduce));
  return r2(gross - social - health - pit - ppkEe);
}

/* Pensja brutto (pełne złote), przy której w pierwszym miesiącu roku zostaje podana kwota na rękę.
   Ludzie znają zwykle kwotę z konta, sprzed progu 120 000 zł, więc liczymy od pierwszego miesiąca. */
export function grossFromNet(net: number, o: UopOpts = {}) {
  let lo = Math.floor(net), hi = Math.ceil(net * 2.5) + 100;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (uopFirstMonthNet(mid, o) < net) lo = mid; else hi = mid;
  }
  // Kwota na rękę nie rośnie idealnie równo (podatek zaokrąglany do złotówki), więc sprawdzamy sąsiednie kwoty
  // i bierzemy najbliższą, przy remisie niższą. Dzięki temu 7147,39 zł na rękę daje 10 000 zł, a nie 10 001 zł.
  let best = lo, diff = Infinity;
  for (let g = Math.max(0, lo - 3); g <= hi + 3; g++) {
    const d = Math.abs(uopFirstMonthNet(g, o) - net);
    if (d < diff - 1e-9) { best = g; diff = d; }
  }
  return best;
}

export function zusSocial(zus: Zus, sick: boolean, t: Rates = T) {
  if (zus === 'start') return { base: 0, social: 0, total: 0, pension: 0 };
  const base = zus === 'full' ? r2(t.avgWageForecast * 0.6) : r2(t.minWage * 0.3);
  const parts = [t.zEmer, t.zRent, t.zWyp, sick ? t.zChor : 0];
  const social = r2(parts.reduce((s, p) => s + r2(base * p), 0));
  const funds = zus === 'full' ? r2(base * t.zFp) : 0;
  return { base, social, total: r2(social + funds), pension: r2(base * t.zEmer) };
}

// Przychód za rok po odliczeniu składek społecznych (bez FP/FS).
export function ryczaltHealth(annualAfterSocial: number, t: Rates = T) {
  const band = annualAfterSocial <= 60_000 ? 0.6 : annualAfterSocial <= 300_000 ? 1 : 1.8;
  return r2(t.avgWageQ4 * band * t.health);
}

/* B2B: średni miesiąc w roku. rate = stawka miesięczna bez VAT za pełny miesiąc pracy. */
export function b2b(rate: number, o: B2bOpts = B2B_DEFAULTS, t: Rates = T) {
  const billable = Math.max(0, t.weekdays - o.unpaidDays) / t.weekdays;
  const revenue = rate * billable;              // średni przychód miesięczny po dniach bez faktury
  const z = zusSocial(o.zus, o.sick, t);
  let health: number, tax: number;
  if (o.form === 'ryczalt') {
    const annualAfterSocial = r2((revenue - z.social) * 12);
    health = ryczaltHealth(annualAfterSocial, t);
    const base = Math.max(0, annualAfterSocial - 0.5 * health * 12);
    tax = base * o.ryczaltRate / 12;
  } else {
    const income = revenue - o.costs - z.total;  // miesięczny dochód po składkach społecznych
    health = r2(Math.max(t.healthMin, Math.max(0, income) * (o.form === 'liniowy' ? t.healthLinear : t.health)));
    const yInc = Math.max(0, income * 12);
    if (o.form === 'liniowy') {
      tax = Math.max(0, (yInc - Math.min(health * 12, t.linearHealthDeductCap)) * t.linear) / 12;
    } else {
      const y = yInc <= t.pitThreshold ? yInc * t.pitLow - t.freeReduce : t.pitThreshold * t.pitLow - t.freeReduce + (yInc - t.pitThreshold) * t.pitHigh;
      tax = Math.max(0, y) / 12;
    }
  }
  tax = r2(tax);
  const net = r2(revenue - z.total - health - tax - o.costs);
  const sickPay = o.sick && z.base ? r2(z.base * (1 - 0.1371) * 0.8) : 0;
  return { rate, revenue: r2(revenue), social: z.total, health, tax, costs: o.costs, net, pension: z.pension, sickPay, zusBase: z.base };
}

const MAX_BREAK_EVEN_STEP = 1e10; // 100 mld zł/mies. — bezpieczny limit chroniący przed nieskończoną pętlą

/* Stawka B2B (bez VAT), przy której średnio na rękę zostaje tyle samo co na etacie. */
export function breakEven(targetNet: number, o: B2bOpts = B2B_DEFAULTS, t: Rates = T) {
  if (b2b(0, o, t).net >= targetNet) return 0;
  const billable = Math.max(0, t.weekdays - o.unpaidDays) / t.weekdays;
  if (billable <= 0) return Infinity;

  const searchBand = (loK: number, hiK: number): number | null => {
    if (loK > hiK || b2b(hiK * 10, o, t).net < targetNet) return null;
    if (b2b(loK * 10, o, t).net >= targetNet) return loK * 10;
    let lo = loK, hi = hiK;
    while (lo < hi) {
      const mid = lo + Math.floor((hi - lo) / 2);
      if (b2b(mid * 10, o, t).net < targetNet) lo = mid + 1; else hi = mid;
    }
    return hi * 10;
  };

  const searchUnbounded = (startK: number): number => {
    if (startK > MAX_BREAK_EVEN_STEP) return Infinity;
    if (b2b(startK * 10, o, t).net >= targetNet) return startK * 10;
    let lo = startK;
    let hi = Math.min(MAX_BREAK_EVEN_STEP, Math.max(startK + 1, Math.ceil(Math.max(10_000, targetNet * 4) / 10)));
    while (hi < MAX_BREAK_EVEN_STEP && b2b(hi * 10, o, t).net < targetNet) {
      lo = hi;
      hi = Math.min(MAX_BREAK_EVEN_STEP, hi * 2);
    }
    return searchBand(lo, hi) ?? Infinity;
  };

  if (o.form === 'ryczalt') {
    const z = zusSocial(o.zus, o.sick, t);
    const annualAfterSocial = (k: number) => r2((k * 10 * billable - z.social) * 12);
    const maxKForLimit = (limit: number) => {
      let k = Math.min(MAX_BREAK_EVEN_STEP, Math.max(0, Math.floor((limit / 12 + z.social) / (10 * billable))));
      while (k < MAX_BREAK_EVEN_STEP && annualAfterSocial(k + 1) <= limit) k++;
      while (k > 0 && annualAfterSocial(k) > limit) k--;
      return annualAfterSocial(k) <= limit ? k : -1;
    };
    const k1 = maxKForLimit(60_000);
    const hit1 = searchBand(0, k1);
    if (hit1 !== null) return hit1;
    const k2 = maxKForLimit(300_000);
    const hit2 = searchBand(k1 + 1, k2);
    if (hit2 !== null) return hit2;
    return searchUnbounded(k2 + 1);
  }

  return searchUnbounded(0);
}
