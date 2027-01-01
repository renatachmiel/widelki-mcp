// Tool schemas, read-only annotations and dispatch for the English wire contract.

import { INDEX } from '../../src/lib/pay.ts';
import {
  ERROR_DISCLAIMER,
  MAX_KEY_LENGTH,
  ToolInputError,
  fmtPeriod,
  serviceProvenance,
  getCurrentRatesYear,
  suggestAllowedKey,
  type ToolName,
} from './envelope.ts';
import {
  MAX_CODE_LENGTH,
  MAX_QUERY_LENGTH,
  MAX_REGION_LENGTH,
  MAX_SLUG_LENGTH,
  getOccupationSalaries,
  searchOccupations,
} from './occupations.ts';
import { calculateNetPay, calculatorErrorProvenance, compareContracts } from './calculators.ts';
import {
  adjustPayForInflation,
  calculateAnnualLeave,
  calculateMaternityPay,
  calculateNoticePeriod,
  calculateOvertime,
  calculateSeverance,
  calculateSickPay,
  EDUCATION,
  ENTITLEMENT_PATHS,
  INFLATION_FIRST_YEAR,
  INFLATION_LAST_YEAR,
  MAX_PRIOR_PERIODS,
  WORKING_TIME,
} from './entitlements.ts';

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    title: string;
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

// Every year named in tool texts comes from getCurrentRatesYear(), so one edit there moves them all.
const RATES_YEAR = getCurrentRatesYear();

const YEAR_SCHEMA = {
  type: 'integer',
  enum: [2026, 2027],
  description: `Rate year. Defaults to ${RATES_YEAR}.`,
  default: RATES_YEAR,
} as const;

const monthlyGross = (description: string) => ({ type: 'number', description, minimum: 1, maximum: 1000000 });
const isoDate = (description: string) => ({ type: 'string', format: 'date', description });

function entitlementTool(
  name: keyof typeof ENTITLEMENT_PATHS,
  title: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
): McpToolDefinition {
  return {
    name,
    title,
    description,
    inputSchema: { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false },
    annotations: { title, ...READ_ONLY_ANNOTATIONS },
  };
}

const currentIndexLabel = fmtPeriod(INDEX.to.period);

