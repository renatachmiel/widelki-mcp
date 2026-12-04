// Occupation lookup and salary estimates from public statistics and legislation.

import gus from '../../public/data/gus-2024.json';
import oferty from '../../public/data/oferty.json';
import { group, employerCost, SOURCE, INDEX, UPDATED } from '../../src/lib/pay.ts';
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
  getCurrentRatesYear,
  SALARY_DISCLAIMER,
  ToolInputError,
  withContact,
  withUtm,
  type McpToolEnvelope,
  type SourceItem,
} from './envelope.ts';
import {
  fmtInt,
  fmtNum,
  fmtPln,
  englishPeriod,
  cbopNote,
  describeRole,
  describeStatutory,
} from './occupation-copy.ts';

export type LevelKey = 'typical' | 'junior' | 'mid' | 'senior' | 'lead';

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
  addedEnglish?: true;
}

const PHRASE_CANDIDATES: PhraseCandidate[] = [];

// Uniformed services.
const UNIFORMED_PHRASES: Record<string, string[]> = {
  policjant: ['policjant', 'policjantka', 'policja', 'funkcjonariusz policji', 'police officer', 'policeman', 'policewoman'],
  strazak: ['strazak', 'straz pozarna', 'panstwowa straz pozarna', 'psp', 'firefighter', 'fire fighter'],
};
for (const u of UNIFORMED) {
  for (const p of [u.slug, norm(u.name), ...(UNIFORMED_PHRASES[u.slug] ?? [])]) {
    PHRASE_CANDIDATES.push({ phrase: norm(p), kind: 'statutory_uniformed', code: null, roleSlug: u.slug, priority: 3 });
  }
}

