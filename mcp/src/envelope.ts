import { CONTACT_EMAIL, LEGAL_UPDATED } from '../../src/data/site.ts';

export const SITE_ORIGIN = 'https://widelkiplacowe.pl';

export type ToolName =
  | 'find_occupation'
  | 'get_occupation_salary'
  | 'calculate_net_pay'
  | 'compare_contracts';

export interface SourceItem {
  name: string;
  url: string;
  checked: string;
  note?: string;
}

export interface NextStep {
  tool: ToolName;
  description: string;
  arguments?: Record<string, unknown>;
}

export type RatesYear = 2026 | 2027;

export interface Provenance {
  url: string;
  ratesYear: RatesYear | null;
  source: {
    primary: string;
    sources: SourceItem[];
  };
}

export interface McpToolEnvelope<T> extends Provenance {
  data: T;
  explanation: string;
  nextSteps: NextStep[];
  asOfDate: string;
  disclaimer: string;
  method: string;
  currency: 'PLN';
}

export class ToolInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolInputError';
  }
}

export const withContact = (text: string): string => `${text} Contact: ${CONTACT_EMAIL}.`;

export const CALC_DISCLAIMER = withContact(
  'This calculation uses the legislation listed in source. It is not tax or legal advice and does not replace speaking to an accountant. The service does not recommend a contract type or tax regime.',
);

export const SALARY_DISCLAIMER = withContact(
  'The estimate uses Statistics Poland (GUS) data on employment contracts at companies with at least 10 employees, adjusted for growth in average pay in the enterprise sector. Actual pay may vary by employer. This is not tax or legal advice.',
);

export const ERROR_DISCLAIMER = withContact('No result or calculation was returned.');

const enInt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const en2 = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const enFlex = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 4 });
const enPeriod = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const fmtInt = (v: number): string => enInt.format(Math.round(v));
export const fmtZl0 = (v: number): string => `${fmtInt(v)} PLN`;
export const fmtZl2 = (v: number): string => `${en2.format(v)} PLN`;
export const fmtZlAuto = (v: number): string => (Number.isInteger(v) ? fmtZl0(v) : fmtZl2(v));
export const fmtNum = (v: number): string => enFlex.format(v);
export const fmtPeriod = (period: string): string => enPeriod.format(new Date(`${period}-01T00:00:00Z`));

// Switch to the new rate year at midnight in Poland, evaluated per request.
export function getCurrentRatesYear(now: Date = new Date()): 2026 | 2027 {
  return now >= new Date('2027-01-01T00:00:00+01:00') ? 2027 : 2026;
}

// Enforce additionalProperties: false for tool arguments.
export function assertAllowedKeys(
  args: Record<string, unknown>,
  allowedKeys: readonly string[],
  toolName: string,
): void {
  const allowed = new Set(allowedKeys);
  for (const key of Object.keys(args)) {
    if (!allowed.has(key)) {
      throw new ToolInputError(
        `Unknown parameter "${key}" for ${toolName}. Allowed parameters: ${allowedKeys.join(', ')}.`,
      );
    }
  }
}

// Tag links to the source site for attribution.
export function withUtm(pathOrUrl: string): string {
  const u = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')
    ? new URL(pathOrUrl)
    : new URL(pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`, SITE_ORIGIN);
  u.searchParams.set('utm_source', 'mcp');
  return u.href;
}

export function provenance(
  pathOrUrl: string, ratesYear: RatesYear | null, primary: string, sources: SourceItem[],
): Provenance {
  return { url: withUtm(pathOrUrl), ratesYear, source: { primary, sources } };
}

// A response without a result cites the service terms, not payroll legislation.
export function serviceProvenance(path = '/'): Provenance {
  const terms = { name: 'widelkiplacowe.pl Terms of Service', url: withUtm('/regulamin/'), checked: LEGAL_UPDATED };
  return provenance(path, null, terms.name, [terms]);
}

// Report the earliest verification date across all sources.
export function oldestCheckedDate(dates: (string | undefined | null)[]): string {
  const valid = dates.filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d))).sort();
  return valid[0] ?? '2026-11-02';
}

export function createEnvelope<T>(params: {
  data: T;
  ratesYear: RatesYear | null;
  explanation: string;
  nextSteps: NextStep[];
  primarySource: string;
  sources: SourceItem[];
  asOfDate?: string;
  pathOrUrl: string;
  disclaimer: string;
  method: string;
}): McpToolEnvelope<T> {
  const asOfDate = params.asOfDate ?? oldestCheckedDate(params.sources.map((s) => s.checked));
  return {
    data: params.data,
    explanation: params.explanation,
    nextSteps: params.nextSteps,
    ...provenance(params.pathOrUrl, params.ratesYear, params.primarySource, params.sources),
    asOfDate,
    disclaimer: params.disclaimer,
    method: params.method,
    currency: 'PLN',
  };
}
