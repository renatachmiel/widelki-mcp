// Employment entitlement calculators. Formulas come from the website modules in src/lib.

import { T, T27 } from '../../src/lib/b2b.ts';
import { l4Month } from '../../src/lib/l4.ts';
import { macierzynski, FLOOR, MIN_WAGE, WEEKS } from '../../src/lib/macierzynski.ts';
import { ETATY, SCHOOLS, urlop } from '../../src/lib/urlop.ts';
import { ekwiwalent } from '../../src/lib/zlecenie.ts';
import {
  calculateNotice,
  NoticeValidationError,
  parseIsoDateUtc,
  ServiceQuestion,
  type PriorPeriod,
} from '../../src/lib/wypowiedzenie.ts';
import { odprawa, SENIOR_LIMIT } from '../../src/lib/odprawa.ts';
import { odprawaZw } from '../../src/lib/zwolnienie.ts';
import { overtime } from '../../src/lib/overtime.ts';
import { nightRates } from '../../src/lib/night.ts';
import { factor, LAST, SPRAWDZONE, URL_CPI } from '../../src/lib/inflacja.ts';
import { SRC, WAGE_NOW, wages } from '../../src/lib/podwyzka.ts';
import type { S } from '../../src/data/sources.ts';
import { englishSource, MAX_MONTHLY_GROSS, MONTH_NAMES, netRatesYear, parseOptionalBool, parsePlnAmount, r2 } from './calculators.ts';
import {
  assertAllowedKeys,
  CALC_DISCLAIMER,
  createEnvelope,
  fmtNum,
  fmtPeriod,
  fmtZl0,
  fmtZl2,
  fmtZlAuto,
  getCurrentRatesYear,
  ToolInputError,
  type McpToolEnvelope,
  type NextStep,
  type RatesYear,
  type SourceItem,
} from './envelope.ts';

type Args = Record<string, unknown>;
type Envelope = McpToolEnvelope<Record<string, unknown>>;

export const ENTITLEMENT_PATHS = {
  calculate_sick_pay: '/ile-platne-l4/',
  calculate_maternity_pay: '/zasilek-macierzynski/',
  calculate_annual_leave: '/ile-dni-urlopu/',
  calculate_notice_period: '/okres-wypowiedzenia/',
  calculate_severance: '/odprawa-przy-zwolnieniu/',
  calculate_overtime: '/nadgodziny/',
  adjust_pay_for_inflation: '/kalkulator-inflacji/',
} as const;

export const EDUCATION = {
  none: 'brak',
  vocational_2y: 'zaw2',
  vocational_3y: 'zaw',
  general_secondary: 'lo',
  technical_4y: 'tech4',
  technical_5y: 'tech',
  post_secondary: 'pol',
  university: 'wyz',
} as const satisfies Record<string, (typeof SCHOOLS)[number]['id']>;

export const WORKING_TIME = ETATY.map((e) => e.id);

const CONTRACTS = { permanent: 'permanent', fixed_term: 'fixed', trial: 'trial' } as const;
const TRIALS = { up_to_2_weeks: 'short', over_2_weeks: 'medium', three_months: 'full' } as const;
export const INFLATION_FIRST_YEAR = 2010;
export const INFLATION_LAST_YEAR = Number(LAST.slice(0, 4));
export const MAX_PRIOR_PERIODS = 20;

const sourcesFor = (...keys: (keyof typeof S)[]): SourceItem[] => keys.map(englishSource);
const minWageSource = (year: RatesYear) => (year === 2027 ? 'min2027' : 'min2026') as keyof typeof S;
const plural = (n: number, word: string): string => `${fmtNum(n)} ${word}${n === 1 ? '' : 's'}`;

function parseYear(value: unknown): RatesYear {
  const year = netRatesYear(value);
  if (year === null) throw new ToolInputError('Enter the integer 2026 or 2027 in year.');
  return year;
}

function parseNumber(value: unknown, field: string, min: number, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new ToolInputError(`Enter ${integer ? 'an integer' : 'a number'} from ${min} to ${max} in ${field}.`);
  }
  return value;
}

function parseChoice<T extends string>(value: unknown, field: string, options: readonly T[], fallback?: T): T {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!options.includes(value as T)) {
    throw new ToolInputError(`Enter ${options.map((o) => `"${o}"`).join(', ')} in ${field}.`);
  }
  return value as T;
}

const keysOf = <T extends Record<string, unknown>>(o: T) => Object.keys(o) as (keyof T & string)[];

const netPayStep = (amount: number, year: RatesYear, description: string): NextStep => ({
  tool: 'calculate_net_pay',
  description,
  arguments: { amount: r2(amount), year },
});