export const TOOLS: McpToolDefinition[] = [
  {
    name: 'find_occupation',
    title: 'Find a Polish occupation and its GUS group code',
    description:
      'Resolves Polish occupation searches and location comparisons, links to aggregate GUS averages or medians and flags locations outside Poland.\nPL: ile zarabia, zarobki, widełki płacowe, pensja, kod zawodu GUS',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Complete pay question, occupation, job title or GUS group code, e.g. "software engineer", "główna księgowa", "senior java Warszawa" or "251".',
          minLength: 1,
          maxLength: MAX_QUERY_LENGTH,
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of matches to return (1 to 15, default 5).',
          minimum: 1,
          maximum: 15,
          default: 5,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      title: 'Find a Polish occupation and its GUS group code',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'get_occupation_salary',
    title: 'Get Polish salary data and GUS deciles for an occupation',
    description:
      `Returns observed, estimated and statutory pay for an occupation, indexed to ${currentIndexLabel}, plus median take-home pay, for a slug or code from find_occupation.\nPL: ile zarabia, zarobki, widełki, mediana, pensja brutto`,
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description: 'Canonical occupation slug from find_occupation, e.g. "programista", "ksiegowa", "pielegniarka", "nauczyciel", "policjant" or "sedzia".',
          maxLength: MAX_SLUG_LENGTH,
        },
        code: {
          type: 'string',
          description: 'GUS occupation group code (KZiS) from find_occupation, e.g. "251", "241", "331" or "222".',
          maxLength: MAX_CODE_LENGTH,
        },
        level: {
          type: 'string',
          enum: ['typical', 'junior', 'mid', 'senior', 'lead'],
          description: 'Experience level used to estimate the salary range (default "typical").',
          default: 'typical',
        },
        region: {
          type: 'string',
          description: 'Canonical GUS region slug returned by find_occupation, e.g. "polska" (nationwide, the default), "mazowieckie" (whole voivodeship), "warszawa" (Warsaw and surroundings), "mazowieckie-reg" (Mazovia outside the Warsaw capital region) or "małopolskie".',
          maxLength: MAX_REGION_LENGTH,
          default: 'polska',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Get Polish salary data and GUS deciles for an occupation',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'calculate_net_pay',
    title: `Calculate gross and take-home pay for Polish employment (${RATES_YEAR})`,
    description:
      `Calculates ${RATES_YEAR} employment pay from gross to take-home, or from January take-home pay back to gross, with the same calculator as widelkiplacowe.pl.\nPL: brutto, netto, na rękę, wypłata, kalkulator wynagrodzeń`,
    inputSchema: {
      type: 'object',
      properties: {
        amount: {
          type: 'number',
          description: 'Monthly amount in PLN (1 to 1,000,000 gross; in net mode, bounded by the 1,000,000 PLN monthly gross equivalent).',
          minimum: 1,
          maximum: 1000000,
        },
        mode: {
          type: 'string',
          enum: ['gross', 'net'],
          description: 'Whether amount is contractual gross pay ("gross") or January take-home pay ("net"). Defaults to "gross".',
          default: 'gross',
        },
        year: {
          type: 'integer',
          enum: [2026, 2027],
          description: `Tax and contribution rate year. Defaults to ${RATES_YEAR}.`,
          default: RATES_YEAR,
        },
        ppk: {
          type: 'boolean',
          description: 'Participation in the employee capital plan (PPK): 2% employee contribution and 1.5% employer contribution. Defaults to false.',
          default: false,
        },
        under26: {
          type: 'boolean',
          description: 'Apply the under-26 income tax exemption to up to 85,528 PLN of eligible annual earnings. Defaults to false.',
          default: false,
        },
        higherDeductibleExpenses: {
          type: 'boolean',
          description: 'Use the higher monthly tax-deductible employment expense allowance for eligible commuters (300 PLN instead of 250 PLN). Defaults to false.',
          default: false,
        },
      },
      required: ['amount'],
      additionalProperties: false,
    },
    annotations: {
      title: `Calculate gross and take-home pay for Polish employment (${RATES_YEAR})`,
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'compare_contracts',
    title: 'Compare employment, B2B and mandate contracts in Poland',
    description:
      `Compares employment, B2B and a contract of mandate using ${RATES_YEAR} rates.\nPL: umowa o pracę, B2B, zlecenie, UoP, na rękę, faktura`,
    inputSchema: {
      type: 'object',
      properties: {
        year: {
          type: 'integer',
          enum: [2026, 2027],
          description: `Tax and contribution rate year. Defaults to ${RATES_YEAR}.`,
          default: RATES_YEAR,
        },
        gross: {
          type: 'number',
          description: 'Monthly gross pay on an employment contract in PLN. Pass either gross or employmentNet, not both.',
          minimum: 1,
          maximum: 1000000,
        },
        employmentNet: {
          type: 'number',
          description: 'January take-home pay on an employment contract in PLN (bounded by the 1,000,000 PLN monthly gross equivalent). Pass either gross or employmentNet, not both.',
          minimum: 1,
          maximum: 610000,
        },
        b2bRate: {
          type: 'number',
          description: 'Optional B2B invoice amount in PLN for a full month, excluding VAT, for a direct comparison of two offers.',
          minimum: 1,
          maximum: 1000000,
        },
        ppk: {
          type: 'boolean',
          description: 'Include employee capital plan (PPK) contributions in the employment calculation. Defaults to false.',
          default: false,
        },
        under26: {
          type: 'boolean',
          description: 'Apply the under-26 income tax exemption in the employment calculation. Defaults to false.',
          default: false,
        },
        higherDeductibleExpenses: {
          type: 'boolean',
          description: 'Use the higher 300 PLN monthly tax-deductible expense allowance for eligible commuters in the employment calculation. Defaults to false.',
          default: false,
        },
        b2bForm: {
          type: 'string',
          enum: ['flat_rate', 'flat_tax', 'progressive'],
          description: 'B2B tax regime: "flat_rate" (flat-rate tax on revenue), "flat_tax" (19% tax on income) or "progressive" (12% and 32% tax on income). Defaults to "flat_rate".',
          default: 'flat_rate',
        },
        b2bFlatRate: {
          type: 'number',
          description: 'Statutory B2B flat-rate tax on revenue (0.02, 0.03, 0.055, 0.085, 0.10, 0.12, 0.125, 0.14, 0.15, 0.17; percent form like 12 or 8.5 also accepted). Applies only when b2bForm is "flat_rate" (defaults to 0.12 when omitted).',
        },
        b2bSocialInsurance: {
          type: 'string',
          enum: ['full', 'reduced', 'start_relief'],
          description: 'B2B social insurance (ZUS): "full" (standard contributions), "reduced" (preferential contributions for up to 24 months) or "start_relief" (start-up relief for up to six months). Defaults to "full".',
          default: 'full',
        },
        b2bSick: {
          type: 'boolean',
          description: 'Include voluntary sickness insurance contributions for B2B. Defaults to true.',
          default: true,
        },
        b2bCosts: {
          type: 'number',
          description: 'Monthly B2B business expenses in PLN, excluding VAT. Defaults to 300.',
          minimum: 0,
          maximum: 500000,
          default: 300,
        },
        b2bUnpaidDays: {
          type: 'integer',
          description: 'Working days per year not billed under B2B. Defaults to 28 (20 days of leave and eight weekday public holidays). Use 0 if all working days are paid.',
          minimum: 0,
          maximum: 261,
          default: 28,
        },
        mandateGross: {
          type: 'number',
          description: 'Monthly gross pay in PLN on the contract of mandate. Defaults to the employment gross amount.',
          minimum: 1,
          maximum: 1000000,
        },
        mandateSick: {
          type: 'boolean',
          description: 'Include voluntary sickness insurance contributions on the contract of mandate. Defaults to false.',
          default: false,
        },
        mandatePit2: {
          type: 'boolean',
          description: 'Apply the PIT-2 declaration to the contract of mandate, reducing monthly income tax withholding by up to 300 PLN. Defaults to true.',
          default: true,
        },
        mandateStudent: {
          type: 'boolean',
          description: 'Treat the worker as an eligible school or university student under 26 for social insurance and youth tax relief. Defaults to false.',
          default: false,
        },
        mandateUnder26: {
          type: 'boolean',
          description: 'Apply under-26 income tax relief to the contract of mandate without assuming student status. Defaults to the value of under26.',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Compare employment, B2B and mandate contracts in Poland',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  entitlementTool(
    'calculate_sick_pay',
    'Calculate Polish sick pay (L4)',
    'Calculates sick pay and take-home pay for a month with sick leave on an employment contract.\nPL: L4, zwolnienie lekarskie, chorobowe, ile płatne L4',
    {
      monthlyGross: monthlyGross('Average monthly gross pay over the past 12 months in PLN.'),
      sickDays: { type: 'integer', description: 'Calendar days of sick leave in the month, weekends included. A full February comes out slightly too high.', minimum: 1, maximum: 31 },
      rate: { type: 'integer', enum: [80, 100], description: '80 for ordinary illness (default), 100 for pregnancy or an accident commuting or at work. For an accident at work also set payer to "benefit".', default: 80 },
      payer: { type: 'string', enum: ['employer', 'benefit'], description: '"employer" for the first 33 sick days in a year (14 from the year after turning 50), "benefit" for later days.', default: 'employer' },
      fullTime: { type: 'boolean', description: 'Full-time work, which applies the minimum-wage floor. Defaults to true.', default: true },
      year: YEAR_SCHEMA,
    },
    ['monthlyGross', 'sickDays'],
  ),
  entitlementTool(
    'calculate_maternity_pay',
    'Calculate Polish maternity and parental benefit',
    'Calculates monthly maternity and parental benefit for an employee with one child: 100% then 70%, or 81.5% throughout.\nPL: zasiłek macierzyński, urlop rodzicielski, macierzyńskie na rękę',
    {
      monthlyGross: monthlyGross('Average monthly gross pay over the past 12 months in PLN.'),
      fullTime: { type: 'boolean', description: 'Full-time work, which applies the minimum benefit base. Defaults to true.', default: true },
      year: YEAR_SCHEMA,
    },
    ['monthlyGross'],
  ),
  entitlementTool(
    'calculate_annual_leave',
    'Calculate Polish annual leave and unused-leave payout',
    'Calculates days of annual leave (pass yearsWorked), the payout for unused leave (pass monthlyGross and unusedDays), or both.\nPL: ile dni urlopu, 20 czy 26 dni, ekwiwalent za urlop',
    {
      yearsWorked: { type: 'number', description: 'Total years of work with all employers, including documented mandate or B2B work (counted since 2026). Leave out education and any work done during the credited studies.', minimum: 0, maximum: 60 },
      education: { type: 'string', enum: Object.keys(EDUCATION), description: 'Highest completed education, which adds 0 to 8 years of service. Defaults to "none" (or primary).', default: 'none' },
      monthsThisYear: { type: 'integer', description: 'Months with this employer in the calendar year; a started month counts as a full one.', minimum: 1, maximum: 12, default: 12 },
      workingTime: { type: 'string', enum: WORKING_TIME, description: 'Fraction of full time.', default: '1/1' },
      monthlyGross: monthlyGross('Actual monthly gross pay in PLN, for the payout.'),
      unusedDays: { type: 'integer', description: 'Unused leave days (8 hours each), for the payout.', minimum: 1, maximum: 100 },
      year: YEAR_SCHEMA,
    },
  ),
  entitlementTool(
    'calculate_notice_period',
    'Calculate a Polish notice period and end date',
    'Calculates the notice period and last day of an employment contract.\nPL: okres wypowiedzenia, wypowiedzenie umowy o pracę, porozumienie stron',
    {
      contract: { type: 'string', enum: ['permanent', 'fixed_term', 'trial'], description: 'Type of employment contract.' },
      deliveredOn: isoDate('Day the notice was delivered or the agreement signed.'),
      startedOn: isoDate('First day of current employment. Required for permanent and fixed-term contracts unless agreedEndOn is given.'),
      contractEndsOn: isoDate('End date in the contract. Required for fixed-term and trial contracts.'),
      trialLength: { type: 'string', enum: ['up_to_2_weeks', 'over_2_weeks', 'three_months'], description: 'Trial period length in the contract. Required for a trial contract.' },
      priorPeriods: {
        type: 'array',
        maxItems: MAX_PRIOR_PERIODS,
        description: 'Earlier periods of work for the same employer.',
        items: {
          type: 'object',
          properties: {
            from: isoDate('First day.'),
            to: isoDate('Last day.'),
            kind: { type: 'string', enum: ['employment', 'services'], description: '"services" means mandate or B2B work.', default: 'employment' },
          },
          required: ['from', 'to'],
          additionalProperties: false,
        },
      },
      publicSector: { type: 'boolean', description: 'Public finance sector employer.', default: false },
      servedSixMonths: { type: 'boolean', description: 'Pass only when an error asks to confirm six months of service.' },
      servedThreeYears: { type: 'boolean', description: 'Pass only when an error asks to confirm three years of service.' },
      agreedEndOn: isoDate('End date agreed by both sides instead of notice.'),
      employerShortensToMonths: { type: 'integer', enum: [1, 2], description: 'Only when the employer alone shortens a three-month notice because of bankruptcy, liquidation or other reasons unrelated to the employee. For a date agreed by both sides use agreedEndOn.' },
    },
    ['contract', 'deliveredOn'],
  ),
  entitlementTool(
    'calculate_severance',
    'Calculate Polish redundancy or retirement severance',
    'Calculates statutory severance on redundancy or retirement, gross and take-home.\nPL: odprawa przy zwolnieniu, zwolnienia grupowe, odprawa emerytalna',
    {
      type: { type: 'string', enum: ['redundancy', 'retirement'], description: 'Reason for the payment.' },
      monthlyGross: monthlyGross('Monthly gross pay in PLN.'),
      yearsWithEmployer: { type: 'number', description: 'Years with this employer. Required for redundancy.', minimum: 0, maximum: 60 },
      retirementMonths: { type: 'integer', enum: [1, 2, 3, 6], description: 'Months of pay on retirement: 1 under the Labour Code (default); 2, 3 or 6 for teachers and local government after 10, 15 or 20 years.' },
      taxRate: { type: 'integer', enum: [12, 32], description: 'Income tax rate in percent. Defaults to 12.' },
      seniorRelief: { type: 'boolean', description: 'Retirement only: apply the tax relief for working seniors who have not yet received a pension. Defaults to false.' },
      year: YEAR_SCHEMA,
    },
    ['type', 'monthlyGross'],
  ),
  entitlementTool(
    'calculate_overtime',
    'Calculate Polish overtime and night work pay',
    'Calculates overtime pay and the night supplement for a given month of full-time employment.\nPL: nadgodziny, dodatek 50% i 100%, dodatek nocny',
    {
      monthlyGross: monthlyGross('Base monthly gross salary in PLN. Required with hours50 or hours100.'),
      month: { type: 'integer', description: 'Month of the work (1 to 12), which sets the working hours.', minimum: 1, maximum: 12 },
      hours50: { type: 'number', description: 'Overtime hours with the 50% supplement.', minimum: 0, maximum: 300 },
      hours100: { type: 'number', description: 'Overtime hours with the 100% supplement (night, unscheduled Sunday or public holiday, weekly limit).', minimum: 0, maximum: 300 },
      nightHours: { type: 'number', description: 'Hours worked at night, for the night supplement.', minimum: 0, maximum: 300 },
      year: YEAR_SCHEMA,
    },
    ['month'],
  ),
  entitlementTool(
    'adjust_pay_for_inflation',
    'Adjust a Polish salary for inflation',
    'Shows what an older salary should be now to keep up with prices and average pay in Poland, using GUS data.\nPL: inflacja, podwyżka, waloryzacja pensji, realna wartość pensji',
    {
      monthlyGross: { type: 'number', description: 'Monthly gross pay in PLN set at the start of sinceYear.', minimum: 1000, maximum: 100000 },
      sinceYear: { type: 'integer', description: 'Year since which pay has not changed, counted from January.', minimum: INFLATION_FIRST_YEAR, maximum: INFLATION_LAST_YEAR },
    },
    ['monthlyGross', 'sinceYear'],
  ),
];

export interface CallToolOutcome {
  content: { type: 'text'; text: string }[];
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}

const handlers = {
  find_occupation: searchOccupations,
  get_occupation_salary: getOccupationSalaries,
  calculate_net_pay: calculateNetPay,
  compare_contracts: compareContracts,
  calculate_sick_pay: calculateSickPay,
  calculate_maternity_pay: calculateMaternityPay,
  calculate_annual_leave: calculateAnnualLeave,
  calculate_notice_period: calculateNoticePeriod,
  calculate_severance: calculateSeverance,
  calculate_overtime: calculateOvertime,
  adjust_pay_for_inflation: adjustPayForInflation,
} satisfies Record<ToolName, unknown>;

function isToolName(name: string): name is ToolName {
  return Object.hasOwn(handlers, name);
}

function toolResult(payload: Record<string, unknown>): CallToolOutcome {
  return { content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload };
}

export function toolInputFailurePayload(name: string, args: unknown, error: string): Record<string, unknown> {
  const context = name === 'calculate_net_pay' || name === 'compare_contracts'
    ? calculatorErrorProvenance(name, args)
    : serviceProvenance(
        Object.hasOwn(ENTITLEMENT_PATHS, name)
          ? ENTITLEMENT_PATHS[name as keyof typeof ENTITLEMENT_PATHS]
          : '/widelki-dla-stanowiska/',
      );
  return { error, ...context, disclaimer: ERROR_DISCLAIMER };
}

export function toolInputFailure(name: string, args: unknown, error: string): CallToolOutcome {
  return { ...toolResult(toolInputFailurePayload(name, args, error)), isError: true };
}

const VALID_TOOL_NAMES = TOOLS.map((tool) => tool.name);
const AVAILABLE_TOOLS_LIST = VALID_TOOL_NAMES.join(', ');

function formatUnknownToolMessage(name: string): string {
  const boundedName = name.slice(0, MAX_KEY_LENGTH);
  const suggestion = suggestAllowedKey(boundedName, VALID_TOOL_NAMES);
  const suggestionClause = suggestion ? ` Did you mean "${suggestion}"?` : '';
  return `Unknown tool: ${boundedName}.${suggestionClause} Available tools: ${AVAILABLE_TOOLS_LIST}.`;
}

export function executeMcpTool(name: string, rawArgs: unknown): Record<string, unknown> {
  if (!isToolName(name)) {
    throw Object.assign(new Error(formatUnknownToolMessage(name)), { code: -32602 });
  }
  if (rawArgs !== undefined && (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs))) {
    throw new ToolInputError('Tool arguments must be a JSON object.');
  }
  const args = (rawArgs ?? {}) as Record<string, unknown>;

  return { ...handlers[name](args) };
}

export function callMcpTool(name: string, rawArgs: unknown): CallToolOutcome {
  return toolResult(executeMcpTool(name, rawArgs));
}
