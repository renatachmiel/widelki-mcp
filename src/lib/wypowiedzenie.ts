// Generated snapshot for widelkiplacowe.pl MCP.
import { holidays } from './calendar.ts';

type Contract = 'permanent' | 'fixed' | 'trial';
export interface PriorPeriod { from: string; to: string; kind: 'employment' | 'services' }
export interface NoticeInput {
  contract: Contract;
  delivered: string;
  contractEnd?: string;
  start?: string;
  trial?: 'short' | 'medium' | 'full';
  prior?: PriorPeriod[];
  publicSector?: boolean;
  confirmedService?: Partial<Record<6 | 36, boolean>>;
  agreedEnd?: string;
  shortenTo?: 1 | 2;
}

export type NoticeField =
  | 'delivered'
  | 'start'
  | 'contractEnd'
  | 'agreedEnd'
  | 'trial'
  | 'shortenTo'
  | 'priorFrom'
  | 'priorTo';

export class NoticeValidationError extends Error {
  readonly fields: readonly NoticeField[];
  readonly priorIndex?: number;

  constructor(message: string, fields: readonly NoticeField[], priorIndex?: number) {
    super(message);
    this.name = 'NoticeValidationError';
    this.fields = fields;
    if (priorIndex !== undefined) this.priorIndex = priorIndex;
  }
}

const DAY = 86400000;
const iso = (value: number) => new Date(value).toISOString().slice(0, 10);
function date(value: string | undefined, error: string, fields: readonly NoticeField[], priorIndex?: number) {
  const parsed = Date.parse(value + 'T00:00:00Z');
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed) || iso(parsed) !== value) {
    throw new NoticeValidationError(error, fields, priorIndex);
  }
  return parsed;
}

// Ostatni dzień pełnego miesiąca stażu przypada przed kolejną miesięcznicą.
// Gdy brakuje odpowiadającego dnia (np. 31 lutego), bierzemy ostatni dzień miesiąca.
function serviceMilestone(start: number, months: number) {
  const d = new Date(start);
  const month = d.getUTCMonth() + months;
  return Math.min(Date.UTC(d.getUTCFullYear(), month, d.getUTCDate() - 1), Date.UTC(d.getUTCFullYear(), month + 1, 0));
}

interface Span { from: number; to: number }
export class ServiceQuestion extends Error {
  readonly months: 6 | 36;
  readonly end: string;
  constructor(months: 6 | 36, end: number) {
    super('Sprawdź staż z kadr na dzień ' + iso(end) + '.');
    this.months = months;
    this.end = iso(end);
  }
}

function completedService(spans: Span[], target: 6 | 36, confirmed?: boolean) {
  const end = spans[spans.length - 1].to;
  if (spans.length === 1) return end >= serviceMilestone(spans[0].from, target);
  let totalDays = 0;
  let completedMonths = 0;
  for (const { from, to } of spans) {
    if (to >= serviceMilestone(from, target)) return true;
    totalDays += (to - from) / DAY + 1;
    // Każdy pełny miesiąc liczymy od początku danego okresu, także w środku miesiąca.
    let months = 0;
    while (to >= serviceMilestone(from, months + 1)) months++;
    completedMonths += months;
  }
  if (completedMonths >= target || totalDays >= target * 31) return true;
  if (totalDays < target * 28) return false;
  // Przy przerwach nie zamieniamy arbitralnie reszt dni na miesiące.
  if (confirmed !== undefined) return confirmed;
  throw new ServiceQuestion(target, end);
}

function serviceHistory(input: NoticeInput, delivered: number): Span[] {
  const start = date(input.start, 'Podaj datę rozpoczęcia obecnego zatrudnienia.', ['start']);
  if (start > delivered) throw new NoticeValidationError('Data doręczenia musi przypadać w czasie zatrudnienia.', ['delivered', 'start']);
  const spans: Span[] = [{ from: start, to: delivered }];
  const cutover = input.publicSector ? '2026-01-01' : '2026-05-01';
  const prior = input.prior ?? [];
  for (let i = 0; i < prior.length; i++) {
    const p = prior[i];
    const from = date(p.from, 'Uzupełnij początek wcześniejszego okresu.', ['priorFrom'], i);
    const to = date(p.to, 'Uzupełnij koniec wcześniejszego okresu.', ['priorTo'], i);
    if (to < from || to > delivered) throw new NoticeValidationError('Wpisz datę końca od pierwszego dnia tego okresu do dnia doręczenia wypowiedzenia włącznie.', ['priorTo'], i);
    if (p.kind === 'employment' || input.delivered >= cutover) spans.push({ from, to });
  }
  const merged: Span[] = [];
  for (const span of spans.sort((a, b) => a.from - b.from)) {
    const previous = merged.at(-1);
    if (previous && span.from <= previous.to + DAY) previous.to = Math.max(previous.to, span.to);
    else merged.push(span);
  }
  return merged;
}