export function calculateSickPay(args: Args): Envelope {
  assertAllowedKeys(args, ['monthlyGross', 'sickDays', 'rate', 'payer', 'fullTime', 'year'], 'calculate_sick_pay');
  const gross = parsePlnAmount(args.monthlyGross, 'monthlyGross');
  const days = parseNumber(args.sickDays, 'sickDays', 1, 31, true);
  const rate = args.rate === undefined ? 80 : args.rate;
  if (rate !== 80 && rate !== 100) throw new ToolInputError('Enter 80 or 100 in rate.');
  const payer = parseChoice(args.payer, 'payer', ['employer', 'benefit'] as const, 'employer');
  const fullTime = parseOptionalBool(args.fullTime, true, 'fullTime');
  const year = parseYear(args.year);
  const r = l4Month(gross, days, rate, payer === 'employer' ? 'firma' : 'zasilek', fullTime, year === 2027 ? T27 : T);
  const difference = r2(r.normal - r.net);

  return createEnvelope({
    data: {
      monthlyGrossUsed: r.pay,
      raisedToMinimumWage: r.lifted,
      sickDays: days,
      rate,
      payer,
      assessmentBase: r.base,
      dailySickPay: r.daily,
      sickPayGross: r.sick,
      payForWorkedPartGross: r.worked,
      takeHomeForMonth: r.net,
      takeHomeWithoutSickLeave: r.normal,
      takeHomeDifference: difference,
    },
    ratesYear: year,
    explanation:
      `With ${plural(days, 'day')} of sick leave at ${rate}% in ${year} and pay of ${fmtZlAuto(r.pay)} gross, take-home pay for the month is about ${fmtZl2(r.net)}, compared with ${fmtZl2(r.normal)} without sick leave. ` +
      `Sick pay is ${fmtZl2(r.daily)} gross per calendar day, ${fmtZl2(r.sick)} in total.` +
      (r.lifted ? ` The full-time base was raised to the ${year} minimum wage.` : '') +
      ' The employer pays for the first 33 days of sick leave in a calendar year (14 days from the year after the employee turns 50). Later days are a benefit (zasiłek). A new employee usually gains the right to sick pay after 30 days of continuous insurance, with exceptions such as 10 years of earlier compulsory insurance or a commuting accident. An accident at work is paid at 100% as a benefit from the first day.' +
      (days === 28 || days === 29 ? ' If the sick leave covers the whole of February, no salary for worked days is due and the real amount is lower than shown.' : ''),
    nextSteps: [netPayStep(r.pay, year, 'Show the full-month payroll breakdown without sick leave.')],
    primarySource: englishSource('zasAct').name,
    sources: sourcesFor('kpL4', 'zasAct', 'sysL4', 'healthL4', 'pitL4', 'wagesL4', minWageSource(year)),
    pathOrUrl: ENTITLEMENT_PATHS.calculate_sick_pay,
    disclaimer: CALC_DISCLAIMER,
    method:
      'One calendar month under an employment contract. Sick pay = (average monthly gross minus 13.71%) / 30 × rate, paid for weekends too. Salary falls by 1/30 per day. ' +
      'Assumes the same monthly gross over the past 12 months, PIT-2, basic deductible expenses, no PPK, the 12% tax bracket and the annual contribution cap not reached.',
  });
}

const FAMILY_BENEFITS_ACT: SourceItem = {
  name: 'Ustawa o świadczeniach rodzinnych, tekst jednolity Dz.U. 2026 poz. 1240',
  url: 'https://eli.gov.pl/eli/DU/2026/1240/ogl',
  checked: '2026-12-09',
  note: 'Article 17c(5): the 1,000 PLN monthly floor for maternity benefit',
};

