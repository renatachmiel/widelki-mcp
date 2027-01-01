// Payroll calculations use the same tax and contribution functions as the website.

import {
  T,
  T27,
  employerCost,
  uop,
  grossFromNet,
  b2b,
  breakEven,
  zusSocial,
  zusContrib,
  B2B_DEFAULTS,
  type Form,
  type Rates,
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

export const r2 = (v: number) => Math.round(v * 100) / 100;

function youthReliefEndMonth(
  gross: number,
  under26: boolean,
  ppk: boolean,
  rates: Pick<Rates, 'ppkEr' | 'youthLimit'>,
): number | null {
  if (!under26) return null;
  const ppkEr = ppk ? zusContrib(gross, rates.ppkEr) : 0;
  const revGrosze = Math.round(gross * 100) + Math.round(ppkEr * 100);
  const youthLimitGrosze = Math.round(rates.youthLimit * 100);
  let cumRevGrosze = 0;
  for (let m = 1; m <= 12; m++) {
    cumRevGrosze += revGrosze;
    if (cumRevGrosze > youthLimitGrosze) return m;
  }
  return null;
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const B2B_FORMS = {
  flat_rate: 'ryczalt',
  flat_tax: 'liniowy',
  progressive: 'skala',
} as const satisfies Record<string, Form>;

const B2B_SOCIAL_INSURANCE = {
  full: 'full',
  reduced: 'pref',
  start_relief: 'start',
} as const satisfies Record<string, Zus>;

// Statutory flat-rate tax brackets for registered business revenue.
const ALLOWED_FLAT_RATES = [0.02, 0.03, 0.055, 0.085, 0.1, 0.12, 0.125, 0.14, 0.15, 0.17] as const;

export const MAX_MONTHLY_GROSS = 1_000_000;
const MAX_EMPLOYMENT_NET = 610_000;

const CALCULATOR_URL = withUtm('/kalkulator-wynagrodzen/');
const B2B_CALCULATOR_URL = withUtm('/kalkulator-b2b-uop/');
const MANDATE_CALCULATOR_URL = withUtm('/umowa-zlecenie-ile-na-reke/');
const GUIDE_B2B_VS_UOP_URL = withUtm('/b2b-czy-umowa-o-prace/');

export function parsePlnAmount(val: unknown, fieldLabel: string, min = 1, max = MAX_MONTHLY_GROSS): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < min || val > max) {
    throw new ToolInputError(
      `Enter a monthly amount from ${fmtZlAuto(min)} to ${fmtZl0(max)} in ${fieldLabel}.`,
    );
  }
  return r2(val);
}

function grossFromNetWithinLimit(
  net: number,
  uopOpts: UopOpts,
  fieldLabel: string,
  year: RatesYear,
): number {
  const gross = net > MAX_MONTHLY_GROSS ? MAX_MONTHLY_GROSS + 1 : grossFromNet(net, uopOpts);
  if (gross > MAX_MONTHLY_GROSS) {
    const referenceJanuaryNet = uop(MAX_MONTHLY_GROSS, uopOpts).months[0];
    throw new ToolInputError(
      `The calculated gross salary for ${fieldLabel} exceeds the ${fmtZl0(MAX_MONTHLY_GROSS)} monthly gross ceiling. For reference, ${fmtZl0(MAX_MONTHLY_GROSS)} gross yields ${fmtZl2(referenceJanuaryNet)} in January ${year} with the selected options.`,
    );
  }
  return gross;
}

export function parseOptionalBool(val: unknown, fallback: boolean, fieldName: string): boolean {
  if (val === undefined) return fallback;
  if (typeof val !== 'boolean') {
    throw new ToolInputError(`Enter true or false in ${fieldName}.`);
  }
  return val;
}

function parseB2bChoice<T extends string>(
  val: unknown, options: Record<string, T>, fallback: T, error: string,
): [string, T] {
  const entry = Object.entries(options).find(([name, value]) => val === undefined ? value === fallback : name === val);
  if (!entry) throw new ToolInputError(error);
  return entry;
}

function parseFlatRate(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ToolInputError(
      'Enter the flat rate in b2bFlatRate as a decimal (for example, 0.12 for 12% or 0.085 for 8.5%).',
    );
  }
  const normalized = val >= 2 && val <= 17 ? val / 100 : val;
  const matched = ALLOWED_FLAT_RATES.find((r) => Math.abs(r - normalized) < 1e-9);
  if (!matched) {
    throw new ToolInputError(
      'Unsupported value for b2bFlatRate. Statutory flat rates: 0.02 (2%), 0.03 (3%), 0.055 (5.5%), 0.085 (8.5%), 0.10 (10%), 0.12 (12%), 0.125 (12.5%), 0.14 (14%), 0.15 (15%), 0.17 (17%).',
    );
  }
  return matched;
}

