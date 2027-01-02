// Generated snapshot for widelkiplacowe.pl MCP.
import { holidayDates } from './calendar.ts';

type Contract = 'permanent' | 'fixed' | 'trial';
export type NoticeDate = string | number;
export interface PriorPeriod { from: NoticeDate; to: NoticeDate; kind: 'employment' | 'services' }
export interface NoticeInput {
  contract: Contract;
  delivered: NoticeDate;
  contractEnd?: NoticeDate;
  start?: NoticeDate;
  trial?: 'short' | 'medium' | 'full';
  prior?: PriorPeriod[];
  publicSector?: boolean;
  confirmedService?: Partial<Record<6 | 36, boolean>>;
  agreedEnd?: NoticeDate;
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
const MIN_DELIVERED = Date.UTC(2025, 0, 1);
const MAX_DELIVERED = Date.UTC(2099, 11, 31);
const PUBLIC_CUTOVER = Date.UTC(2026, 0, 1);
const PRIVATE_CUTOVER = Date.UTC(2026, 4, 1);
const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad2 = (n: number) => (n < 10 ? '0' + n : String(n));
const iso = (value: number) => new Date(value).toISOString().slice(0, 10);

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// Date.UTC przesuwa lata 0–99 o 1900; parseIsoDateUtc już tego unika przez setUTCFullYear.
function utcFromParts(year: number, monthIndex: number, day: number) {
  if (year >= 0 && year < 100) {
    const d = new Date(0);
    d.setUTCFullYear(year, monthIndex, day);
    return d.getTime();
  }
  return Date.UTC(year, monthIndex, day);
}

export function parseIsoDateUtc(value: unknown): number {
  if (typeof value !== 'string' || value.length !== 10) return Number.NaN;
  if (value.charCodeAt(4) !== 45 || value.charCodeAt(7) !== 45) return Number.NaN;
  let year = 0;
  for (let i = 0; i < 4; i++) {
    const c = value.charCodeAt(i) - 48;
    if (c < 0 || c > 9) return Number.NaN;
    year = year * 10 + c;
  }
  const m1 = value.charCodeAt(5) - 48;
  const m2 = value.charCodeAt(6) - 48;
  if (m1 < 0 || m1 > 9 || m2 < 0 || m2 > 9) return Number.NaN;
  const month = m1 * 10 + m2;
  if (month < 1 || month > 12) return Number.NaN;
  const d1 = value.charCodeAt(8) - 48;
  const d2 = value.charCodeAt(9) - 48;
  if (d1 < 0 || d1 > 9 || d2 < 0 || d2 > 9) return Number.NaN;
  const day = d1 * 10 + d2;
  const maxDay = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month];
  if (day < 1 || day > maxDay) return Number.NaN;
  if (year < 100) {
    const d = new Date(0);
    d.setUTCFullYear(year, month - 1, day);
    return d.getTime();
  }
  return Date.UTC(year, month - 1, day);
}

function date(value: NoticeDate | undefined, error: string, fields: readonly NoticeField[], priorIndex?: number) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new NoticeValidationError(error, fields, priorIndex);
    return value;
  }
  const parsed = parseIsoDateUtc(value);
  if (!Number.isFinite(parsed)) {
    throw new NoticeValidationError(error, fields, priorIndex);
  }
  return parsed;
}

// Ostatni dzień pełnego miesiąca stażu przypada przed kolejną miesięcznicą.
// Gdy brakuje odpowiadającego dnia (np. 31 lutego), bierzemy ostatni dzień miesiąca.
function serviceMilestoneParts(year: number, month: number, day: number, months: number) {
  const targetMonth = month + months;
  return Math.min(utcFromParts(year, targetMonth, day - 1), utcFromParts(year, targetMonth + 1, 0));
}

function serviceMilestone(start: number, months: number) {
  const d = new Date(start);
  return serviceMilestoneParts(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), months);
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
  const maxDaysThreshold = target * 31;
  for (const { from, to } of spans) {
    const start = new Date(from);
    const fy = start.getUTCFullYear();
    const fm = start.getUTCMonth();
    const fd = start.getUTCDate();
    if (to >= serviceMilestoneParts(fy, fm, fd, target)) return true;
    totalDays += (to - from) / DAY + 1;
    // Każdy pełny miesiąc liczymy od początku danego okresu, także w środku miesiąca.
    const endDate = new Date(to);
    let months = Math.max(0, (endDate.getUTCFullYear() - fy) * 12 + (endDate.getUTCMonth() - fm) - 1);
    while (to >= serviceMilestoneParts(fy, fm, fd, months + 1)) months++;
    completedMonths += months;
    if (completedMonths >= target || totalDays >= maxDaysThreshold) return true;
  }
  if (totalDays < target * 28) return false;
  // Przy przerwach nie zamieniamy arbitralnie reszt dni na miesiące.
  if (confirmed !== undefined) return confirmed;
  throw new ServiceQuestion(target, end);
}

function serviceHistory(input: NoticeInput, delivered: number): Span[] {
  const start = date(input.start, 'Podaj datę rozpoczęcia obecnego zatrudnienia.', ['start']);
  if (start > delivered) throw new NoticeValidationError('Data doręczenia musi przypadać w czasie zatrudnienia.', ['delivered', 'start']);
  const spans: Span[] = [{ from: start, to: delivered }];
  const cutover = input.publicSector ? PUBLIC_CUTOVER : PRIVATE_CUTOVER;
  const prior = input.prior ?? [];
  for (let i = 0; i < prior.length; i++) {
    const p = prior[i];
    const from = date(p.from, 'Uzupełnij początek wcześniejszego okresu.', ['priorFrom'], i);
    const to = date(p.to, 'Uzupełnij koniec wcześniejszego okresu.', ['priorTo'], i);
    if (to < from || to > delivered) throw new NoticeValidationError('Wpisz datę końca od pierwszego dnia tego okresu do dnia doręczenia wypowiedzenia włącznie.', ['priorTo'], i);
    if (p.kind === 'employment' || delivered >= cutover) spans.push({ from, to });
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
  const currentYearHolidays = holidayDates(year);
  let nextYearHolidays: ReadonlySet<string> | undefined;
  let day = delivered;
  for (let count = 0; count < 3;) {
    day += DAY;
    const d = new Date(day);
    if (d.getUTCDay() === 0) continue;
    const dayYear = d.getUTCFullYear();
    const daysOff = dayYear === year
      ? currentYearHolidays
      : (nextYearHolidays ??= holidayDates(dayYear));
    const isoDay = `${dayYear}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    if (!daysOff.has(isoDay)) count++;
  }
  return day;
}

export function calculateNotice(input: NoticeInput) {
  const delivered = date(input.delivered, 'Podaj dzień doręczenia pisma lub zawarcia porozumienia.', ['delivered']);
  if (delivered < MIN_DELIVERED || delivered > MAX_DELIVERED) throw new NoticeValidationError('Wybierz datę od 2025 do 2099 roku.', ['delivered']);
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