export function calculateMaternityPay(args: Args): Envelope {
  assertAllowedKeys(args, ['monthlyGross', 'fullTime', 'year'], 'calculate_maternity_pay');
  const gross = parsePlnAmount(args.monthlyGross, 'monthlyGross');
  const fullTime = parseOptionalBool(args.fullTime, true, 'fullTime');
  const year = parseYear(args.year);
  const r = macierzynski(gross, year, fullTime);

  return createEnvelope({
    data: {
      monthlyGross: gross,
      assessmentBase: r.base,
      raisedToMinimumBase: r.lifted,
      variant100Then70: {
        maternityWeeks: WEEKS.maternity,
        maternityMonthlyGross: r.g100,
        maternityMonthlyTakeHome: r.n100,
        parentalWeeks: WEEKS.parental,
        parentalMonthlyGross: r.g70,
        parentalMonthlyTakeHome: r.n70,
        total52WeeksTakeHome: r.year100,
      },
      variant81_5: {
        weeks: WEEKS.maternity + WEEKS.parental,
        monthlyGross: r.g815,
        monthlyTakeHome: r.n815,
        total52WeeksTakeHome: r.year815,
      },
      otherParent: { weeks: WEEKS.other, rate: 70 },
      toppedUpToFloor: r.floored,
    },
    ratesYear: year,
    explanation:
      `On ${fmtZlAuto(gross)} gross, maternity benefit for one child is about ${fmtZl2(r.n100)} take-home per 30-day month for ${WEEKS.maternity} weeks (100%), then ${fmtZl2(r.n70)} for ${WEEKS.parental} weeks of parental leave (70%). ` +
      `If the parent applies for both leaves within 21 days of birth, the benefit can instead be ${fmtZl2(r.n815)} per month for all ${WEEKS.maternity + WEEKS.parental} weeks (81.5%). ` +
      `Over 52 weeks that is ${fmtZl2(r.year100)} or ${fmtZl2(r.year815)}. A further ${WEEKS.other} weeks at 70% are reserved for the other parent.` +
      (r.lifted ? ` The full-time base was raised to the ${year} statutory minimum.` : ''),
    nextSteps: [netPayStep(r.lifted ? MIN_WAGE[year] : gross, year, 'Compare the benefit with usual take-home pay.')],
    primarySource: englishSource('zasAct').name,
    sources: [...sourcesFor('zasAct', 'kp', 'sysL4', 'pitL4', minWageSource(year)), FAMILY_BENEFITS_ACT],
    pathOrUrl: ENTITLEMENT_PATHS.calculate_maternity_pay,
    disclaimer: CALC_DISCLAIMER,
    method:
      `Employment contract, one child. Base = average monthly gross over the past 12 months minus 13.71%. Take-home = benefit minus the 12% tax advance, reduced by 300 PLN a month (PIT-2 filed with the payer), topped up to ${fmtZl0(FLOOR)}. No social or health contributions are deducted. Months have 30 days.`,
  });
}

export function calculateAnnualLeave(args: Args): Envelope {
  const entitlementKeys = ['yearsWorked', 'education', 'monthsThisYear'] as const;
  assertAllowedKeys(args, [...entitlementKeys, 'workingTime', 'monthlyGross', 'unusedDays', 'year'], 'calculate_annual_leave');
  const wantsPayout = args.monthlyGross !== undefined || args.unusedDays !== undefined;
  const wantsEntitlement = args.yearsWorked !== undefined;
  if (!wantsPayout && !wantsEntitlement) {
    throw new ToolInputError('Enter yearsWorked for the leave entitlement, or monthlyGross and unusedDays for the payout for unused leave.');
  }
  if (!wantsEntitlement && entitlementKeys.some((key) => args[key] !== undefined)) {
    throw new ToolInputError('Enter yearsWorked together with education and monthsThisYear.');
  }
  const workingTime = parseChoice(args.workingTime, 'workingTime', WORKING_TIME, '1/1');
  const { n, d } = ETATY.find((e) => e.id === workingTime)!;
  const year = parseYear(args.year);
  const data: Record<string, unknown> = { workingTime };
  const parts: string[] = [];
  const methods: string[] = [];

  if (wantsEntitlement) {
    const worked = parseNumber(args.yearsWorked, 'yearsWorked', 0, 60);
    const education = parseChoice(args.education, 'education', keysOf(EDUCATION), 'none');
    const months = args.monthsThisYear === undefined ? 12 : parseNumber(args.monthsThisYear, 'monthsThisYear', 1, 12, true);
    const schoolYears = SCHOOLS.find((s) => s.id === EDUCATION[education])!.years;
    const r = urlop(worked, schoolYears, n, d, months);
    data.entitlement = {
      serviceYearsWithEducation: r.staz,
      yearsCreditedForEducation: schoolYears,
      fullTimeDaysPerYear: r.base,
      daysPerYear: r.year,
      monthsThisYear: months,
      daysThisYear: r.now,
      hoursThisYear: r.nowHours,
      yearsTo26Days: r.toFull,
    };
    parts.push(
      `With ${plural(r.staz, 'year')} of service including education, the entitlement is ${r.now} days (${r.nowHours} hours) for ${months === 12 ? 'a full year' : plural(months, 'month')} at ${workingTime === '1/1' ? 'full time' : `${workingTime} of full time`}.` +
      (r.toFull > 0 ? ` The full-time entitlement rises from 20 to 26 days after another ${plural(r.toFull, 'year')}.` : ''),
    );
    methods.push(
      'Entitlement: 20 days below 10 years of service, 26 days from 10 years. Only the highest completed level of education counts, and work done during those studies is not added on top. Documented mandate and self-employed work counts from 1 January 2026 in the public sector and from 1 May 2026 elsewhere. Part-time and part-year results are rounded up to a full day, and a started month counts as a full one; one leave day is 8 hours. A first-ever job follows a different rule in its first calendar year (1/12 after each month worked).',
    );
  }

  if (wantsPayout) {
    const gross = parsePlnAmount(args.monthlyGross, 'monthlyGross');
    const unused = parseNumber(args.unusedDays, 'unusedDays', 1, 100, true);
    const r = ekwiwalent(gross, unused, n / d, year === 2027 ? T27 : T);
    data.unusedLeavePayout = {
      monthlyGross: gross,
      unusedDays: unused,
      coefficient: r.coef,
      dailyGross: r.daily,
      hourlyGross: r.hourly,
      totalGross: r.total,
    };
    parts.push(`The payout for ${plural(unused, 'unused leave day')} at ${fmtZlAuto(gross)} gross a month is ${fmtZl2(r.total)} gross in ${year} (${fmtZl2(r.daily)} per day).`);
    methods.push(`Payout: monthly gross / the ${year} leave coefficient (${r.coef}) × unused days. Due when employment ends. monthlyGross is actual pay for the working time given; variable pay components need averaging.`);
  }

  return createEnvelope({
    data,
    ratesYear: wantsPayout ? year : null,
    explanation: parts.join(' '),
    nextSteps: [
      wantsPayout
        ? { tool: 'calculate_notice_period', description: 'Check when the employment contract ends after notice.' }
        : { tool: 'calculate_annual_leave', description: 'Calculate the payout for unused leave from monthlyGross and unusedDays.' },
    ],
    primarySource: englishSource('kp').name,
    sources: sourcesFor(
      'kp',
      ...(wantsEntitlement ? (['stazAct'] as const) : []),
      ...(wantsPayout ? (['urlop97', 'holidays'] as const) : []),
    ),
    pathOrUrl: wantsPayout && !wantsEntitlement ? '/ekwiwalent-za-urlop/' : ENTITLEMENT_PATHS.calculate_annual_leave,
    disclaimer: CALC_DISCLAIMER,
    method: methods.join(' '),
  });
}

