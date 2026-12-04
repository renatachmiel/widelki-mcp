// Occupation lookup and salary estimates from public statistics and legislation.

import gus from '../../public/data/gus-2024.json';
import oferty from '../../public/data/oferty.json';
import { group, employerCost, SOURCE, INDEX, UPDATED, periodGen, fromPeriod } from '../../src/lib/pay.ts';
import { T, uop } from '../../src/lib/b2b.ts';
import { T2027 } from '../../src/lib/pay2027.ts';
import { ROLES, type Role } from '../../src/data/roles.ts';
import { UNIFORMED, type Uniformed } from '../../src/data/uniformed.ts';
import { ALIASES } from '../../src/data/salary-aliases.ts';
import { OFFICIALS_LIVE } from '../../src/data/officials.ts';
import { netPaySources } from './calculators.ts';
import {
  assertAllowedKeys,
  createEnvelope,
  fmtInt,
  fmtNum,
  fmtZl0,
  getCurrentRatesYear,
  SALARY_DISCLAIMER,
  ToolInputError,
  withContact,
  withUtm,
  type McpToolEnvelope,
  type SourceItem,
} from './envelope.ts';

export type LevelKey = 'typowy' | 'junior' | 'mid' | 'senior' | 'lead';

interface GusGroupRaw {
  c: string;
  n: string;
  d: number[];
}

interface OfertyGroup {
  n: number;
  p25: number;
  med: number;
  p75: number;
  ranged: number;
  r?: Record<string, { n: number; p25: number; med: number; p75: number; ranged: number }>;
}

const stripHtml = (s: string): string => s.replace(/<[^>]+>/g, '');

const gusGroups = gus.groups as GusGroupRaw[];
const byCode = new Map<string, GusGroupRaw>(gusGroups.map((g) => [g.c, g]));
const rolesBySlug = new Map<string, Role>(ROLES.map((r) => [r.slug, r]));
const rolesByCode = new Map<string, Role[]>();
for (const r of ROLES) {
  const list = rolesByCode.get(r.code) ?? [];
  list.push(r);
  rolesByCode.set(r.code, list);
}
const uniformedBySlug = new Map<string, Uniformed>(UNIFORMED.map((u) => [u.slug, u]));
const officialsBySlug = new Map<string, Uniformed>(OFFICIALS_LIVE.map((o) => [o.slug, o]));

const OFFICIAL_GUS_HINTS: Record<string, string> = {
  prezydent: '111',
  premier: '111',
  minister: '111',
  posel: '111',
  senator: '111',
  wojewoda: '111',
  wojt: '111',
  burmistrz: '111',
  sedzia: '261',
  prokurator: '261',
  'kurator-sadowy': '341',
};

