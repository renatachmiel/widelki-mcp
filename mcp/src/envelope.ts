import { CONTACT_EMAIL, LEGAL_UPDATED } from '../../src/data/site.ts';

export const SITE_ORIGIN = 'https://widelkiplacowe.pl';

export type ToolName =
  | 'szukaj_zawodu'
  | 'sprawdz_zarobki_zawodu'
  | 'policz_netto'
  | 'porownaj_umowy';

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

export const withContact = (text: string): string => `${text} Kontakt: ${CONTACT_EMAIL}.`;

export const CALC_DISCLAIMER = withContact(
  'Wyliczenie na podstawie przepisów wskazanych w polu source. To nie jest porada podatkowa ani prawna i nie zastępuje rozmowy z księgowym. Serwis nie wskazuje, którą umowę albo formę opodatkowania wybrać.',
);

export const SALARY_DISCLAIMER = withContact(
  'Szacunek na danych GUS dla umów o pracę w firmach od 10 osób, podniesiony o wzrost przeciętnego wynagrodzenia w sektorze przedsiębiorstw. Konkretna firma może płacić inaczej. To nie jest porada podatkowa ani prawna.',
);

export const ERROR_DISCLAIMER = withContact('Nie zwrócono wyniku ani wyliczenia.');

const plInt = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 });
const pl2 = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plFlex = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: 4 });

export const fmtInt = (v: number): string => plInt.format(Math.round(v));
export const fmtZl0 = (v: number): string => `${plInt.format(Math.round(v))} zł`;
export const fmtZl2 = (v: number): string => `${pl2.format(v)} zł`;
export const fmtZlAuto = (v: number): string => (Number.isInteger(v) ? fmtZl0(v) : fmtZl2(v));
export const fmtNum = (v: number): string => plFlex.format(v);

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
        `Nieznany parametr „${key}” w narzędziu ${toolName}. Dozwolone pola: ${allowedKeys.join(', ')}.`,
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
  const terms = { name: 'Regulamin widełkipłacowe.pl', url: withUtm('/regulamin/'), checked: LEGAL_UPDATED };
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
