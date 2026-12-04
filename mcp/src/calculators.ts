// Payroll calculations use the same tax and contribution functions as the website.

import {
  T,
  uop,
  grossFromNet,
  b2b,
  breakEven,
  zusSocial,
  B2B_DEFAULTS,
  type Form,
  type Zus,
  type UopOpts,
  type B2bOpts,
} from '../../src/lib/b2b.ts';
import {
  T2027,
  T2027_NEW,
  PIT_PENDING,
  pitGain,
  uop2027,
} from '../../src/lib/pay2027.ts';
import { Y2027, PIT2027 } from '../../src/lib/y2027.ts';
import { zlecenie } from '../../src/lib/zlecenie.ts';
import { AMOUNTS, amountPath } from '../../src/data/amounts.ts';
import { S } from '../../src/data/sources.ts';
import {
  assertAllowedKeys,
  CALC_DISCLAIMER,
  createEnvelope,
  fmtNum,
  fmtZl0,
  fmtZl2,
  fmtZlAuto,
  getCurrentRatesYear,
  provenance,
  serviceProvenance,
  ToolInputError,
  withUtm,
  type McpToolEnvelope,
  type RatesYear,
  type SourceItem,
} from './envelope.ts';

const r2 = (v: number) => Math.round(v * 100) / 100;

const MONTH_NAMES = [
  'styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec',
  'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień',
];

const MONTH_GEN = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];

// Statutory flat-rate tax brackets for registered business revenue.
const ALLOWED_RYCZALT_RATES = [0.02, 0.03, 0.055, 0.085, 0.1, 0.12, 0.125, 0.14, 0.15, 0.17] as const;

function parsePlnAmount(val: unknown, fieldLabel: string, min = 1, max = 1_000_000): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < min || val > max) {
    throw new ToolInputError(
      `Wpisz w polu ${fieldLabel} liczbę od ${fmtZlAuto(min)} do ${fmtZl0(max)} miesięcznie.`,
    );
  }
  return r2(val);
}

function parseOptionalBool(val: unknown, fallback: boolean, fieldName: string): boolean {
  if (val === undefined) return fallback;
  if (typeof val !== 'boolean') {
    throw new ToolInputError(`Wpisz w polu ${fieldName} wartość logiczną true albo false.`);
  }
  return val;
}

function parseRyczaltRate(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ToolInputError(
      'Podaj stawkę ryczałtu w polu b2bRyczaltRate jako ułamek (np. 0.12 dla 12% lub 0.085 dla 8,5%).',
    );
  }
  const normalized = val >= 2 && val <= 17 ? Math.round((val / 100) * 10_000) / 10_000 : Math.round(val * 10_000) / 10_000;
  const matched = ALLOWED_RYCZALT_RATES.find((r) => Math.abs(r - normalized) < 1e-6);
  if (!matched) {
    throw new ToolInputError(
      'Nieobsługiwana stawka ryczałtu w polu b2bRyczaltRate. Dozwolone ustawowe stawki ryczałtu: 0.02 (2%), 0.03 (3%), 0.055 (5,5%), 0.085 (8,5%), 0.10 (10%), 0.12 (12%), 0.125 (12,5%), 0.14 (14%), 0.15 (15%), 0.17 (17%).',
    );
  }
  return matched;
}

const NET_ALLOWED_KEYS = ['amount', 'mode', 'year', 'ppk', 'under26', 'kupPodwyzszone'] as const;
const COMPARE_ALLOWED_KEYS = [
  'gross',
  'uopNet',
  'b2bRate',
  'zlecenieGross',
  'ppk',
  'under26',
  'kupPodwyzszone',
  'b2bForm',
  'b2bRyczaltRate',
  'b2bZus',
  'b2bSick',
  'b2bCosts',
  'b2bUnpaidDays',
  'zlecenieSick',
  'zleceniePit2',
  'zlecenieStudent',
  'zlecenieUnder26',
] as const;