const PERIODS: Record<string, string> = {
  '3 dni robocze': '3 working days',
  '1 tydzień': '1 week',
  '2 tygodnie': '2 weeks',
  '1 miesiąc': '1 month',
  '2 miesiące': '2 months',
  '3 miesiące': '3 months',
  'Nie obowiązuje': 'none (mutual agreement)',
};

// Keys are the fields reported by the shared website validator.
const NOTICE_ERRORS: Record<string, string> = {
  delivered: 'Enter a valid date from 2025 to 2099 in deliveredOn (YYYY-MM-DD).',
  start: 'Enter the first day of current employment in startedOn (YYYY-MM-DD).',
  'delivered,start': 'startedOn must not be later than deliveredOn.',
  contractEnd: 'Enter the end date written in the contract in contractEndsOn (YYYY-MM-DD).',
  'contractEnd,delivered': 'contractEndsOn must not be earlier than deliveredOn.',
  agreedEnd: 'Enter a date in agreedEndOn (YYYY-MM-DD) from deliveredOn to the end of the contract.',
  trial: 'Enter "up_to_2_weeks", "over_2_weeks" or "three_months" in trialLength.',
  shortenTo: 'employerShortensToMonths applies only to a three-month notice period.',
  priorFrom: 'Enter a valid start date (YYYY-MM-DD) in from',
  priorTo: 'Enter an end date (YYYY-MM-DD) from the start of the period to deliveredOn in to',
};

function parseIsoDate(value: unknown, error: string): number {
  const parsed = parseIsoDateUtc(value);
  if (!Number.isFinite(parsed)) {
    throw new ToolInputError(error);
  }
  return parsed;
}

const PRIOR_PERIOD_KEYS = ['from', 'to', 'kind'] as const;
const PRIOR_PERIOD_KINDS = ['employment', 'services'] as const;

function parsePriorPeriods(value: unknown): PriorPeriod[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_PRIOR_PERIODS) {
    throw new ToolInputError(`Enter an array of up to ${MAX_PRIOR_PERIODS} periods in priorPeriods.`);
  }
  const out: PriorPeriod[] = new Array(value.length);
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ToolInputError(`Enter an object with from, to and kind in priorPeriods[${i}].`);
    }
    const period = item as Args;
    for (const key in period) {
      if (Object.hasOwn(period, key) && key !== 'from' && key !== 'to' && key !== 'kind') {
        assertAllowedKeys(period, PRIOR_PERIOD_KEYS, `priorPeriods[${i}]`);
      }
    }
    const from = parseIsoDateUtc(period.from);
    if (!Number.isFinite(from)) {
      throw new ToolInputError(`${NOTICE_ERRORS.priorFrom} of priorPeriods[${i}].`);
    }
    const to = parseIsoDateUtc(period.to);
    if (!Number.isFinite(to) || from > to) {
      throw new ToolInputError(`${NOTICE_ERRORS.priorTo} of priorPeriods[${i}].`);
    }
    const rawKind = period.kind;
    const kind = rawKind === undefined
      ? 'employment'
      : rawKind === 'employment' || rawKind === 'services'
        ? rawKind
        : parseChoice(rawKind, `priorPeriods[${i}].kind`, PRIOR_PERIOD_KINDS, 'employment');
    out[i] = { from, to, kind };
  }
  return out;
}

