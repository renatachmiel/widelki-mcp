import { CONTACT_EMAIL, LEGAL_UPDATED } from '../../src/data/site.ts';

export const SITE_ORIGIN = 'https://widelkiplacowe.pl';

export type ToolName =
  | 'find_occupation'
  | 'get_occupation_salary'
  | 'calculate_net_pay'
  | 'compare_contracts'
  | 'calculate_sick_pay'
  | 'calculate_maternity_pay'
  | 'calculate_annual_leave'
  | 'calculate_notice_period'
  | 'calculate_severance'
  | 'calculate_overtime'
  | 'adjust_pay_for_inflation';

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

// 2027 is the default rate year, following the website switchover (PR #351).
export function getCurrentRatesYear(): 2026 | 2027 {
  return 2027;
}

function normalizeParamKey(key: string): string {
  return key.toLowerCase().replace(/[_-]/g, '');
}

function boundedLevenshtein(a: string, b: string, maxDistance: number): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDistance) return maxDistance + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      const value = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
      curr[j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > maxDistance) return maxDistance + 1;
    [prev, curr] = [curr, prev];
  }

  return prev[lenB];
}

export function suggestAllowedKey(unknownKey: string, allowedKeys: readonly string[]): string | null {
  const normalizedUnknown = normalizeParamKey(unknownKey);
  if (normalizedUnknown.length === 0) return null;

  let bestCandidate: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of allowedKeys) {
    const normalizedCandidate = normalizeParamKey(candidate);
    if (normalizedUnknown === normalizedCandidate) return candidate;

    const maxDistance = Math.min(normalizedUnknown.length, normalizedCandidate.length) <= 3 ? 1 : 2;
    const distance = boundedLevenshtein(normalizedUnknown, normalizedCandidate, maxDistance);
    if (distance <= maxDistance && distance < bestDistance) {
      bestDistance = distance;
      bestCandidate = candidate;
    }
  }

  return bestCandidate;
}

const MAX_NAMED_KEYS = 5;
export const MAX_KEY_LENGTH = 200;

// Enforce additionalProperties: false for tool arguments.
export function assertAllowedKeys(
  args: Record<string, unknown>,
  allowedKeys: readonly string[],
  toolName: string,
): void {
  const allowed = new Set(allowedKeys);
  const allUnknown = Object.keys(args).filter((key) => !allowed.has(key));
  if (allUnknown.length === 0) return;
  // Keep the error short: name the first few keys and count the rest.
  const unknownKeys = allUnknown.slice(0, MAX_NAMED_KEYS).map((key) => key.slice(0, MAX_KEY_LENGTH));
  const more = allUnknown.length > unknownKeys.length ? ` and ${allUnknown.length - unknownKeys.length} more` : '';

  const prefix = unknownKeys.length === 1
    ? `Unknown parameter "${unknownKeys[0]}" for ${toolName}.`
    : `Unknown parameters ${unknownKeys.map((key) => `"${key}"`).join(', ')}${more} for ${toolName}.`;

  const suggestions = unknownKeys
    .map((key) => {
      const match = suggestAllowedKey(key, allowedKeys);
      return match ? `"${key}" -> "${match}"` : null;
    })
    .filter((item): item is string => item !== null);

  const suggestionClause = suggestions.length > 0
    ? ` Did you mean: ${suggestions.join(', ')}?`
    : '';

  throw new ToolInputError(
    `${prefix}${suggestionClause} Allowed parameters: ${allowedKeys.join(', ')}.`,
  );
}

const SITE_ORIGIN_PREFIX = `${SITE_ORIGIN}/`;
const CLEAN_REL_PATH_RE = /^\/?(?!\/)[A-Za-z0-9\-_~/]*$/;
const CLEAN_SITE_PATH_RE = /^\/(?!\/)[A-Za-z0-9\-_~/]*$/;
const CLEAN_TAGGED_SITE_URL_RE = /^\/(?!\/)[A-Za-z0-9\-_~/]*\?utm_source=mcp(?:#[A-Za-z0-9\-_~]+)?$/;

// Tag links to the source site for attribution.
export function withUtm(pathOrUrl: string): string {
  if (pathOrUrl.charCodeAt(0) === 47) {
    if (CLEAN_SITE_PATH_RE.test(pathOrUrl)) {
      return `${SITE_ORIGIN}${pathOrUrl}?utm_source=mcp`;
    }
  } else if (pathOrUrl === SITE_ORIGIN) {
    return `${SITE_ORIGIN}/?utm_source=mcp`;
  } else if (pathOrUrl.startsWith(SITE_ORIGIN_PREFIX)) {
    const rest = pathOrUrl.slice(SITE_ORIGIN.length);
    if (CLEAN_SITE_PATH_RE.test(rest)) {
      return `${pathOrUrl}?utm_source=mcp`;
    }
    if (CLEAN_TAGGED_SITE_URL_RE.test(rest)) {
      return pathOrUrl;
    }
  } else if (!pathOrUrl.startsWith('http://') && !pathOrUrl.startsWith('https://') && CLEAN_REL_PATH_RE.test(pathOrUrl)) {
    return `${SITE_ORIGIN}/${pathOrUrl}?utm_source=mcp`;
  }

  const u = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')
    ? new URL(pathOrUrl)
    : new URL(pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`, SITE_ORIGIN);
  u.searchParams.set('utm_source', 'mcp');
  return u.href;
}

const TERMS_URL = withUtm('/regulamin/');

export function provenance(
  pathOrUrl: string, ratesYear: RatesYear | null, primary: string, sources: SourceItem[], isTagged = false,
): Provenance {
  return { url: isTagged ? pathOrUrl : withUtm(pathOrUrl), ratesYear, source: { primary, sources } };
}

// A response without a result cites the service terms, not payroll legislation.
export function serviceProvenance(path = '/'): Provenance {
  const terms = { name: 'widelkiplacowe.pl Terms of Service', url: TERMS_URL, checked: LEGAL_UPDATED };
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
  isTagged?: boolean;
  disclaimer: string;
  method: string;
}): McpToolEnvelope<T> {
  const asOfDate = params.asOfDate ?? oldestCheckedDate(params.sources.map((s) => s.checked));
  return {
    data: params.data,
    explanation: params.explanation,
    nextSteps: params.nextSteps,
    ...provenance(params.pathOrUrl, params.ratesYear, params.primarySource, params.sources, params.isTagged),
    asOfDate,
    disclaimer: params.disclaimer,
    method: params.method,
    currency: 'PLN',
  };
}