function netRatesYear(requested: unknown): RatesYear | null {
  if (requested === undefined) return getCurrentRatesYear();
  return requested === 2026 || requested === 2027 ? requested : null;
}

export function netPaySources(year: RatesYear, ppk = false, under26 = false): SourceItem[] {
  return [
    S.zusRates, S.pitScale, S.pitAct, S.healthAct,
    ...(year === 2026 ? [S.min2026, S.cap2026] : [S.min2027, S.cap2027, S.pit2027]),
    ...(ppk ? [S.ppkWho] : []),
    ...(under26 ? [S.youth, S.kasU26] : []),
  ];
}

function comparisonSources(youth = false): SourceItem[] {
  return [
    S.zusRates, S.zus2026, S.zusHealth, S.bizHealth, S.pitScale, S.pitAct, S.zusCivil, S.min2026, S.cap2026,
    ...(youth ? [S.youth] : []),
  ];
}

export function calculatorErrorProvenance(tool: 'policz_netto' | 'porownaj_umowy', args: unknown) {
  const isNet = tool === 'policz_netto';
  const path = isNet ? '/kalkulator-wynagrodzen/' : '/kalkulator-b2b-uop/';
  if (args !== undefined && (!args || typeof args !== 'object' || Array.isArray(args))) return serviceProvenance(path);
  const requested = (args as Record<string, unknown> | undefined)?.year;
  const year = isNet ? netRatesYear(requested) : requested === undefined ? 2026 : null;
  if (year === null) return serviceProvenance(path);
  return provenance(path, year, S.pitAct.name, isNet ? netPaySources(year) : comparisonSources());
}