const NOTICE_DATES = ['deliveredOn', 'startedOn', 'contractEndsOn', 'agreedEndOn'] as const;
const NOTICE_DATE_ERRORS: Record<(typeof NOTICE_DATES)[number], string> = {
  deliveredOn: NOTICE_ERRORS.delivered,
  startedOn: NOTICE_ERRORS.start,
  contractEndsOn: NOTICE_ERRORS.contractEnd,
  agreedEndOn: NOTICE_ERRORS.agreedEnd,
};

export function calculateNoticePeriod(args: Args): Envelope {
  assertAllowedKeys(
    args,
    ['contract', ...NOTICE_DATES, 'trialLength', 'priorPeriods', 'publicSector', 'servedSixMonths', 'servedThreeYears', 'employerShortensToMonths'],
    'calculate_notice_period',
  );
  const contract = parseChoice(args.contract, 'contract', keysOf(CONTRACTS));
  const parsedDates: Partial<Record<(typeof NOTICE_DATES)[number], number>> = {};
  for (const field of NOTICE_DATES) {
    if (args[field] !== undefined) {
      parsedDates[field] = parseIsoDate(args[field], NOTICE_DATE_ERRORS[field]);
    }
  }
  const shorten = args.employerShortensToMonths;
  if (shorten !== undefined && shorten !== 1 && shorten !== 2) {
    throw new ToolInputError('Enter 1 or 2 in employerShortensToMonths.');
  }
  const rejectUnless = (applies: boolean, fields: readonly string[], rule: string) => {
    const field = applies ? undefined : fields.find((name) => args[name] !== undefined);
    if (field) throw new ToolInputError(`${field} ${rule}`);
  };
  rejectUnless(contract !== 'permanent', ['contractEndsOn'], 'applies only to fixed_term and trial contracts. Check the contract type.');
  rejectUnless(contract === 'trial', ['trialLength'], 'applies only to a trial contract.');
  rejectUnless(
    contract !== 'trial',
    ['priorPeriods', 'servedSixMonths', 'servedThreeYears', 'employerShortensToMonths'],
    'does not apply to a trial contract, where notice depends only on trialLength.',
  );
  rejectUnless(
    args.agreedEndOn === undefined,
    ['priorPeriods', 'servedSixMonths', 'servedThreeYears', 'trialLength', 'employerShortensToMonths'],
    'cannot be combined with agreedEndOn.',
  );
  if (parsedDates.startedOn !== undefined && parsedDates.deliveredOn !== undefined && parsedDates.startedOn > parsedDates.deliveredOn) {
    throw new ToolInputError(NOTICE_ERRORS['delivered,start']);
  }
  const confirmed = (field: 'servedSixMonths' | 'servedThreeYears') =>
    args[field] === undefined ? undefined : parseOptionalBool(args[field], false, field);

  let r: ReturnType<typeof calculateNotice>;
  try {
    r = calculateNotice({
      contract: CONTRACTS[contract],
      delivered: parsedDates.deliveredOn as number,
      start: parsedDates.startedOn,
      contractEnd: parsedDates.contractEndsOn,
      agreedEnd: parsedDates.agreedEndOn,
      trial: args.trialLength === undefined ? undefined : TRIALS[parseChoice(args.trialLength, 'trialLength', keysOf(TRIALS))],
      prior: parsePriorPeriods(args.priorPeriods),
      publicSector: parseOptionalBool(args.publicSector, false, 'publicSector'),
      confirmedService: { 6: confirmed('servedSixMonths'), 36: confirmed('servedThreeYears') },
      shortenTo: shorten,
    });
  } catch (error) {
    if (error instanceof ServiceQuestion) {
      const [length, field] = error.months === 6 ? ['six months', 'servedSixMonths'] : ['three years', 'servedThreeYears'];
      throw new ToolInputError(
        `The periods have gaps, so dates alone do not settle whether service reaches ${length} by ${error.end}. Ask the user to confirm this with payroll, then pass true or false in ${field}.`,
      );
    }
    if (error instanceof NoticeValidationError) {
      const message = NOTICE_ERRORS[error.fields.join(',')] ?? `Check ${error.fields.join(', ')}.`;
      throw new ToolInputError(error.priorIndex === undefined ? message : `${message} of priorPeriods[${error.priorIndex}].`);
    }
    throw error;
  }

  const period = PERIODS[r.period] ?? r.period;
  const why = {
    agreement: 'Both sides agreed this end date, so no notice period applies.',
    notice: `The notice period is ${period}.`,
    expiry: `The notice period would be ${period}, but the contract expires first.`,
    shortened: `The employer shortened the three-month notice to ${period}. This is allowed only for bankruptcy, liquidation or other reasons unrelated to the employee, and then compensation is due for the remaining time. An end date agreed by both sides gives no such compensation.`,
    noReduction: `The notice period is ${period}. Shortening it would not bring the end date forward.`,
  }[r.reason];

  return createEnvelope({
    data: {
      noticePeriod: period,
      contractEndsOn: r.end,
      reason: r.reason === 'noReduction' ? 'no_reduction' : r.reason,
      ...('original' in r ? { endWithoutShortening: r.original, compensationFrom: r.compensationFrom } : {}),
    },
    ratesYear: null,
    explanation: `${why} The last day of employment is ${r.end}.`,
    nextSteps: [
      { tool: 'calculate_annual_leave', description: 'Calculate the payout for leave unused when employment ends.' },
      { tool: 'calculate_severance', description: 'Check redundancy severance if the contract ends, also by mutual agreement, for reasons unrelated to the employee.' },
    ],
    primarySource: englishSource('kp').name,
    sources: sourcesFor('kp', 'stazAct', 'holidays'),
    pathOrUrl: ENTITLEMENT_PATHS.calculate_notice_period,
    disclaimer: CALC_DISCLAIMER,
    method:
      'Same periods for employee and employer notice. Service with the same employer is measured on the last day of notice: under 6 months 2 weeks, from 6 months 1 month, from 3 years 3 months. Weeks end on Saturday, months on the last day of a month. ' +
      'Earlier mandate or self-employed work for the same employer counts for notice delivered from 1 January 2026 in the public sector and from 1 May 2026 elsewhere.',
  });
}

