// Tool schemas, read-only annotations and dispatch for the English wire contract.

import { INDEX } from '../../src/lib/pay.ts';
import { ERROR_DISCLAIMER, ToolInputError, fmtPeriod, serviceProvenance, type ToolName } from './envelope.ts';
import { searchOccupations, getOccupationSalaries } from './occupations.ts';
import { calculateNetPay, calculatorErrorProvenance, compareContracts } from './calculators.ts';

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

const currentIndexLabel = fmtPeriod(INDEX.to.period);

export const TOOLS: McpToolDefinition[] = [
  {
    name: 'find_occupation',
    title: 'Find an occupation and its GUS group code',
    description:
      'Looks up Polish or English job titles (e.g. "software engineer", "główna księgowa", "truck driver", "nurse") and returns canonical occupation slugs and Statistics Poland (GUS) occupation group codes (KZiS) where available. Always call this tool before get_occupation_salary so you do not have to guess identifiers.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Occupation, job title or GUS group code, e.g. "software engineer", "główna księgowa", "senior java Warszawa" or "251".',
          minLength: 1,
          maxLength: 160,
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
      title: 'Find an occupation and its GUS group code',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'get_occupation_salary',
    title: 'Get salary data and GUS deciles for an occupation',
    description:
      `Returns salary data for an occupation: D1 to D9 from the October 2024 GUS survey (observation), pay indexed to ${currentIndexLabel} with GUS wage growth (estimate), take-home pay and employer cost at the median (calculation), estimated ranges by experience and region, and minimum or public-service pay set by law (statutory), where available. Includes the method, dated sources and a widelkiplacowe.pl link with utm_source=mcp. Supply a slug or code returned by find_occupation.`,
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description: 'Canonical occupation slug from find_occupation, e.g. "programista", "ksiegowa", "pielegniarka", "nauczyciel", "policjant" or "sedzia".',
        },
        code: {
          type: 'string',
          description: 'GUS occupation group code (KZiS) from find_occupation, e.g. "251", "241", "331" or "222".',
        },
        level: {
          type: 'string',
          enum: ['typical', 'junior', 'mid', 'senior', 'lead'],
          description: 'Experience level used to estimate the salary range (default "typical").',
          default: 'typical',
        },
        region: {
          type: 'string',
          description: 'Canonical GUS region slug returned by find_occupation, e.g. "polska" (nationwide, the default), "warszawa" (Warsaw), "mazowieckie-reg" (Mazovia outside the Warsaw capital region) or "małopolskie".',
          default: 'polska',
        },
      },
      anyOf: [{ required: ['slug'] }, { required: ['code'] }],
      additionalProperties: false,
    },
    annotations: {
      title: 'Get salary data and GUS deciles for an occupation',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'calculate_net_pay',
    title: 'Calculate gross and take-home pay for Polish employment (2026 and 2027)',
    description:
      'Calculates pay on a Polish employment contract for 2026 or 2027: gross to take-home pay, or January take-home pay to gross. Uses the same calculator as widelkiplacowe.pl. Returns average and month-by-month take-home pay, social insurance (ZUS), health insurance, income tax (PIT), employee capital plan (PPK) and under-26 relief details, total employer cost, 2027 PIT status, legal sources and a link with utm_source=mcp.',
    inputSchema: {
      type: 'object',
      properties: {
        amount: {
          type: 'number',
          description: 'Monthly amount in PLN (1 to 1,000,000).',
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
          description: 'Tax and contribution rate year (2026 or 2027). If omitted, the server switches from 2026 to 2027 at midnight in Poland on 1 January 2027.',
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
      title: 'Calculate gross and take-home pay for Polish employment (2026 and 2027)',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'compare_contracts',
    title: 'Compare employment, B2B and mandate contracts in Poland',
    description:
      'Uses 2026 rates to compare take-home pay and costs for an employment contract (umowa o pracę), self-employment (B2B) and a contract of mandate (umowa zlecenie). Calculates the B2B invoice rate needed to match employment take-home pay, and can compare specific offers using b2bRate. This is a calculation, not tax advice; see disclaimer.',
    inputSchema: {
      type: 'object',
      properties: {
        gross: {
          type: 'number',
          description: 'Monthly gross pay on an employment contract in PLN. Required if employmentNet is omitted.',
          minimum: 1,
          maximum: 1000000,
        },
        employmentNet: {
          type: 'number',
          description: 'January take-home pay on an employment contract in PLN, as an alternative to gross.',
          minimum: 1,
          maximum: 700000,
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
          description: 'Statutory B2B flat-rate tax on revenue, as a fraction (e.g. 0.085 for 8.5% or 0.12 for 12%). Defaults to 0.12.',
          default: 0.12,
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
          description: 'Working days per year not billed under B2B. Defaults to 28 (20 days of leave and eight weekday public holidays in 2026). Use 0 if all working days are paid.',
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
      anyOf: [{ required: ['gross'] }, { required: ['employmentNet'] }],
      additionalProperties: false,
    },
    annotations: {
      title: 'Compare employment, B2B and mandate contracts in Poland',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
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
} satisfies Record<ToolName, unknown>;

function isToolName(name: string): name is ToolName {
  return Object.hasOwn(handlers, name);
}

function toolResult(payload: Record<string, unknown>): CallToolOutcome {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }], structuredContent: payload };
}

export function toolInputFailure(name: string, args: unknown, error: string): CallToolOutcome {
  const context = name === 'calculate_net_pay' || name === 'compare_contracts'
    ? calculatorErrorProvenance(name, args)
    : serviceProvenance('/widelki-dla-stanowiska/');
  return { ...toolResult({ error, ...context, disclaimer: ERROR_DISCLAIMER }), isError: true };
}

export function callMcpTool(name: string, rawArgs: unknown): CallToolOutcome {
  if (!isToolName(name)) {
    throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
  }
  if (rawArgs !== undefined && (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs))) {
    throw new ToolInputError('Tool arguments must be a JSON object.');
  }
  const args = (rawArgs ?? {}) as Record<string, unknown>;

  return toolResult({ ...handlers[name](args) });
}