export function calculateNetPay(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, NET_ALLOWED_KEYS, 'policz_netto');

  const inputAmount = parsePlnAmount(rawArgs.amount, 'amount', 1, 1_000_000);
  const mode = rawArgs.mode === undefined ? 'brutto' : rawArgs.mode;
  if (mode !== 'brutto' && mode !== 'netto') {
    throw new ToolInputError('Wpisz w polu mode wartość "brutto" albo "netto".');
  }

  const year = netRatesYear(rawArgs.year);
  if (year === null) throw new ToolInputError('Wpisz w polu year liczbę całkowitą 2026 albo 2027.');

  const ppk = parseOptionalBool(rawArgs.ppk, false, 'ppk');
  const under26 = parseOptionalBool(rawArgs.under26, false, 'under26');
  const kupPodwyzszone = parseOptionalBool(rawArgs.kupPodwyzszone, false, 'kupPodwyzszone');

  const rates = year === 2027 ? T2027 : T;
  const uopOpts: UopOpts = { kupFar: kupPodwyzszone, ppk, under26, t: rates };

  const gross = mode === 'netto' ? grossFromNet(inputAmount, uopOpts) : inputAmount;
  const result = uop(gross, uopOpts);
  const withPpkPreview = ppk ? result : uop(gross, { ...uopOpts, ppk: true });

  const sumMonthsNet = r2(result.months.reduce((acc, m) => acc + m, 0));
  const annualNetAvg = r2(result.net * 12);
  const annualEmployerCost = r2(result.erCost * 12);

  // First-month contributions match the breakdown on the amount page.
  const firstMonthEmerRent = r2(gross * (rates.eeEmer + rates.eeRent));
  const firstMonthChorobowa = r2(gross * rates.eeChor);

  const isCanonicalAmount = mode === 'brutto' && (AMOUNTS as readonly number[]).includes(gross);
  const canonicalPath = isCanonicalAmount ? amountPath(gross) : '/kalkulator-wynagrodzen/';

  const kupVal = kupPodwyzszone ? rates.kupFar : rates.kup;
  const method =
    `Wyliczenie 12 miesięcy umowy o pracę w ${year} roku przy stałej pensji ${fmtZlAuto(gross)} brutto, ` +
    `kosztach uzyskania przychodu ${fmtZl0(kupVal)} miesięcznie, kwocie zmniejszającej podatek ${fmtZl0(rates.pitReduce)} miesięcznie (PIT-2), ` +
    `${ppk ? 'z wpłatą do PPK (2% pracownik, 1,5% firma)' : 'bez PPK'}, ` +
    `${under26 ? `z ulgą dla młodych (bez podatku do ${fmtZl0(rates.youthLimit)} przychodu w roku)` : 'bez ulgi dla młodych'}. ` +
    `Próg podatkowy wynosi ${fmtZl0(rates.pitThreshold)} dochodu, a roczny limit podstawy składek emerytalnej i rentowej to ${fmtZl0(rates.capER)}.`;

  const thresholdInfo = result.thresholdMonth
    ? ` Od ${MONTH_GEN[result.thresholdMonth - 1]} dochód przekracza ${fmtZl0(rates.pitThreshold)} i wypłata zmienia się z ${fmtZl2(result.months[0])} w styczniu do ${fmtZl2(result.months[11])} w grudniu.`
    : '';
  const minWageNote = gross < rates.minWage
    ? ` Kwota ${fmtZlAuto(gross)} brutto jest niższa niż najniższa krajowa na pełny etat w ${year} roku (${fmtZl0(rates.minWage)} brutto), więc dotyczy części etatu.`
    : '';
  const pit2027Note = year === 2027
    ? PIT2027.inForce
      ? ' Wyliczenie na 2027 rok bierze pod uwagę nową skalę podatkową z Dziennika Ustaw.'
      : ` Skala PIT na 2027 rok pozostaje bez zmian: 12% do 120 000 zł i 32% powyżej (ustawa z druku 3293: ${PIT2027.status}, stan na ${PIT2027.checked}).`
    : '';

  const explanation =
    (mode === 'netto'
      ? `Żeby dostać ${fmtZlAuto(inputAmount)} na rękę w styczniu ${year} roku, pensja na umowie o pracę wynosi ok. ${fmtZlAuto(gross)} brutto miesięcznie. `
      : '') +
    `Z pensji ${fmtZlAuto(gross)} brutto na umowie o pracę w ${year} roku zostaje średnio ${fmtZl2(result.net)} na rękę miesięcznie (${fmtZl2(result.months[0])} w styczniu), a firma płaci łącznie średnio ${fmtZl2(result.erCost)} miesięcznie.` +
    thresholdInfo +
    minWageNote +
    pit2027Note;

  const otherYear: 2026 | 2027 = year === 2026 ? 2027 : 2026;
  const nextSteps = [
    {
      tool: 'porownaj_umowy' as const,
      description: `Porównaj ${fmtZlAuto(gross)} brutto na etacie z B2B i umową zlecenie`,
      arguments: { gross, ppk, under26, kupPodwyzszone },
    },
    {
      tool: 'policz_netto' as const,
      description: `Sprawdź tę samą pensję ${fmtZlAuto(gross)} brutto na stawkach ${otherYear} roku`,
      arguments: { amount: gross, mode: 'brutto', year: otherYear, ppk, under26, kupPodwyzszone },
    },
    ...(!ppk
      ? [
          {
            tool: 'policz_netto' as const,
            description: `Policz opcję z PPK (2% pracownik, 1,5% firma) dla ${fmtZlAuto(gross)} brutto`,
            arguments: { amount: gross, mode: 'brutto', year, ppk: true, under26, kupPodwyzszone },
          },
        ]
      : []),
  ];

  const potential2027Gain = year === 2027 && PIT_PENDING ? pitGain(gross, { kupFar: kupPodwyzszone, ppk, under26 }) : 0;

  return createEnvelope({
    ratesYear: year,
    data: {
      type: 'wyliczenie',
      year,
      mode,
      inputAmount,
      assumptions: {
        kupMonthly: kupVal,
        kupPodwyzszone,
        pit2MonthlyReduction: rates.pitReduce,
        ppk,
        under26,
        zusCapAnnual: rates.capER,
        pitThresholdAnnual: rates.pitThreshold,
        minWageFullTime: rates.minWage,
      },
      gross: result.gross,
      net: result.net,
      firstMonthNet: result.months[0],
      lastMonthNet: result.months[11],
      months: result.months,
      monthlyBreakdown: result.months.map((netVal, idx) => ({
        month: idx + 1,
        monthName: MONTH_NAMES[idx],
        net: netVal,
      })),
      deductionsAvgMonthly: {
        socialTotal: result.social,
        emerytalnaIRentowaFirstMonth: firstMonthEmerRent,
        chorobowaFirstMonth: firstMonthChorobowa,
        health: result.health,
        pit: result.pit,
        ppkEmployee: result.ppk,
      },
      employerCostAvgMonthly: result.erCost,
      netWithPpkAvgMonthly: withPpkPreview.net,
      pensionContributionAvgMonthly: result.pension,
      sickPayMonthly80: result.sickPay,
      annualTotals: {
        gross: r2(gross * 12),
        netSumOfMonths: sumMonthsNet,
        netFromMonthlyAvg: annualNetAvg,
        employerCostFromAvg: annualEmployerCost,
      },
      thresholdMonth: result.thresholdMonth,
      youthMonth: result.youthMonth,
      belowMinWage: gross < rates.minWage,
      pit2027Status: year === 2027
        ? {
            inForce: PIT2027.inForce,
            vetoed: PIT2027.vetoed,
            status: PIT2027.status,
            checked: PIT2027.checked,
            print: PIT2027.print,
            printUrl: PIT2027.printUrl,
            potentialMonthlyGainIfEnacted: potential2027Gain,
            hypotheticalNetIfEnacted: PIT_PENDING ? uop(gross, { ...uopOpts, t: T2027_NEW }).net : null,
          }
        : null,
      canonicalUrl: withUtm(canonicalPath),
      calculatorUrl: withUtm('/kalkulator-wynagrodzen/'),
    },
    explanation,
    nextSteps,
    primarySource: S.pitAct.name,
    sources: netPaySources(year, ppk, under26),
    asOfDate: year === 2027 ? PIT2027.checked : undefined,
    pathOrUrl: canonicalPath,
    disclaimer: CALC_DISCLAIMER,
    method,
  });
}