// Cited when the multiple exceeds the Labour Code minimum.
const PUBLIC_RETIREMENT_SOURCES: SourceItem[] = [
  {
    name: 'Ustawa – Karta Nauczyciela, tekst jednolity Dz.U. 2026 poz. 515',
    url: 'https://eli.gov.pl/eli/DU/2026/515/ogl',
    checked: '2026-11-16',
    note: 'Article 87(1): 2, 3 or 6 months of pay for teachers after 10, 15 or 20 years',
  },
  {
    name: 'Ustawa o pracownikach samorządowych, tekst jednolity Dz.U. 2024 poz. 1135',
    url: 'https://eli.gov.pl/eli/DU/2024/1135/ogl',
    checked: '2026-11-16',
    note: 'Article 38(3): 2, 3 or 6 months of pay for local government employees after 10, 15 or 20 years',
  },
];
const PUBLIC_RETIREMENT_NOTE = 'Multiples of 2, 3 or 6 months apply to teachers and local government employees after 10, 15 or 20 years of work.';

export function calculateSeverance(args: Args): Envelope {
  assertAllowedKeys(args, ['type', 'monthlyGross', 'yearsWithEmployer', 'retirementMonths', 'taxRate', 'seniorRelief', 'year'], 'calculate_severance');
  const type = parseChoice(args.type, 'type', ['redundancy', 'retirement'] as const);
  const gross = parsePlnAmount(args.monthlyGross, 'monthlyGross');
  const taxRate = args.taxRate === undefined ? 12 : args.taxRate;
  if (taxRate !== 12 && taxRate !== 32) throw new ToolInputError('Enter 12 or 32 in taxRate.');
  const year = parseYear(args.year);
  const base = {
    ratesYear: year,
    primarySource: englishSource(type === 'redundancy' ? 'zwAct' : 'kp').name,
    disclaimer: CALC_DISCLAIMER,
  };

  if (type === 'redundancy') {
    if (args.retirementMonths !== undefined || args.seniorRelief !== undefined) {
      throw new ToolInputError('retirementMonths and seniorRelief apply only to type "retirement".');
    }
    const years = parseNumber(args.yearsWithEmployer, 'yearsWithEmployer', 0, 60);
    const r = odprawaZw(gross, years < 2 ? 'lt2' : years <= 8 ? '2to8' : 'gt8', taxRate / 100, (year === 2027 ? T27 : T).minWage);
    return createEnvelope({
      ...base,
      data: {
        type, monthlyGross: gross, yearsWithEmployer: years, months: r.months,
        statutoryCap: r.cap, capApplied: r.capped, gross: r.gross, taxRate, tax: r.tax, takeHome: r.net,
      },
      explanation:
        `Statutory redundancy severance after ${plural(years, 'year')} with the employer is ${plural(r.months, 'month')} of pay: ${fmtZl2(r.gross)} gross, about ${fmtZl2(r.net)} take-home after ${taxRate}% tax.` +
        (r.capped ? ` The statutory cap of ${fmtZl0(r.cap)} (15 times the ${year} minimum wage) applied.` : '') +
        ' It is due only if the employer has at least 20 employees and the contract ends, by notice or by mutual agreement, for reasons unrelated to the employee.',
      nextSteps: [{ tool: 'calculate_notice_period', description: 'Check the notice period and the last day of employment.' }],
      sources: sourcesFor('zwAct', 'urlop97', 'zusBase', 'pitAct', minWageSource(year)),
      pathOrUrl: ENTITLEMENT_PATHS.calculate_severance,
      method: 'Under 2 years with the employer 1 month of pay, from 2 to 8 years 2 months, over 8 years 3 months, capped at 15 times the minimum wage. No social or health contributions are due, only the income tax advance.',
    });
  }

  if (args.yearsWithEmployer !== undefined) throw new ToolInputError('yearsWithEmployer applies only to type "redundancy".');
  const months = args.retirementMonths === undefined ? 1 : args.retirementMonths;
  if (months !== 1 && months !== 2 && months !== 3 && months !== 6) throw new ToolInputError('Enter 1, 2, 3 or 6 in retirementMonths.');
  const seniorRelief = parseOptionalBool(args.seniorRelief, false, 'seniorRelief');
  if (seniorRelief && args.taxRate !== undefined) throw new ToolInputError('Pass either taxRate or seniorRelief: true, not both.');
  const r = odprawa(gross, months, seniorRelief ? 0 : taxRate / 100);
  return createEnvelope({
    ...base,
    data: { type, monthlyGross: gross, months, gross: r.gross, seniorRelief, ...(seniorRelief ? {} : { taxRate }), tax: r.tax, takeHome: r.net },
    explanation:
      `Retirement severance of ${plural(months, 'month')} of pay is ${fmtZl2(r.gross)} gross, about ${fmtZl2(r.net)} take-home after ${fmtZl0(r.tax)} tax. ` +
      (seniorRelief ? `Senior relief covers up to ${fmtZl0(SENIOR_LIMIT)} a year and salary uses the same limit. ` : '') +
      `The Labour Code minimum is 1 month of pay. ${PUBLIC_RETIREMENT_NOTE}`,
    nextSteps: [{ tool: 'calculate_annual_leave', description: 'Calculate the payout for leave unused when employment ends.' }],
    sources: [...sourcesFor('kp', 'wages96', 'zusBase', 'pitAct'), ...(months > 1 ? PUBLIC_RETIREMENT_SOURCES : [])],
    pathOrUrl: '/odprawa-emerytalna/',
    method: `Monthly gross × months. No social or health contributions are due. Tax is ${seniorRelief ? `12% on the part above ${fmtZl0(SENIOR_LIMIT)}, assuming no other income used the relief` : `${taxRate}% of the whole amount`}.`,
  });
}