const NET_ALLOWED_KEYS = ['amount', 'mode', 'year', 'ppk', 'under26', 'higherDeductibleExpenses'] as const;
const COMPARE_ALLOWED_KEYS = [
  'year',
  'gross',
  'employmentNet',
  'b2bRate',
  'mandateGross',
  'ppk',
  'under26',
  'higherDeductibleExpenses',
  'b2bForm',
  'b2bFlatRate',
  'b2bSocialInsurance',
  'b2bSick',
  'b2bCosts',
  'b2bUnpaidDays',
  'mandateSick',
  'mandatePit2',
  'mandateStudent',
  'mandateUnder26',
] as const;

export function netRatesYear(requested: unknown): RatesYear | null {
  if (requested === undefined) return getCurrentRatesYear();
  return requested === 2026 || requested === 2027 ? requested : null;
}

// Keep the original citation titles and URLs, but do not expose the site snapshot's Polish notes.
const SOURCE_NOTES = {
  zusRates: 'Employee and employer social insurance contribution rates',
  pitScale: 'Income tax rates, thresholds and tax-free allowance',
  pitAct: 'Personal income tax rules, reliefs and employee declarations',
  healthAct: 'Health insurance contribution base',
  min2026: 'Monthly minimum wage and minimum hourly rate in 2026',
  cap2026: 'Annual pension and disability contribution base cap in 2026',
  min2027: 'Monthly minimum wage and minimum hourly rate in 2027',
  cap2027: 'Annual pension and disability contribution base cap in 2027',
  healthDeduct2027: 'Annual health insurance deduction cap for 19% flat-tax businesses in 2027 (15,100 PLN)',
  pit2027: 'Legislative record for the proposed 2027 income tax scale',
  ppkWho: 'Employee and employer contributions to PPK',
  youth: 'Income tax relief for workers under 26, including on eligible mandate contracts',
  kasU26: 'Tax authority guidance on the under-26 relief',
  zus2026: 'Social insurance contribution bases for businesses in 2026',
  zusHealth: 'Health insurance contributions under flat-rate turnover tax',
  bizHealth: 'Health insurance rules for businesses under different tax regimes',
  zusCivil: 'Mandate contract contributions, students under 26 and voluntary sickness insurance',
  kpL4: 'Labour Code, Article 92: employer-paid sick pay for the first 33 days of a year (14 days from age 50)',
  zasAct: 'Sickness and maternity benefits: assessment base, rates and payment for every calendar day',
  sysL4: 'Sick pay and benefits are excluded from the social insurance contribution base',
  healthL4: 'Health insurance contribution on employer-paid sick pay, but not on benefits',
  pitL4: 'Income tax advance on benefits',
  wagesL4: 'Monthly salary is reduced by 1/30 for each day of sick leave',
  kp: 'Labour Code: notice, annual leave, overtime, night work and retirement severance',
  zwAct: 'Redundancy severance: 1, 2 or 3 months of pay, capped at 15 times the minimum wage, at employers with 20 or more employees',
  stazAct: 'Mandate and self-employed work counted towards length of service from 2026',
  holidays: 'Public holidays used in monthly working hours and working-day deadlines',
  wages96: 'How hourly pay for overtime and the retirement severance base are determined',
  urlop97: 'How the payout for unused leave and its annual coefficient are calculated',
  zusBase: 'Severance payments are excluded from the social insurance contribution base',
} satisfies Record<keyof typeof S, string>;

export function englishSource(key: keyof typeof S): SourceItem {
  return { ...S[key], note: SOURCE_NOTES[key] };
}

export function netPaySources(year: RatesYear, ppk = false, under26 = false): SourceItem[] {
  const keys: (keyof typeof S)[] = [
    'zusRates', 'pitScale', 'pitAct', 'healthAct',
    ...(year === 2026 ? (['min2026', 'cap2026'] as const) : (['min2027', 'cap2027', 'pit2027'] as const)),
  ];
  if (ppk) keys.push('ppkWho');
  if (under26) keys.push('youth', 'kasU26');
  return keys.map(englishSource);
}

function comparisonSources(year: RatesYear, youth = false, ppk = false, b2bForm?: Form): SourceItem[] {
  const keys: (keyof typeof S)[] = [
    'zusRates',
    ...(year === 2026 ? (['zus2026'] as const) : []),
    ...(b2bForm === 'ryczalt' ? (['zusHealth'] as const) : []),
    'bizHealth', 'pitScale', 'pitAct', 'zusCivil',
    ...(year === 2026
      ? (['min2026', 'cap2026'] as const)
      : ([
          'min2027',
          'cap2027',
          ...(b2bForm === 'liniowy' ? (['healthDeduct2027'] as const) : []),
          'pit2027',
        ] as const)),
  ];
  if (ppk) keys.push('ppkWho');
  if (youth) keys.push('youth');
  return keys.map(englishSource);
}