export function norm(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+#.&/ -]+/g, ' ')
    .replace(/\.(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export { ALIASES };

const ALIAS_LIST: { a: string; code: string }[] = [];
for (const [code, list] of Object.entries(ALIASES)) {
  for (const a of list) ALIAS_LIST.push({ a: norm(a), code });
}
ALIAS_LIST.sort((x, y) => y.a.length - x.a.length);

// Only map an unambiguous synonym to a specific role page.
const ROLE_SYNONYMS: Record<string, string> = {
  'lekarz weterynarii': 'weterynarz',
  stomatolog: 'dentysta',
  'lekarz dentysta': 'dentysta',
  'magister farmacji': 'farmaceuta',
  pielegniarz: 'pielegniarka',
  nurse: 'pielegniarka',
  nauczycielka: 'nauczyciel',
  teacher: 'nauczyciel',
  doctor: 'lekarz',
  'lekarz specjalista': 'lekarz',
  developer: 'programista',
  'software engineer': 'programista',
  'software developer': 'programista',
  'inzynier oprogramowania': 'programista',
  ksiegowy: 'ksiegowa',
  'samodzielna ksiegowa': 'ksiegowa',
  'samodzielny ksiegowy': 'ksiegowa',
  accountant: 'ksiegowa',
  'radca prawny': 'prawnik',
  adwokat: 'prawnik',
  lawyer: 'prawnik',
  kelnerka: 'kelner',
  kucharka: 'kucharz',
  cook: 'kucharz',
  fryzjerka: 'fryzjer',
  steward: 'stewardessa',
  'maszynista kolejowy': 'maszynista',
  'kierowca c+e': 'kierowca-tira',
  'kierowca ciezarowki': 'kierowca-tira',
  'kierowca tir': 'kierowca-tira',
  'truck driver': 'kierowca-tira',
  welder: 'spawacz',
  'inzynier budowy': 'inzynier-budownictwa',
  'technik elektroradiolog': 'elektroradiolog',
  'technik elektroradiologii': 'elektroradiolog',
  'instruktor nauki jazdy': 'instruktor-jazdy',
  'instruktor prawa jazdy': 'instruktor-jazdy',
  'posrednik nieruchomosci': 'agent-nieruchomosci',
  'ladowacz nieczystosci': 'smieciarz',
  'asystent stomatologiczny': 'asystentka-stomatologiczna',
  'monter instalacji': 'monter-instalacji',
  'monter instalacji budowlanych': 'monter-instalacji',
};

interface PhraseCandidate {
  phrase: string;
  kind: 'gus' | 'statutory_uniformed' | 'statutory_official';
  code: string | null;
  roleSlug: string | null;
  priority: number; // Tie breaker: role page, then public office, then general alias.
}

const PHRASE_CANDIDATES: PhraseCandidate[] = [];

// Uniformed services.
const UNIFORMED_PHRASES: Record<string, string[]> = {
  policjant: ['policjant', 'policjantka', 'policja', 'funkcjonariusz policji'],
  strazak: ['strazak', 'straz pozarna', 'panstwowa straz pozarna', 'psp'],
};
for (const u of UNIFORMED) {
  for (const p of [u.slug, norm(u.name), ...(UNIFORMED_PHRASES[u.slug] ?? [])]) {
    PHRASE_CANDIDATES.push({ phrase: norm(p), kind: 'statutory_uniformed', code: null, roleSlug: u.slug, priority: 3 });
  }
}

// Public and judicial offices.
const OFFICIAL_PHRASES: Record<string, string[]> = {
  prezydent: ['prezydent polski', 'prezydent rp', 'prezydent'],
  premier: ['premier', 'prezes rady ministrow'],
  minister: ['minister', 'wiceminister', 'podsekretarz stanu'],
  posel: ['posel', 'poslanka', 'posel na sejm'],
  senator: ['senator'],
  wojewoda: ['wojewoda', 'wicewojewoda'],
  wojt: ['wojt', 'wojt gminy'],
  burmistrz: ['burmistrz', 'prezydent miasta'],
  sedzia: ['sedzia', 'sedzia sadu'],
  prokurator: ['prokurator'],
  'kurator-sadowy': ['kurator sadowy', 'kurator zawodowy'],
};
for (const o of OFFICIALS_LIVE) {
  for (const p of [o.slug, norm(o.name), ...(OFFICIAL_PHRASES[o.slug] ?? [])]) {
    PHRASE_CANDIDATES.push({ phrase: norm(p), kind: 'statutory_official', code: null, roleSlug: o.slug, priority: 3 });
  }
}

// Occupation pages.
for (const r of ROLES) {
  for (const p of [r.slug, norm(r.name), norm(r.q)]) {
    if (p) {
      PHRASE_CANDIDATES.push({ phrase: p, kind: 'gus', code: r.code, roleSlug: r.slug, priority: 2 });
    }
  }
}

// Search aliases from the website.
for (const entry of ALIAS_LIST) {
  const synSlug = ROLE_SYNONYMS[entry.a] ?? null;
  const directRole = rolesByCode.get(entry.code)?.find((r) => norm(r.name) === entry.a || norm(r.q) === entry.a || r.slug === entry.a);
  const roleSlug = directRole?.slug ?? (synSlug && rolesBySlug.get(synSlug)?.code === entry.code ? synSlug : null);
  PHRASE_CANDIDATES.push({ phrase: entry.a, kind: 'gus', code: entry.code, roleSlug, priority: 1 });
}

// Longest matching phrase wins, as in the website search.
PHRASE_CANDIDATES.sort((a, b) => b.phrase.length - a.phrase.length || b.priority - a.priority);

export const LEVELS: Record<LevelKey, { n: string; lo: number; mid: number; hi: number }> = {
  typowy: { n: 'typowy', lo: 25, mid: 50, hi: 75 },
  junior: { n: 'początkujący', lo: 10, mid: 25, hi: 40 },
  mid: { n: 'samodzielny', lo: 30, mid: 45, hi: 60 },
  senior: { n: 'doświadczony', lo: 50, mid: 65, hi: 80 },
  lead: { n: 'ekspert', lo: 70, mid: 80, hi: 90 },
};

const LEVEL_RX: [LevelKey, RegExp][] = [
  ['lead', /\b(lead|leader|principal|staff|ekspert|expert|glowny|naczelny)\b/],
  ['senior', /\b(senior|sr|starszy|starsza|doswiadczony|doswiadczona)\b/],
  ['junior', /\b(junior|jr|mlodszy|mlodsza|stazysta|stazystka|staz|intern|internship|trainee|praktykant|asystent|absolwent)\b/],
  ['mid', /\b(mid|regular|samodzielny|samodzielna)\b/],
];

const CITIES: Record<string, string[]> = {
  warszawa: ['warszawa', 'warszawie', 'warsaw', 'piaseczno', 'pruszkow', 'legionowo', 'otwock', 'grodzisk mazowiecki', 'mazowieckie'],
  'mazowieckie-reg': ['radom', 'radomiu', 'plock', 'plocku', 'siedlce', 'ostroleka', 'ciechanow'],
  'małopolskie': ['krakow', 'krakowie', 'cracow', 'tarnow', 'nowy sacz', 'malopolska', 'malopolskie'],
  'dolnośląskie': ['wroclaw', 'wroclawiu', 'legnica', 'walbrzych', 'jelenia gora', 'dolnoslaskie', 'dolny slask'],
  wielkopolskie: ['poznan', 'poznaniu', 'kalisz', 'konin', 'pila', 'leszno', 'wielkopolska', 'wielkopolskie'],
  pomorskie: ['gdansk', 'gdansku', 'gdynia', 'gdyni', 'sopot', 'trojmiasto', 'trojmiescie', 'slupsk', 'pomorskie'],
  'łódzkie': ['lodz', 'lodzi', 'piotrkow', 'pabianice', 'lodzkie'],
  'śląskie': ['katowice', 'katowicach', 'gliwice', 'gliwicach', 'zabrze', 'bytom', 'sosnowiec', 'tychy', 'bielsko-biala', 'bielsko', 'rybnik', 'czestochowa', 'slask', 'slaskie'],
  lubelskie: ['lublin', 'lublinie', 'zamosc', 'chelm', 'lubelskie'],
  podlaskie: ['bialystok', 'bialymstoku', 'suwalki', 'lomza', 'podlaskie'],
  podkarpackie: ['rzeszow', 'rzeszowie', 'przemysl', 'krosno', 'mielec', 'podkarpackie'],
  zachodniopomorskie: ['szczecin', 'szczecinie', 'koszalin', 'zachodniopomorskie'],
  'kujawsko-pomorskie': ['bydgoszcz', 'bydgoszczy', 'torun', 'toruniu', 'wloclawek', 'grudziadz', 'kujawsko-pomorskie'],
  'świętokrzyskie': ['kielce', 'kielcach', 'swietokrzyskie'],
  'warmińsko-mazurskie': ['olsztyn', 'olsztynie', 'elblag', 'warminsko-mazurskie'],
  opolskie: ['opole', 'opolu', 'opolskie'],
  lubuskie: ['zielona gora', 'gorzow', 'gorzow wielkopolski', 'lubuskie'],
};

const STOP = new Set([
  'praca', 'pracownik', 'specjalista', 'specjalistka', 'osoba', 'oferta',
  'stanowisko', 'firma', 'zarobki', 'ile', 'zarabia', 'widelki', 'pensja',
]);

function hasWord(text: string, phrase: string): boolean {
  const i = text.indexOf(phrase);
  if (i < 0) return false;
  const before = i === 0 ? ' ' : text[i - 1];
  const after = text[i + phrase.length] || ' ';
  return !/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after);
}

function near(a: string, b: string): number {
  if (a === b) return 2;
  const k = Math.max(4, Math.min(a.length, b.length) - 2);
  if (a.length >= 4 && b.length >= 4 && a.slice(0, k) === b.slice(0, k)) return 1;
  if (a.length >= 5 && Math.abs(a.length - b.length) <= 1) {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return 1;
  }
  return 0;
}

function suggestCodes(raw: string, maxCount = 5): string[] {
  const cityWords = new Set(Object.values(CITIES).flat().join(' ').split(' '));
  const words = norm(raw)
    .split(' ')
    .filter((w) => w.length > 2 && !STOP.has(w) && !cityWords.has(w) && !LEVEL_RX.some(([, rx]) => rx.test(w)));
  if (!words.length) return [];
  const best: Record<string, number> = {};
  const add = (code: string, text: string, bonus: number) => {
    const tw = text.split(' ');
    const sc = words.reduce((s, w) => s + Math.max(0, ...tw.map((t) => near(w, t))), 0);
    const v = sc + bonus - 0.05 * tw.length;
    if (sc && byCode.has(code) && (!best[code] || v > best[code])) best[code] = v;
  };
  for (const x of ALIAS_LIST) add(x.code, x.a, 0.5);
  for (const g of gusGroups) if (g.c.length === 3) add(g.c, norm(g.n), 0);
  return Object.entries(best)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCount)
    .map(([c]) => c);
}

function resolveRegionSlug(input: unknown): string {
  if (input === undefined) return 'polska';
  if (typeof input !== 'string') {
    throw new ToolInputError('Parametr region musi być tekstem, np. „polska”, „warszawa” albo „małopolskie”.');
  }
  const raw = input.trim().toLowerCase();
  if (!raw || raw === 'polska' || raw === 'cala polska' || raw === 'cała polska') return 'polska';
  const regions = gus.regions as Record<string, { n: string; i: number }>;
  if (regions[raw]) return raw;
  const n = norm(raw);
  for (const [slug, r] of Object.entries(regions)) {
    if (norm(slug) === n || norm(r.n) === n) return slug;
  }
  for (const [slug, list] of Object.entries(CITIES)) {
    if (list.some((c) => norm(c) === n || hasWord(n, norm(c)))) return slug;
  }
  throw new ToolInputError(
    `Nieznany region „${input}”. Wpisz „polska”, „warszawa”, „mazowieckie-reg” albo nazwę województwa (np. „małopolskie”, „dolnośląskie”, „śląskie”, „pomorskie”, „wielkopolskie”).`,
  );
}

function pct(d: number[], p: number): number {
  if (p <= 10) return d[0];
  if (p >= 90) return d[8];
  const i = p / 10 - 1;
  const lo = Math.floor(i);
  const f = i - lo;
  return d[lo] + (d[lo + 1] - d[lo]) * f;
}

const OFF_MIN_N = 20;
const OFF_REGION_MIN_N = 10;
const OFF_MIN_RATIO = 0.62;

function offersForGroup(code: string, regionSlug: string) {
  const groups = (oferty as { groups: Record<string, OfertyGroup> }).groups;
  const g = groups[code];
  const gusEntry = byCode.get(code);
  if (!g || !gusEntry || g.n < OFF_MIN_N) return null;
  if (g.med < gusEntry.d[4] * INDEX.factor * OFF_MIN_RATIO) return null;
  const reg = regionSlug !== 'polska' && g.r?.[regionSlug] && g.r[regionSlug].n >= OFF_REGION_MIN_N
    ? g.r[regionSlug]
    : null;
  const picked = reg ?? g;
  return {
    type: 'obserwacja' as const,
    count: picked.n,
    p25Gross: picked.p25,
    medianGross: picked.med,
    p75Gross: picked.p75,
    scope: reg ? (gus.regions as Record<string, { n: string }>)[regionSlug].n : 'cała Polska',
    fetched: oferty.source.fetched,
  };
}

export interface OccupationMatch {
  kind: 'gus' | 'statutory_uniformed' | 'statutory_official';
  code: string | null;
  groupName: string;
  roleSlug: string | null;
  roleName: string | null;
  relatedCodes: string[];
  matchQuality: 'exact' | 'alias' | 'fuzzy' | 'statutory';
  url: string;
}

export interface SearchOccupationResult {
  query: string;
  detectedContext: {
    level: LevelKey;
    region: string;
    contract: 'uop' | 'b2b';
  };
  ambiguous: boolean;
  matches: OccupationMatch[];
  availableLevels: LevelKey[];
  availableRegions: string[];
}

const SEARCH_ALLOWED_KEYS = ['query', 'limit'] as const;
const SALARY_ALLOWED_KEYS = ['slug', 'code', 'level', 'region'] as const;

export function searchOccupations(rawArgs: Record<string, unknown>): McpToolEnvelope<SearchOccupationResult> {
  assertAllowedKeys(rawArgs, SEARCH_ALLOWED_KEYS, 'szukaj_zawodu');

  if (typeof rawArgs.query !== 'string') {
    throw new ToolInputError(
      'Wpisz nazwę zawodu lub stanowiska jako tekst w polu query (np. „programista”, „główna księgowa”, „pielęgniarka”).',
    );
  }
  const query = rawArgs.query.trim();
  if (!query || query.length > 160) {
    throw new ToolInputError(
      'Wpisz nazwę zawodu w polu query o długości od 1 do 160 znaków, np. „programista” albo „księgowa”.',
    );
  }

  let limit = 5;
  if (rawArgs.limit !== undefined) {
    if (typeof rawArgs.limit !== 'number' || !Number.isInteger(rawArgs.limit) || rawArgs.limit < 1 || rawArgs.limit > 15) {
      throw new ToolInputError('Wpisz w polu limit liczbę całkowitą od 1 do 15.');
    }
    limit = rawArgs.limit;
  }

  const qNorm = norm(query);

  let detectedLevel: LevelKey = 'typowy';
  for (const [k, rx] of LEVEL_RX) {
    if (rx.test(qNorm)) {
      detectedLevel = k;
      break;
    }
  }
  let detectedRegion = 'polska';
  outer: for (const [slug, list] of Object.entries(CITIES)) {
    for (const c of list) {
      if (hasWord(qNorm, c)) {
        detectedRegion = slug;
        break outer;
      }
    }
  }
  let detectedContract: 'uop' | 'b2b' = 'uop';
  if (/\bb2b\b|kontrakt|faktur/.test(qNorm)) detectedContract = 'b2b';

  const matches: OccupationMatch[] = [];
  const seenKey = new Set<string>();
  const pushMatch = (m: OccupationMatch) => {
    const key = m.kind === 'gus' ? `gus:${m.code}` : `${m.kind}:${m.roleSlug}`;
    if (seenKey.has(key) || matches.length >= limit) return;
    seenKey.add(key);
    matches.push(m);
  };

  // Handle group codes directly.
  if (/^\d{1,3}$/.test(qNorm) && byCode.has(qNorm)) {
    const g = byCode.get(qNorm)!;
    pushMatch({
      kind: 'gus',
      code: g.c,
      groupName: g.n,
      roleSlug: null,
      roleName: null,
      relatedCodes: [],
      matchQuality: 'exact',
      url: withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(g.n)}`),
    });
  }

  // Try all phrases in descending length.
  for (const cand of PHRASE_CANDIDATES) {
    if (!hasWord(qNorm, cand.phrase)) continue;

    if (cand.kind === 'statutory_uniformed') {
      const u = uniformedBySlug.get(cand.roleSlug!)!;
      pushMatch({
        kind: 'statutory_uniformed',
        code: null,
        groupName: `${u.name} (służba mundurowa poza badaniem GUS)`,
        roleSlug: u.slug,
        roleName: u.name,
        relatedCodes: [],
        matchQuality: 'statutory',
        url: withUtm(`/zarobki/${u.slug}/`),
      });
      continue;
    }

    if (cand.kind === 'statutory_official') {
      const o = officialsBySlug.get(cand.roleSlug!)!;
      const hint = OFFICIAL_GUS_HINTS[o.slug];
      pushMatch({
        kind: 'statutory_official',
        code: null,
        groupName: `${o.name} (pensja z ustaw i rozporządzeń)`,
        roleSlug: o.slug,
        roleName: o.name,
        relatedCodes: hint ? [hint] : [],
        matchQuality: 'statutory',
        url: withUtm(`/zarobki/${o.slug}/`),
      });
      continue;
    }

    const g = byCode.get(cand.code!);
    if (!g) continue;
    const role = cand.roleSlug ? rolesBySlug.get(cand.roleSlug) ?? null : null;
    const isExact = cand.phrase === qNorm && Boolean(role);
    pushMatch({
      kind: 'gus',
      code: g.c,
      groupName: g.n,
      roleSlug: role?.slug ?? null,
      roleName: role?.name ?? null,
      relatedCodes: role?.extra ?? [],
      matchQuality: isExact ? 'exact' : 'alias',
      url: withUtm(role ? `/zarobki/${role.slug}/` : `/widelki-dla-stanowiska/?q=${encodeURIComponent(query)}`),
    });
  }

  // Add related groups after the primary result.
  const firstMatch = matches[0];
  const hintOnly = new Set<OccupationMatch>();
  if (firstMatch && firstMatch.relatedCodes.length > 0 && matches.length < limit) {
    for (const relCode of firstMatch.relatedCodes) {
      const rg = byCode.get(relCode);
      if (!rg) continue;
      const before = matches.length;
      pushMatch({
        kind: 'gus',
        code: rg.c,
        groupName: rg.n,
        roleSlug: null,
        roleName: null,
        relatedCodes: [],
        matchQuality: 'alias',
        url: withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(rg.n)}`),
      });
      if (firstMatch.kind === 'statutory_official' && matches.length > before) hintOnly.add(matches[matches.length - 1]);
    }
  }

  // Fall back to fuzzy matching for typos or inflected words.
  if (matches.length === 0) {
    for (const code of suggestCodes(query, limit)) {
      const g = byCode.get(code);
      if (!g) continue;
      pushMatch({
        kind: 'gus',
        code: g.c,
        groupName: g.n,
        roleSlug: null,
        roleName: null,
        relatedCodes: [],
        matchQuality: 'fuzzy',
        url: withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(query)}`),
      });
    }
  }

  // A GUS hint does not make an office ambiguous; suppress duplicate group hits.
  const officialHints = firstMatch?.kind === 'statutory_official' ? new Set(firstMatch.relatedCodes) : new Set<string>();
  const distinctTargets = new Set(
    matches.filter((m) => !hintOnly.has(m) && !(m.kind === 'gus' && m.code && officialHints.has(m.code))).map((m) => m.code ?? m.roleSlug),
  );
  const ambiguous = distinctTargets.size > 1 || (matches.length > 0 && matches[0].matchQuality === 'fuzzy');
  const availableRegions = ['polska', ...Object.keys(gus.regions).filter((r) => r !== 'mazowieckie')];
  const availableLevels: LevelKey[] = ['typowy', 'junior', 'mid', 'senior', 'lead'];

  const top = matches[0];
  const topArgKey = top
    ? top.roleSlug
      ? `slug: "${top.roleSlug}"`
      : `code: "${top.code}"`
    : '';

  const explanation = top
    ? ambiguous
      ? `Dla zapytania „${query}” pasuje kilka grup zawodów. Pierwsze trafienie to ${top.groupName}${top.code ? ` (kod GUS ${top.code})` : ''}. Sprawdź z rozmówcą zakres zadań albo porównaj obie grupy w narzędziu sprawdz_zarobki_zawodu.`
      : `Rozpoznaliśmy zawód: ${top.groupName}${top.code ? ` (kod GUS ${top.code})` : ''}. Wywołaj sprawdz_zarobki_zawodu z parametrem ${topArgKey}.`
    : `Nie znaleźliśmy grupy zawodów GUS dla zapytania „${query}”. Poproś rozmówcę o prostszą polską nazwę stanowiska, np. „księgowa”, „programista”, „elektryk” lub „kierowca C+E”.`;

  const nextSteps = top
    ? [
        {
          tool: 'sprawdz_zarobki_zawodu' as const,
          description: `Sprawdź pensje dla trafienia: ${top.roleName ?? top.groupName}`,
          arguments: {
            ...(top.roleSlug ? { slug: top.roleSlug } : { code: top.code }),
            ...(detectedLevel !== 'typowy' ? { level: detectedLevel } : {}),
            ...(detectedRegion !== 'polska' ? { region: detectedRegion } : {}),
          },
        },
        ...(matches[1]
          ? [
              {
                tool: 'sprawdz_zarobki_zawodu' as const,
                description: `Porównaj z drugą pasującą grupą: ${matches[1].groupName}${matches[1].code ? ` (GUS ${matches[1].code})` : ''}`,
                arguments: matches[1].roleSlug && !matches[1].code
                  ? { slug: matches[1].roleSlug }
                  : { code: matches[1].code },
              },
            ]
          : []),
      ]
    : [
        {
          tool: 'szukaj_zawodu' as const,
          description: 'Poproś rozmówcę o prostszą polską nazwę zawodu i wyszukaj ponownie',
        },
      ];

  const sources: SourceItem[] = [
    {
      name: `${SOURCE.name} (${SOURCE.tables})`,
      url: SOURCE.url,
      checked: SOURCE.checked,
    },
  ];

  return createEnvelope({
    ratesYear: null, // An identifier lookup does not use a payroll rate year.
    data: {
      query,
      detectedContext: {
        level: detectedLevel,
        region: detectedRegion,
        contract: detectedContract,
      },
      ambiguous,
      matches,
      availableLevels,
      availableRegions,
    },
    explanation,
    nextSteps,
    primarySource: SOURCE.name,
    sources,
    asOfDate: UPDATED,
    pathOrUrl: top ? top.url : `/widelki-dla-stanowiska/?q=${encodeURIComponent(query)}`,
    disclaimer: withContact('Wyszukiwarka dopasowuje nazwy zawodów. Dopasowanie nie jest wyliczeniem pensji.'),
    method: 'Dopasowanie nazwy stanowiska do trzycyfrowej grupy Klasyfikacji Zawodów i Specjalności (KZiS) z badania GUS oraz do stron zawodów na widelkiplacowe.pl (dłuższa dopasowana fraza ma pierwszeństwo).',
  });
}

function buildStatutoryResponse(
  entry: Uniformed,
  kind: 'statutory_uniformed' | 'statutory_official',
  gusHintCode?: string,
): McpToolEnvelope<Record<string, unknown>> {
  const sources: SourceItem[] = entry.sources.map((s) => ({
    name: s.name,
    url: s.url,
    checked: entry.checked,
  }));

  const defaultMethod = kind === 'statutory_uniformed'
    ? 'GUS nie bada pensji w służbach mundurowych. Kwoty pochodzą z rozporządzeń MSWiA, ustawy budżetowej oraz oficjalnych ogłoszeń o naborze do służby.'
    : 'GUS nie podaje decyli płac dla tego urzędu. Kwoty wynikają bezpośrednio z ustaw i rozporządzeń wskazanych w polu source.';
  const method = entry.sourcesIntro ? stripHtml(entry.sourcesIntro) : defaultMethod;

  const hintGroup = gusHintCode ? byCode.get(gusHintCode) : null;
  const explanation =
    `${entry.name}: ${entry.answer.label} to ${entry.answer.value} ${entry.answer.unit}${/miesięcznie/.test(`${entry.answer.label} ${entry.answer.unit}`) ? '' : ' miesięcznie'}. ` +
    `${stripHtml(entry.heroNote ?? method)} Dane sprawdzone ${entry.checked}.`;

  const nextSteps = [
    ...(gusHintCode && hintGroup
      ? [
          {
            tool: 'sprawdz_zarobki_zawodu' as const,
            description: `Sprawdź ogólne pensje GUS w szerokiej grupie ${gusHintCode}: ${hintGroup.n}`,
            arguments: { code: gusHintCode },
          },
        ]
      : []),
    {
      tool: 'szukaj_zawodu' as const,
      description: 'Wyszukaj inny zawód na widelkiplacowe.pl do porównania',
    },
  ];

  return createEnvelope({
    ratesYear: 2026, // The statutory tables use 2026 rates regardless of request date.
    data: {
      kind,
      type: 'przepis',
      slug: entry.slug,
      name: entry.name,
      method,
      summary: {
        label: entry.answer.label,
        value: entry.answer.value,
        unit: `${entry.answer.unit} / mies.`,
        highlights: entry.answer.rows,
      },
      payTable: {
        heading: entry.start.heading,
        lead: entry.start.lead,
        columns: entry.start.cols,
        rows: entry.start.rows,
        note: stripHtml(entry.start.note),
      },
      secondaryTable: entry.table2
        ? {
            heading: entry.table2.heading,
            lead: entry.table2.lead,
            rowHeader: entry.table2.th,
            valueHeader: entry.table2.col ?? 'Kwota brutto',
            rows: entry.table2.rows,
            note: stripHtml(entry.table2.note),
          }
        : null,
      netNote: stripHtml(entry.netNote),
      factors: entry.factors.map(stripHtml),
      gusBroadGroupCode: gusHintCode ?? null,
      gusBroadGroupName: hintGroup?.n ?? null,
      canonicalUrl: withUtm(`/zarobki/${entry.slug}/`),
    },
    explanation,
    nextSteps,
    primarySource: entry.sources[0].name,
    sources,
    asOfDate: entry.checked,
    pathOrUrl: `/zarobki/${entry.slug}/`,
    disclaimer: withContact(
      'Zestawienie kwot z ustaw, rozporządzeń i oficjalnych ogłoszeń o naborze ze wskazanych źródeł. Faktyczna wypłata zależy od stopnia, funkcji i stażu pracy. To nie jest porada podatkowa ani prawna.',
    ),
    method,
  });
}

export function getOccupationSalaries(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, SALARY_ALLOWED_KEYS, 'sprawdz_zarobki_zawodu');

  if (rawArgs.slug !== undefined && typeof rawArgs.slug !== 'string') {
    throw new ToolInputError('Parametr slug musi być tekstem pobranym z narzędzia szukaj_zawodu, np. „programista”.');
  }
  if (rawArgs.code !== undefined && typeof rawArgs.code !== 'string') {
    throw new ToolInputError('Parametr code musi być tekstem z kodem grupy GUS, np. „251”.');
  }
  if (rawArgs.level !== undefined && typeof rawArgs.level !== 'string') {
    throw new ToolInputError('Parametr level musi mieć jedną z wartości: typowy, junior, mid, senior, lead.');
  }

  const rawSlug = rawArgs.slug ? rawArgs.slug.trim().toLowerCase() : '';
  const rawCode = rawArgs.code ? rawArgs.code.trim() : '';

  if (!rawSlug && !rawCode) {
    throw new ToolInputError(
      'Podaj parametr slug (np. „programista”) albo code (np. „251”) z narzędzia szukaj_zawodu. Nie zgaduj identyfikatorów.',
    );
  }

  const levelKey = (rawArgs.level ? rawArgs.level.trim().toLowerCase() : 'typowy') as LevelKey;
  if (!(levelKey in LEVELS)) {
    throw new ToolInputError('Parametr level musi mieć jedną z wartości: typowy, junior, mid, senior, lead.');
  }
  const regionSlug = resolveRegionSlug(rawArgs.region);

  // Uniformed services have no GUS occupation group code.
  if (rawSlug && uniformedBySlug.has(rawSlug)) {
    if (rawCode) {
      throw new ToolInputError(
        `Zawód „${rawSlug}” nie ma grupy w badaniu GUS, więc nie łącz go z kodem „${rawCode}”. Podaj sam slug: "${rawSlug}" albo sam code: "${rawCode}".`,
      );
    }
    return buildStatutoryResponse(uniformedBySlug.get(rawSlug)!, 'statutory_uniformed');
  }

  // Handle statutory public and judicial offices.
  if (rawSlug && officialsBySlug.has(rawSlug)) {
    const off = officialsBySlug.get(rawSlug)!;
    const hintCode = OFFICIAL_GUS_HINTS[rawSlug];
    if (rawCode && rawCode !== hintCode) {
      throw new ToolInputError(
        `Stanowisko „${rawSlug}” nie pasuje do kodu grupy GUS „${rawCode}”. Wywołaj narzędzie z samym slug: "${rawSlug}" albo z samym code: "${rawCode}".`,
      );
    }
    return buildStatutoryResponse(off, 'statutory_official', hintCode);
  }

  // Handle role pages and GUS groups.
  const role = rawSlug ? rolesBySlug.get(rawSlug) ?? null : null;
  if (rawSlug && !role) {
    throw new ToolInputError(
      `Nieznany slug zawodu „${rawSlug}”. Najpierw wywołaj narzędzie szukaj_zawodu, żeby pobrać poprawny slug albo kod grupy GUS.`,
    );
  }
  if (role && rawCode && role.code !== rawCode) {
    const isRelated = role.extra?.includes(rawCode);
    throw new ToolInputError(
      isRelated
        ? `Slug „${rawSlug}” należy do grupy GUS ${role.code}, a „${rawCode}” to grupa pokrewna. Aby sprawdzić grupę ${rawCode}, wywołaj narzędzie z samym code: "${rawCode}" bez pola slug.`
        : `Slug „${rawSlug}” należy do grupy GUS ${role.code}, co nie zgadza się z podanym kodem „${rawCode}”. Podaj tylko jedno z tych pól zgodnie z wynikiem szukaj_zawodu.`,
    );
  }

  const code = rawCode || role!.code;
  if (!byCode.has(code)) {
    throw new ToolInputError(
      `Nieznany kod grupy GUS „${code}”. Najpierw wywołaj narzędzie szukaj_zawodu, żeby znaleźć poprawny kod KZiS.`,
    );
  }

  // Only an explicit slug identifies a role. A group code can refer to multiple occupations.
  const matchedRole = role;
  const currentYear = getCurrentRatesYear();
  const activeRates = currentYear === 2027 ? T2027 : T;
  const floor = activeRates.minWage;

  const g0 = group(code);
  const floored = g0.d.some((v) => v < floor);
  const d = g0.d.map((v) => Math.max(v, floor));
  const medianGross = d[4];
  const flat = g0.raw[4] === g0.raw[0];
  const nFlat = g0.raw.filter((v) => v === g0.raw[0]).length;

  const net10 = (grossVal: number) => Math.round(uop(grossVal, { t: activeRates }).net / 10) * 10;
  const uopMedian = uop(medianGross, { t: activeRates });
  const medianNetRounded10 = net10(medianGross);

  // Interpolate the GUS deciles; mark any adjustment to the full-time minimum wage.
  const levelInfo = LEVELS[levelKey];
  const regionsMap = gus.regions as Record<string, { n: string; i: number }>;
  const regionName = regionSlug === 'polska' ? 'Polska' : regionsMap[regionSlug].n;
  const regionFactor = regionSlug === 'polska' ? 1 : regionsMap[regionSlug].i / 100;
  const scaleFactor = INDEX.factor * regionFactor;
  const r100 = (v: number) => Math.round(v / 100) * 100;
  const scaledRaw = g0.raw.map((v) => v * scaleFactor);
  const rawBandLow = r100(pct(scaledRaw, levelInfo.lo));
  const rawBandMid = r100(pct(scaledRaw, levelInfo.mid));
  const rawBandHigh = r100(pct(scaledRaw, levelInfo.hi));
  const bandFloored = rawBandLow < floor || rawBandMid < floor || rawBandHigh < floor;
  const bandLow = Math.max(rawBandLow, floor);
  const bandMid = Math.max(rawBandMid, floor);
  const bandHigh = Math.max(rawBandHigh, floor);

  const cbop = offersForGroup(code, regionSlug);
  const relatedGroups = (matchedRole?.extra ?? []).map((extraCode) => {
    const eg = group(extraCode);
    return {
      code: extraCode,
      groupName: eg.name,
      medianGrossIndexed: Math.max(eg.median, floor),
    };
  });

  const pctGrowth = fmtNum(Math.round((INDEX.factor - 1) * 1000) / 10);
  const method =
    `Badanie GUS „Struktura wynagrodzeń według zawodów w październiku 2024 r.” (${SOURCE.tables}, grupa ${code} „${g0.name}”, pełny etat na umowie o pracę w firmach od 10 osób, pensja z października razem z premiami i dodatkami). ` +
    `Kwoty z października 2024 r. podnieśliśmy o wzrost przeciętnego wynagrodzenia w sektorze przedsiębiorstw od ${periodGen(INDEX.from.period)} (${fmtZl0(INDEX.from.value)}) do ${periodGen(INDEX.to.period)} (${fmtZl0(INDEX.to.value)}, mnożnik ${fmtNum(INDEX.factor)}, +${pctGrowth}%) i zaokrągliliśmy do 10 zł` +
    (floored ? `, a kwoty poniżej dzisiejszej płacy minimalnej podnieśliśmy do ${fmtZl0(floor)} brutto.` : '.');

  const sources: SourceItem[] = [
    {
      name: `${SOURCE.name} (${SOURCE.tables})`,
      url: SOURCE.url,
      checked: SOURCE.checked,
      note: `grupa zawodów GUS ${code}: ${g0.name}`,
    },
    {
      name: `GUS: obwieszczenie w sprawie przeciętnego miesięcznego wynagrodzenia w sektorze przedsiębiorstw (${periodGen(INDEX.to.period)}: ${fmtNum(INDEX.to.value)} zł)`,
      url: INDEX.to.url,
      checked: UPDATED,
      note: `przeliczenie od ${periodGen(INDEX.from.period)} (${fmtNum(INDEX.from.value)} zł), mnożnik ${fmtNum(INDEX.factor)}`,
    },
    ...netPaySources(currentYear),
  ];

  if (matchedRole?.minimum) {
    for (const ms of matchedRole.minimum.sources) {
      sources.push({
        name: ms.name,
        url: ms.url,
        checked: matchedRole.minimum.checked,
        note: matchedRole.minimum.heading,
      });
    }
  }
  if (cbop) {
    sources.push({
      name: oferty.source.name,
      url: oferty.source.url,
      checked: oferty.source.fetched,
      note: oferty.source.method,
    });
  }

  const canonicalPath = matchedRole
    ? `/zarobki/${matchedRole.slug}/`
    : `/widelki-dla-stanowiska/?q=${encodeURIComponent(g0.name)}`;

  const labelTitle = matchedRole ? `${matchedRole.name} (grupa GUS ${code}: ${g0.name})` : `${g0.name} (grupa GUS ${code})`;

  // Handle a flat lower tail at the 2024 minimum wage.
  const spreadSentence = flat
    ? `Co najmniej połowa osób w tym zawodzie zarabia na umowie o pracę ok. ${fmtZl0(medianGross)} brutto miesięcznie (ok. ${fmtZl0(medianNetRounded10)} na rękę w ${currentYear} r.), a co dziesiąta zarabia ponad ${fmtZl0(d[8])} brutto.`
    : nFlat >= 3
      ? `Połowa osób w tym zawodzie zarabia na umowie o pracę więcej niż ok. ${fmtZl0(medianGross)} brutto miesięcznie (ok. ${fmtZl0(medianNetRounded10)} na rękę w ${currentYear} r.). Co dziesiąta zarabia ponad ${fmtZl0(d[8])} brutto, a co najmniej ${nFlat} na 10 osób zarabia w okolicach najniższej krajowej.`
      : floored
        ? `Połowa osób w tym zawodzie zarabia na umowie o pracę więcej niż ok. ${fmtZl0(medianGross)} brutto miesięcznie (ok. ${fmtZl0(medianNetRounded10)} na rękę w ${currentYear} r.). Co dziesiąta zarabia ponad ${fmtZl0(d[8])} brutto, a co dziesiąta dostaje płacę minimalną albo niewiele więcej.`
        : `Połowa osób w tym zawodzie zarabia na umowie o pracę więcej niż ok. ${fmtZl0(medianGross)} brutto miesięcznie (ok. ${fmtZl0(medianNetRounded10)} na rękę w ${currentYear} r.). Co dziesiąta zarabia mniej niż ${fmtZl0(d[0])} brutto, a co dziesiąta więcej niż ${fmtZl0(d[8])} brutto.`;

  const explanation =
    `${labelTitle}, dane GUS przeliczone do płac ${fromPeriod(INDEX.to.period)} (surowa mediana z października 2024 r.: ${fmtZl0(g0.raw[4])} brutto). ` +
    `${spreadSentence} ` +
    (levelKey !== 'typowy' || regionSlug !== 'polska'
      ? `Dla poziomu „${levelInfo.n}” i regionu „${regionName}” szacunkowe widełki to ok. ${fmtInt(bandLow)}–${fmtZl0(bandHigh)} brutto (środek ${fmtZl0(bandMid)}). `
      : '') +
    'Dane GUS obejmują wyłącznie umowy o pracę w firmach od 10 osób, bez kontraktów B2B i umów zlecenie.';

  const nextSteps = [
    {
      tool: 'policz_netto' as const,
      description: `Policz dokładną wypłatę na rękę miesiąc po miesiącu dla mediany ${fmtZl0(medianGross)} brutto`,
      arguments: { amount: medianGross, mode: 'brutto', year: currentYear },
    },
    {
      tool: 'porownaj_umowy' as const,
      description: `Porównaj ${fmtZl0(medianGross)} brutto na etacie z B2B i umową zlecenie`,
      arguments: { gross: medianGross },
    },
    ...(relatedGroups[0]
      ? [
          {
            tool: 'sprawdz_zarobki_zawodu' as const,
            description: `Porównaj z pokrewną grupą GUS ${relatedGroups[0].code}: ${relatedGroups[0].groupName}`,
            arguments: { code: relatedGroups[0].code },
          },
        ]
      : []),
  ];

  return createEnvelope({
    ratesYear: currentYear, // The GUS observation period is separate from the rate year for pay calculations.
    data: {
      kind: 'gus',
      code,
      groupName: g0.name,
      roleSlug: matchedRole?.slug ?? null,
      roleName: matchedRole?.name ?? null,
      method,
      unit: 'PLN brutto / mies.',
      rawDeciles2024: {
        type: 'obserwacja',
        period: SOURCE.period,
        d1: g0.raw[0],
        d2: g0.raw[1],
        d3: g0.raw[2],
        d4: g0.raw[3],
        d5_median: g0.raw[4],
        d6: g0.raw[5],
        d7: g0.raw[6],
        d8: g0.raw[7],
        d9: g0.raw[8],
        values: g0.raw,
      },
      decilesIndexed: {
        type: 'szacunek',
        period: INDEX.to.period,
        indexFactor: INDEX.factor,
        minWageFloor: floor,
        minWageFloorApplied: floored,
        d1: d[0],
        d2: d[1],
        d3: d[2],
        d4: d[3],
        d5_median: d[4],
        d6: d[5],
        d7: d[6],
        d8: d[7],
        d9: d[8],
        values: d,
        unflooredValues: g0.d,
      },
      netAndEmployerCostAtMedian: {
        type: 'wyliczenie',
        ratesYear: currentYear,
        medianGross,
        medianNetUoPRounded10: medianNetRounded10,
        medianNetUoPExact: uopMedian.net,
        d1NetUoPRounded10: net10(d[0]),
        d9NetUoPRounded10: net10(d[8]),
        employerCostRounded10: employerCost(medianGross),
        employerCostExact: uopMedian.erCost,
      },
      bandEstimate: {
        type: 'szacunek',
        level: levelKey,
        levelLabel: levelInfo.n,
        percentiles: [levelInfo.lo, levelInfo.mid, levelInfo.hi],
        region: regionSlug,
        regionName,
        regionFactor,
        minWageFloor: floor,
        minWageFloorApplied: bandFloored,
        lowGross: bandLow,
        midGross: bandMid,
        highGross: bandHigh,
        unflooredLowGross: rawBandLow,
        unflooredMidGross: rawBandMid,
        unflooredHighGross: rawBandHigh,
        note: 'Widełki dla poziomu i regionu to szacunek na decylach GUS oraz relacji płac w województwie z Tabl. 2 GUS (zaokrąglone do 100 zł, nie niżej niż płaca minimalna na pełny etat). GUS nie dzieli pracowników na juniorów i seniorów.',
      },
      statutoryMinimum: matchedRole?.minimum
        ? {
            type: 'przepis',
            heading: matchedRole.minimum.heading,
            lead: matchedRole.minimum.lead,
            columnHeader: matchedRole.minimum.th,
            rows: matchedRole.minimum.rows,
            checked: matchedRole.minimum.checked,
          }
        : null,
      cbopOffers: cbop,
      relatedGroups,
      limitationsNote: matchedRole?.note
        ? stripHtml(matchedRole.note)
        : 'Dane GUS obejmują umowy o pracę w firmach od 10 osób. Nie obejmują działalności gospodarczej (B2B), umów zlecenie i o dzieło ani firm do 9 osób.',
      factors: matchedRole?.factors ?? [],
      canonicalUrl: withUtm(canonicalPath),
    },
    explanation,
    nextSteps,
    primarySource: SOURCE.name,
    sources,
    // Report the dataset update date; each source has its own verification date.
    asOfDate: UPDATED,
    pathOrUrl: canonicalPath,
    disclaimer: SALARY_DISCLAIMER,
    method,
  });
}