type NightMonth = ReturnType<typeof nightRates>[number];
const nightRatesCache = new Map<RatesYear, ReadonlyArray<NightMonth>>();

function getNightRates(year: RatesYear): ReadonlyArray<NightMonth> {
  let cached = nightRatesCache.get(year);
  if (cached === undefined) {
    cached = nightRates(year);
    nightRatesCache.set(year, cached);
  }
  return cached;
}

export function calculateOvertime(args: Args): Envelope {
  assertAllowedKeys(args, ['monthlyGross', 'month', 'hours50', 'hours100', 'nightHours', 'year'], 'calculate_overtime');
  const month = parseNumber(args.month, 'month', 1, 12, true);
  const year = parseYear(args.year);
  const hoursOf = (field: 'hours50' | 'hours100' | 'nightHours') =>
    args[field] === undefined ? 0 : parseNumber(args[field], field, 0, 300);
  const hours50 = hoursOf('hours50');
  const hours100 = hoursOf('hours100');
  const nightHours = hoursOf('nightHours');
  const hasOvertime = hours50 + hours100 > 0;
  if (!hasOvertime && nightHours === 0) throw new ToolInputError('Enter a number above 0 in hours50, hours100 or nightHours.');
  const gross = args.monthlyGross === undefined && !hasOvertime ? null : parsePlnAmount(args.monthlyGross, 'monthlyGross');
  const monthEntry = getNightRates(year)[month - 1];
  const workingHours = monthEntry.hours;
  const label = `${MONTH_NAMES[month - 1]} ${year}`;
  const data: Record<string, unknown> = { month: `${year}-${String(month).padStart(2, '0')}`, workingHours };
  const parts: string[] = [];
  let extra = 0;

  if (hasOvertime && gross !== null) {
    const r = overtime(gross, workingHours, hours50, hours100);
    extra += r.total;
    data.overtime = {
      monthlyGross: gross, hours50, hours100, hourlyRate: r.rate, rateWith50: r.per50, rateWith100: r.per100,
      ordinaryPay: r.normal, supplements: r.extra, totalGross: r.total,
    };
    parts.push(`In ${label} (${workingHours} working hours) overtime is worth ${fmtZl2(r.total)} gross on top of the ${fmtZlAuto(gross)} salary: ${fmtZl2(r.per50)} per hour with the 50% supplement and ${fmtZl2(r.per100)} with the 100% supplement.`);
  }
  if (nightHours > 0) {
    const total = r2(monthEntry.rate * nightHours);
    extra += total;
    data.nightWork = { nightHours, supplementPerHour: monthEntry.rate, totalGross: total };
    parts.push(`The statutory night supplement in ${label} is ${fmtZl2(monthEntry.rate)} gross per hour, ${fmtZl2(total)} for ${plural(nightHours, 'hour')}.`);
  }
  data.totalExtraGross = r2(extra);

  return createEnvelope({
    data,
    ratesYear: year,
    explanation: parts.join(' '),
    nextSteps: [
      gross === null
        ? { tool: 'calculate_overtime', description: 'Add monthlyGross, hours50 or hours100 to include overtime pay.' }
        : r2(gross + extra) <= MAX_MONTHLY_GROSS
          ? netPayStep(gross + extra, year, 'Estimate take-home pay with the extra amount included every month.')
          : {
              tool: 'calculate_net_pay',
              description: `Estimate take-home pay for a monthly gross up to the ${fmtZl0(MAX_MONTHLY_GROSS)} ceiling (the combined monthly total exceeds it).`,
            },
    ],
    primarySource: englishSource('kp').name,
    sources: sourcesFor('kp', 'wages96', 'holidays', ...(nightHours > 0 ? [minWageSource(year)] : [])),
    pathOrUrl: hasOvertime ? ENTITLEMENT_PATHS.calculate_overtime : '/dodatek-nocny/',
    disclaimer: CALC_DISCLAIMER,
    method:
      'Full-time employment contract with a fixed base salary. Hourly rate = monthly gross / working hours in the month. An overtime hour pays 1.5 or 2 hourly rates: 100% at night, on Sundays and public holidays that are not scheduled working days, and for exceeding the average weekly limit; otherwise 50%. ' +
      'The night supplement is 20% of the hourly minimum wage for the month. Overtime can be compensated with time off instead. It does not apply to mandate or B2B contracts.',
  });
}