export function calculatorErrorProvenance(tool: 'calculate_net_pay' | 'compare_contracts', args: unknown) {
  const isNet = tool === 'calculate_net_pay';
  const path = isNet ? '/kalkulator-wynagrodzen/' : '/kalkulator-b2b-uop/';
  if (args !== undefined && (!args || typeof args !== 'object' || Array.isArray(args))) return serviceProvenance(path);
  const record = args as Record<string, unknown> | undefined;
  const year = netRatesYear(record?.year);
  if (year === null) return serviceProvenance(path);
  const rawB2bForm = record?.b2bForm;
  const b2bForm: Form | undefined =
    rawB2bForm === undefined
      ? B2B_DEFAULTS.form
      : typeof rawB2bForm === 'string' && Object.hasOwn(B2B_FORMS, rawB2bForm)
        ? B2B_FORMS[rawB2bForm as keyof typeof B2B_FORMS]
        : undefined;
  return provenance(path, year, S.pitAct.name, isNet ? netPaySources(year) : comparisonSources(year, false, false, b2bForm));
}

export function calculateNetPay(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, NET_ALLOWED_KEYS, 'calculate_net_pay');

  const inputAmount = parsePlnAmount(rawArgs.amount, 'amount', 1, 1_000_000);
  const mode = rawArgs.mode === undefined ? 'gross' : rawArgs.mode;
  if (mode !== 'gross' && mode !== 'net') {
    throw new ToolInputError('Enter "gross" or "net" in mode.');
  }

  const year = netRatesYear(rawArgs.year);
  if (year === null) throw new ToolInputError('Enter the integer 2026 or 2027 in year.');

  const ppk = parseOptionalBool(rawArgs.ppk, false, 'ppk');
  const under26 = parseOptionalBool(rawArgs.under26, false, 'under26');
  const higherDeductibleExpenses = parseOptionalBool(rawArgs.higherDeductibleExpenses, false, 'higherDeductibleExpenses');

  const rates = year === 2027 ? T2027 : T;
  const uopOpts: UopOpts = { kupFar: higherDeductibleExpenses, ppk, under26, t: rates };

  const gross = mode === 'net'
    ? grossFromNetWithinLimit(inputAmount, uopOpts, 'amount', year)
    : inputAmount;
  const result = uop(gross, uopOpts);
  const withPpkPreview = ppk ? result : uop(gross, { ...uopOpts, ppk: true });

  const sumMonthsNet = r2(result.months.reduce((acc, m) => acc + m, 0));
  const annualNetAvg = r2(result.net * 12);
  let cumER = 0;
  let annualEmployerCostSum = 0;
  const ppkEr = ppk ? zusContrib(gross, rates.ppkEr) : 0;
  for (let m = 1; m <= 12; m++) {
    const erBase = Math.max(0, Math.min(gross, rates.capER - cumER));
    cumER += gross;
    annualEmployerCostSum += employerCost(gross, rates, erBase) + ppkEr;
  }
  const youthMonth = youthReliefEndMonth(gross, under26, ppk, rates);
  const sumMonthsEmployerCost = r2(annualEmployerCostSum);
  const annualEmployerCost = r2(result.erCost * 12);

  // First-month contributions match the breakdown on the amount page.
  const firstMonthErBase = Math.min(gross, rates.capER);
  const firstMonthPensionAndDisability = r2(
    zusContrib(firstMonthErBase, rates.eeEmer) + zusContrib(firstMonthErBase, rates.eeRent),
  );
  const firstMonthSicknessInsurance = zusContrib(gross, rates.eeChor);

  const isCanonicalAmount = mode === 'gross' && (AMOUNTS as readonly number[]).includes(gross);
  const canonicalUrl = isCanonicalAmount ? withUtm(amountPath(gross)) : CALCULATOR_URL;

  const deductibleExpensesMonthly = higherDeductibleExpenses ? rates.kupFar : rates.kup;
  const method =
    `Calculation for 12 months under an employment contract in ${year}, with a fixed gross salary of ${fmtZlAuto(gross)}, ` +
    `${fmtZl0(deductibleExpensesMonthly)} in monthly deductible expenses, a monthly tax reduction of ${fmtZl0(rates.pitReduce)} (PIT-2), ` +
    `${ppk ? 'with PPK contributions (2% employee, 1.5% employer)' : 'without PPK'}, ` +
    `${under26 ? `with under-26 tax relief (no income tax on up to ${fmtZl0(rates.youthLimit)} of annual earnings)` : 'without under-26 tax relief'}. ` +
    `The tax threshold is ${fmtZl0(rates.pitThreshold)} of taxable income. The annual base for old-age and disability pension contributions is capped at ${fmtZl0(rates.capER)}.`;

  const youthInfo = youthMonth
    ? result.thresholdMonth || result.months[0] === result.months[11]
      ? ` Under-26 tax relief (${fmtZl0(rates.youthLimit)} annual limit) ends in ${MONTH_NAMES[youthMonth - 1]}.`
      : ` Under-26 tax relief (${fmtZl0(rates.youthLimit)} annual limit) ends in ${MONTH_NAMES[youthMonth - 1]}, and take-home pay changes from ${fmtZl2(result.months[0])} in January to ${fmtZl2(result.months[11])} in December.`
    : '';
  const thresholdInfo = result.thresholdMonth
    ? ` Taxable income passes ${fmtZl0(rates.pitThreshold)} in ${MONTH_NAMES[result.thresholdMonth - 1]}, and take-home pay changes from ${fmtZl2(result.months[0])} in January to ${fmtZl2(result.months[11])} in December.`
    : '';
  const minWageNote = gross < rates.minWage
    ? ` A gross salary of ${fmtZlAuto(gross)} is below the ${year} full-time minimum wage (${fmtZl0(rates.minWage)} gross), so this calculation applies to part-time work.`
    : '';
  const pit2027Bill = 'Sejm bill no. 3293';
  const pit2027Status = PIT2027.inForce
    ? 'In force'
    : PIT2027.vetoed
      ? 'Vetoed by the President'
      : 'Pending enactment';
  const pit2027Note = year === 2027
    ? PIT2027.inForce
      ? ' The 2027 calculation uses the new income tax scale published in Dz.U. (Journal of Laws).'
      : ` The 2027 income tax scale remains unchanged: 12% up to ${fmtZl0(rates.pitThreshold)} and 32% above that (${pit2027Bill}: ${pit2027Status}; checked ${PIT2027.checked}).`
    : '';

  const explanation =
    (mode === 'net'
      ? `To take home ${fmtZlAuto(inputAmount)} in January ${year} under an employment contract, you need a gross monthly salary of about ${fmtZlAuto(gross)}. `
      : '') +
    `On a gross salary of ${fmtZlAuto(gross)} under an employment contract in ${year}, average monthly take-home pay is ${fmtZl2(result.net)} (${fmtZl2(result.months[0])} in January). The employer pays an average total of ${fmtZl2(result.erCost)} per month.` +
    youthInfo +
    thresholdInfo +
    minWageNote +
    pit2027Note;

  const otherYear: 2026 | 2027 = year === 2026 ? 2027 : 2026;
  const grossWithinRange = gross >= 1 && gross <= MAX_MONTHLY_GROSS;
  const nextSteps = grossWithinRange
    ? [
        {
          tool: 'compare_contracts' as const,
          description: `Compare ${fmtZlAuto(gross)} gross under an employment contract with B2B and a mandate contract using ${year} rates`,
          arguments: { gross, year, ppk, under26, higherDeductibleExpenses },
        },
        {
          tool: 'calculate_net_pay' as const,
          description: `Check the same gross salary of ${fmtZlAuto(gross)} using ${otherYear} rates`,
          arguments: { amount: gross, mode: 'gross', year: otherYear, ppk, under26, higherDeductibleExpenses },
        },
        ...(!ppk
          ? [
              {
                tool: 'calculate_net_pay' as const,
                description: `Calculate ${fmtZlAuto(gross)} gross with PPK (2% employee, 1.5% employer)`,
                arguments: { amount: gross, mode: 'gross', year, ppk: true, under26, higherDeductibleExpenses },
              },
            ]
          : []),
      ]
    : [];

  const potential2027Gain = year === 2027 && PIT_PENDING ? pitGain(gross, { kupFar: higherDeductibleExpenses, ppk, under26 }) : 0;

  return createEnvelope({
    ratesYear: year,
    data: {
      type: 'calculation',
      year,
      mode,
      inputAmount,
      assumptions: {
        deductibleExpensesMonthly,
        higherDeductibleExpenses,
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
      deductionsAvgMonthly: {
        socialTotal: result.social,
        pensionAndDisabilityFirstMonth: firstMonthPensionAndDisability,
        sicknessInsuranceFirstMonth: firstMonthSicknessInsurance,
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
        employerCostSumOfMonths: sumMonthsEmployerCost,
        employerCostFromAvg: annualEmployerCost,
      },
      thresholdMonth: result.thresholdMonth,
      youthMonth,
      belowMinWage: gross < rates.minWage,
      pit2027Status: year === 2027
        ? {
            inForce: PIT2027.inForce,
            vetoed: PIT2027.vetoed,
            status: pit2027Status,
            checked: PIT2027.checked,
            print: pit2027Bill,
            printUrl: PIT2027.printUrl,
            potentialMonthlyGainIfEnacted: potential2027Gain,
            hypotheticalNetIfEnacted: PIT_PENDING ? uop(gross, { ...uopOpts, t: T2027_NEW }).net : null,
          }
        : null,
      calculatorUrl: CALCULATOR_URL,
    },
    explanation,
    nextSteps,
    primarySource: S.pitAct.name,
    sources: netPaySources(year, ppk, under26),
    asOfDate: year === 2027 ? PIT2027.checked : undefined,
    pathOrUrl: canonicalUrl,
    isTagged: true,
    disclaimer: CALC_DISCLAIMER,
    method,
  });
}