function thirdWorkingDay(delivered: number) {
  const year = new Date(delivered).getUTCFullYear();
  const daysOff = new Set([...holidays(year), ...holidays(year + 1)].map(h => h.date));
  let day = delivered;
  for (let count = 0; count < 3;) {
    day += DAY;
    if (new Date(day).getUTCDay() !== 0 && !daysOff.has(iso(day))) count++;
  }
  return day;
}

export function calculateNotice(input: NoticeInput) {
  const delivered = date(input.delivered, 'Podaj dzień doręczenia pisma lub zawarcia porozumienia.', ['delivered']);
  if (input.delivered < '2025-01-01' || input.delivered > '2099-12-31') throw new NoticeValidationError('Wybierz datę od 2025 do 2099 roku.', ['delivered']);
  const contractEnd = input.contract === 'permanent' ? Infinity : date(input.contractEnd, 'Podaj datę końca umowy zapisaną w umowie.', ['contractEnd']);
  if (contractEnd < delivered) throw new NoticeValidationError('Umowa kończy się przed podaną datą doręczenia.', ['contractEnd', 'delivered']);
  if (input.agreedEnd !== undefined) {
    const end = date(input.agreedEnd, 'Podaj dzień zakończenia umowy uzgodniony przez obie strony.', ['agreedEnd']);
    if (end < delivered || end > contractEnd) throw new NoticeValidationError('Wybierz dzień od zawarcia porozumienia do końca umowy.', ['agreedEnd']);
    return { period: 'Nie obowiązuje', end: iso(end), reason: 'agreement' as const };
  }
  const d = new Date(delivered);
  const weekEnd = (weeks: number) => delivered + (6 - d.getUTCDay() + 7 * weeks) * DAY;
  const monthEnd = (months: number) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0);
  let period: string, end: number;
  if (input.contract === 'trial') {
    if (!input.trial) throw new NoticeValidationError('Wybierz długość okresu próbnego z umowy.', ['trial']);
    const trialEnds = { short: ['3 dni robocze', () => thirdWorkingDay(delivered)], medium: ['1 tydzień', () => weekEnd(1)], full: ['2 tygodnie', () => weekEnd(2)] } as const;
    const [label, lastDay] = trialEnds[input.trial];
    period = label;
    end = lastDay();
  } else {
    const spans = serviceHistory(input, delivered);
    const reaches = (months: 6 | 36, proposedEnd: number) => {
      spans[spans.length - 1].to = Math.min(proposedEnd, contractEnd);
      return completedService(spans, months, input.confirmedService?.[months]);
    };
    period = '2 tygodnie';
    end = weekEnd(2);
    if (reaches(6, end)) {
      period = '1 miesiąc';
      end = monthEnd(1);
      if (reaches(36, end)) {
        period = '3 miesiące';
        end = monthEnd(3);
      }
    }
  }
  if (input.shortenTo) {
    if (period !== '3 miesiące') throw new NoticeValidationError('Firma może w tym trybie skrócić tylko trzymiesięczne wypowiedzenie.', ['shortenTo']);
    const shortened = monthEnd(input.shortenTo);
    const original = Math.min(end, contractEnd);
    if (shortened < original) return { period: input.shortenTo === 1 ? '1 miesiąc' : '2 miesiące', end: iso(shortened), reason: 'shortened' as const, original: iso(original), compensationFrom: iso(shortened + DAY) };
    return { period, end: iso(original), reason: 'noReduction' as const };
  }
  return { period, end: iso(Math.min(end, contractEnd)), reason: contractEnd < end ? 'expiry' as const : 'notice' as const };
}