const CPI_SOURCE: SourceItem = {
  name: 'GUS: Miesięczne wskaźniki cen towarów i usług konsumpcyjnych od 1982 roku',
  url: URL_CPI,
  checked: SPRAWDZONE,
  note: `Monthly consumer price indices up to ${fmtPeriod(LAST)}`,
};
const WAGE_SOURCES: SourceItem[] = [
  { ...SRC.wage, checked: SRC.checked, note: 'Average monthly pay in the national economy, annual' },
  {
    name: 'GUS: Komunikat w sprawie przeciętnego wynagrodzenia w trzecim kwartale 2026 r.',
    url: 'https://stat.gov.pl/sygnalne/komunikaty-i-obwieszczenia/lista-komunikatow-i-obwieszczen/komunikat-w-sprawie-przecietnego-wynagrodzenia-w-trzecim-kwartale-2026-r-,271,54.html',
    checked: '2026-11-09',
    note: `Average pay in Q3 2026: ${fmtZl2(WAGE_NOW.value)}`,
  },
];

export function adjustPayForInflation(args: Args): Envelope {
  assertAllowedKeys(args, ['monthlyGross', 'sinceYear'], 'adjust_pay_for_inflation');
  const gross = parsePlnAmount(args.monthlyGross, 'monthlyGross', 1_000, 100_000);
  const sinceYear = parseNumber(args.sinceYear, 'sinceYear', INFLATION_FIRST_YEAR, INFLATION_LAST_YEAR, true);
  const from = `${sinceYear}-01`;
  const prices = factor(from);
  const pay = wages(from, LAST);
  const matchPrices = Math.round(gross * prices);
  const matchWages = Math.round(gross * pay / 10) * 10;
  const pct = (f: number) => Math.round((f - 1) * 1000) / 10;

  return createEnvelope({
    data: {
      monthlyGross: gross,
      since: from,
      until: LAST,
      priceGrowthPercent: pct(prices),
      grossToMatchPrices: matchPrices,
      raiseToMatchPrices: r2(matchPrices - gross),
      averagePayGrowthPercent: pct(pay),
      grossToMatchAveragePay: matchWages,
    },
    ratesYear: null,
    explanation:
      `Prices in Poland changed by ${fmtNum(pct(prices))}% from January ${sinceYear} to ${fmtPeriod(LAST)}. Pay of ${fmtZlAuto(gross)} gross set in January ${sinceYear} would need to be ${fmtZl0(matchPrices)} gross to buy the same. ` +
      `If it had followed average pay, it would be about ${fmtZl0(matchWages)} gross (estimate). Employers are not legally required to raise pay with inflation.`,
    nextSteps: [netPayStep(matchPrices, getCurrentRatesYear(), 'Calculate take-home pay on the adjusted salary.')],
    primarySource: CPI_SOURCE.name,
    sources: [CPI_SOURCE, ...WAGE_SOURCES],
    pathOrUrl: ENTITLEMENT_PATHS.adjust_pay_for_inflation,
    disclaimer: CALC_DISCLAIMER,
    method: 'Price growth chains GUS consumer price indices. Average pay is interpolated between annual GUS averages, so that amount is rounded to 10 PLN. Both compare gross amounts.',
  });
}