export function compareContracts(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, COMPARE_ALLOWED_KEYS, 'compare_contracts');

  const year = netRatesYear(rawArgs.year);
  if (year === null) throw new ToolInputError('Enter the integer 2026 or 2027 in year.');
  const rates = year === 2027 ? T27 : T;

  if (rawArgs.gross === undefined && rawArgs.employmentNet === undefined) {
    throw new ToolInputError(
      'Enter the gross monthly employment salary in gross or the January take-home pay in employmentNet.',
    );
  }
  if (rawArgs.gross !== undefined && rawArgs.employmentNet !== undefined) {
    throw new ToolInputError(
      'Pass either gross or employmentNet, not both.',
    );
  }

  const ppk = parseOptionalBool(rawArgs.ppk, false, 'ppk');
  const under26 = parseOptionalBool(rawArgs.under26, false, 'under26');
  const higherDeductibleExpenses = parseOptionalBool(rawArgs.higherDeductibleExpenses, false, 'higherDeductibleExpenses');
  const uopOpts: UopOpts = { kupFar: higherDeductibleExpenses, ppk, under26, t: rates };

  let gross: number;
  if (rawArgs.gross !== undefined) {
    gross = parsePlnAmount(rawArgs.gross, 'gross', 1, MAX_MONTHLY_GROSS);
  } else {
    const rawEmploymentNet = rawArgs.employmentNet;
    if (typeof rawEmploymentNet !== 'number' || !Number.isFinite(rawEmploymentNet) || rawEmploymentNet < 1) {
      throw new ToolInputError(
        `Enter a monthly amount from ${fmtZlAuto(1)} to ${fmtZl0(MAX_EMPLOYMENT_NET)} in employmentNet.`,
      );
    }
    gross = grossFromNetWithinLimit(r2(rawEmploymentNet), uopOpts, 'employmentNet', year);
  }

  const [b2bForm, privateForm] = parseB2bChoice(
    rawArgs.b2bForm, B2B_FORMS, B2B_DEFAULTS.form,
    'Enter "flat_rate", "flat_tax", or "progressive" in b2bForm.',
  );

  if (rawArgs.b2bFlatRate !== undefined && privateForm !== 'ryczalt') {
    throw new ToolInputError(
      'b2bFlatRate applies only when b2bForm is "flat_rate". Omit b2bFlatRate when b2bForm is "flat_tax" or "progressive".',
    );
  }

  const b2bFlatRate = rawArgs.b2bFlatRate === undefined
    ? B2B_DEFAULTS.ryczaltRate
    : parseFlatRate(rawArgs.b2bFlatRate);

  const [b2bSocialInsurance, privateZus] = parseB2bChoice(
    rawArgs.b2bSocialInsurance, B2B_SOCIAL_INSURANCE, B2B_DEFAULTS.zus,
    'Enter "full", "reduced", or "start_relief" in b2bSocialInsurance.',
  );

  const b2bSick = parseOptionalBool(rawArgs.b2bSick, B2B_DEFAULTS.sick, 'b2bSick');
  const effectiveB2bSick = privateZus !== 'start' && b2bSick;
  const b2bCosts = rawArgs.b2bCosts === undefined ? B2B_DEFAULTS.costs : parsePlnAmount(rawArgs.b2bCosts, 'b2bCosts', 0, 500_000);

  let b2bUnpaidDays = B2B_DEFAULTS.unpaidDays;
  if (rawArgs.b2bUnpaidDays !== undefined) {
    if (
      typeof rawArgs.b2bUnpaidDays !== 'number' ||
      !Number.isInteger(rawArgs.b2bUnpaidDays) ||
      rawArgs.b2bUnpaidDays < 0 ||
      rawArgs.b2bUnpaidDays > rates.weekdays
    ) {
      throw new ToolInputError(`Enter a whole number from 0 to ${rates.weekdays} for unpaid days per year in b2bUnpaidDays.`);
    }
    b2bUnpaidDays = rawArgs.b2bUnpaidDays;
  }

  const b2bOpts: B2bOpts = {
    form: privateForm,
    ryczaltRate: b2bFlatRate,
    zus: privateZus,
    sick: effectiveB2bSick,
    costs: b2bCosts,
    unpaidDays: b2bUnpaidDays,
  };

  const b2bOfferedRate = rawArgs.b2bRate !== undefined ? parsePlnAmount(rawArgs.b2bRate, 'b2bRate', 1, 1_000_000) : null;
  const mandateGross = rawArgs.mandateGross !== undefined
    ? parsePlnAmount(rawArgs.mandateGross, 'mandateGross', 1, 1_000_000)
    : gross;

  const mandateSick = parseOptionalBool(rawArgs.mandateSick, false, 'mandateSick');
  const mandatePit2 = parseOptionalBool(rawArgs.mandatePit2, true, 'mandatePit2');
  const mandateStudent = parseOptionalBool(rawArgs.mandateStudent, false, 'mandateStudent');
  const mandateUnder26 = parseOptionalBool(rawArgs.mandateUnder26, under26, 'mandateUnder26');

  const effectiveMandateUnder26 = mandateStudent || mandateUnder26;
  const effectiveMandateSick = !mandateStudent && mandateSick;
  const effectiveMandatePit2 = (!effectiveMandateUnder26 || mandateGross * 12 > rates.youthLimit) && mandatePit2;

  // Compare all contracts using the selected year's rates.
  const uopRes = uop(gross, uopOpts);
  const uop2027Res = year === 2027 ? uopRes : uop2027(gross, { kupFar: higherDeductibleExpenses, ppk, under26 });

  const beCandidate = breakEven(uopRes.net, b2bOpts, rates);
  const beCheck = Number.isFinite(beCandidate) ? b2b(beCandidate, b2bOpts, rates) : null;
  const beReachable = Number.isFinite(beCandidate) && b2bUnpaidDays < rates.weekdays && beCheck !== null && beCheck.net + 0.01 >= uopRes.net;
  const beInvoiceNet = beReachable ? beCandidate : null;
  const breakEvenNote = beReachable
    ? null
    : b2bUnpaidDays >= rates.weekdays
      ? `With ${rates.weekdays} non-billable days, B2B revenue is ${fmtZl0(0)}, so no break-even invoice rate can be calculated.`
      : `With monthly business costs of ${fmtZlAuto(b2bCosts)} and ${b2bUnpaidDays} non-billable days, the break-even rate exceeds the calculator's search limit (${fmtZl0(beCandidate)}). Reduce costs or non-billable days, or enter a specific rate in b2bRate.`;

  const b2bSameNominal = b2b(gross, b2bOpts, rates);
  const b2bAtEmployerBudget = b2b(uopRes.erCost, b2bOpts, rates);
  const b2bOffered = b2bOfferedRate !== null ? b2b(b2bOfferedRate, b2bOpts, rates) : null;
  const zusDetails = zusSocial(privateZus, effectiveB2bSick, rates);

  const mandateSelected = zlecenie(mandateGross, {
    sick: effectiveMandateSick,
    pit2: effectiveMandatePit2,
    student: mandateStudent,
    under26: effectiveMandateUnder26,
  }, rates);

  const mandateVariant = (opts: { student?: boolean; under26?: boolean; sick?: boolean; pit2?: boolean }) => {
    const vStudent = Boolean(opts.student);
    const vUnder26 = vStudent || Boolean(opts.under26);
    const vSick = !vStudent && Boolean(opts.sick);
    const vPit2 = (!vUnder26 || mandateGross * 12 > rates.youthLimit) && Boolean(opts.pit2);
    if (
      vStudent === mandateStudent &&
      vUnder26 === effectiveMandateUnder26 &&
      vSick === effectiveMandateSick &&
      vPit2 === effectiveMandatePit2
    ) {
      return mandateSelected;
    }
    return zlecenie(mandateGross, opts, rates);
  };

  const mandateVariants = {
    standardWithPit2: mandateVariant({ sick: false, pit2: true }),
    standardWithoutPit2: mandateVariant({ sick: false, pit2: false }),
    withSickAndPit2: mandateVariant({ sick: true, pit2: true }),
    under26NoSchool: mandateVariant({ under26: true, sick: false, pit2: mandatePit2 }),
    studentUnder26: mandateVariant({ student: true, pit2: mandatePit2 }),
  };

  const formLabel =
    privateForm === 'ryczalt'
      ? `${fmtNum(Math.round(b2bFlatRate * 1000) / 10)}% flat-rate tax on revenue`
      : privateForm === 'liniowy'
        ? '19% flat tax'
        : '12% and 32% progressive tax rates';
  const zusLabel =
    privateZus === 'full' ? 'full ZUS contributions' : privateZus === 'pref' ? 'reduced ZUS contributions' : 'ZUS start-up relief';

  const flatRateHealth2027Note = year === 2027 && privateForm === 'ryczalt'
    ? `2027 flat-rate B2B health contribution is an estimate based on the Q4 2025 average wage (${fmtZl2(rates.avgWageQ4)}) until GUS publishes Q4 2026 in late January 2027.`
    : null;

  const mandateMethodLabel = mandateStudent
    ? `student under 26: ZUS and health exempt, PIT exempt up to ${fmtZl0(rates.youthLimit)}/yr` +
      (mandateSelected.youthMonth ? `, 20% KUP${effectiveMandatePit2 ? ' and PIT-2' : ''} above limit` : '')
    : `sole ZUS${effectiveMandateSick ? ' with sickness' : ''}, 20% KUP` +
      (effectiveMandateUnder26 ? `, under-26 relief up to ${fmtZl0(rates.youthLimit)}/yr` : '') +
      (effectiveMandatePit2 ? ', PIT-2' : '');

  const method =
    `12-month monthly averages (${year} rates): ` +
    `employment (${fmtZlAuto(gross)} gross, ${fmtZl0(higherDeductibleExpenses ? rates.kupFar : rates.kup)} KUP, ${fmtZl0(rates.pitReduce)} PIT-2, ${ppk ? 'with PPK' : 'no PPK'}${under26 ? ', under-26 relief' : ''}), ` +
    `B2B (${formLabel}, ${zusLabel} ${effectiveB2bSick ? 'with sickness' : 'no sickness'}, ${fmtZlAuto(b2bCosts)}/mo costs, ${b2bUnpaidDays}/${rates.weekdays} unpaid days/yr), ` +
    `mandate (${fmtZlAuto(mandateGross)} gross, ${mandateMethodLabel}).` +
    (flatRateHealth2027Note ? ` ${flatRateHealth2027Note}` : '');

  const beSentence = beInvoiceNet !== null
    ? `Break-even B2B invoice (${formLabel}, ${zusLabel}, ${fmtZlAuto(b2bCosts)}/mo costs, ${b2bUnpaidDays} unpaid days): ~${fmtZl0(beInvoiceNet)} net/mo.`
    : breakEvenNote!;

  const offeredDiff = b2bOffered ? r2(b2bOffered.net - uopRes.net) : 0;
  const offeredSentence = b2bOffered
    ? ` At ${fmtZlAuto(b2bOfferedRate!)} net/mo, B2B yields ${fmtZl2(b2bOffered.net)}/mo (${offeredDiff >= 0 ? `+${fmtZl2(offeredDiff)}` : fmtZl2(offeredDiff)} vs employment).`
    : '';

  const mandateCapNotes: string[] = [];
  if (mandateSelected.youthMonth) {
    mandateCapNotes.push(`under-26 tax relief ends in month ${mandateSelected.youthMonth} (${fmtZl0(rates.youthLimit)} annual limit)`);
  }
  if (mandateSelected.thresholdMonth) {
    // The payer withholds the lowest rate all year (PIT Act, art. 41(1)), so the higher rate shows up only in the annual return.
    mandateCapNotes.push(
      `annual income passes the ${fmtZl0(rates.pitThreshold)} PIT threshold in month ${mandateSelected.thresholdMonth}, but the payer withholds 12% all year, so the 32% rate is settled in the annual tax return` +
      (mandateSelected.doplata > 0 ? ` (about ${fmtZl0(mandateSelected.doplata)} to pay, not deducted from the monthly average)` : ''),
    );
  }
  if (mandateSelected.zusCapMonth) {
    mandateCapNotes.push(`30x ZUS pension/disability cap applies from month ${mandateSelected.zusCapMonth} (${fmtZl0(rates.capER)} cap)`);
  }
  const mandateCapSentence = mandateCapNotes.length
    ? ` (${mandateCapNotes.join('; ')}; January ${fmtZl2(mandateSelected.firstMonthNet)}, December ${fmtZl2(mandateSelected.months[11])})`
    : '';

  const explanation =
    `Contract comparison (${year} rates). Employment at ${fmtZlAuto(gross)} gross gives ${fmtZl2(uopRes.net)}/mo net (employer cost ${fmtZl2(uopRes.erCost)}). ` +
    beSentence +
    offeredSentence +
    ` Mandate at ${fmtZlAuto(mandateGross)} gross gives ${fmtZl2(mandateSelected.net)}/mo avg net${mandateCapSentence}.` +
    (flatRateHealth2027Note ? ` ${flatRateHealth2027Note}` : '');

  const sharedCompareArgs: Record<string, unknown> = {
    year,
    gross,
    ...(b2bOfferedRate !== null ? { b2bRate: b2bOfferedRate } : {}),
    ...(rawArgs.mandateGross !== undefined ? { mandateGross } : {}),
    ...(ppk ? { ppk } : {}),
    ...(under26 ? { under26 } : {}),
    ...(higherDeductibleExpenses ? { higherDeductibleExpenses } : {}),
    ...(privateZus !== B2B_DEFAULTS.zus ? { b2bSocialInsurance } : {}),
    ...(effectiveB2bSick !== B2B_DEFAULTS.sick ? { b2bSick: effectiveB2bSick } : {}),
    ...(b2bCosts !== B2B_DEFAULTS.costs ? { b2bCosts } : {}),
    ...(b2bUnpaidDays !== B2B_DEFAULTS.unpaidDays ? { b2bUnpaidDays } : {}),
    ...(effectiveMandateSick ? { mandateSick: effectiveMandateSick } : {}),
    ...(!effectiveMandatePit2 ? { mandatePit2: effectiveMandatePit2 } : {}),
    ...(mandateStudent ? { mandateStudent } : {}),
    ...(effectiveMandateUnder26 !== under26 ? { mandateUnder26: effectiveMandateUnder26 } : {}),
  };

  const grossWithinRange = gross >= 1 && gross <= MAX_MONTHLY_GROSS;
  const nextSteps = [
    ...(grossWithinRange
      ? [
          ...(privateForm === 'ryczalt'
            ? [
                {
                  tool: 'compare_contracts' as const,
                  description: `Compare ${year} with 19% flat tax`,
                  arguments: {
                    ...sharedCompareArgs,
                    b2bForm: 'flat_tax',
                  },
                },
              ]
            : [
                {
                  tool: 'compare_contracts' as const,
                  description: `Compare ${year} with 12% flat-rate tax`,
                  arguments: {
                    ...sharedCompareArgs,
                    b2bForm: 'flat_rate',
                    b2bFlatRate: 0.12,
                  },
                },
              ]),
          {
            tool: 'calculate_net_pay' as const,
            description: `Monthly ${year} net pay breakdown for ${fmtZlAuto(gross)} gross`,
            arguments: {
              amount: gross,
              mode: 'gross',
              year,
              ...(ppk ? { ppk } : {}),
              ...(under26 ? { under26 } : {}),
              ...(higherDeductibleExpenses ? { higherDeductibleExpenses } : {}),
            },
          },
        ]
      : []),
    {
      tool: 'find_occupation' as const,
      description: 'Compare offer with GUS occupation pay',
    },
  ];

  return createEnvelope({
    ratesYear: year,
    data: {
      type: 'calculation',
      assumptions: {
        uop: {
          gross,
          deductibleExpensesMonthly: higherDeductibleExpenses ? rates.kupFar : rates.kup,
          pit2MonthlyReduction: rates.pitReduce,
          ppk,
          under26,
          minWage2026: T.minWage,
          minWage2027: Y2027.minWage,
        },
        b2b: {
          form: b2bForm,
          flatRate: privateForm === 'ryczalt' ? b2bFlatRate : null,
          zus: b2bSocialInsurance,
          zusMonthlyTotal: zusDetails.total,
          zusBase: zusDetails.base,
          sickInsurance: effectiveB2bSick,
          monthlyCosts: b2bCosts,
          unpaidDaysPerYear: b2bUnpaidDays,
          weekdaysInYear: rates.weekdays,
          ...(flatRateHealth2027Note ? { healthContributionNote: flatRateHealth2027Note } : {}),
        },
        mandate: {
          gross: mandateGross,
          sickInsurance: effectiveMandateSick,
          pit2: effectiveMandatePit2,
          studentUnder26: mandateStudent,
          under26: effectiveMandateUnder26,
          note: mandateStudent
            ? `Student under 26 on a mandate contract: exempt from ZUS social and health insurance and from PIT up to the ${fmtZl0(rates.youthLimit)} annual under-26 relief limit.`
            : `Sole ZUS mandate (20% KUP), 12-month average with annual caps (${fmtZl0(rates.youthLimit)} youth, ${fmtZl0(rates.capER)} ZUS). The payer withholds 12% PIT all year; tax at 32% on income above ${fmtZl0(rates.pitThreshold)} is settled in the annual return.`,
          ...(mandateCapNotes.length ? { capNotes: mandateCapNotes } : {}),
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
        youthMonth: youthReliefEndMonth(gross, under26, ppk, rates),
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
      mandate: {
        selected: mandateSelected,
        diffVsUopNetMonthly: r2(mandateSelected.net - uopRes.net),
        variants: mandateVariants,
      },
      nonMonetaryDifferences: {
        paidLeave: 'Employment: 20 or 26 days paid leave; B2B and mandate: only if agreed in contract.',
        sickLeave80: `80% monthly sick pay: ~${fmtZl2(uopRes.sickPay)} employment vs ${fmtZl2(b2bSameNominal.sickPay)} B2B (${zusLabel}${effectiveB2bSick ? '' : ', without voluntary sickness insurance'}).`,
        pensionContributionMonthly: `Avg monthly ZUS pension contribution: ${fmtZl2(uopRes.pension)} employment (employee + employer) vs ${fmtZl2(b2bSameNominal.pension)} B2B (${zusLabel}).`,
        employmentProtection: 'Employment: Labour Code (notice periods, overtime, protection). B2B: Civil Code business contract.',
      },
      relatedUrls: {
        b2bCalculator: B2B_CALCULATOR_URL,
        mandateCalculator: MANDATE_CALCULATOR_URL,
        guideB2bVsUop: GUIDE_B2B_VS_UOP_URL,
      },
    },
    explanation,
    nextSteps,
    primarySource: S.pitAct.name,
    sources: comparisonSources(year, under26 || effectiveMandateUnder26, ppk, privateForm),
    asOfDate: year === 2027 ? PIT2027.checked : undefined,
    pathOrUrl: B2B_CALCULATOR_URL,
    isTagged: true,
    disclaimer: CALC_DISCLAIMER,
    method,
  });
}