export function compareContracts(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, COMPARE_ALLOWED_KEYS, 'porownaj_umowy');

  if (rawArgs.gross === undefined && rawArgs.uopNet === undefined) {
    throw new ToolInputError(
      'Wpisz miesięczną pensję brutto na etacie w polu gross albo kwotę na rękę ze stycznia w polu uopNet.',
    );
  }

  const ppk = parseOptionalBool(rawArgs.ppk, false, 'ppk');
  const under26 = parseOptionalBool(rawArgs.under26, false, 'under26');
  const kupPodwyzszone = parseOptionalBool(rawArgs.kupPodwyzszone, false, 'kupPodwyzszone');
  const uopOpts: UopOpts = { kupFar: kupPodwyzszone, ppk, under26, t: T };

  const gross = rawArgs.gross !== undefined
    ? parsePlnAmount(rawArgs.gross, 'gross', 1, 1_000_000)
    : grossFromNet(parsePlnAmount(rawArgs.uopNet, 'uopNet', 1, 700_000), uopOpts);

  const b2bForm = (rawArgs.b2bForm === undefined ? B2B_DEFAULTS.form : rawArgs.b2bForm) as Form;
  if (b2bForm !== 'ryczalt' && b2bForm !== 'liniowy' && b2bForm !== 'skala') {
    throw new ToolInputError('Wpisz w polu b2bForm wartość "ryczalt", "liniowy" albo "skala".');
  }

  const b2bRyczaltRate = rawArgs.b2bRyczaltRate === undefined
    ? B2B_DEFAULTS.ryczaltRate
    : parseRyczaltRate(rawArgs.b2bRyczaltRate);

  const b2bZus = (rawArgs.b2bZus === undefined ? B2B_DEFAULTS.zus : rawArgs.b2bZus) as Zus;
  if (b2bZus !== 'full' && b2bZus !== 'pref' && b2bZus !== 'start') {
    throw new ToolInputError('Wpisz w polu b2bZus wartość "full" (pełny ZUS), "pref" (preferencyjny) albo "start" (ulga na start).');
  }

  const b2bSick = parseOptionalBool(rawArgs.b2bSick, B2B_DEFAULTS.sick, 'b2bSick');
  const b2bCosts = rawArgs.b2bCosts === undefined ? B2B_DEFAULTS.costs : parsePlnAmount(rawArgs.b2bCosts, 'b2bCosts', 0, 500_000);

  let b2bUnpaidDays = B2B_DEFAULTS.unpaidDays;
  if (rawArgs.b2bUnpaidDays !== undefined) {
    if (
      typeof rawArgs.b2bUnpaidDays !== 'number' ||
      !Number.isInteger(rawArgs.b2bUnpaidDays) ||
      rawArgs.b2bUnpaidDays < 0 ||
      rawArgs.b2bUnpaidDays > T.weekdays
    ) {
      throw new ToolInputError(`Wpisz w polu b2bUnpaidDays liczbę całkowitą od 0 do ${T.weekdays} dni w roku.`);
    }
    b2bUnpaidDays = rawArgs.b2bUnpaidDays;
  }

  const b2bOpts: B2bOpts = {
    form: b2bForm,
    ryczaltRate: b2bRyczaltRate,
    zus: b2bZus,
    sick: b2bSick,
    costs: b2bCosts,
    unpaidDays: b2bUnpaidDays,
  };

  const b2bOfferedRate = rawArgs.b2bRate !== undefined ? parsePlnAmount(rawArgs.b2bRate, 'b2bRate', 1, 1_000_000) : null;
  const zlecenieGross = rawArgs.zlecenieGross !== undefined
    ? parsePlnAmount(rawArgs.zlecenieGross, 'zlecenieGross', 1, 1_000_000)
    : gross;

  const zlecenieSick = parseOptionalBool(rawArgs.zlecenieSick, false, 'zlecenieSick');
  const zleceniePit2 = parseOptionalBool(rawArgs.zleceniePit2, true, 'zleceniePit2');
  const zlecenieStudent = parseOptionalBool(rawArgs.zlecenieStudent, false, 'zlecenieStudent');
  const zlecenieUnder26 = parseOptionalBool(rawArgs.zlecenieUnder26, under26, 'zlecenieUnder26');

  // Compare all contracts using the shared 2026 rates.
  const uopRes = uop(gross, uopOpts);
  const uop2027Res = uop2027(gross, { kupFar: kupPodwyzszone, ppk, under26 });

  const beCandidate = breakEven(uopRes.net, b2bOpts);
  const beCheck = b2b(beCandidate, b2bOpts);
  const beReachable = b2bUnpaidDays < T.weekdays && beCheck.net + 0.01 >= uopRes.net;
  const beInvoiceNet = beReachable ? beCandidate : null;
  const breakEvenNote = beReachable
    ? null
    : b2bUnpaidDays >= T.weekdays
      ? 'Przy 261 dniach bez faktury przychód na B2B wynosi 0 zł, więc nie da się wyliczyć stawki równoważnej.'
      : `Przy kosztach firmy ${fmtZlAuto(b2bCosts)} miesięcznie i ${b2bUnpaidDays} dniach bez faktury stawka równoważna przekracza górny zakres wyszukiwania kalkulatora (${fmtZl0(beCandidate)}). Zmniejsz koszty lub dni bez faktury albo podaj konkretną stawkę w polu b2bRate.`;

  const b2bSameNominal = b2b(gross, b2bOpts);
  const b2bAtEmployerBudget = b2b(uopRes.erCost, b2bOpts);
  const b2bOffered = b2bOfferedRate !== null ? b2b(b2bOfferedRate, b2bOpts) : null;
  const zusDetails = zusSocial(b2bZus, b2bSick);

  const zlSelected = zlecenie(zlecenieGross, {
    sick: zlecenieSick,
    pit2: zleceniePit2,
    student: zlecenieStudent,
    under26: zlecenieUnder26,
  });

  const zlVariants = {
    standardWithPit2: zlecenie(zlecenieGross, { sick: false, pit2: true }),
    standardWithoutPit2: zlecenie(zlecenieGross, { sick: false, pit2: false }),
    withSickAndPit2: zlecenie(zlecenieGross, { sick: true, pit2: true }),
    under26NoSchool: zlecenie(zlecenieGross, { under26: true, sick: false, pit2: false }),
    studentUnder26: zlecenie(zlecenieGross, { student: true }),
  };

  const formLabel =
    b2bForm === 'ryczalt'
      ? `ryczałt ${fmtNum(Math.round(b2bRyczaltRate * 1000) / 10)}%`
      : b2bForm === 'liniowy'
        ? 'podatek liniowy 19%'
        : 'skala podatkowa 12% i 32%';
  const zusLabel =
    b2bZus === 'full' ? 'pełny ZUS' : b2bZus === 'pref' ? 'preferencyjny ZUS' : 'ulga na start';

  const method =
    `Porównanie średniego miesiąca w skali 12 miesięcy na stawkach 2026 roku: ` +
    `umowa o pracę (${fmtZlAuto(gross)} brutto, koszty ${fmtZl0(kupPodwyzszone ? T.kupFar : T.kup)}, PIT-2 ${fmtZl0(T.pitReduce)}, ${ppk ? 'z PPK' : 'bez PPK'}${under26 ? ', ulga do 26 lat' : ''}), ` +
    `B2B (${formLabel}, ${zusLabel} ${b2bSick ? 'z chorobowym' : 'bez chorobowego'}, koszty firmy ${fmtZlAuto(b2bCosts)} miesięcznie, ${b2bUnpaidDays} dni bez faktury z ${T.weekdays} dni roboczych w roku) ` +
    `oraz umowa zlecenie (${fmtZlAuto(zlecenieGross)} brutto, jedyna praca, koszty 20%).`;

  const beSentence = beInvoiceNet !== null
    ? `Żeby na B2B (${formLabel}, ${zusLabel}, koszty ${fmtZlAuto(b2bCosts)}, ${b2bUnpaidDays} dni bez faktury) zostało średnio tyle samo na rękę, faktura za pełny miesiąc musi wynosić ok. ${fmtZl0(beInvoiceNet)} netto (bez VAT).`
    : breakEvenNote!;

  const offeredDiff = b2bOffered ? r2(b2bOffered.net - uopRes.net) : 0;
  const offeredSentence = b2bOffered
    ? ` Przy ofercie B2B ${fmtZlAuto(b2bOfferedRate!)} netto na fakturze średnio na rękę zostaje ${fmtZl2(b2bOffered.net)} miesięcznie (${offeredDiff >= 0 ? `+${fmtZl2(offeredDiff)}` : fmtZl2(offeredDiff)} względem etatu).`
    : '';

  const explanation =
    `Przy ${fmtZlAuto(gross)} brutto na umowie o pracę średnio na rękę zostaje ${fmtZl2(uopRes.net)} miesięcznie, a firma płaci łącznie ${fmtZl2(uopRes.erCost)}. ` +
    beSentence +
    offeredSentence +
    ` Na umowie zleceniu z kwoty ${fmtZlAuto(zlecenieGross)} brutto zostaje ${fmtZl2(zlSelected.net)} na rękę.`;

  const sharedCompareArgs: Record<string, unknown> = {
    gross,
    ...(b2bOfferedRate !== null ? { b2bRate: b2bOfferedRate } : {}),
    ...(rawArgs.zlecenieGross !== undefined ? { zlecenieGross } : {}),
    ppk,
    under26,
    kupPodwyzszone,
    b2bZus,
    b2bSick,
    b2bCosts,
    b2bUnpaidDays,
    zlecenieSick,
    zleceniePit2,
    zlecenieStudent,
    zlecenieUnder26,
  };

  const nextSteps = [
    ...(b2bForm === 'ryczalt'
      ? [
          {
            tool: 'porownaj_umowy' as const,
            description: 'Sprawdź to samo porównanie na podatku liniowym 19% zamiast ryczałtu',
            arguments: {
              ...sharedCompareArgs,
              b2bForm: 'liniowy',
            },
          },
        ]
      : [
          {
            tool: 'porownaj_umowy' as const,
            description: 'Sprawdź to samo porównanie na ryczałcie 12%',
            arguments: {
              ...sharedCompareArgs,
              b2bForm: 'ryczalt',
              b2bRyczaltRate: 0.12,
            },
          },
        ]),
    {
      tool: 'policz_netto' as const,
      description: `Zobacz wypłatę na etacie w każdym miesiącu roku dla ${fmtZlAuto(gross)} brutto`,
      arguments: { amount: gross, mode: 'brutto', year: 2026, ppk, under26, kupPodwyzszone },
    },
    {
      tool: 'szukaj_zawodu' as const,
      description: 'Wyszukaj swój zawód, żeby zestawić ofertę z danymi GUS',
    },
  ];

  return createEnvelope({
    ratesYear: 2026,
    data: {
      type: 'wyliczenie',
      ratesYear: 2026,
      disclaimer: CALC_DISCLAIMER,
      assumptions: {
        uop: {
          gross,
          kupMonthly: kupPodwyzszone ? T.kupFar : T.kup,
          pit2MonthlyReduction: T.pitReduce,
          ppk,
          under26,
          minWage2026: T.minWage,
          minWage2027: Y2027.minWage,
        },
        b2b: {
          form: b2bForm,
          ryczaltRate: b2bForm === 'ryczalt' ? b2bRyczaltRate : null,
          zus: b2bZus,
          zusMonthlyTotal: zusDetails.total,
          zusBase: zusDetails.base,
          sickInsurance: b2bSick,
          monthlyCosts: b2bCosts,
          unpaidDaysPerYear: b2bUnpaidDays,
          weekdaysInYear: T.weekdays,
        },
        zlecenie: {
          gross: zlecenieGross,
          sickInsurance: zlecenieSick,
          pit2: zleceniePit2,
          studentUnder26: zlecenieStudent,
          under26: zlecenieUnder26,
          note: 'Jedna umowa zlecenie jako jedyny tytuł do ubezpieczeń ZUS (koszty uzyskania 20%).',
        },
      },
      uop: {
        gross: uopRes.gross,
        netAvgMonthly: uopRes.net,
        firstMonthNet: uopRes.months[0],
        lastMonthNet: uopRes.months[11],
        months: uopRes.months,
        socialAvgMonthly: uopRes.social,
        healthAvgMonthly: uopRes.health,
        pitAvgMonthly: uopRes.pit,
        ppkEmployeeAvgMonthly: uopRes.ppk,
        employerCostAvgMonthly: uopRes.erCost,
        pensionContributionAvgMonthly: uopRes.pension,
        sickPayMonthly80: uopRes.sickPay,
        thresholdMonth: uopRes.thresholdMonth,
        youthMonth: uopRes.youthMonth,
        netAvgMonthly2027: uop2027Res.net,
      },
      b2b: {
        breakEvenInvoiceNet: beInvoiceNet,
        breakEvenNote,
        atSameNominalAmount: {
          invoiceNetFullMonth: b2bSameNominal.rate,
          effectiveMonthlyRevenue: b2bSameNominal.revenue,
          zusSocialAndFunds: b2bSameNominal.social,
          healthContribution: b2bSameNominal.health,
          incomeTax: b2bSameNominal.tax,
          businessCosts: b2bSameNominal.costs,
          netInPocketAvgMonthly: b2bSameNominal.net,
          pensionContributionMonthly: b2bSameNominal.pension,
          sickPayMonthly80: b2bSameNominal.sickPay,
          diffVsUopNetMonthly: r2(b2bSameNominal.net - uopRes.net),
        },
        atEmployerBudget: {
          invoiceNetFullMonth: b2bAtEmployerBudget.rate,
          effectiveMonthlyRevenue: b2bAtEmployerBudget.revenue,
          zusSocialAndFunds: b2bAtEmployerBudget.social,
          healthContribution: b2bAtEmployerBudget.health,
          incomeTax: b2bAtEmployerBudget.tax,
          businessCosts: b2bAtEmployerBudget.costs,
          netInPocketAvgMonthly: b2bAtEmployerBudget.net,
          pensionContributionMonthly: b2bAtEmployerBudget.pension,
          sickPayMonthly80: b2bAtEmployerBudget.sickPay,
          diffVsUopNetMonthly: r2(b2bAtEmployerBudget.net - uopRes.net),
        },
        offeredComparison: b2bOffered
          ? {
              invoiceNetFullMonth: b2bOffered.rate,
              effectiveMonthlyRevenue: b2bOffered.revenue,
              zusSocialAndFunds: b2bOffered.social,
              healthContribution: b2bOffered.health,
              incomeTax: b2bOffered.tax,
              businessCosts: b2bOffered.costs,
              netInPocketAvgMonthly: b2bOffered.net,
              pensionContributionMonthly: b2bOffered.pension,
              sickPayMonthly80: b2bOffered.sickPay,
              diffVsUopNetMonthly: r2(b2bOffered.net - uopRes.net),
              diffVsUopNetAnnual: r2((b2bOffered.net - uopRes.net) * 12),
              diffInvoiceVsUopEmployerCostMonthly: r2(b2bOffered.rate - uopRes.erCost),
            }
          : null,
      },
      zlecenie: {
        selected: zlSelected,
        diffVsUopNetMonthly: r2(zlSelected.net - uopRes.net),
        variants: zlVariants,
      },
      nonMonetaryDifferences: {
        paidLeave: 'Umowa o pracę daje 20 albo 26 dni płatnego urlopu wypoczynkowego rocznie. Na B2B i umowie zleceniu płatne wolne masz tylko wtedy, gdy wynika z umowy.',
        sickLeave80: `Miesięczna podstawa zasiłku chorobowego (80%) wynosi ok. ${fmtZl2(uopRes.sickPay)} na etacie wobec ${fmtZl2(b2bSameNominal.sickPay)} na B2B (${zusLabel}${b2bSick ? '' : ', bez dobrowolnego chorobowego'}).`,
        pensionContributionMonthly: `Na konto emerytalne w ZUS trafia średnio ${fmtZl2(uopRes.pension)} miesięcznie na etacie (część pracownika i firmy) wobec ${fmtZl2(b2bSameNominal.pension)} miesięcznie na B2B (${zusLabel}).`,
        employmentProtection: 'Umowa o pracę podlega Kodeksowi pracy (okres wypowiedzenia, nadgodziny, ochrona stosunku pracy). Kontrakt B2B to umowa między firmami w Kodeksie cywilnym.',
      },
      relatedUrls: {
        b2bCalculator: withUtm('/kalkulator-b2b-uop/'),
        zlecenieCalculator: withUtm('/umowa-zlecenie-ile-na-reke/'),
        guideB2bVsUop: withUtm('/b2b-czy-umowa-o-prace/'),
      },
    },
    explanation,
    nextSteps,
    primarySource: S.pitAct.name,
    sources: comparisonSources(under26 || zlecenieUnder26 || zlecenieStudent),
    pathOrUrl: '/kalkulator-b2b-uop/',
    disclaimer: CALC_DISCLAIMER,
    method,
  });
}