// Public and judicial offices.
const OFFICIAL_PHRASES: Record<string, string[]> = {
  prezydent: ['prezydent polski', 'prezydent rp', 'prezydent', 'president of poland', 'polish president', 'president'],
  premier: ['premier', 'prezes rady ministrow', 'prime minister'],
  minister: ['minister', 'wiceminister', 'podsekretarz stanu', 'deputy minister', 'undersecretary of state'],
  posel: ['posel', 'poslanka', 'posel na sejm', 'member of parliament', 'member of the sejm', 'mp'],
  senator: ['senator'],
  wojewoda: ['wojewoda', 'wicewojewoda', 'voivode', 'provincial governor'],
  wojt: ['wojt', 'wojt gminy', 'rural mayor', 'head of a rural municipality'],
  burmistrz: ['burmistrz', 'prezydent miasta', 'mayor', 'city mayor'],
  sedzia: ['sedzia', 'sedzia sadu', 'judge'],
  prokurator: ['prokurator', 'prosecutor'],
  'kurator-sadowy': ['kurator sadowy', 'kurator zawodowy', 'probation officer', 'court probation officer'],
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

// Supplement the website's existing English aliases with unambiguous role-page titles.
const ENGLISH_ROLES: Record<string, string[]> = {
  nauczyciel: ['school teacher'],
  pielegniarka: ['registered nurse'],
  lekarz: ['physician', 'medical doctor'],
  'ratownik-medyczny': ['paramedic'],
  elektryk: ['electrician'],
  programista: ['programmer'],
  stewardessa: ['flight attendant', 'cabin crew'],
  fizjoterapeuta: ['physiotherapist', 'physical therapist'],
  psycholog: ['psychologist'],
  weterynarz: ['veterinarian', 'veterinary surgeon'],
  'opiekun-medyczny': ['healthcare assistant'],
  dentysta: ['dentist'],
  farmaceuta: ['pharmacist'],
  maszynista: ['train driver'],
  architekt: ['architect'],
  'inzynier-budownictwa': ['civil engineer'],
  'mechanik-samochodowy': ['car mechanic', 'auto mechanic'],
  polozna: ['midwife'],
  'operator-koparki': ['excavator operator'],
  gornik: ['miner'],
  'diagnosta-laboratoryjny': ['medical laboratory scientist'],
  dietetyk: ['dietitian', 'dietician'],
  elektroradiolog: ['radiographer', 'radiologic technologist'],
  logopeda: ['speech therapist', 'speech language pathologist'],
  'kierowca-autobusu': ['bus driver'],
  'opiekunka-w-zlobku': ['nursery worker', 'childcare worker'],
  'opiekun-osob-starszych': ['elderly care worker'],
  terapeuta: ['occupational therapist'],
  hydraulik: ['plumber'],
  automatyk: ['automation technician'],
  mechatronik: ['mechatronics technician'],
  'monter-instalacji': ['pipe fitter', 'pipefitter'],
  'pilot-samolotu': ['airline pilot', 'commercial pilot'],
  marynarz: ['sailor', 'seafarer'],
  'asystentka-stomatologiczna': ['dental assistant'],
  'dyrektor-szkoly': ['school principal', 'head teacher'],
  informatyk: ['it technician'],
  kurier: ['courier', 'delivery driver'],
  'instruktor-jazdy': ['driving instructor'],
  'agent-nieruchomosci': ['real estate agent', 'estate agent'],
  smieciarz: ['waste collector', 'garbage collector'],
  aktor: ['actor', 'actress'],
  kominiarz: ['chimney sweep'],
  krupier: ['croupier', 'casino dealer'],
  dziennikarz: ['journalist'],
  listonosz: ['postal worker', 'mail carrier', 'postman'],
  kucharz: ['line cook'],
  kelner: ['waiter', 'waitress'],
  fryzjer: ['hairdresser', 'hair stylist'],
  stolarz: ['furniture maker', 'furniture joiner', 'woodworker'],
};
for (const [slug, phrases] of Object.entries(ENGLISH_ROLES)) {
  const role = rolesBySlug.get(slug);
  if (!role) continue;
  for (const phrase of phrases) {
    PHRASE_CANDIDATES.push({ phrase, kind: 'gus', code: role.code, roleSlug: slug, priority: 1, addedEnglish: true });
  }
}

// Longest matching phrase wins, as in the website search.
PHRASE_CANDIDATES.sort((a, b) => b.phrase.length - a.phrase.length || b.priority - a.priority);

export const LEVELS: Record<LevelKey, { n: string; lo: number; mid: number; hi: number }> = {
  typical: { n: 'Typical', lo: 25, mid: 50, hi: 75 },
  junior: { n: 'Junior', lo: 10, mid: 25, hi: 40 },
  mid: { n: 'Mid-level', lo: 30, mid: 45, hi: 60 },
  senior: { n: 'Senior', lo: 50, mid: 65, hi: 80 },
  lead: { n: 'Lead', lo: 70, mid: 80, hi: 90 },
};

const LEVEL_RX: [LevelKey, RegExp][] = [
  ['lead', /\b(lead|leader|principal|staff|ekspert|expert|glowny|naczelny)\b/],
  ['senior', /\b(senior|sr|starszy|starsza|doswiadczony|doswiadczona)\b/],
  ['junior', /\b(junior|jr|mlodszy|mlodsza|poczatkujacy|poczatkujaca|entry[ -]level|stazysta|stazystka|staz|intern|internship|trainee|praktykant|asystent|absolwent)\b/],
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

const ENGLISH_REGIONS = [
  ['masovia excluding warsaw', 'mazowieckie-reg'],
  ['kuyavian-pomeranian', 'kujawsko-pomorskie'],
  ['warmian-masurian', 'warmińsko-mazurskie'],
  ['west pomerania', 'zachodniopomorskie'],
  ['lower silesian', 'dolnośląskie'],
  ['lower silesia', 'dolnośląskie'],
  ['greater poland', 'wielkopolskie'],
  ['lesser poland', 'małopolskie'],
  ['subcarpathia', 'podkarpackie'],
  ['holy cross', 'świętokrzyskie'],
  ['pomerania', 'pomorskie'],
  ['silesian', 'śląskie'],
  ['silesia', 'śląskie'],
] as const; // More specific phrases precede their overlapping aliases.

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
    throw new ToolInputError('The region parameter must be a string, such as "polska", "warszawa", or "małopolskie".');
  }
  const raw = input.trim().toLowerCase();
  const n = norm(raw);
  if (!raw || ['polska', 'cala polska', 'poland', 'nationwide', 'all of poland'].includes(n)) return 'polska';
  const regions = gus.regions as Record<string, { n: string; i: number }>;
  if (Object.hasOwn(regions, raw)) return raw;
  for (const [slug, r] of Object.entries(regions)) {
    if (norm(slug) === n || norm(r.n) === n) return slug;
  }
  const exactEnglishRegion = ENGLISH_REGIONS.find(([phrase]) => n === phrase);
  if (exactEnglishRegion) return exactEnglishRegion[1];
  // Give an exact place alias precedence over a shorter alias within it.
  for (const [slug, list] of Object.entries(CITIES)) {
    if (list.includes(n)) return slug;
  }
  for (const [slug, list] of Object.entries(CITIES)) {
    if (list.some((c) => hasWord(n, c))) return slug;
  }
  const englishRegion = ENGLISH_REGIONS.find(([phrase]) => hasWord(n, phrase));
  if (englishRegion) return englishRegion[1];
  throw new ToolInputError(
    `Unknown region "${input}". Use "polska" for all of Poland, "warszawa", "mazowieckie-reg", or a voivodeship name such as "małopolskie".`,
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
    type: 'observation' as const,
    count: picked.n,
    p25Gross: picked.p25,
    medianGross: picked.med,
    p75Gross: picked.p75,
    scope: reg ? (gus.regions as Record<string, { n: string }>)[regionSlug].n : 'All of Poland',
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
const GUS_TABLES = 'Table 13 (deciles by occupation group); Table 2 (regional wages in the private sector)';

export function searchOccupations(rawArgs: Record<string, unknown>): McpToolEnvelope<SearchOccupationResult> {
  assertAllowedKeys(rawArgs, SEARCH_ALLOWED_KEYS, 'find_occupation');

  if (typeof rawArgs.query !== 'string') {
    throw new ToolInputError(
      'Enter an occupation or job title in query, such as "software developer", "główna księgowa", or "nurse".',
    );
  }
  const query = rawArgs.query.trim();
  if (!query || query.length > 160) {
    throw new ToolInputError(
      'Enter a job title of 1 to 160 characters in query, such as "software developer" or "księgowa".',
    );
  }

  let limit = 5;
  if (rawArgs.limit !== undefined) {
    if (typeof rawArgs.limit !== 'number' || !Number.isInteger(rawArgs.limit) || rawArgs.limit < 1 || rawArgs.limit > 15) {
      throw new ToolInputError('The limit parameter must be an integer from 1 to 15.');
    }
    limit = rawArgs.limit;
  }

  const qNorm = norm(query);

  let detectedLevel: LevelKey = 'typical';
  for (const [k, rx] of LEVEL_RX) {
    if (rx.test(qNorm)) {
      detectedLevel = k;
      break;
    }
  }
  // The regional Mazowieckie slug contains the Warsaw alias "mazowieckie".
  let detectedRegion = hasWord(qNorm, 'mazowieckie-reg') ? 'mazowieckie-reg' : 'polska';
  if (detectedRegion === 'polska' && hasWord(qNorm, 'masovia excluding warsaw')) {
    detectedRegion = 'mazowieckie-reg';
  }
  if (detectedRegion === 'polska') {
    outer: for (const [slug, list] of Object.entries(CITIES)) {
      for (const c of [norm(slug), ...list]) {
        if (hasWord(qNorm, c)) {
          detectedRegion = slug;
          break outer;
        }
      }
    }
  }
  if (detectedRegion === 'polska') {
    detectedRegion = ENGLISH_REGIONS.find(([phrase]) => hasWord(qNorm, phrase))?.[1] ?? 'polska';
  }
  let detectedContract: 'uop' | 'b2b' = 'uop';
  if (/\bb2b\b|kontrakt|faktur|\b(invoice|invoicing|self[ -]employed)\b/.test(qNorm)) detectedContract = 'b2b';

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

  // Keep the existing precedence and avoid adding a less specific English
  // result inside an established title (e.g. architect in software architect).
  const phraseMatches = PHRASE_CANDIDATES.filter((cand) => hasWord(qNorm, cand.phrase));
  for (const cand of phraseMatches) {
    if (cand.addedEnglish && phraseMatches.some((known) =>
      !known.addedEnglish && known.phrase.length > cand.phrase.length && hasWord(known.phrase, cand.phrase))) continue;

    if (cand.kind === 'statutory_uniformed') {
      const u = uniformedBySlug.get(cand.roleSlug!)!;
      pushMatch({
        kind: 'statutory_uniformed',
        code: null,
        groupName: `${u.name} (uniformed service outside the GUS survey)`,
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
        groupName: `${o.name} (pay set by legislation)`,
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
  const availableLevels: LevelKey[] = ['typical', 'junior', 'mid', 'senior', 'lead'];

  const top = matches[0];
  const topArgKey = top
    ? top.roleSlug
      ? `slug: "${top.roleSlug}"`
      : `code: "${top.code}"`
    : '';

  const explanation = top
    ? ambiguous
      ? `Several occupations match "${query}". The first match is ${top.groupName}${top.code ? ` (GUS code ${top.code})` : ''}. Clarify the duties or compare the matches with get_occupation_salary.`
      : `Matched ${top.groupName}${top.code ? ` (GUS code ${top.code})` : ''}. Call get_occupation_salary with ${topArgKey}.`
    : `No occupation matched "${query}". Try a simpler title in English or Polish, such as "accountant", "programista", "electrician", or "kierowca C+E".`;

  const nextSteps = top
    ? [
        {
          tool: 'get_occupation_salary' as const,
          description: `Look up pay for ${top.roleName ?? top.groupName}`,
          arguments: {
            ...(top.roleSlug ? { slug: top.roleSlug } : { code: top.code }),
            ...(detectedLevel !== 'typical' ? { level: detectedLevel } : {}),
            ...(detectedRegion !== 'polska' ? { region: detectedRegion } : {}),
          },
        },
        ...(matches[1]
          ? [
              {
                tool: 'get_occupation_salary' as const,
                description: `Compare the next match: ${matches[1].groupName}${matches[1].code ? ` (GUS code ${matches[1].code})` : ''}`,
                arguments: matches[1].roleSlug && !matches[1].code
                  ? { slug: matches[1].roleSlug }
                  : { code: matches[1].code },
              },
            ]
          : []),
      ]
    : [
        {
          tool: 'find_occupation' as const,
          description: 'Ask for a simpler occupation title in Polish or English and search again',
        },
      ];

  const sources: SourceItem[] = [
    {
      name: SOURCE.name,
      url: SOURCE.url,
      checked: SOURCE.checked,
      note: GUS_TABLES,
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
    disclaimer: withContact('An occupation match is not a pay calculation.'),
    method: 'Matches job titles to Statistics Poland (GUS) occupation groups in Poland’s Classification of Occupations and Specialisations (KZiS) and occupation pages on widelkiplacowe.pl. Longer matching phrases take precedence.',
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

  const { summary, payTable, secondaryTable, netNote, factors, heroNote } = describeStatutory(entry);
  const method = kind === 'statutory_uniformed'
    ? 'The GUS survey does not cover uniformed-service pay. Figures come from the cited regulations, budget act or official recruitment notices.'
    : 'GUS does not report pay deciles for this office. The figures come from the legislation and any official wage notices cited in source.';

  const hintGroup = gusHintCode ? byCode.get(gusHintCode) : null;
  const explanation =
    `${entry.name}: ${summary.label} is ${summary.value} (${summary.unit}). ` +
    `${heroNote ?? method} Sources checked ${entry.checked}.`;

  const nextSteps = [
    ...(gusHintCode && hintGroup
      ? [
          {
            tool: 'get_occupation_salary' as const,
            description: `Look up general pay data for the broad GUS group ${gusHintCode}: ${hintGroup.n}`,
            arguments: { code: gusHintCode },
          },
        ]
      : []),
    {
      tool: 'find_occupation' as const,
      description: 'Find another occupation to compare',
    },
  ];

  return createEnvelope({
    ratesYear: 2026, // The statutory tables use 2026 rates regardless of request date.
    data: {
      kind,
      type: 'statutory',
      slug: entry.slug,
      name: entry.name,
      method,
      summary,
      payTable,
      secondaryTable,
      netNote,
      factors,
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
      'Figures are based on the cited legislation and official recruitment notices. Actual pay may depend on rank, duties and length of service. This is not tax or legal advice.',
    ),
    method,
  });
}

export function getOccupationSalaries(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, SALARY_ALLOWED_KEYS, 'get_occupation_salary');

  if (rawArgs.slug !== undefined && typeof rawArgs.slug !== 'string') {
    throw new ToolInputError('The slug parameter must be a string from find_occupation, such as "programista".');
  }
  if (rawArgs.code !== undefined && typeof rawArgs.code !== 'string') {
    throw new ToolInputError('The code parameter must be a GUS group code as a string, such as "251".');
  }
  if (rawArgs.level !== undefined && typeof rawArgs.level !== 'string') {
    throw new ToolInputError('The level parameter must be one of: typical, junior, mid, senior, lead.');
  }

  const rawSlug = rawArgs.slug ? rawArgs.slug.trim().toLowerCase() : '';
  const rawCode = rawArgs.code ? rawArgs.code.trim() : '';

  if (!rawSlug && !rawCode) {
    throw new ToolInputError(
      'Provide a slug (such as "programista") or code (such as "251") from find_occupation.',
    );
  }

  const levelKey = (rawArgs.level ? rawArgs.level.trim().toLowerCase() : 'typical') as LevelKey;
  if (!Object.hasOwn(LEVELS, levelKey)) {
    throw new ToolInputError('The level parameter must be one of: typical, junior, mid, senior, lead.');
  }
  const regionSlug = resolveRegionSlug(rawArgs.region);

  // Uniformed services have no GUS occupation group code.
  if (rawSlug && uniformedBySlug.has(rawSlug)) {
    if (rawCode) {
      throw new ToolInputError(
        `"${rawSlug}" has no GUS survey group. Pass slug "${rawSlug}" or code "${rawCode}" separately.`,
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
        `"${rawSlug}" does not match GUS group code "${rawCode}". Call the tool with slug "${rawSlug}" or code "${rawCode}" separately.`,
      );
    }
    return buildStatutoryResponse(off, 'statutory_official', hintCode);
  }

  // Handle role pages and GUS groups.
  const role = rawSlug ? rolesBySlug.get(rawSlug) ?? null : null;
  if (rawSlug && !role) {
    throw new ToolInputError(
      `Unknown occupation slug "${rawSlug}". Call find_occupation for a valid slug or GUS group code.`,
    );
  }
  if (role && rawCode && role.code !== rawCode) {
    const isRelated = role.extra?.includes(rawCode);
    throw new ToolInputError(
      isRelated
        ? `Slug "${rawSlug}" belongs to GUS group ${role.code}; "${rawCode}" is a related group. To look up the related group, pass code "${rawCode}" without the slug.`
        : `Slug "${rawSlug}" belongs to GUS group ${role.code}, not "${rawCode}". Use the slug or code returned by find_occupation.`,
    );
  }

  const code = rawCode || role!.code;
  if (!byCode.has(code)) {
    throw new ToolInputError(
      `Unknown GUS group code "${code}". Call find_occupation for a valid classification code.`,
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
  const regionName = regionSlug === 'polska' ? 'Poland' : regionsMap[regionSlug].n;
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
  const roleCopy = matchedRole ? describeRole(matchedRole) : null;
  const relatedGroups = (matchedRole?.extra ?? []).map((extraCode) => {
    const eg = group(extraCode);
    return {
      code: extraCode,
      groupName: eg.name,
      medianGrossIndexed: Math.max(eg.median, floor),
    };
  });

  const pctGrowth = fmtNum(Math.round((INDEX.factor - 1) * 1000) / 10);
  const from = englishPeriod(INDEX.from.period);
  const to = englishPeriod(INDEX.to.period);
  const observationPeriod = englishPeriod(SOURCE.period);
  const method =
    `${SOURCE.name} (${GUS_TABLES}; group ${code}: ${g0.name}). The survey covers full-time employment contracts in firms with at least 10 employees and includes bonuses and allowances paid in ${observationPeriod}. ` +
    `We adjusted the ${observationPeriod} figures using the change in average enterprise-sector pay from ${from} (${fmtPln(INDEX.from.value)}) to ${to} (${fmtPln(INDEX.to.value)}; factor ${fmtNum(INDEX.factor)}, +${pctGrowth}%), then rounded to the nearest PLN 10` +
    (floored ? ` and raised values below the current full-time minimum wage to ${fmtPln(floor)} gross.` : '.');

  const sources: SourceItem[] = [
    {
      name: SOURCE.name,
      url: SOURCE.url,
      checked: SOURCE.checked,
      note: `${GUS_TABLES}. GUS occupation group ${code}: ${g0.name}.`,
    },
    {
      name: 'GUS: obwieszczenie w sprawie przeciętnego miesięcznego wynagrodzenia w sektorze przedsiębiorstw',
      url: INDEX.to.url,
      checked: UPDATED,
      note: `Average monthly enterprise-sector wage: ${to}, ${fmtPln(INDEX.to.value)}, up from ${fmtPln(INDEX.from.value)} in ${from}; adjustment factor ${fmtNum(INDEX.factor)}.`,
    },
    ...netPaySources(currentYear),
  ];

  if (matchedRole?.minimum) {
    for (const ms of matchedRole.minimum.sources) {
      sources.push({
        name: ms.name,
        url: ms.url,
        checked: matchedRole.minimum.checked,
        note: roleCopy?.minimum?.heading,
      });
    }
  }
  if (cbop) {
    sources.push({
      name: oferty.source.name,
      url: oferty.source.url,
      checked: oferty.source.fetched,
      note: cbopNote(oferty.source.method, OFF_MIN_N, OFF_REGION_MIN_N),
    });
  }

  const canonicalPath = matchedRole
    ? `/zarobki/${matchedRole.slug}/`
    : `/widelki-dla-stanowiska/?q=${encodeURIComponent(g0.name)}`;

  const labelTitle = matchedRole ? `${matchedRole.name} (GUS group ${code}: ${g0.name})` : `${g0.name} (GUS group ${code})`;

  // Handle a flat lower tail at the 2024 minimum wage.
  const spreadSentence =
    `Estimated median monthly pay on an employment contract is ${fmtPln(medianGross)} gross (about ${fmtPln(medianNetRounded10)} net under ${currentYear} rates). About one in ten earns more than ${fmtPln(d[8])} gross.` +
    (flat ? ' The observed 10th percentile and median were the same.'
      : nFlat >= 3 ? ` At least ${nFlat} in ten earn around the minimum wage.`
        : floored ? ' About one in ten earns the minimum wage or slightly more.'
          : ` About one in ten earns less than ${fmtPln(d[0])} gross.`);

  const explanation =
    `${labelTitle}. GUS data adjusted to ${to} pay levels (observed median in ${observationPeriod}: ${fmtPln(g0.raw[4])} gross). ` +
    `${spreadSentence} ` +
    (levelKey !== 'typical' || regionSlug !== 'polska'
      ? `For ${levelInfo.n.toLowerCase()} level in ${regionName}, the estimated gross range is PLN ${fmtInt(bandLow)}–${fmtInt(bandHigh)} (central estimate ${fmtPln(bandMid)}). `
      : '') +
    'GUS covers employment contracts in firms with at least 10 employees and excludes B2B and civil-law mandate contracts.';

  const nextSteps = [
    {
      tool: 'calculate_net_pay' as const,
      description: `Calculate month-by-month take-home pay for the gross median of ${fmtPln(medianGross)}`,
      arguments: { amount: medianGross, mode: 'gross', year: currentYear },
    },
    {
      tool: 'compare_contracts' as const,
      description: `Compare ${fmtPln(medianGross)} gross on an employment contract with B2B and a civil-law mandate contract`,
      arguments: { gross: medianGross },
    },
    ...(relatedGroups[0]
      ? [
          {
            tool: 'get_occupation_salary' as const,
            description: `Compare with related GUS group ${relatedGroups[0].code}: ${relatedGroups[0].groupName}`,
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
      unit: 'PLN gross per month',
      rawDeciles2024: {
        type: 'observation',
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
        type: 'estimate',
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
        type: 'calculation',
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
        type: 'estimate',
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
        note: 'The range uses GUS deciles and regional wage ratios from GUS Table 2, rounded to the nearest PLN 100 and floored at the full-time minimum wage. GUS does not report experience levels.',
      },
      statutoryMinimum: roleCopy?.minimum ?? null,
      cbopOffers: cbop,
      relatedGroups,
      limitationsNote: roleCopy?.limitationsNote ??
        'GUS covers employment contracts in firms with at least 10 employees. It excludes self-employment (B2B), civil-law contracts and smaller firms.',
      factors: roleCopy?.factors ?? [],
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
