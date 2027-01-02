// Occupation lookup and salary estimates from public statistics and legislation.

import gus from '../../public/data/gus-2024.json';
import oferty from '../../public/data/oferty.json';
import { group, SOURCE, INDEX, UPDATED } from '../../src/lib/pay.ts';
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
  serviceProvenance,
  ToolInputError,
  withContact,
  withUtm,
  type McpToolEnvelope,
  type RatesYear,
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
const gusUrlByCode = new Map<string, string>();
function gusGroupUrl(code: string, name: string): string {
  const cached = gusUrlByCode.get(code);
  if (cached !== undefined) return cached;
  const entry = byCode.get(code);
  const url = withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(entry?.n ?? name)}`);
  if (entry) gusUrlByCode.set(code, url);
  return url;
}
const rolesBySlug = new Map<string, Role>(ROLES.map((r) => [r.slug, r]));
const uniformedBySlug = new Map<string, Uniformed>(UNIFORMED.map((u) => [u.slug, u]));
const officialsBySlug = new Map<string, Uniformed>(OFFICIALS_LIVE.map((o) => [o.slug, o]));
const CANONICAL_SLUGS: string[] = [
  ...uniformedBySlug.keys(),
  ...officialsBySlug.keys(),
  ...rolesBySlug.keys(),
];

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
    .replace(/(?<![\p{L}\p{N}])(?:ś|s\u0301)r\.(?=\s|$|[^\p{L}\p{N}])/gu, 'srednia')
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(?<=[a-z0-9])[\u2010-\u2015\u2212](?=[a-z0-9])/g, '-')
    .replace(/[^a-z0-9+#.&/ -]+/g, ' ')
    .replace(/(?<![a-z0-9.])sr\.(?=\s+(?:pensj|zarobk|wynagrodzen|plac|stawk|krajow)[a-z]*\b)/g, 'srednia')
    .replace(/\.(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const GUS_REGIONS = gus.regions as Record<string, { n: string; i: number }>;

function slugifyNormalized(normalized: string): string {
  return normalized
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeSlug(raw: string): string {
  return slugifyNormalized(norm(raw));
}

export { ALIASES };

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
  'sales representative': 'przedstawiciel-handlowy',
  'freight forwarder': 'spedytor',
  'security guard': 'ochroniarz',
  'tax advisor': 'doradca-podatkowy',
  'operator dzwigu': 'operator-zurawia',
  'operator wozka': 'operator-wozka-widlowego',
  wozkowy: 'operator-wozka-widlowego',
  barmanka: 'barman',
  manicurzystka: 'stylistka-paznokci',
  manikiurzystka: 'stylistka-paznokci',
  masazystka: 'masazysta',
  'technik masazysta': 'masazysta',
  kasjerka: 'kasjer',
  sprzedawczyni: 'sprzedawca',
  krupierka: 'krupier',
  'opiekunka osob starszych': 'opiekun-osob-starszych',
  'opiekunka osoby starszej': 'opiekun-osob-starszych',
  programistka: 'programista',
  lekarka: 'lekarz',
  prawniczka: 'prawnik',
  psycholozka: 'psycholog',
  dentystka: 'dentysta',
  farmaceutka: 'farmaceuta',
  fizjoterapeutka: 'fizjoterapeuta',
  weterynarka: 'weterynarz',
  architektka: 'architekt',
  dietetyczka: 'dietetyk',
  terapeutka: 'terapeuta',
  informatyczka: 'informatyk',
  aktorka: 'aktor',
  dziennikarka: 'dziennikarz',
  listonoszka: 'listonosz',
  magazynierka: 'magazynier',
  spedytorka: 'spedytor',
  fotografka: 'fotograf',
  cukierniczka: 'cukiernik',
  ochroniarka: 'ochroniarz',
  'agentka nieruchomosci': 'agent-nieruchomosci',
  'posredniczka nieruchomosci': 'agent-nieruchomosci',
  'ratowniczka medyczna': 'ratownik-medyczny',
  'opiekunka medyczna': 'opiekun-medyczny',
  'przedstawicielka handlowa': 'przedstawiciel-handlowy',
  'trenerka personalna': 'trener-personalny',
  'doradczyni podatkowa': 'doradca-podatkowy',
  'dyrektorka szkoly': 'dyrektor-szkoly',
  'kierowniczka budowy': 'kierownik-budowy',
  'instruktorka jazdy': 'instruktor-jazdy',
  'instruktorka nauki jazdy': 'instruktor-jazdy',
  'diagnostka laboratoryjna': 'diagnosta-laboratoryjny',
  elektroradiolozka: 'elektroradiolog',
  logopedka: 'logopeda',
  'stolarz budowlany': 'ciesla',
  'monter konstrukcji': 'monter-konstrukcji-stalowych',
  cnc: 'operator-cnc',
};

interface PhraseCandidate {
  phrase: string;
  kind: 'gus' | 'statutory_uniformed' | 'statutory_official';
  code: string | null;
  roleSlug: string | null;
  priority: number; // Tie breaker: role page, then public office, then general alias.
  addedEnglish?: true;
  fromRolePhrases?: true;
}

// Shared lexical stems reused across occupation matchers, seniority/contract cues, and work-context allowlists.
const SHARED_WORK_STEMS = {
  military: 'wojsk',
  internship: 'staz',
  education: 'edukacj',
  resident: 'rezydent',
  invoice: 'faktur',
} as const;

// Uniformed services.
const UNIFORMED_PHRASES: Record<string, string[]> = {
  policjant: [
    'policjant', 'policjanta', 'policjantow', 'policjanci',
    'policjantka', 'policjantki', 'policjantek',
    'policja', 'policji',
    'funkcjonariusz policji', 'funkcjonariusza policji', 'funkcjonariuszy policji', 'funkcjonariusze policji',
    'police officer', 'policeman', 'policewoman',
  ],
  strazak: [
    'strazak', 'strazaka', 'strazakow', 'strazacy',
    'strazaczka', 'strazaczki', 'strazaczek',
    'straz pozarna', 'strazy pozarnej',
    'panstwowa straz pozarna', 'panstwowej strazy pozarnej',
    'psp', 'firefighter', 'fire fighter',
  ],
  zolnierz: [
    'zolnierz', 'zolnierza', 'zolnierzy', 'zolnierze',
    'zolnierka', 'zolnierki', 'zolnierek',
    'zolnierz zawodowy', 'zolnierza zawodowego', 'zolnierzy zawodowych', 'zolnierze zawodowi',
    `${SHARED_WORK_STEMS.military}o`, `${SHARED_WORK_STEMS.military}a`,
    `${SHARED_WORK_STEMS.military}o polskie`, `${SHARED_WORK_STEMS.military}a polskiego`,
    'szeregowy', 'szeregowego', 'szeregowych',
    'soldier', 'professional soldier', 'polish army',
  ],
  'straznik-graniczny': [
    'straznik graniczny', 'straznika granicznego', 'straznikow granicznych', 'straznicy graniczni',
    'strazniczka graniczna', 'strazniczki granicznej', 'strazniczek granicznych', 'strazniczki graniczne',
    'straz graniczna', 'strazy granicznej',
    'funkcjonariusz strazy granicznej', 'funkcjonariusza strazy granicznej', 'funkcjonariuszy strazy granicznej', 'funkcjonariusze strazy granicznej',
    'border guard', 'border guard officer',
  ],
};
// Public and judicial offices.
const OFFICIAL_PHRASES: Record<string, string[]> = {
  prezydent: [
    'prezydent polski', 'prezydenta polski',
    'prezydent rp', 'prezydenta rp',
    'prezydent', 'prezydenta', 'prezydentow', 'prezydenci',
    'prezydentka', 'prezydentki', 'prezydentek',
    'president of poland', 'polish president', 'president',
  ],
  premier: [
    'premier', 'premiera', 'premierow', 'premierzy',
    'premierka', 'premierki', 'premierek',
    'prezes rady ministrow', 'prezesa rady ministrow',
    'prime minister',
  ],
  minister: [
    'minister', 'ministra', 'ministrow', 'ministrowie',
    'ministerka', 'ministerki', 'ministerek',
    'wiceminister', 'wiceministra', 'wiceministrow', 'wiceministrowie',
    'wiceministerka', 'wiceministerki', 'wiceministerek',
    'podsekretarz stanu', 'podsekretarza stanu', 'podsekretarzy stanu', 'podsekretarze stanu',
    'deputy minister', 'undersecretary of state',
  ],
  posel: [
    'posel', 'posla', 'poslow', 'poslowie',
    'poslanka', 'poslanki', 'poslanek',
    'posel na sejm', 'posla na sejm', 'poslow na sejm', 'poslowie na sejm',
    'member of parliament', 'member of the sejm', 'mp',
  ],
  senator: [
    'senator', 'senatora', 'senatorow', 'senatorowie', 'senatorzy',
    'senatorka', 'senatorki', 'senatorek',
  ],
  wojewoda: [
    'wojewoda', 'wojewody', 'wojewodow', 'wojewodowie',
    'wicewojewoda', 'wicewojewody', 'wicewojewodow', 'wicewojewodowie',
    'voivode', 'provincial governor',
  ],
  wojt: [
    'wojt', 'wojta', 'wojtow', 'wojtowie',
    'wojt gminy', 'wojta gminy', 'wojtow gminy',
    'wojcina', 'wojciny',
    'rural mayor', 'head of a rural municipality',
  ],
  burmistrz: [
    'burmistrz', 'burmistrza', 'burmistrzow', 'burmistrzowie',
    'burmistrzyni', 'burmistrzyn',
    'prezydent miasta', 'prezydenta miasta', 'prezydentow miast', 'prezydenci miast',
    'mayor', 'city mayor',
  ],
  sedzia: [
    'sedzia', 'sedziego', 'sedziow', 'sedziowie',
    'sedzi', 'sedzina', 'sedziny',
    'sedzia sadu', 'sedziego sadu', 'sedziow sadu',
    'judge',
  ],
  prokurator: [
    'prokurator', 'prokuratora', 'prokuratorow', 'prokuratorzy',
    'prokuratorka', 'prokuratorki', 'prokuratorek',
    'prosecutor',
  ],
  'kurator-sadowy': [
    'kurator sadowy', 'kuratora sadowego', 'kuratorow sadowych', 'kuratorzy sadowi',
    'kuratorka sadowa', 'kuratorki sadowej', 'kuratorek sadowych',
    'kurator zawodowy', 'kuratora zawodowego', 'kuratorow zawodowych', 'kuratorzy zawodowi',
    'kuratorka zawodowa', 'kuratorki zawodowej', 'kuratorek zawodowych',
    'probation officer', 'court probation officer',
  ],
};
// Curated pre-normalized Polish genitive, nominative plural, instrumental, and feminine (or counterpart) forms for all occupation pages.
const ROLE_PHRASES: Record<string, string[]> = {
  nauczyciel: [
    'nauczyciela', 'nauczycieli', 'nauczyciele', 'nauczycielem',
    'nauczycielka', 'nauczycielki', 'nauczycielek',
  ],
  pielegniarka: [
    'pielegniarki', 'pielegniarek',
    'pielegniarz', 'pielegniarza', 'pielegniarzy', 'pielegniarze', 'pielegniarzem',
  ],
  lekarz: [
    'lekarza', 'lekarzy', 'lekarze', 'lekarzem',
    'lekarka', 'lekarki', 'lekarek',
  ],
  'ratownik-medyczny': [
    'ratownika medycznego', 'ratownikow medycznych', 'ratownicy medyczni', 'ratownikiem medycznym',
    'ratowniczka medyczna', 'ratowniczki medycznej', 'ratowniczek medycznych', 'ratowniczki medyczne',
  ],
  elektryk: [
    'elektryka', 'elektrykow', 'elektrycy', 'elektrykiem',
    'elektryczka', 'elektryczki', 'elektryczek',
  ],
  ksiegowa: [
    'ksiegowej', 'ksiegowych', 'ksiegowe',
    'ksiegowy', 'ksiegowego', 'ksiegowi', 'ksiegowym',
  ],
  programista: [
    'programisty', 'programistow', 'programisci',
    'programistka', 'programistki', 'programistek',
  ],
  'sales-manager': [
    'sales managera', 'sales managerow', 'sales managerowie', 'sales managerem',
    'sales menedzera', 'sales menedzerow', 'sales menedzerowie', 'sales menedzerem',
    'sales managerka', 'sales managerki', 'sales managerek',
    'sales menedzerka', 'sales menedzerki', 'sales menedzerek',
  ],
  stewardessa: [
    'stewardessy', 'stewardess',
    'stewardesa', 'stewardesy', 'stewardes',
    'steward', 'stewarda', 'stewardow', 'stewardzi', 'stewardem',
  ],
  fizjoterapeuta: [
    'fizjoterapeuty', 'fizjoterapeutow', 'fizjoterapeuci',
    'fizjoterapeutka', 'fizjoterapeutki', 'fizjoterapeutek',
  ],
  psycholog: [
    'psychologa', 'psychologow', 'psychologowie', 'psycholodzy', 'psychologiem',
    'psycholozka', 'psycholozki', 'psycholozek',
  ],
  weterynarz: [
    'weterynarza', 'weterynarzy', 'weterynarze', 'weterynarzem',
    'weterynarka', 'weterynarki', 'weterynarek',
    'lekarza weterynarii', 'lekarzy weterynarii', 'lekarze weterynarii', 'lekarzem weterynarii',
    'lekarka weterynarii', 'lekarki weterynarii', 'lekarek weterynarii',
  ],
  prawnik: [
    'prawnika', 'prawnikow', 'prawnicy', 'prawnikiem',
    'prawniczka', 'prawniczki', 'prawniczek',
  ],
  'opiekun-medyczny': [
    'opiekuna medycznego', 'opiekunow medycznych', 'opiekunowie medyczni', 'opiekunem medycznym',
    'opiekunka medyczna', 'opiekunki medycznej', 'opiekunek medycznych', 'opiekunki medyczne',
  ],
  dentysta: [
    'dentysty', 'dentystow', 'dentysci',
    'dentystka', 'dentystki', 'dentystek',
  ],
  farmaceuta: [
    'farmaceuty', 'farmaceutow', 'farmaceuci',
    'farmaceutka', 'farmaceutki', 'farmaceutek',
  ],
  maszynista: [
    'maszynisty', 'maszynistow', 'maszynisci',
    'maszynistka', 'maszynistki', 'maszynistek',
  ],
  'kierowca-tira': [
    'kierowcy tira', 'kierowcow tira', 'kierowcow tirow', 'kierowcy tirow',
    'kierowcy c+e', 'kierowcow c+e',
    'kierowcy ciezarowki', 'kierowcow ciezarowek', 'kierowcy ciezarowek',
    'kierowczyni tira', 'kierowczyni c+e', 'kierowczyni ciezarowki',
    'kierowczynie tira', 'kierowczynia tira',
  ],
  spawacz: [
    'spawacza', 'spawaczy', 'spawacze', 'spawaczem',
    'spawaczka', 'spawaczki', 'spawaczek',
  ],
  architekt: [
    'architekta', 'architektow', 'architekci', 'architektem',
    'architektka', 'architektki', 'architektek',
  ],
  'inzynier-budownictwa': [
    'inzyniera budownictwa', 'inzynierow budownictwa', 'inzynierowie budownictwa', 'inzynierem budownictwa',
    'inzyniera budowy', 'inzynierow budowy', 'inzynierowie budowy', 'inzynierem budowy',
    'inzynierka budownictwa', 'inzynierki budownictwa', 'inzynierek budownictwa',
    'inzynierka budowy', 'inzynierki budowy',
  ],
  'mechanik-samochodowy': [
    'mechanika samochodowego', 'mechanikow samochodowych', 'mechanicy samochodowi', 'mechanikiem samochodowym',
    'mechaniczka samochodowa', 'mechaniczki samochodowej', 'mechaniczek samochodowych', 'mechaniczki samochodowe',
  ],
  polozna: [
    'poloznej', 'poloznych', 'polozne',
    'polozny', 'poloznego', 'polozni', 'poloznym',
  ],
  'operator-koparki': [
    'operatora koparki', 'operatorow koparki', 'operatorow koparek', 'operatorzy koparki', 'operatorzy koparek', 'operatorem koparki',
    'operatorka koparki', 'operatorki koparki', 'operatorek koparki', 'operatorek koparek',
  ],
  gornik: [
    'gornika', 'gornikow', 'gornicy', 'gornikiem',
    'gorniczka', 'gorniczki', 'gorniczek',
  ],
  'diagnosta-laboratoryjny': [
    'diagnosty laboratoryjnego', 'diagnostow laboratoryjnych', 'diagnosci laboratoryjni', 'diagnosta laboratoryjnym',
    'diagnostka laboratoryjna', 'diagnostki laboratoryjnej', 'diagnostek laboratoryjnych', 'diagnostki laboratoryjne',
  ],
  dietetyk: [
    'dietetyka', 'dietetykow', 'dietetycy', 'dietetykiem',
    'dietetyczka', 'dietetyczki', 'dietetyczek',
  ],
  elektroradiolog: [
    'elektroradiologa', 'elektroradiologow', 'elektroradiolodzy', 'elektroradiologowie', 'elektroradiologiem',
    'technika elektroradiologa', 'technikow elektroradiologow', 'technicy elektroradiolodzy', 'technikiem elektroradiologiem',
    'technika elektroradiologii', 'technicy elektroradiologii',
    'elektroradiolozka', 'elektroradiolozki', 'elektroradiolozek',
  ],
  logopeda: [
    'logopedy', 'logopedow', 'logopedzi',
    'logopedka', 'logopedki', 'logopedek',
  ],
  'kierowca-autobusu': [
    'kierowcy autobusu', 'kierowcow autobusu', 'kierowcow autobusow', 'kierowcy autobusow',
    'kierowczyni autobusu', 'kierowczyn autobusow', 'kierowczynie autobusu', 'kierowczynia autobusu',
  ],
  'opiekunka-w-zlobku': [
    'opiekunki w zlobku', 'opiekunek w zlobku', 'opiekunek w zlobkach', 'opiekunki w zlobkach',
    'opiekun w zlobku', 'opiekuna w zlobku', 'opiekunow w zlobku', 'opiekunowie w zlobku', 'opiekunowie w zlobkach', 'opiekunem w zlobku',
  ],
  'opiekun-osob-starszych': [
    'opiekuna osob starszych', 'opiekunow osob starszych', 'opiekunowie osob starszych', 'opiekunem osob starszych',
    'opiekuna osoby starszej', 'opiekunow osoby starszej', 'opiekunowie osoby starszej', 'opiekunem osoby starszej',
    'opiekunka osob starszych', 'opiekunki osob starszych', 'opiekunek osob starszych',
    'opiekunka osoby starszej', 'opiekunki osoby starszej', 'opiekunek osoby starszej',
  ],
  terapeuta: [
    'terapeuty', 'terapeutow', 'terapeuci',
    'terapeuty zajeciowego', 'terapeutow zajeciowych', 'terapeuci zajeciowi', 'terapeuta zajeciowym',
    'terapeutka', 'terapeutki', 'terapeutek',
    'terapeutka zajeciowa', 'terapeutki zajeciowej', 'terapeutek zajeciowych', 'terapeutki zajeciowe',
  ],
  hydraulik: [
    'zarobki hydraulika', 'pensja hydraulika', 'wynagrodzenie hydraulika',
    'hydraulikow', 'hydraulicy', 'hydraulikiem',
    'hydrauliczka', 'hydrauliczki', 'hydrauliczek',
  ],
  automatyk: [
    'zarobki automatyka', 'pensja automatyka', 'wynagrodzenie automatyka',
    'automatykow', 'automatycy', 'automatykiem',
    'automatyczka', 'automatyczki', 'automatyczek',
  ],
  mechatronik: [
    'zarobki mechatronika', 'pensja mechatronika', 'wynagrodzenie mechatronika',
    'mechatronikow', 'mechatronicy', 'mechatronikiem',
    'montera mechatronika', 'monterow mechatronikow', 'monterzy mechatronicy', 'monterem mechatronikiem',
    'mechatroniczka', 'mechatroniczki', 'mechatroniczek',
  ],
  'monter-instalacji': [
    'montera instalacji', 'monterow instalacji', 'monterzy instalacji', 'monterem instalacji',
    'montera instalacji budowlanych', 'monterow instalacji budowlanych', 'monterzy instalacji budowlanych', 'monterem instalacji budowlanych',
    'monterka instalacji', 'monterki instalacji', 'monterek instalacji',
    'monterka instalacji budowlanych', 'monterki instalacji budowlanych',
  ],
  'pilot-samolotu': [
    'pilota', 'pilotow', 'piloci', 'pilotem',
    'pilota samolotu', 'pilotow samolotu', 'pilotow samolotow', 'piloci samolotu', 'piloci samolotow', 'pilotem samolotu',
    'pilotka samolotu', 'pilotki samolotu', 'pilotek samolotu',
    'pilotka', 'pilotki',
  ],
  marynarz: [
    'marynarza', 'marynarzy', 'marynarze', 'marynarzem',
  ],
  'asystentka-stomatologiczna': [
    'asystentki stomatologicznej', 'asystentek stomatologicznych', 'asystentki stomatologiczne',
    'asystent stomatologiczny', 'asystenta stomatologicznego', 'asystentow stomatologicznych', 'asystenci stomatologiczni', 'asystentem stomatologicznym',
  ],
  'dyrektor-szkoly': [
    'dyrektora szkoly', 'dyrektorow szkoly', 'dyrektorow szkol', 'dyrektorzy szkoly', 'dyrektorzy szkol', 'dyrektorem szkoly',
    'dyrektorka szkoly', 'dyrektorki szkoly', 'dyrektorek szkoly', 'dyrektorek szkol', 'dyrektorki szkol',
  ],
  informatyk: [
    'informatyka', 'informatykow', 'informatycy', 'informatykiem',
    'informatyczka', 'informatyczki', 'informatyczek',
  ],
  kurier: [
    'kuriera', 'kurierow', 'kurierzy', 'kurierem',
    'kurierki', 'kurierek',
  ],
  aktor: [
    'aktora', 'aktorow', 'aktorzy', 'aktorem',
    'aktorka', 'aktorki', 'aktorek',
  ],
  kominiarz: [
    'kominiarza', 'kominiarzy', 'kominiarze', 'kominiarzem',
  ],
  krupier: [
    'krupiera', 'krupierow', 'krupierzy', 'krupierem',
    'krupierka', 'krupierki', 'krupierek',
  ],
  dziennikarz: [
    'dziennikarza', 'dziennikarzy', 'dziennikarze', 'dziennikarzem',
    'dziennikarka', 'dziennikarki', 'dziennikarek',
  ],
  listonosz: [
    'listonosza', 'listonoszy', 'listonoszow', 'listonosze', 'listonoszem',
    'listonoszka', 'listonoszki', 'listonoszek',
  ],
  'instruktor-jazdy': [
    'instruktora jazdy', 'instruktorow jazdy', 'instruktorzy jazdy', 'instruktorem jazdy',
    'instruktora nauki jazdy', 'instruktorow nauki jazdy', 'instruktorzy nauki jazdy', 'instruktorem nauki jazdy',
    'instruktora prawa jazdy', 'instruktorow prawa jazdy', 'instruktorzy prawa jazdy', 'instruktorem prawa jazdy',
    'instruktorka jazdy', 'instruktorki jazdy', 'instruktorek jazdy',
    'instruktorka nauki jazdy', 'instruktorki nauki jazdy', 'instruktorek nauki jazdy',
  ],
  fryzjer: [
    'fryzjera', 'fryzjerow', 'fryzjerzy', 'fryzjerem',
    'fryzjerka', 'fryzjerki', 'fryzjerek',
  ],
  'kierownik-budowy': [
    'kierownika budowy', 'kierownikow budowy', 'kierownicy budowy', 'kierownikiem budowy',
    'kierowniczka budowy', 'kierowniczki budowy', 'kierowniczek budowy',
  ],
  'agent-nieruchomosci': [
    'agenta nieruchomosci', 'agentow nieruchomosci', 'agenci nieruchomosci', 'agentem nieruchomosci',
    'posrednika nieruchomosci', 'posrednikow nieruchomosci', 'posrednicy nieruchomosci', 'posrednikiem nieruchomosci',
    'agentka nieruchomosci', 'agentki nieruchomosci', 'agentek nieruchomosci',
    'posredniczka nieruchomosci', 'posredniczki nieruchomosci', 'posredniczek nieruchomosci',
  ],
  kucharz: [
    'kucharza', 'kucharzy', 'kucharze', 'kucharzem',
    'kucharka', 'kucharki', 'kucharek',
  ],
  kelner: [
    'kelnera', 'kelnerow', 'kelnerzy', 'kelnerem',
    'kelnerka', 'kelnerki', 'kelnerek',
  ],
  stolarz: [
    'stolarza', 'stolarzy', 'stolarze', 'stolarzem',
  ],
  smieciarz: [
    'smieciarza', 'smieciarzy', 'smieciarze', 'smieciarzem',
  ],
  'przedstawiciel-handlowy': [
    'przedstawiciela handlowego', 'przedstawicieli handlowych', 'przedstawiciele handlowi', 'przedstawicielem handlowym',
    'przedstawicielka handlowa', 'przedstawicielki handlowej', 'przedstawicielek handlowych', 'przedstawicielki handlowe',
  ],
  magazynier: [
    'magazyniera', 'magazynierow', 'magazynierzy', 'magazynierem',
    'magazynierka', 'magazynierki', 'magazynierek',
  ],
  kasjer: [
    'kasjera', 'kasjerow', 'kasjerzy', 'kasjerem',
    'kasjerka', 'kasjerki', 'kasjerek',
  ],
  sprzedawca: [
    'sprzedawcy', 'sprzedawcow',
    'sprzedawczyni', 'sprzedawczyn', 'sprzedawczynie', 'sprzedawczynia',
  ],
  lesniczy: [
    'lesniczego', 'lesniczych', 'lesniczowie', 'lesniczym',
    'lesniczka', 'lesniczki', 'lesniczek',
  ],
  'trener-personalny': [
    'trenera personalnego', 'trenerow personalnych', 'trenerzy personalni', 'trenerem personalnym',
    'trenerka personalna', 'trenerki personalnej', 'trenerek personalnych', 'trenerki personalne',
  ],
  spedytor: [
    'spedytora', 'spedytorow', 'spedytorzy', 'spedytorem',
    'spedytorka', 'spedytorki', 'spedytorek',
  ],
  fotograf: [
    'fotografa', 'fotografow', 'fotografowie', 'fotograficy', 'fotografem',
    'fotografka', 'fotografki', 'fotografek',
  ],
  'technik-weterynarii': [
    'technika weterynarii', 'technikow weterynarii', 'technicy weterynarii', 'technikiem weterynarii',
    'techniczka weterynarii', 'techniczki weterynarii', 'techniczek weterynarii',
  ],
  cukiernik: [
    'cukiernika', 'cukiernikow', 'cukiernicy', 'cukiernikiem',
    'cukierniczka', 'cukierniczki', 'cukierniczek',
  ],
  grabarz: [
    'grabarza', 'grabarzy', 'grabarze', 'grabarzem',
  ],
  ochroniarz: [
    'ochroniarza', 'ochroniarzy', 'ochroniarze', 'ochroniarzem',
    'ochroniarka', 'ochroniarki', 'ochroniarek',
  ],
  'doradca-podatkowy': [
    'doradcy podatkowego', 'doradcow podatkowych', 'doradcy podatkowi', 'doradca podatkowym',
    'doradczyni podatkowa', 'doradczyni podatkowej', 'doradczyn podatkowych', 'doradczynie podatkowe', 'doradczynia podatkowa',
  ],
  'operator-zurawia': [
    'operatora zurawia', 'operatorow zurawia', 'operatorow zurawi', 'operatorzy zurawia', 'operatorzy zurawi', 'operatorem zurawia',
    'operatora dzwigu', 'operatorow dzwigu', 'operatorow dzwigow', 'operatorzy dzwigu', 'operatorzy dzwigow', 'operatorem dzwigu',
    'operatorka zurawia', 'operatorki zurawia', 'operatorek zurawia', 'operatorek zurawi',
    'operatorka dzwigu', 'operatorki dzwigu',
  ],
  'operator-wozka-widlowego': [
    'operatora wozka widlowego', 'operatorow wozka widlowego', 'operatorow wozkow widlowych',
    'operatorzy wozka widlowego', 'operatorzy wozkow widlowych', 'operatorem wozka widlowego',
    'operatora wozka', 'operatorow wozkow', 'operatorzy wozka', 'operatorzy wozkow', 'operatorem wozka',
    'wozkowego', 'wozkowych', 'wozkowi', 'wozkowym',
    'operatorka wozka widlowego', 'operatorki wozka widlowego', 'operatorek wozkow widlowych',
    'operatorka wozka', 'operatorki wozka',
  ],
  'diagnosta-samochodowy': [
    'diagnosty samochodowego', 'diagnostow samochodowych', 'diagnosci samochodowi', 'diagnosta samochodowym',
    'diagnostka samochodowa', 'diagnostki samochodowej', 'diagnostek samochodowych', 'diagnostki samochodowe',
  ],
  barman: [
    'barmana', 'barmanow', 'barmani', 'barmanem',
    'barmanka', 'barmanki', 'barmanek',
  ],
  'kierowca-karetki': [
    'kierowcy karetki', 'kierowcow karetki', 'kierowcow karetek', 'kierowcy karetek',
    'kierowczyni karetki', 'kierowczyn karetek', 'kierowczynie karetki', 'kierowczynia karetki',
  ],
  konduktor: [
    'konduktora', 'konduktorow', 'konduktorzy', 'konduktorem',
    'konduktorka', 'konduktorki', 'konduktorek',
  ],
  kosmetyczka: [
    'kosmetyczki', 'kosmetyczek',
  ],
  'stylistka-paznokci': [
    'stylistki paznokci', 'stylistek paznokci',
    'manikiurzystki', 'manikiurzystek',
    'manicurzystki', 'manicurzystek',
    'stylista paznokci', 'stylisty paznokci', 'stylistow paznokci', 'stylisci paznokci',
  ],
  masazysta: [
    'masazysty', 'masazystow', 'masazysci',
    'technika masazysty', 'technikow masazystow', 'technicy masazysci', 'technikiem masazysta',
    'masazystka', 'masazystki', 'masazystek',
  ],
  dekarz: [
    'dekarza', 'dekarzy', 'dekarze', 'dekarzem',
  ],
  brukarz: [
    'brukarza', 'brukarzy', 'brukarze', 'brukarzem',
  ],
  glazurnik: [
    'glazurnika', 'glazurnikow', 'glazurnicy', 'glazurnikiem',
  ],
  ciesla: [
    'ciesli', 'ciesle',
    'stolarza budowlanego', 'stolarzy budowlanych', 'stolarze budowlani', 'stolarzem budowlanym',
  ],
  malarz: [
    'malarza', 'malarzy', 'malarze', 'malarzem',
    'malarze budowlani', 'malarzem budowlanym',
  ],
  tynkarz: [
    'tynkarza', 'tynkarzy', 'tynkarze', 'tynkarzem',
  ],
  zbrojarz: [
    'zbrojarza', 'zbrojarzy', 'zbrojarze', 'zbrojarzem',
  ],
  'monter-konstrukcji-stalowych': [
    'montera konstrukcji stalowych', 'monterow konstrukcji stalowych', 'monterzy konstrukcji stalowych', 'monterem konstrukcji stalowych',
    'montera konstrukcji', 'monterow konstrukcji', 'monterzy konstrukcji', 'monterem konstrukcji',
    'monterka konstrukcji stalowych', 'monterki konstrukcji stalowych', 'monterek konstrukcji stalowych',
  ],
  'operator-cnc': [
    'operatora cnc', 'operatorow cnc', 'operatorzy cnc', 'operatorem cnc',
    'operatorka cnc', 'operatorki cnc', 'operatorek cnc',
  ],
};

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
  'przedstawiciel-handlowy': ['sales rep', 'field sales representative'],
  magazynier: ['warehouse worker', 'warehouse operative', 'warehouse clerk'],
  kasjer: ['cashier', 'checkout operator'],
  sprzedawca: ['shop assistant', 'retail sales assistant', 'sales assistant'],
  lesniczy: ['forester', 'forest ranger'],
  'trener-personalny': ['personal trainer', 'fitness trainer'],
  spedytor: ['forwarding agent'],
  fotograf: ['photographer'],
  'technik-weterynarii': ['veterinary technician', 'vet tech'],
  cukiernik: ['pastry chef', 'confectioner'],
  grabarz: ['gravedigger', 'grave digger'],
  ochroniarz: ['security officer'],
  'doradca-podatkowy': ['tax adviser', 'tax consultant'],
  'operator-zurawia': ['crane operator'],
  'operator-wozka-widlowego': ['forklift operator', 'forklift driver'],
  'diagnosta-samochodowy': ['vehicle inspector', 'car inspector'],
  barman: ['bartender'],
  'kierowca-karetki': ['ambulance driver'],
  konduktor: ['train conductor', 'ticket inspector'],
  kosmetyczka: ['beautician', 'esthetician', 'cosmetologist'],
  'stylistka-paznokci': ['nail technician', 'manicurist'],
  masazysta: ['massage therapist', 'masseur', 'masseuse'],
  dekarz: ['roofer'],
  brukarz: ['paver', 'paving worker'],
  glazurnik: ['tiler', 'tile setter'],
  ciesla: ['carpenter', 'construction carpenter'],
  malarz: ['house painter', 'building painter'],
  tynkarz: ['plasterer'],
  zbrojarz: ['steel fixer', 'rebar worker'],
  'monter-konstrukcji-stalowych': ['steel erector', 'structural steel erector'],
  'operator-cnc': ['cnc operator', 'cnc machinist'],
};
const FIRST_ALNUM_TOKEN = /[a-z0-9]+/;
const ALNUM_TOKENS_G = /[a-z0-9]+/g;

interface PhraseIndex {
  aliasList: { a: string; code: string }[];
  phraseCandidates: PhraseCandidate[];
  phraseSet: Set<string>;
  phraseCodes: Map<string, Set<string>>;
  multiWordPhrasesByLastWord: Map<string, string[]>;
  phraseCandidatesByFirstToken: Map<string, number[]>;
  phraseCandidateFallbackIndices: number[];
  maxPhraseWords: number;
}

let cachedPhraseIndex: PhraseIndex | null = null;

function getPhraseIndex(): PhraseIndex {
  if (cachedPhraseIndex) return cachedPhraseIndex;

  const aliasList: { a: string; code: string }[] = [];
  for (const [code, list] of Object.entries(ALIASES)) {
    for (const a of list) aliasList.push({ a: norm(a), code });
  }
  aliasList.sort((x, y) => y.a.length - x.a.length);

  const rawPhraseCandidates: PhraseCandidate[] = [];

  for (const u of UNIFORMED) {
    for (const p of [u.slug, u.name, ...(UNIFORMED_PHRASES[u.slug] ?? [])]) {
      rawPhraseCandidates.push({ phrase: norm(p), kind: 'statutory_uniformed', code: null, roleSlug: u.slug, priority: 3 });
    }
  }

  for (const o of OFFICIALS_LIVE) {
    for (const p of [o.slug, o.name, ...(OFFICIAL_PHRASES[o.slug] ?? [])]) {
      rawPhraseCandidates.push({ phrase: norm(p), kind: 'statutory_official', code: null, roleSlug: o.slug, priority: 3 });
    }
  }

  // Build (code, key) -> first matching role slug once over ROLES to avoid repeated norm() scans in ALIAS_LIST.
  const directRoleByCodeAndKey = new Map<string, string>();
  const registerDirectRoleKey = (code: string, key: string, slug: string) => {
    const lookupKey = `${code}\0${key}`;
    if (!directRoleByCodeAndKey.has(lookupKey)) {
      directRoleByCodeAndKey.set(lookupKey, slug);
    }
  };

  for (const r of ROLES) {
    const slugNorm = norm(r.slug);
    const nameNorm = norm(r.name);
    const qNorm = norm(r.q);
    registerDirectRoleKey(r.code, r.slug, r.slug);
    registerDirectRoleKey(r.code, nameNorm, r.slug);
    registerDirectRoleKey(r.code, qNorm, r.slug);
    for (const normalized of [slugNorm, nameNorm, qNorm]) {
      if (normalized) {
        rawPhraseCandidates.push({ phrase: normalized, kind: 'gus', code: r.code, roleSlug: r.slug, priority: 2 });
      }
    }
    for (const phrase of ROLE_PHRASES[r.slug] ?? []) {
      if (phrase) {
        rawPhraseCandidates.push({ phrase, kind: 'gus', code: r.code, roleSlug: r.slug, priority: 2, fromRolePhrases: true });
      }
    }
  }

  for (const entry of aliasList) {
    const synSlug = ROLE_SYNONYMS[entry.a] ?? null;
    const directRoleSlug = directRoleByCodeAndKey.get(`${entry.code}\0${entry.a}`);
    const roleSlug = directRoleSlug ?? (synSlug && rolesBySlug.get(synSlug)?.code === entry.code ? synSlug : null);
    rawPhraseCandidates.push({ phrase: entry.a, kind: 'gus', code: entry.code, roleSlug, priority: 1 });
  }

  for (const [slug, phrases] of Object.entries(ENGLISH_ROLES)) {
    const role = rolesBySlug.get(slug);
    if (!role) continue;
    for (const phrase of phrases) {
      rawPhraseCandidates.push({ phrase, kind: 'gus', code: role.code, roleSlug: slug, priority: 1, addedEnglish: true });
    }
  }

  // Longest matching phrase wins, as in the website search.
  // Deduplicate by (phrase, targetKey) after sorting so higher-priority and non-addedEnglish entries win.
  rawPhraseCandidates.sort((a, b) => b.phrase.length - a.phrase.length || b.priority - a.priority);
  const phraseCandidates: PhraseCandidate[] = [];
  const seenPhraseTarget = new Set<string>();
  for (const cand of rawPhraseCandidates) {
    const targetKey = cand.kind === 'gus' ? `gus:${cand.code}` : `${cand.kind}:${cand.roleSlug}`;
    const dedupeKey = `${cand.phrase}\0${targetKey}`;
    if (seenPhraseTarget.has(dedupeKey)) continue;
    seenPhraseTarget.add(dedupeKey);
    phraseCandidates.push(cand);
  }

  const phraseSet = new Set<string>();
  const phraseCodes = new Map<string, Set<string>>();
  const multiWordPhrasesByLastWord = new Map<string, string[]>();
  const phraseCandidatesByFirstToken = new Map<string, number[]>();
  const phraseCandidateFallbackIndices: number[] = [];
  let maxPhraseWords = 1;

  for (let i = 0; i < phraseCandidates.length; i++) {
    const { phrase, code } = phraseCandidates[i];
    if (code) {
      const codes = phraseCodes.get(phrase);
      if (codes) codes.add(code);
      else phraseCodes.set(phrase, new Set([code]));
    }
    if (!phraseSet.has(phrase)) {
      phraseSet.add(phrase);
      const words = phrase.split(' ').length;
      if (words > maxPhraseWords) maxPhraseWords = words;
      const lastSpace = phrase.lastIndexOf(' ');
      if (lastSpace >= 0) {
        const lastWord = phrase.slice(lastSpace + 1);
        const list = multiWordPhrasesByLastWord.get(lastWord);
        if (list) list.push(phrase);
        else multiWordPhrasesByLastWord.set(lastWord, [phrase]);
      }
    }
    const firstToken = FIRST_ALNUM_TOKEN.exec(phrase)?.[0];
    if (!firstToken) {
      phraseCandidateFallbackIndices.push(i);
      continue;
    }
    const bucket = phraseCandidatesByFirstToken.get(firstToken);
    if (bucket) bucket.push(i);
    else phraseCandidatesByFirstToken.set(firstToken, [i]);
  }

  cachedPhraseIndex = {
    aliasList,
    phraseCandidates,
    phraseSet,
    phraseCodes,
    multiWordPhrasesByLastWord,
    phraseCandidatesByFirstToken,
    phraseCandidateFallbackIndices,
    maxPhraseWords,
  };
  return cachedPhraseIndex;
}

function startsWithPhrase(text: string): boolean {
  if (!text) return false;
  const { maxPhraseWords, phraseSet } = getPhraseIndex();
  let end = -1;
  for (let count = 0; count < maxPhraseWords; count++) {
    end = text.indexOf(' ', end + 1);
    if (end < 0) return phraseSet.has(text);
    if (phraseSet.has(text.slice(0, end))) return true;
  }
  return false;
}

function endsWithPhrase(text: string, followingText = ''): boolean {
  if (!text) return false;
  const { maxPhraseWords, phraseSet, phraseCodes } = getPhraseIndex();
  let start = text.length;
  for (let count = 0; count < maxPhraseWords; count++) {
    if (start <= 0) return false;
    start = text.lastIndexOf(' ', start - 1);
    const suffix = start < 0 ? text : text.slice(start + 1);
    const beforeSuffix = start < 0 ? '' : text.slice(0, start);
    const disqualifiedStatutory = isStatutoryDisqualified(suffix, beforeSuffix, followingText);
    if (phraseSet.has(suffix) && (!disqualifiedStatutory || phraseCodes.has(suffix))) return true;
    if (start < 0) return false;
  }
  return false;
}

function endsWithPhraseCodes(text: string): Set<string> {
  const codes = new Set<string>();
  if (!text) return codes;
  const { maxPhraseWords, phraseCodes } = getPhraseIndex();
  let start = text.length;
  for (let count = 0; count < maxPhraseWords; count++) {
    if (start <= 0) break;
    start = text.lastIndexOf(' ', start - 1);
    const suffix = start < 0 ? text : text.slice(start + 1);
    const matched = phraseCodes.get(suffix);
    if (matched) {
      for (const code of matched) codes.add(code);
    }
    if (start < 0) break;
  }
  return codes;
}

function matchesMultiWordPhraseEndingWith(text: string, suffix: string, normalizedText?: string): boolean {
  if (!suffix) return false;
  const lastSpace = suffix.lastIndexOf(' ');
  const tailKey = lastSpace < 0 ? suffix : suffix.slice(lastSpace + 1);
  const candidates = getPhraseIndex().multiWordPhrasesByLastWord.get(tailKey);
  if (!candidates) return false;
  const normalized = normalizedText ?? norm(text);
  const tailWithSpace = ' ' + suffix;
  const queryPrefixWords = normalized.endsWith(tailWithSpace)
    ? normalized.slice(0, -tailWithSpace.length).split(' ')
    : null;
  return candidates.some((phrase) => {
    if (!phrase.endsWith(tailWithSpace)) return false;
    if (hasWord(normalized, phrase)) return true;
    if (!queryPrefixWords) return false;
    const phrasePrefixWords = phrase.slice(0, -tailWithSpace.length).split(' ');
    if (queryPrefixWords.length < phrasePrefixWords.length) return false;
    const offset = queryPrefixWords.length - phrasePrefixWords.length;
    return phrasePrefixWords.every((pw, i) => near(queryPrefixWords[offset + i], pw) > 0);
  });
}

function matchingPhraseCandidates(text: string): PhraseCandidate[] {
  const {
    phraseCandidates,
    phraseCandidatesByFirstToken,
    phraseCandidateFallbackIndices,
  } = getPhraseIndex();
  const candidateIndices: number[] = [...phraseCandidateFallbackIndices];
  const seenTokens = new Set<string>();
  for (const match of text.matchAll(ALNUM_TOKENS_G)) {
    const token = match[0];
    if (seenTokens.has(token)) continue;
    seenTokens.add(token);
    const bucket = phraseCandidatesByFirstToken.get(token);
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) candidateIndices.push(bucket[i]);
    }
  }
  if (candidateIndices.length > 1) candidateIndices.sort((a, b) => a - b);
  const matched: PhraseCandidate[] = [];
  for (let i = 0; i < candidateIndices.length; i++) {
    const cand = phraseCandidates[candidateIndices[i]];
    if (hasWord(text, cand.phrase)) matched.push(cand);
  }
  return matched;
}

let cachedKnownAliasSlugs: Set<string> | null = null;

function getKnownAliasSlugs(): Set<string> {
  if (cachedKnownAliasSlugs) return cachedKnownAliasSlugs;
  const known = new Set<string>();
  for (const candidate of getPhraseIndex().phraseCandidates) {
    const aliasSlug = slugifyNormalized(candidate.phrase);
    if (aliasSlug) known.add(aliasSlug);
  }
  for (const synonym of Object.keys(ROLE_SYNONYMS)) {
    const aliasSlug = slugifyNormalized(synonym);
    if (aliasSlug) known.add(aliasSlug);
  }
  cachedKnownAliasSlugs = known;
  return known;
}

export const LEVELS: Record<LevelKey, { n: string; lo: number; mid: number; hi: number }> = {
  typical: { n: 'Typical', lo: 25, mid: 50, hi: 75 },
  junior: { n: 'Junior', lo: 10, mid: 25, hi: 40 },
  mid: { n: 'Mid-level', lo: 30, mid: 45, hi: 60 },
  senior: { n: 'Senior', lo: 50, mid: 65, hi: 80 },
  lead: { n: 'Lead', lo: 70, mid: 80, hi: 90 },
};

const ELDERLY_PERSON_NOUN =
  '(?:osob(?:a|y|ie|e|o)|pan(?:a|u|em|ie|ia|i)?|kobiet(?:a|y|e|o)|kobiecie|czlowiek(?:a|owi|iem|u)?|malzenstw(?:o|a|u|em|ie))';
const SENIOR_STARSZ_RX = `(?<!\\b${ELDERLY_PERSON_NOUN} )starsz(?:y|a|ej|ego)(?! ${ELDERLY_PERSON_NOUN}\\b)`;
const STAFF_LEAD_ROLE =
  '(?:engineer(?:a|em|ow)?|developer(?:a|em|ow)?|programist(?:a|y|e|ow)|inzynier(?:a|em|owie|ow)?|architect(?:a|em|ow)?|architekt(?:a|em|ow)?|designer(?:a|em|ow)?|projektant(?:a|ki|em|ow)?|scientist|researcher|tester(?:a|em|ow)?|sre|devops|mlops|qa|product manager|program manager)';
const LEAD_STAFF_RX = `staff(?=\\+?(?: [a-z0-9+#.&/-]+){0,2} ${STAFF_LEAD_ROLE}\\b)`;

const LEVEL_RX: [LevelKey, RegExp][] = [
  ['lead', new RegExp(`\\b(lead|leader|principal|${LEAD_STAFF_RX}|ekspert|ekspertka|ekspertki|expert|glowny|glowna|glownej|glownego|naczelny|naczelna|naczelnej|naczelnego)\\b`)],
  ['senior', new RegExp(`\\b(senior|sr|${SENIOR_STARSZ_RX}|doswiadczony|doswiadczona|doswiadczonej|doswiadczonego)\\b`)],
  ['junior', new RegExp(`\\b(junior|jr|mlodszy|mlodsza|mlodszej|mlodszego|poczatkujacy|poczatkujaca|entry[ -]level|${SHARED_WORK_STEMS.internship}ysta|${SHARED_WORK_STEMS.internship}ystka|${SHARED_WORK_STEMS.internship}|intern|internship|trainee|praktykant|praktykantka|praktykantki|absolwent|absolwentka|absolwentki)\\b`)],
  ['mid', /\b(mid|regular|samodzielny|samodzielna|samodzielnej|samodzielnego)\b/],
];
// Title words that carry no level but still must not be read as an unknown work place ("lekarz asystent", "nurse staff").
const NON_PLACE_TITLE_WORD_RX = /\b(?:staff|asystent)\b/;
const isLevelOrTitleWord = (key: string): boolean =>
  LEVEL_RX.some(([, pattern]) => pattern.test(key)) || NON_PLACE_TITLE_WORD_RX.test(key);
const LEVEL_STRIP_RX = new RegExp(LEVEL_RX.map(([, rx]) => rx.source).join('|'), 'g');
const CODE_LABEL_STRIP_RX = /\b(?:kod(?:u)?|grup(?:a|y|ie)|gus|kzis|code|group|zawod(?:u|owa|owej))\b/g;
const AMOUNT_CUE_RX = /\b(?:brutto|netto|gross|net|na rek[ei]|na rece|na rok|miesieczn\w*|monthly|per month|m-c|msc|roczn\w*|yearly|annually|annual|per year)\b/;
const PAY_WORDING_RX = /\b(?:pensj\w*|wynagrodzen\w*|zarobk\w*|plac[aeoy]|zarabia|sredni\w*|przecietn\w*|median\w*|pay|earnings|wages?|salar(?:y|ies)|average|mean)\b/;

const CITIES: Record<string, string[]> = {
  warszawa: ['warszawa', 'warszawie', 'warszawy', 'warsaw', 'piaseczno', 'piasecznie', 'piaseczna', 'pruszkow', 'pruszkowie', 'pruszkowa', 'legionowo', 'legionowie', 'legionowa', 'otwock', 'otwocku', 'otwocka', 'grodzisk mazowiecki', 'grodzisku mazowieckim', 'grodziska mazowieckiego'],
  'mazowieckie-reg': ['radom', 'radomiu', 'radomia', 'plock', 'plocku', 'plocka', 'siedlce', 'siedlcach', 'siedlec', 'ostroleka', 'ostrolece', 'ostroleki', 'ciechanow', 'ciechanowie', 'ciechanowa'],
  'małopolskie': ['krakow', 'krakowie', 'krakowa', 'cracow', 'tarnow', 'tarnowie', 'tarnowa', 'nowy sacz', 'nowym saczu', 'nowego sacza', 'malopolskie'],
  'dolnośląskie': ['wroclaw', 'wroclawiu', 'wroclawia', 'legnica', 'legnicy', 'walbrzych', 'walbrzychu', 'walbrzycha', 'jelenia gora', 'jeleniej gorze', 'jeleniej gory', 'sroda slaska', 'srodzie slaskiej', 'srody slaskiej', 'dolnoslaskie'],
  wielkopolskie: ['poznan', 'poznaniu', 'poznania', 'kalisz', 'kaliszu', 'kalisza', 'konin', 'koninie', 'konina', 'pila', 'pile', 'leszno', 'lesznie', 'leszna', 'tarnowo podgorne', 'tarnowie podgornym', 'tarnowa podgornego', 'wielkopolskie'],
  pomorskie: ['gdansk', 'gdansku', 'gdanska', 'gdynia', 'gdyni', 'sopot', 'sopocie', 'sopotu', 'tricity', 'tri-city', 'slupsk', 'slupsku', 'slupska', 'pomorskie'],
  'łódzkie': ['lodz', 'lodzi', 'piotrkow', 'piotrkowie', 'piotrkowa', 'pabianice', 'pabianicach', 'pabianic', 'lodzkie'],
  'śląskie': ['katowice', 'katowicach', 'katowic', 'gliwice', 'gliwicach', 'gliwic', 'zabrze', 'zabrzu', 'zabrza', 'bytom', 'bytomiu', 'bytomia', 'sosnowiec', 'sosnowcu', 'sosnowca', 'tychy', 'tychach', 'tychow', 'bielsko-biala', 'bielsku-bialej', 'bielska-bialej', 'bielsko', 'bielsku', 'bielska', 'rybnik', 'rybniku', 'rybnika', 'czestochowa', 'czestochowie', 'czestochowy', 'slaskie'],
  lubelskie: ['lublin', 'lublinie', 'lublina', 'zamosc', 'zamosciu', 'zamoscia', 'chelm', 'chelmie', 'chelma', 'opole lubelskie', 'opolu lubelskim', 'opola lubelskiego', 'lubelskie'],
  podlaskie: ['bialystok', 'bialymstoku', 'bialegostoku', 'suwalki', 'suwalkach', 'suwalk', 'lomza', 'lomzy', 'bielsk podlaski', 'bielsku podlaskim', 'bielska podlaskiego', 'podlaskie'],
  podkarpackie: ['rzeszow', 'rzeszowie', 'rzeszowa', 'przemysl', 'przemyslu', 'przemysla', 'krosno', 'krosnie', 'mielec', 'mielcu', 'mielca', 'podkarpackie'],
  zachodniopomorskie: ['szczecin', 'szczecinie', 'szczecina', 'koszalin', 'koszalinie', 'koszalina', 'kalisz pomorski', 'kaliszu pomorskim', 'kalisza pomorskiego', 'zachodniopomorskie'],
  'kujawsko-pomorskie': ['bydgoszcz', 'bydgoszczy', 'torun', 'toruniu', 'torunia', 'wloclawek', 'wloclawku', 'wloclawka', 'grudziadz', 'grudziadzu', 'grudziadza', 'piotrkow kujawski', 'piotrkowie kujawskim', 'piotrkowa kujawskiego', 'kujawsko-pomorskie'],
  'świętokrzyskie': ['kielce', 'kielcach', 'kielc', 'swietokrzyskie'],
  'warmińsko-mazurskie': ['olsztyn', 'olsztynie', 'olsztyna', 'elblag', 'elblagu', 'elblaga', 'warminsko-mazurskie'],
  opolskie: ['opole', 'opolu', 'opola', 'opolskie'],
  lubuskie: ['zielona gora', 'zielonej gorze', 'zielonej gory', 'gorzow', 'gorzowie', 'gorzowa', 'gorzow wielkopolski', 'gorzowie wielkopolskim', 'gorzowa wielkopolskiego', 'krosno odrzanskie', 'krosnie odrzanskim', 'krosna odrzanskiego', 'bytom odrzanski', 'bytomiu odrzanskim', 'bytomia odrzanskiego', 'lubuskie'],
};

const ENGLISH_REGIONS = [
  ['kuyavian-pomeranian', 'kujawsko-pomorskie'],
  ['kuyavia-pomerania', 'kujawsko-pomorskie'],
  ['kuyavia and pomerania', 'kujawsko-pomorskie'],
  ['warmian-masurian', 'warmińsko-mazurskie'],
  ['warmia-masuria', 'warmińsko-mazurskie'],
  ['warmia and masuria', 'warmińsko-mazurskie'],
  ['west pomeranian', 'zachodniopomorskie'],
  ['west pomerania', 'zachodniopomorskie'],
  ['lower silesian', 'dolnośląskie'],
  ['lower silesia', 'dolnośląskie'],
  ['upper silesian', 'śląskie'],
  ['upper silesia', 'śląskie'],
  ['greater poland', 'wielkopolskie'],
  ['lesser poland', 'małopolskie'],
  ['subcarpathian', 'podkarpackie'],
  ['subcarpathia', 'podkarpackie'],
  ['holy cross', 'świętokrzyskie'],
  ['pomeranian', 'pomorskie'],
  ['pomerania', 'pomorskie'],
  ['silesian', 'śląskie'],
  ['silesia', 'śląskie'],
  ['lubusz', 'lubuskie'],
] as const; // More specific phrases precede their overlapping aliases.

function withSpacedVariant([alias, slug]: readonly [string, string]): [string, string][] {
  return alias.includes('-')
    ? [[alias, slug], [alias.replace(/-/g, ' '), slug]]
    : [[alias, slug]];
}

const MACRO_REGION_ALIASES: [string, string][] = [
  ['malopolska', 'małopolskie'],
  ['malopolsce', 'małopolskie'],
  ['malopolski', 'małopolskie'],
  ['dolny slask', 'dolnośląskie'],
  ['dolnym slasku', 'dolnośląskie'],
  ['dolnego slaska', 'dolnośląskie'],
  ['gorny slask', 'śląskie'],
  ['gornym slasku', 'śląskie'],
  ['gornego slaska', 'śląskie'],
  ['wielkopolska', 'wielkopolskie'],
  ['wielkopolsce', 'wielkopolskie'],
  ['wielkopolski', 'wielkopolskie'],
  ['trojmiasto', 'pomorskie'],
  ['trojmiescie', 'pomorskie'],
  ['trojmiasta', 'pomorskie'],
  ['pomorze', 'pomorskie'],
  ['pomorzu', 'pomorskie'],
  ['pomorza', 'pomorskie'],
  ['slask', 'śląskie'],
  ['slasku', 'śląskie'],
  ['slaska', 'śląskie'],
  ['lubelszczyzna', 'lubelskie'],
  ['lubelszczyznie', 'lubelskie'],
  ['lubelszczyzny', 'lubelskie'],
  ['podlasie', 'podlaskie'],
  ['podlasiu', 'podlaskie'],
  ['podlasia', 'podlaskie'],
  ['podkarpacie', 'podkarpackie'],
  ['podkarpaciu', 'podkarpackie'],
  ['podkarpacia', 'podkarpackie'],
  ['pomorze zachodnie', 'zachodniopomorskie'],
  ['pomorzu zachodnim', 'zachodniopomorskie'],
  ['pomorza zachodniego', 'zachodniopomorskie'],
  ['warmia i mazury', 'warmińsko-mazurskie'],
  ['warmii i mazurach', 'warmińsko-mazurskie'],
  ['warmii i mazur', 'warmińsko-mazurskie'],
  ['slask opolski', 'opolskie'],
  ['slasku opolskim', 'opolskie'],
  ['slaska opolskiego', 'opolskie'],
];
const WORD_CHAR = /[a-z0-9_]/;
const REGION_TOKEN_G = /[a-z0-9]+/g;

interface RegionIndex {
  normalizedRegionSlugs: Map<string, string>;
  regionQualifierPhrases: Set<string>;
  regionAliases: Map<string, string>;
  regionByFirst: Map<string, string[]>;
  maxRegionWords: number;
  locationNames: Map<string, string>;
  cityWords: Set<string>;
}

let cachedRegionIndex: RegionIndex | null = null;

function getRegionIndex(): RegionIndex {
  if (cachedRegionIndex) return cachedRegionIndex;

  const normalizedRegionSlugs = new Map<string, string>();
  for (const [slug, r] of Object.entries(GUS_REGIONS)) {
    const normSlug = norm(slug);
    if (!normalizedRegionSlugs.has(normSlug)) normalizedRegionSlugs.set(normSlug, slug);
    const normName = norm(r.n);
    if (!normalizedRegionSlugs.has(normName)) normalizedRegionSlugs.set(normName, slug);
  }

  const voivodeships = Object.keys(gus.regions).filter((slug) => slug.endsWith('ie'));
  const voivodeshipAliases: [string, string][] = voivodeships.flatMap((slug) => {
    const name = norm(slug);
    const stem = name.slice(0, -1);
    return [name, `${stem}m`, `${stem}ego`, `${name}m`].map((alias) => [alias, slug] as [string, string]);
  });
  const mazoviaAliases: [string, string][] = ['mazowsze', 'mazowszu', 'mazowsza', 'masovia', 'mazovia', 'masovian', 'mazovian']
    .map((alias) => [alias, 'mazowieckie'] as [string, string]);
  const warsawDistrictAliases: [string, string][] = [
    'praga-polnoc',
    'pradze-polnoc',
    'pragi-polnoc',
    'praga-poludnie',
    'pradze-poludnie',
    'pragi-poludnie',
  ].map((alias) => [alias, 'warszawa'] as [string, string]);

  const regionQualifierPhrases = new Set(
    [
      ...voivodeshipAliases,
      ...ENGLISH_REGIONS,
      ...mazoviaAliases,
      ...warsawDistrictAliases,
      ['mazowieckie-reg', 'mazowieckie-reg'] as const,
      ...MACRO_REGION_ALIASES,
    ].flatMap(withSpacedVariant).map(([alias]) => alias),
  );
  const regionAliases = new Map(
    [
      ...Object.entries(CITIES).flatMap(([slug, aliases]) => aliases.map((alias) => [alias, slug] as const)),
      ...ENGLISH_REGIONS,
      ...voivodeshipAliases,
      ...mazoviaAliases,
      ...warsawDistrictAliases,
      ...MACRO_REGION_ALIASES,
      ['mazowieckie-reg', 'mazowieckie-reg'] as const,
      ...['polska', 'polsce', 'polski', 'poland'].map((alias) => [alias, 'polska'] as const),
    ].flatMap(withSpacedVariant),
  );
  const regionByFirst = new Map<string, string[]>();
  let maxRegionWords = 1;
  for (const alias of regionAliases.keys()) {
    const words = alias.split(' ').length;
    if (words > maxRegionWords) maxRegionWords = words;
    const firstToken = FIRST_ALNUM_TOKEN.exec(alias)?.[0];
    if (!firstToken) continue;
    const bucket = regionByFirst.get(firstToken);
    if (bucket) bucket.push(alias);
    else regionByFirst.set(firstToken, [alias]);
  }
  for (const bucket of regionByFirst.values()) {
    bucket.sort((a, b) => b.length - a.length);
  }

  const locationNames = new Map(([
    ['Warszawa', ['warszawa', 'warszawie', 'warszawy', 'warsaw']],
    ['Kraków', ['krakow', 'krakowie', 'krakowa', 'cracow']],
    ['Gdańsk', ['gdansk', 'gdansku', 'gdanska']],
    ['Gdynia', ['gdynia', 'gdyni']],
    ['Wrocław', ['wroclaw', 'wroclawiu', 'wroclawia']],
    ['Łódź', ['lodz', 'lodzi']],
    ['Poznań', ['poznan', 'poznaniu', 'poznania']],
    ['Szczecin', ['szczecin', 'szczecinie', 'szczecina']],
    ['Polska', ['polska', 'polsce', 'polski', 'poland']],
  ] as const).flatMap(([name, aliases]) => [...aliases].map((alias) => [alias, name] as [string, string])));

  const cityWords = new Set([
    ...Object.values(CITIES).flat().join(' ').split(' '),
    ...warsawDistrictAliases.flatMap(withSpacedVariant).map(([alias]) => alias).join(' ').split(' '),
    ...MACRO_REGION_ALIASES.map(([alias]) => alias).join(' ').split(' '),
    'polska', 'polsce', 'polski', 'polskie', 'polskiego', 'poland', 'polish',
  ]);

  cachedRegionIndex = {
    normalizedRegionSlugs,
    regionQualifierPhrases,
    regionAliases,
    regionByFirst,
    maxRegionWords,
    locationNames,
    cityWords,
  };
  return cachedRegionIndex;
}

const FOREIGN_PLACES = [
  ['Berlin', /\bberlin(?:ie|a|em|owi)?\b/g],
  ['Germany', /\b(?:niemcy|niemiec|niemczech|niemcom|niemcami|germany|deutschland|rfn)\b/g],
  ['Czechia', /\b(?:czechy|czechach|czechami|czechom|czechia|czech republic|(?:republik(?:a|i|e)|republice) czesk(?:a|iej)|cesko|ceske republice)\b/g],
  ['Prague', /\b(?:prag(?:a|i|e|ue)|pradze|praha)\b/g],
  ['United Kingdom', /\b(?:wielk(?:a|iej) brytani(?:a|i|e)|angli(?:a|i|e)|united kingdom|great britain|england|uk)\b/g],
  ['London', /\b(?:london|londyn(?:ie|u|em)?)\b/g],
  ['United States', /\b(?:usa|united states|stan(?:y|ach|ow) zjednoczon(?:e|ych))\b/g],
  ['Japan', /\b(?:japoni(?:a|i|e)|japan)\b/g],
  ['Canada', /\b(?:kanad(?:a|y|e)|kanadzie|canada)\b/g],
  ['Chile', /\bchile\b/g],
  ['France', /\b(?:francj(?:a|i|e)|france)\b/g],
  ['Netherlands', /\b(?:holandi(?:a|i|e)|niderland(?:y|ach|ow)|(?:the )?netherlands)\b/g],
  ['Austria', /\b(?:austri(?:a|i|e))\b/g],
  ['Slovakia', /\b(?:slowacj(?:a|i|e)|slovakia)\b/g],
  ['Ukraine', /\b(?:ukrain(?:a|ie|y|e)|ukraine)\b/g],
  ['Spain', /\b(?:hiszpani(?:a|i|e)|spain)\b/g],
  ['Switzerland', /\b(?:szwajcari(?:a|i|e)|switzerland)\b/g],
  ['Norway', /\b(?:norwegi(?:a|i|e)|norway)\b/g],
  ['Sweden', /\b(?:szwecj(?:a|i|e)|sweden)\b/g],
  ['Belgium', /\b(?:belgi(?:a|i|e)|belgium)\b/g],
  ['Ireland', /\b(?:irlandi(?:a|i|e)|ireland)\b/g],
  ['Denmark', /\b(?:dani(?:a|i|e)|denmark)\b/g],
  ['Munich', /\b(?:monachium|munich|munchen)\b/g],
  ['Hamburg', /\bhamburg(?:u|iem)?\b/g],
  ['Frankfurt', /\bfrankfur(?:t(?:u|em|owi)?|cie)\b/g],
  ['Paris', /\b(?:paryz(?:u|em)?|paris)\b/g],
  ['Amsterdam', /\bamsterdam(?:ie|u|em|owi)?\b/g],
  ['Tokyo', /\b(?:tokyo|tokio)\b/g],
  ['Dublin', /\bdublin(?:ie|a|em|owi)?\b/g],
  ['Zurich', /\b(?:zurich|zurych(?:u|em|owi)?)\b/g],
  ['Vienna', /\b(?:vienna|wien|wieden|wiedni(?:u|a|em|owi))\b/g],
  ['Brussels', /\b(?:brussels|bruksel(?:a|i|e))\b/g],
  ['Madrid', /\b(?:madrid|madryt(?:u|em|owi)?|madrycie)\b/g],
  ['Barcelona', /\bbarcelon(?:a|y|e|ie)\b/g],
  ['Rome', /\b(?:rome|rzym(?:ie|u|em|owi)?)\b/g],
  ['Milan', /\b(?:milan|milano|mediolan(?:ie|u|em)?)\b/g],
  ['Stockholm', /\b(?:stockholm|sztokholm(?:ie|u|em)?)\b/g],
  ['Oslo', /\boslo\b/g],
  ['Copenhagen', /\b(?:copenhagen|kopenhag(?:a|i|e)|kopenhadze)\b/g],
  ['New York', /\b(?:new york|now(?:y|ym|ego) jork(?:u|iem)?)\b/g],
  ['Outside Poland', /\b(?:zagranic(?:a|e|y)|za granic(?:a|e)|abroad|outside poland)\b/g],
] as const;

let cachedForeignPlacesAny: RegExp | null = null;
function getForeignPlacesAny(): RegExp {
  return (cachedForeignPlacesAny ??= new RegExp(
    FOREIGN_PLACES.map(([, pattern]) => `(?:${pattern.source})`).join('|'),
  ));
}

function isEmployerPlace(prefix: string): boolean {
  const trimmed = prefix.trimEnd();
  return /\b(?:firm(?:a|y|ie|e)|pracodawc(?:a|y|e)|klient(?:a|em|owi)?|company|employer|client) (?:z|ze|from|based in|z siedziba w)$/.test(trimmed)
    || /\b(?:employer|client|pracodawc(?:a|y|e)) (?:we?|in)$/.test(trimmed)
    || /\b(?:siedzib(?:a|y|ie)(?: (?:firmy|pracodawcy|klienta))?|headquarters) (?:we?|in)$/.test(trimmed);
}

function findForeignPlaces(query: string): string[] {
  if (!getForeignPlacesAny().test(query)) return [];
  const hits = FOREIGN_PLACES.flatMap(([label, pattern]) => [...query.matchAll(pattern)].flatMap((match) => {
    const before = query.slice(0, match.index);
    const after = query.slice(match.index + match[0].length);
    // Employer or client origin is not the employee's place of work.
    if (isEmployerPlace(before)) return [];
    // Praga can mean a Warsaw district. Explicit Polish village names also take precedence.
    if (label === 'Prague' && /^(?:prag[aei]|pradze)$/.test(match[0])
      && (/(?:\bwarszawa[- ]|\bna )$/.test(before) || /^ (?:w warszawie|warszawa)\b/.test(after))) return [];
    // Polish culinary "dania"/"danie" (dishes/dish) is not Denmark.
    if (label === 'Denmark' && /^dani[ae]$/.test(match[0])
      && (/\b(?:zimne|gorace|cieple|glowne|obiadowe|gotowe|pierwsze|drugie|wydawanie|przygotowywanie|serwowanie|karta) $/.test(before)
        || /^ (?:dnia|gorace|zimne|cieple|glowne|obiadowe|gotowe|a la carte|na wynos|z grilla|z pieca|kuchni|wegetarianskie|weganskie)\b/.test(after))) return [];
    if (/(?:^| )(?:wies|wsi|miejscowosci|miejscowosc|gminie|gmina|powiecie|nowy|nowym|stary|starym) $/.test(before)
      || /^[- ](?:polnoc|poludnie)\b/.test(after)) return [];
    return [{ label, index: match.index }];
  }));
  return [...new Set(hits.sort((a, b) => a.index - b.index).map(({ label }) => label))];
}

interface RequestedLocation {
  name: string;
  region: string;
}

function matchedLocations(query: string) {
  const { regionByFirst, locationNames, regionAliases } = getRegionIndex();
  const scope = matchMazoviaScope(query);
  const scopeStart = scope?.match.index ?? -1;
  const scopeEnd = scopeStart + (scope?.match[0].length ?? 0);
  const unmappedSpans = unmappedMultiwordPlaceSpans(query);
  const locations: { name: string; region: string; phrase: string; index: number }[] = [];
  let cursor = 0;
  REGION_TOKEN_G.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = REGION_TOKEN_G.exec(query)) !== null) {
    const index = match.index;
    if (index < cursor) continue;
    if (index > 0 && WORD_CHAR.test(query[index - 1])) continue;
    const candidates = regionByFirst.get(match[0]);
    if (!candidates) continue;
    for (let i = 0; i < candidates.length; i++) {
      const phrase = candidates[i];
      const end = index + phrase.length;
      if (!query.startsWith(phrase, index)) continue;
      if (end < query.length && WORD_CHAR.test(query[end])) continue;
      if ((phrase === 'pile' || phrase === 'krosnie') && /(?:^|\s)(?:na|przy)\s$/.test(query.slice(0, index))) continue;
      cursor = end;
      const inUnmapped = unmappedSpans.some(({ start, end: spanEnd }) => index < spanEnd && end > start);
      if (!inUnmapped && (end <= scopeStart || index >= scopeEnd) && !isEmployerPlace(query.slice(0, index))) {
        locations.push({
          name: locationNames.get(phrase) ?? phrase,
          region: regionAliases.get(phrase)!,
          phrase,
          index,
        });
      }
      break;
    }
  }
  if (scope?.region) {
    locations.push({ name: scope.name, region: scope.region, phrase: scope.match[0], index: scopeStart });
    locations.sort((a, b) => a.index - b.index);
  }
  return locations;
}

function startsWithLocation(key: string): boolean {
  if (!key) return false;
  if (unmappedMultiwordPlaceSpans(key).some(({ start }) => start === 0)) return false;
  const { regionAliases, maxRegionWords } = getRegionIndex();
  if (regionAliases.has(key)) return true;
  const scope = matchMazoviaScope(key);
  if (scope) {
    if (scope.region && scope.match.index === 0) return true;
    return matchedLocations(key).some(({ index }) => index === 0);
  }
  let end = -1;
  for (let count = 0; count < maxRegionWords; count++) {
    end = key.indexOf(' ', end + 1);
    const head = end < 0 ? key : key.slice(0, end);
    if (regionAliases.has(head)) return true;
    if (/[+#.&/-]/.test(head)) {
      return matchedLocations(key).some(({ index }) => index === 0);
    }
    if (end < 0) return false;
  }
  return false;
}

function endsWithLocation(prefix: string): boolean {
  if (!prefix) return false;
  if (unmappedMultiwordPlaceSpans(prefix).some(({ end }) => end === prefix.length)) return false;
  const { regionAliases, maxRegionWords } = getRegionIndex();
  const scope = matchMazoviaScope(prefix);
  if (scope) {
    if (scope.region && scope.match.index + scope.match[0].length === prefix.length) return true;
    return matchedLocations(prefix).some(({ phrase }) => prefix.endsWith(phrase));
  }
  let start = prefix.length;
  let matchedStart: number | null = null;
  for (let count = 0; count < maxRegionWords; count++) {
    if (start <= 0) break;
    start = prefix.lastIndexOf(' ', start - 1);
    const tail = start < 0 ? prefix : prefix.slice(start + 1);
    if (regionAliases.has(tail)) {
      matchedStart = start;
    } else if (/[+#.&/-]/.test(tail)) {
      return matchedLocations(prefix).some(({ phrase }) => prefix.endsWith(phrase));
    }
    if (start < 0) break;
  }
  if (matchedStart === null) return false;
  if (!isEmployerPlace(matchedStart < 0 ? '' : prefix.slice(0, matchedStart + 1))) return true;
  return matchedLocations(prefix).some(({ phrase }) => prefix.endsWith(phrase));
}

function employerTail(raw: string, end: number): string {
  // isEmployerPlace only matches anchored phrases (< 45 chars) at the end of the prefix.
  const collapsed = raw.slice(0, end).replace(/\s+/g, ' ');
  if (collapsed.length <= 80) return norm(collapsed);
  const cut = collapsed.lastIndexOf(' ', collapsed.length - 80);
  return norm(collapsed.slice(cut < 0 ? 0 : cut + 1));
}

function rawSpansForMatches(
  rawQuery: string,
  normQuery: string,
  matches: ReturnType<typeof matchedLocations>,
): { start: number; end: number }[] | null {
  if (matches.length === 0) return [];
  if (!rawQuery) return null;
  let out = '';
  const normStarts: number[] = [];
  const normEnds: number[] = [];
  let prevAlnum = false;
  let pendingSpace = false;
  let pendingSpaceStart = 0;
  let pendingSpaceEnd = 0;
  let pendingDot = false;
  let pendingDotStart = 0;
  let pendingDotEnd = 0;
  let pendingDash = false;
  let pendingDashStart = 0;
  let pendingDashEnd = 0;

  const extendLast = (end: number) => {
    if (pendingDash) pendingDashEnd = end;
    else if (pendingDot) pendingDotEnd = end;
    else if (pendingSpace) pendingSpaceEnd = end;
    else if (normEnds.length > 0) normEnds[normEnds.length - 1] = end;
  };

  const flushSpace = () => {
    if (pendingSpace) {
      out += ' ';
      normStarts.push(pendingSpaceStart);
      normEnds.push(pendingSpaceEnd);
      pendingSpace = false;
    }
  };

  const flushDot = () => {
    if (pendingDot) {
      flushSpace();
      out += '.';
      normStarts.push(pendingDotStart);
      normEnds.push(pendingDotEnd);
      pendingDot = false;
    }
  };

  const pushSpace = (start: number, end: number) => {
    pendingDot = false;
    if (out.length > 0) {
      if (!pendingSpace) pendingSpaceStart = start;
      pendingSpace = true;
      pendingSpaceEnd = end;
    }
    prevAlnum = false;
  };

  const pushNormalizedCode = (code: number, start: number, end: number) => {
    const isAlnum = (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
    if (pendingDash) {
      const dashStart = pendingDashStart;
      const dashEnd = pendingDashEnd;
      pendingDash = false;
      if (isAlnum) {
        out += '-';
        normStarts.push(dashStart);
        normEnds.push(dashEnd);
      } else {
        pushSpace(dashStart, dashEnd);
      }
    }
    if ((code >= 0x2010 && code <= 0x2015) || code === 0x2212) {
      if (prevAlnum) {
        pendingDash = true;
        pendingDashStart = start;
        pendingDashEnd = end;
        prevAlnum = false;
      } else {
        pushSpace(start, end);
      }
      return;
    }
    if (code === 46) {
      flushDot();
      pendingDot = true;
      pendingDotStart = start;
      pendingDotEnd = end;
      prevAlnum = false;
      return;
    }
    if (isAlnum || code === 43 || code === 35 || code === 38 || code === 47 || code === 45) {
      flushDot();
      flushSpace();
      out += String.fromCharCode(code);
      normStarts.push(start);
      normEnds.push(end);
      prevAlnum = isAlnum;
      return;
    }
    pushSpace(start, end);
  };

  for (let i = 0; i < rawQuery.length; i++) {
    const rest = rawQuery.slice(i);
    const avg = rest.match(/^(?:ś|s\u0301)r\.(?=\s|$|[^\p{L}\p{N}])/iu)
      ?? ((i === 0 || !/[A-Za-z0-9.]/.test(rawQuery[i - 1]))
        ? rest.match(/^sr\.(?=\s+(?:pensj|zarobk|wynagrodzen|p[lł]ac|stawk|krajow)[a-ząćęłńóśźż]*\b)/i)
        : null);
    if (avg) {
      for (const ch of 'srednia') pushNormalizedCode(ch.charCodeAt(0), i, i + avg[0].length);
      i += avg[0].length - 1;
      continue;
    }
    const code = rawQuery.charCodeAt(i);
    if (code < 128) {
      pushNormalizedCode(code >= 65 && code <= 90 ? code + 32 : code, i, i + 1);
      continue;
    }
    if (code >= 0x0300 && code <= 0x036f) {
      extendLast(i + 1);
      continue;
    }
    if ((code >= 0x2010 && code <= 0x2015) || code === 0x2212) {
      pushNormalizedCode(code, i, i + 1);
      continue;
    }
    let mapped = 0;
    switch (code) {
      case 0x0104: case 0x0105: mapped = 97; break;  // Ą, ą -> a
      case 0x0106: case 0x0107: mapped = 99; break;  // Ć, ć -> c
      case 0x0118: case 0x0119: mapped = 101; break; // Ę, ę -> e
      case 0x0141: case 0x0142: mapped = 108; break; // Ł, ł -> l
      case 0x0143: case 0x0144: mapped = 110; break; // Ń, ń -> n
      case 0x00d3: case 0x00f3: mapped = 111; break; // Ó, ó -> o
      case 0x015a: case 0x015b: mapped = 115; break; // Ś, ś -> s
      case 0x0179: case 0x017a:
      case 0x017b: case 0x017c: mapped = 122; break; // Ź, ź, Ż, ż -> z
    }
    if (mapped) {
      pushNormalizedCode(mapped, i, i + 1);
      continue;
    }
    const stripped = rawQuery[i]
      .toLowerCase()
      .replace(/ł/g, 'l')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!stripped) {
      extendLast(i + 1);
      continue;
    }
    for (let k = 0; k < stripped.length; k++) {
      pushNormalizedCode(stripped.charCodeAt(k), i, i + 1);
    }
  }
  if (out !== normQuery) return null;
  return matches.map(({ index, phrase }) => ({
    start: normStarts[index],
    end: normEnds[index + phrase.length - 1],
  }));
}

// Collapse the Mazovian voivodeship when paired with exactly one Mazovian sub-region
// ("warszawa" or "mazowieckie-reg"), while keeping those two sub-regions distinct.
function collapseMazoviaRegions(regions: Iterable<string>): Set<string> {
  const nonPoland = new Set<string>();
  for (const region of regions) {
    if (region !== 'polska') nonPoland.add(region);
  }
  const hasWarszawa = nonPoland.has('warszawa');
  const hasMazowieckieReg = nonPoland.has('mazowieckie-reg');
  if (nonPoland.has('mazowieckie') && hasWarszawa !== hasMazowieckieReg) {
    nonPoland.delete('mazowieckie');
  }
  return nonPoland;
}

function comparisonLocations(
  query: string,
  matches: ReturnType<typeof matchedLocations>,
  rawQuery?: string,
  onRawSpans?: (spans: { start: number; end: number }[] | null) => void,
) {
  if (matches.length < 2) return [];
  const separator = /^\s*(?:(?:i|oraz|czy|lub|vs|versus|a|albo|kontra|w porownaniu z|and|or)(?:\s+(?:we?|in|na|z|ze))?\s*|\/\s*)$/;
  const leadingGap = /^\s+(?:(?:we?|in|na|z|ze)\s+)?$/;
  const rawCommaGap = /^\s*,\s*(?:(?:we?|in|na|z|ze|from)\s+)?$/i;
  const rawDashGap = /^\s+[-\u2013\u2014]\s+(?:(?:we?|in|na|z|ze|from)\s+)?$/i;
  const repeatedPrepGap = /^\s+(we?|in|na|z|ze|from)\s+$/i;
  const leadingPrep = /(?:^|\s)(we?|in|na|z|ze|from)\s+$/i;
  const prepFamily = (prep: string) => {
    const p = prep.toLowerCase();
    if (p === 'we') return 'w';
    if (p === 'ze') return 'z';
    return p;
  };
  const lastGapIndex = matches.length - 2;
  const explicitConnected = matches.slice(1).every(({ index }, i) => {
    const previous = matches[i];
    const gap = query.slice(previous.index + previous.phrase.length, index);
    return separator.test(gap) || (i < lastGapIndex && leadingGap.test(gap));
  });
  const explicit = /\b(?:porownaj|porownanie|compare|roznica)\b/.test(query);
  let punctuationConnected = false;
  if (!explicitConnected && !explicit && rawQuery) {
    const spans = rawSpansForMatches(rawQuery, query, matches);
    onRawSpans?.(spans);
    if (spans) {
      punctuationConnected = matches.slice(1).every(({ index }, i) => {
        const previous = matches[i];
        const gap = query.slice(previous.index + previous.phrase.length, index);
        if (separator.test(gap)) return true;
        const rawGap = rawQuery.slice(spans[i].end, spans[i + 1].start);
        if (rawCommaGap.test(rawGap) || rawDashGap.test(rawGap)) return true;
        const gapPrep = repeatedPrepGap.exec(rawGap)?.[1];
        const prevPrep = gapPrep ? leadingPrep.exec(query.slice(0, previous.index))?.[1] : undefined;
        if (gapPrep && prevPrep && prepFamily(gapPrep) === prepFamily(prevPrep)) return true;
        return i < lastGapIndex && leadingGap.test(gap);
      });
    }
  }
  if (!explicitConnected && !explicit && !punctuationConnected) return [];
  if (punctuationConnected) {
    const nonPolandRegions = collapseMazoviaRegions(matches.map(({ region }) => region));
    const { regionQualifierPhrases } = getRegionIndex();
    const hasQualifierOrPoland = matches.some(({ phrase, region }) =>
      region === 'polska' || regionQualifierPhrases.has(phrase));
    if (nonPolandRegions.size <= 1 && hasQualifierOrPoland) return [];
  }
  return [...new Map(matches.map(({ name, region }) => [name, { name, region }])).values()];
}

const CAPITAL_REGION = /\b(?:region(?:ie|u|em)? (?:warszawsk\w* )?stoleczn\w*|warszawsk\w* region(?:ie|u|em)? stoleczn\w*|warsaw capital region|warszawa i okolic\w*)\b/;
const OUTSIDE_CAPITAL = new RegExp(`\\b(?:(?:mazowieckie|mazowsz[eu]|mazovia|masovia) )?(?:poza|z wykluczeniem|bez|outside(?: the)?|excluding) ${CAPITAL_REGION.source}`);
const OUTSIDE_WARSAW = /\b(?:poza|z wykluczeniem|bez|outside(?: of)?|excluding|except|without) (?:warszaw(?:a|ie|y)|warsaw)\b/;
const REGIONAL_PAY_WORDS = new RegExp(`(?<!\\.)\\b(?:${[
  'jak(?:a|ie|i)?|jest|sa|ile|wynosi|wynosza|(?:sie )?zarabia(?: sie)?|w|we|na reke|na rece|na|dla|z|i|calym|calego',
  'rok|roku|miescie|miasto|powiat\\w*|woj(?:ewodztw\\w*)?|\\d{4}|obecnie|aktualnie|dzis|krajow\\w*|kraju|ogolnopolsk\\w*|currently|today',
  'sredni\\w*|przecietn\\w*|miesieczn\\w*|roczn\\w*|pensj\\w*|wynagrodzen\\w*|zarobk\\w*|plac[aeoy]|brutto|netto|median\\w*',
  'what|is|the|of|for|in|average|mean|median|monthly|annual|pay|earnings|wages?|salar(?:y|ies)|gross|net|national|nationwide|city|region|province|voivodeship',
].join('|')})\\b`, 'g');
const REGIONAL_PAY_PATH = '/zarobki-w-regionie/';
const REGIONAL_PAY_SOURCE: SourceItem = {
  name: 'GUS, Bank Danych Lokalnych: przeciętne miesięczne wynagrodzenia brutto',
  url: 'https://bdl.stat.gov.pl/bdl/dane/podgrup/temat/403/8/2497',
  checked: '2026-12-06', // Source verification date on the regional pay page.
};

const NATIONAL_AVERAGE_SOURCE: SourceItem = {
  name: 'widelkiplacowe.pl: national average wage from GUS',
  url: withUtm('/srednia-krajowa/'),
  checked: UPDATED,
};
let cachedNationalMedianSource: SourceItem | null = null;
function getNationalMedianSource(): SourceItem {
  return (cachedNationalMedianSource ??= {
    name: 'widelkiplacowe.pl: national median wage from the GUS earnings distribution',
    url: withUtm('/srednia-krajowa/#mediana'),
    checked: UPDATED,
  });
}

function dataRegionName(region: string): string {
  const regions = gus.regions as Record<string, { n: string }>;
  return region === 'polska' ? 'Poland' : regions[region].n;
}

function matchMazoviaScope(query: string) {
  const outsideCapital = OUTSIDE_CAPITAL.exec(query);
  if (outsideCapital) return { region: 'mazowieckie-reg', name: 'Mazovia outside the Warsaw capital region', match: outsideCapital };
  const outsideWarsaw = OUTSIDE_WARSAW.exec(query);
  if (outsideWarsaw) return { region: null, name: '', match: outsideWarsaw };
  const capital = CAPITAL_REGION.exec(query);
  if (capital) return { region: 'warszawa', name: 'Warsaw capital region', match: capital };
  return null;
}

interface UnresolvedWorkPlaceSpan {
  label: string;
  start: number;
  end: number;
}

function stripLocationSpans(text: string, spans: readonly { index: number; phrase: string }[]): string {
  return [...spans]
    .sort((a, b) => b.index - a.index)
    .reduce(
      (remaining, { index, phrase }) =>
        remaining.slice(0, index) + ' ' + remaining.slice(index + phrase.length),
      text,
    );
}

function findWordBoundedSpan(text: string, phrase: string, fromIndex = 0): { index: number; phrase: string } | null {
  if (!phrase) return null;
  let pos = Math.max(0, fromIndex);
  while ((pos = text.indexOf(phrase, pos)) !== -1) {
    const beforeOk = pos === 0 || !WORD_CHAR.test(text[pos - 1]);
    const end = pos + phrase.length;
    const afterOk = end === text.length || !WORD_CHAR.test(text[end]);
    if (beforeOk && afterOk) return { index: pos, phrase };
    pos += 1;
  }
  return null;
}

function resolveUnknownPlaceSpan(
  query: string,
  qNorm: string,
  span: UnresolvedWorkPlaceSpan | undefined,
): { index: number; phrase: string } | null {
  if (!span) return null;
  const phrase = norm(span.label);
  if (!phrase) return null;
  const approxStart = span.start >= 0 ? norm(query.slice(0, span.start)).length : 0;
  return findWordBoundedSpan(qNorm, phrase, approxStart)
    ?? (approxStart > 0 ? findWordBoundedSpan(qNorm, phrase, 0) : null);
}

function spansOverlap(
  a: { index: number; phrase: string },
  b: { index: number; phrase: string },
): boolean {
  return a.index < b.index + b.phrase.length && b.index < a.index + a.phrase.length;
}

function findRegion(query: string, locations = matchedLocations(query)): { slug: string | null; phrase: string; index: number } {
  const scope = matchMazoviaScope(query);
  if (scope) return { slug: scope.region, phrase: scope.match[0], index: scope.match.index };
  const effectiveRegions = collapseMazoviaRegions(locations.map(({ region }) => region));
  const location =
    locations.find(({ region }) => effectiveRegions.has(region))
    ?? locations.find(({ region }) => region !== 'polska')
    ?? locations[0];
  return { slug: location?.region ?? 'polska', phrase: location?.phrase ?? '', index: location?.index ?? -1 };
}

function regionalPayPath(place: string): string {
  if (/^(warszaw(?:a|ie|y)|warsaw)$/.test(place)) return `${REGIONAL_PAY_PATH}warszawa/`;
  if (/^(krakow(?:ie|a)?|cracow)$/.test(place)) return `${REGIONAL_PAY_PATH}krakow/`;
  return REGIONAL_PAY_PATH;
}

// Word boundaries and short clauses keep a pay/industry qualifier from becoming a place.
const PLACE_CUE = /(?<![\p{L}\p{N}])(?:(?:miejsce pracy|miasto|work location|city)\s*:\s*|(?:w|we|in|na|z|ze|from)\s+)/giu;
const ORIGIN_PLACE_CUE = /^(?:z|ze|from)\s+/iu;
const PLACE_COMPARISON = /(?<![\p{L}\p{N}])(?:czy|albo|lub|vs\.?|versus|kontra|or|and|i|oraz)\s+|\/\s*/giu;
const PLACE_COMPARISON_PUNCT = /(?<![\p{L}\p{N}])(?:czy|albo|lub|vs\.?|versus|kontra|or|and|i|oraz)\s+|\/\s*|,\s*|\s+[-\u2013\u2014]\s+/giu;
const PUNCT_COMPARISON_CUE = /^(?:,\s*|\s+[-\u2013\u2014]\s+)$/u;
const EMPLOYER_CLAUSE_START = /^(?:(?:w|we|in|na|z|ze|from)\s+)?(?:firm(?:a|y|ie|e)|pracodawc(?:a|y|e)|klient(?:a|em|owi)?|siedzib(?:a|y|ie)|company|employer|client|headquarters)\b/iu;
const PLACE_CLAUSE_END = /[?,;:!()]|\s+[-\u2013\u2014](?=\s|$)|\s+(?:czy|albo|lub|vs\.?|versus|kontra|or|and|i|oraz|we?|in|na|dla|for|z|ze|from|przy|wedlug|według|at|per|za|woj\.?|województw\p{L}*|voivodeship|brutto|netto|obecnie|aktualnie|dzisiaj|currently|today)(?=\s|$)/iu;
const PLACE_PREFIX = /^(?:(?:w|we|in|na|z|ze|from)\s+)?(?:(?:mieście|miescie|miasto|miasta|miejscowości|miejscowosci|wsi|gminie|gminy|powiecie|powiatu|woj\.?|województw(?:o|ie|a)|wojewodztw(?:o|ie|a)|okolicach|okolic|city of|the city of|the region of)\s+)/iu;
const EXPLICIT_LOCATION_CUE = /^(?:miejsce pracy|miasto|work location|city)\s*:/iu;
const EXPLICIT_LOCATION_PREFIX = /^(?:(?:w|we|in|na|z|ze|from)\s+)?(?:(?:mieście|miescie|miasto|miasta|miejscowości|miejscowosci|wsi|gminie|gminy|powiecie|powiatu|woj\.?|województw(?:o|ie|a)|wojewodztw(?:o|ie|a)|city of|the city of|the region of)\s+)/iu;
// Positive place-name signals for leading, parenthesized, and z/ze/from cues so ordinary qualifiers
// ("Dobra księgowa", "lekarz (rezydent)", "kierowca z kat. C") are not treated as places.
const UNMAPPED_POLISH_PLACE_LINES = [
  'zakopan(?:e|ego|em|emu)|kolobrzeg(?:u|iem|owi)?|czechowic(?:e|ach)?-dziedzic(?:e|ach)?|swinoujsci(?:e|a|u)',
  'sandomierz(?:a|u|em)?|now(?:y|ego|ym) targ(?:u|iem)?|karpacz(?:a|u|em)?|szklarsk(?:a|iej) poreb(?:a|y|ie)',
  'krynic(?:a|y|e)-zdroj(?:u)?|mikolaj(?:ki|ek|kach)|gizyck(?:o|a|u)|mragow(?:o|a|ie)|elk(?:u|iem)?|augustow(?:a|ie|em)?',
  'gniezn(?:o|a|ie)|inowroclaw(?:ia|iu|iem)?|tczew(?:a|ie|em)?|malbork(?:a|u|iem)?|wejherow(?:o|a|ie)|rumi[aei]',
  'starogard(?:u|zie)? gdansk(?:i|iego|im)|chojnic(?:e|ach)?|lebork(?:a|u|iem)?|ust(?:ka|ki|ce)|wladyslawow(?:o|a|ie)|leb(?:a|y|ie)',
  'stargard(?:u|zie)?|szczecink(?:a|u)|szczecinek|miedzyzdroj(?:e|ow|ach)|swidnic(?:a|y|e)|lubin(?:a|ie|em)?|glogow(?:a|ie|em)?',
  'boleslaw(?:iec|ca|cu)|olesnic(?:a|y|e)|klodzk(?:o|a|u)|zgorzel(?:ec|ca|cu)|nys(?:a|y|ie)|kedzierzyn(?:a|ie)?-kozl(?:e|a|u)',
  'now(?:a|ej) sol(?:i)?|zary|zarach|zagan(?:ia|iu)|slubic(?:e|ach)?|chorzow(?:a|ie|em)?|rud(?:a|y|zie) slask(?:a|iej)',
  'dabrow(?:a|y|ie) gornicz(?:a|ej)|jaworzn(?:o|a|ie)|jastrzebi(?:e|a|u)-zdroj(?:u)?|myslowic(?:e|ach)?',
  'siemianowic(?:e|ach)? slask(?:ie|ich)|tarnowsk(?:ie|ich) gor(?:y|ach)?|zor(?:y|ach)|raciborz(?:a|u|em)?|zawierci(?:e|a|u)',
  'bedzin(?:a|ie|em)?|cieszyn(?:a|ie|em)?|mikolow(?:a|ie|em)?|zywc(?:a|u)|zywiec|pszczyn(?:a|y|ie)|oswiecim(?:ia|iu|iem)?',
  'chrzanow(?:a|ie|em)?|olkusz(?:a|u|em)?|wieliczk(?:a|i|e)|wieliczce|bochni(?:a|i|e)?|wadowic(?:e|ach)?|gorlic(?:e|ach)?',
  'stalow(?:a|ej) wol(?:a|i|e)|tarnobrzeg(?:a|u|iem)?|debic(?:a|y|e)|jaroslaw(?:ia|iu|iem)?|sanok(?:a|u|iem)?|jasl(?:o|a|e)',
  'ostrow(?:iec|ca|cu) swietokrzysk(?:i|iego|im)|starachowic(?:e|ach)?|skarzysk(?:o|a|u)-kamienn(?:a|ej)|busk(?:o|a|u)-zdroj(?:u)?',
  'pulaw(?:y|ach)?|bial(?:a|ej) podlask(?:a|iej)|swidnik(?:a|u|iem)?|krasnik(?:a|u|iem)?|tomaszow(?:a|ie)? mazowieck(?:i|iego|im)',
  'belchatow(?:a|ie|em)?|zgierz(?:a|u|em)?|skierniewic(?:e|ach)?|kutn(?:o|a|ie)|zdunsk(?:a|iej) wol(?:a|i|e)|sieradz(?:a|u|em)?',
  'radomsk(?:o|a|u)|opoczn(?:o|a|ie)|minsk(?:a|u)? mazowieck(?:i|iego|im)|wolomin(?:a|ie|em)?|zyrardow(?:a|ie|em)?',
  'sochaczew(?:a|ie|em)?|now(?:y|ego|ym) dwor(?:u|ze)? mazowieck(?:i|iego|im)|ostrow(?:a|ie)? wielkopolsk(?:i|iego|im)',
  'srem(?:u|ie|em)?|jarocin(?:a|ie|em)?|swarzedz(?:a|u|em)?|ostrod(?:a|y|zie)|ilaw(?:a|y|ie)|brodnic(?:a|y|e)|chelmn(?:o|a|ie)',
  'limanow(?:a|ej|y)|dabrow(?:a|y|ie)|wloszczow(?:a|ej|y)|ostrow(?:a|ie|u)?|kolbuszow(?:a|ej|y)',
];
const UNMAPPED_POLISH_PLACES = new RegExp('^(?:' + UNMAPPED_POLISH_PLACE_LINES.join('|') + ')$');

function splitTopLevelAlternatives(pattern: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === '|' && depth === 0) {
      parts.push(pattern.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(pattern.slice(start));
  return parts;
}

const UNMAPPED_MULTIWORD_PLACE_SPANS = new RegExp(
  '(?<![a-z0-9_])(?:'
  + UNMAPPED_POLISH_PLACE_LINES
    .flatMap(splitTopLevelAlternatives)
    .filter((entry) => entry.includes(' '))
    .join('|')
  + ')(?![a-z0-9_])',
  'g',
);

function unmappedMultiwordPlaceSpans(query: string): { start: number; end: number }[] {
  if (!query.includes(' ')) return [];
  const spans: { start: number; end: number }[] = [];
  UNMAPPED_MULTIWORD_PLACE_SPANS.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = UNMAPPED_MULTIWORD_PLACE_SPANS.exec(query)) !== null) {
    spans.push({ start: match.index, end: match.index + match[0].length });
  }
  return spans;
}

const PLACE_WORD = '\\p{L}[\\p{L}\\p{M}]+(?:-\\p{L}[\\p{L}\\p{M}]+)?';
const TRAILING_PLACE_RXS: readonly [RegExp, boolean][] = [
  [new RegExp(`(?:^|\\s)(${PLACE_WORD}\\s+${PLACE_WORD}\\s+${PLACE_WORD})$`, 'u'), true],
  [new RegExp(`(?:^|\\s)(${PLACE_WORD}\\s+${PLACE_WORD})$`, 'u'), true],
  [new RegExp(`(?:^|\\s)(${PLACE_WORD})$`, 'u'), false],
];
const LEADING_PLACE_RXS: readonly RegExp[] = [
  new RegExp(`^(${PLACE_WORD}\\s+${PLACE_WORD}\\s+${PLACE_WORD})\\s+(.+)$`, 'u'),
  new RegExp(`^(${PLACE_WORD}\\s+${PLACE_WORD})\\s+(.+)$`, 'u'),
  new RegExp(`^(${PLACE_WORD})\\s+(.+)$`, 'u'),
];

function isKnownUnmappedPlace(key: string): boolean {
  return UNMAPPED_POLISH_PLACES.test(key);
}

// Common uses of the same prepositions that express work context rather than geography.
const NON_PLACE_CONTEXT = new RegExp('^(?:' + [
  `b2b|jdg|uop|ppk|pit|zus|bez|z|ze|(?:(?:pol|czesc|czesci|pelen|pelny|pelnym|niepelny|niepelnym) )?etat\\w*|kontrak\\w*|umow\\w*|zlecen\\w*`,
  `ryczal(?:t(?:u|owi|em|y|ow|om|ami|ach|ow\\w*)?|cie)|${SHARED_WORK_STEMS.invoice}(?:a|y|ze|e|ach|ami|om|ow\\w*)?|dzialalnosc(?:i|ia|iach|iami|iom)?`,
  `${SHARED_WORK_STEMS.resident}ur(?:a|y|ze|e|ach|ami|om)?|${SHARED_WORK_STEMS.internship}(?:u|em|e|ach|ami|om|ow|yst\\w*)?`,
  'branz\\w*|sektor\\w*|zawod\\w*|rol[iea]|stanowisk\\w*|firm(?:a|y|ie|e|ach|ami|om)?|spol(?:ce|ki|ka|kach|ke)|korporacj(?:i|a|e|ach|ami)?|korpo',
  'bank(?:u|ach|iem|i|ow|owosci)?|sklep(?:ie|u|ach|y|em|ow)?|magazyn(?:ie|u|ach|y|em|ow)?|biur(?:ze|a|o|ach|em)?|szpital(?:u|ach|a|e|em|i|ny\\w*)?|szkol(?:e|y|a|ach|ni\\w*|eni\\w*)?|urzed(?:zie|u|ach|y|em|ow)?|fabry(?:ce|ki|ka|k|kach|ke)|gastronomi[ia]',
  'przedszkol(?:u|e|a|ach|i)?|hotel(?:u|e|i|ach|em|arstw\\w*)?|startup(?:ie|u|y|ach|em|ow)?|software[ -]hous(?:e|ie|u|em|ach|y|ow)?|agencj(?:i|a|e|ach|ami)?|galeri(?:i|a|e|ach|ami)? handlow\\w*|aso|restauracj(?:i|a|e|ach|ami)?|zlobk(?:u|ach|i|iem|ow)?|apte(?:ce|ki|ka|k|kach|ke)|kancelari(?:i|a|e|ach|ami)?|gabine(?:cie|tu|ty|tach|tem|tow|t)|warszta(?:cie|tu|ty|tach|tem|tow|t)',
  'uczelni(?:ach|ami|om|i|a|e)?|uniwersyte(?:cie|tu|ty|tach|tem|tow|t)|liceum|technikum|podstawow(?:ce|ki|ka|k|kach|ke)|laboratori(?:um|ach|ow|ami)?|hurtowni(?:i|a|e|ach|ami)?|piekarni(?:i|a|e|ach|ami)?|cukierni(?:i|a|e|ach|ami)?|kawiarni(?:i|a|e|ach|ami)?|kuchni(?:i|a|e|ach|ami)?|salon(?:ie|u|y|ach|em|ow)?|serwis(?:ie|u|y|ach|em|ow)?|zaklad(?:zie|u|y|ach|em|ow)?|budow(?:ie|y|a|e|ach|l\\w*)?|poradni(?:i|a|e|ach|ami)?|sanatori(?:um|ach|ow|ami)?|hospicj(?:um|ach|ow|ami)?',
  '(?:od)?dzial(?:e|u|ach|y|em|ow)?|dyzur(?:ze|u|y|ach|em|ow)?|opie(?:ce|ki|ka|ke)|klini(?:ce|ki|ka|kach|ke)|przychodni(?:ach|ami|i|a|e)?|placow(?:ce|ki|ka|kach|ke)|domu|delegac\\w*|sor|icu|unit|ward',
  'budzetow(?:ce|ki|ka|ke|k)|sad(?:zie|ach)|prokuratur(?:ze|y|a|e|ach|ami|om)?|samorzad(?:zie|u|y|ach|em|ow)?|handl(?:u|em)|przemysle|lotnictw(?:ie|a|u|em|o)|kas(?:ie|ach)|recepcj(?:i|a|e|ach|ami)?|infolini(?:i|a|e|ach|ami)?|statk(?:u|ach|iem|i|ow)|kole(?:i|jach)|karet(?:ce|ki|ka|ke|k|kach)|blok(?:u|ach)? operacyjn\\w*|chmur(?:ze|ach)|zespol(?:e|u|ach|em|y|ow)',
  'palliative care|intensive care|critical care|primary care|emergency medicine|family medicine|paediatrics|pediatrics|oncology|anaesthesia|anesthesia|surgery',
  `medycyn\\w*|budownictw\\w*|logistyc\\w*|transpor(?:cie|tu|tem|t)|produkc\\w*|jezyk\\w*|pracy|ochronie zdrowia|it|qa|hr|${SHARED_WORK_STEMS.military}(?:o|a|u|iem|ach|ami|om)?|${SHARED_WORK_STEMS.education}(?:i|a|e|ach|ami|om|yjn\\w*)?|fintech(?:u|em|y|ach|ami|om|ow\\w*)?|e[- ]?commerc(?:e|ie|u)?`,
  'finans\\w*|marketing\\w*|sprzedaz\\w*|administrac\\w*|ubezpieczen\\w*|ksiegowosci|podatk\\w*',
  'zdaln\\w*|hybryd\\w*|stacjonarn(?:ie|y|a|e|ym|ej|ych|ego|emu|ymi)?|tryb\\w*|form\\w*|system\\w*|wymiar\\w*|godzin\\w*|miesiac\\w*|rok(?:u|owi|iem)?|czas\\w*',
  'okres(?:ie|u|em)? (?:probn\\w*|wypowiedzenia)|start|studi(?:a|ow|ach)|trakcie (?:studiow|nauki|pracy|stazu|praktyk|szkolenia|kursu|specjalizacji)',
  '(?:(?:nocn\\w*|dzienn\\w*|porann\\w*|popoludniow\\w*|pierwsz\\w*|drug\\w*|trzeci\\w*) )?zmian(?:e|y|a|ie|ach|ami|om)?',
  'stycz(?:en|ni(?:a|u|em|owi|e|ow|om|ami|ach))|lut(?:y|ego|emu|ym)|marcu|kwie(?:cien|tni(?:a|u|em|owi|e|ow|om|ami|ach))|maju|czerw(?:iec|c(?:a|u|em|owi|e|ow|om|ami|ach))|lipcu|sierp(?:ien|ni(?:a|u|em|owi|e|ow|om|ami|ach))|wrzes(?:ien|ni(?:a|u|em|owi))|pazdziernik(?:a|u|owi|iem|i|ow|om|ami|ach)?|listopad(?:a|owi|em|zie|y|ow|om|ami|ach)?|grud(?:zien|ni(?:a|u|em|owi|e|ow|om|ami|ach))',
  'nocy|dzien|weekend(?:u|owi|em|zie|y|ow(?:y|a|e|ym|ej|ych|ego|emu|ymi|o)?|om|ami|ach)?|okolic[ey]|zlot(?:y|ego|emu|ym|e|ych|ymi|owk(?:a|i|e|ach|ami|om)|owce|owek)|zl|pln|euro|eur|usd|gbp|chf|czk|jpy|sek|nok|dkk|cad|aud|huf',
  'dolar(?:a|owi|em|ze|y|ow|om|ami|ach)?|fun(?:t(?:a|owi|em|y|ow|om|ami|ach)?|cie)|frank(?:a|u|owi|iem|i|ow|om|ami|ach)?|walu(?:cie|t(?:a|y|e|om|ami|ach)?)|brutto|netto|reke|rece|godzine|skali',
  'january|february|march|april|may|june|july|august|september|october|november|december',
].join('|') + ')\\b');

// English workplace and context nouns must match the whole normalized phrase so multi-word
// proper place names such as "College Station" or "University Park" are not swallowed.
const NON_PLACE_EXACT = new RegExp('^(?:' + [
  'tech|industry|sector|finance|banking|fintech|e[- ]?commerce|ai|marketing|sales|healthcare|health care|hospitals?|(?:(?:tech|software|it) )?(?:company|firm)|office|warehouse|school|clinic|english|german',
  'kindergartens?|restaurants?|nursery|preschool|bakery|cafe|kitchen|pharmacy|workshop|factory|university|college|laboratory|lab|agency|studio',
  'remote|person|practice|cash|contractor|retail|manufacturing|construction|logistics|aviation|hospitality|court',
].join('|') + ')$');

const IT_CODES = new Set(['133', '212', '215', '216', '242', '251', '252', '351', '352']);
const WELD_CODES = new Set(['214', '311', '721', '722', '723', '812']);
const IND_CODES = new Set([
  '132', '214', '215', '216', '311', '312', '313',
  '711', '712', '721', '722', '723', '741', '742',
  '811', '812', '813', '814', '815', '816', '817', '818', '821',
]);
const LOG_CODES = new Set(['132', '214', '311', '312', '432', '711', '721', '722', '723', '812', '818', '832', '833', '834', '933']);
const QUALITY_CODES = new Set(['132', '214', '228', '242', '311', '312', '314', '512', '513', '751', '816']);
const HEALTH_CODES = new Set(['134', '221', '222', '223', '224', '225', '226', '227', '228', '229', '321', '322', '324', '325', '532']);
const FINANCE_CODES = new Set(['112', '121', '241', '242', '261', '331', '333', '334', '335', '341', '421', '431']);
const BIZ_IT_CODES = new Set([
  ...IT_CODES, '112', '121', '122', '142', '241', '242', '243', '331', '332', '333', '432', '522', '524',
]);

// Technology terms are only suppressed when the query matches a compatible occupation domain,
// so place names like "Rust", "Spring, TX", or "Rustenburg" are never swallowed for unrelated roles.
const IT_TECH_TERMS = new RegExp('^(?:' + [
  'backend|back-end|frontend|front-end|fullstack|full-stack|devops|sre|embedded|platform|cloud|mobile|web|automation',
  'java|javie|python(?:ie|a)?|kotlin(?:ie|a)?|go|golang|ruby|swift|rust|ruscie|php|flutter(?:ze|a)?|dart|scala|elixir|dotnet|csharp',
  'react(?:cie|a|js)?|angular(?:ze|a)?|vue(?:js)?|nuxt|nextjs|next\\.js|svelte|node(?:js|\\.js)?|javascript(?:cie|u)?|typescript(?:cie|u)?|android(?:zie|a)?|ios',
  'django|flask|fastapi|spring|laravel|symfony|rails|docker(?:ze|a)?|kubernetes|k8s|terraform|ansible|kafka|redis',
  'azure|aws|gcp|sql(?:u|a)?|postgres(?:ie|ql|a)?|mysql|mongodb|graphql|snowflake|databricks|oracle|wordpress|shopify',
  'windows|linux|google|microsoft|amazon|unity|unreal|pytorch|tensorflow',
].join('|') + ')$');
const BIZ_TECH_TERMS = /^(?:excel(?:u|a)?|tableau|sap|abap|salesforce)$/;
const CAD_TECH_TERMS = /^(?:autocad|solidworks|revit)$/;

function hasAnyCode(codes: Set<string>, allowed: Set<string>): boolean {
  for (const code of codes) {
    if (allowed.has(code)) return true;
  }
  return false;
}

function isTechTerm(key: string): boolean {
  return IT_TECH_TERMS.test(key) || BIZ_TECH_TERMS.test(key) || CAD_TECH_TERMS.test(key);
}

function isTechContextForRole(key: string, roleCodes: Set<string>): boolean {
  if (!roleCodes.size) return false;
  if (IT_TECH_TERMS.test(key)) return hasAnyCode(roleCodes, IT_CODES);
  if (BIZ_TECH_TERMS.test(key)) return hasAnyCode(roleCodes, BIZ_IT_CODES) || hasAnyCode(roleCodes, FINANCE_CODES);
  if (CAD_TECH_TERMS.test(key)) return hasAnyCode(roleCodes, IND_CODES);
  return false;
}

function matchedOccupationCodes(text: string): Set<string> {
  const codes = new Set<string>();
  for (const cand of matchingPhraseCandidates(text)) {
    if (cand.code) codes.add(cand.code);
  }
  return codes;
}

const STOP = new Set([
  'praca', 'pracownik', 'specjalista', 'specjalistka', 'osoba', 'oferta',
  'stanowisko', 'firma', 'zarobki', 'zarobkow', 'ile', 'zarabia', 'zarabiaja',
  'widelki', 'pensja', 'pensji', 'pensje',
  'wynagrodzenie', 'wynagrodzenia', 'wynagrodzen',
  'uposazenie', 'uposazenia', 'uposazen',
]);

const REGIONAL_PAY_TOKEN = new RegExp(`^${REGIONAL_PAY_WORDS.source}$`);
const EXTRA_PAY_WORDS = /^(?:compensation|remuneration|income|rates?|ranges?|bands?|brackets?|benchmarks?|bonuses?|stawk\w*|stawek|widelk\w*|widelek|dochod\w*|premi(?:a|i|e|o|om|ami|ach|ow\w*)|dodatk\w*)$/;

function isPayOrQueryWord(key: string): boolean {
  if (STOP.has(key) || REGIONAL_PAY_TOKEN.test(key) || EXTRA_PAY_WORDS.test(key)) return true;
  const tokens = key.split(' ');
  return tokens.length > 1 && tokens.every((w) => STOP.has(w) || REGIONAL_PAY_TOKEN.test(w) || EXTRA_PAY_WORDS.test(w) || /^\d+$/.test(w));
}

// Specialisation adjectives and school subjects that commonly follow an occupation without a preposition.
const BARE_SPECIALISATION = new RegExp('^(?:' + [
  // Polish school subjects (nominative and genitive forms).
  'matematyk\\w*|fizyk\\w*|chemi\\w*|biologi\\w*|geografi\\w*|histori\\w*|informatyk\\w*',
  'polskiego|angielskiego|niemieckiego|francuskiego|hiszpanskiego|wloskiego|rosyjskiego',
  `wf|wfu|plastyk\\w*|muzyk\\w*|religi\\w*|etyk\\w*|przyrod\\w*|wos|wosu|filozofi\\w*|ekonomi\\w*|przedsiebiorczosci|techniki|${SHARED_WORK_STEMS.education}i`,
  // English school subjects.
  'math|maths|mathematics|physics|chemistry|biology|geography|history|literature|science|art|music|economics|philosophy|spanish|french|italian|polish',
  // Common Polish specialisation adjectives (all genders/cases).
  'przemyslow\\w*|budowlan\\w*|samochodow\\w*|okretow\\w*|lotnicz\\w*|medyczn\\w*|kliniczn\\w*|rodzinn\\w*',
  'szkoln\\w*|przedszkoln\\w*|wczesnoszkoln\\w*|akademic(?:k\\w*|cy)|dzieciec\\w*|sportow\\w*|pilkars(?:k\\w*|cy)|tenisow\\w*|siatkars(?:k\\w*|cy)|koszykars(?:k\\w*|cy)|hokejow\\w*|boksers(?:k\\w*|cy)|mecz(?:u|ow)?|podatkow\\w*|finansow\\w*',
  'kadrow\\w*|korporacyjn\\w*|operacyjn\\w*|zabiegow\\w*|oddzialow\\w*|srodowiskow\\w*|pediatryczn\\w*|psychiatryczn\\w*',
  'anestezjologiczn\\w*|ortopedyczn\\w*|neurologiczn\\w*|terenow\\w*|zawodow\\w*|miedzynarodow\\w*|krajow\\w*',
  'hotelow\\w*|restauracyjn\\w*|mobiln\\w*|webow\\w*|chmurow\\w*|systemow\\w*|sieciow\\w*|bazodanow\\w*',
  'sanitarn\\w*|elektryczn\\w*|mechaniczn\\w*|chemiczn\\w*|gospodarcz\\w*|procesow\\w*|biznesow\\w*',
  'manualn\\w*|behawioraln\\w*|wspomagajac\\w*|dyplomowan\\w*|mianowan\\w*|kontraktow\\w*|etatow\\w*|zmianow\\w*|stacjonarnie|krajobrazu',
  'slubn\\w*|meski\\w*|damski\\w*|meska|damska|placow[yae]|placowego|placowej|sniadaniow\\w*',
  'rejonow\\w*|okregow\\w*|apelacyjn\\w*|najwyzsz\\w*|administracyjn\\w*|konstytucyjn\\w*|wojskow\\w*',
  'gier|karnist\\w*|barber\\w*|stylistk\\w*',
  // Common English specialisation adjectives.
  'industrial|commercial|residential|clinical|pediatric|paediatric|surgical|dental|medical|cardiac|psychiatric',
  'orthopedic|orthopaedic|neurological|forensic|corporate|criminal|family|tax|financial|payroll|elementary|primary|secondary',
  'special|private|public|freelance|contract|fulltime|full-time|parttime|part-time|automotive|mechanical|electrical',
  'structural|environmental|chemical|aerospace|marine|offshore|domestic|international|regional|local|hybrid|onsite|on-site',
  'gaming|in-house|inhouse',
].join('|') + ')$');

// Endings shared with town names (-owa, -arna, -na, -ska: "Wschowa", "Czarna", "Łęczna") stay out of this list;
// adjectives with those endings are listed in BARE_SPECIALISATION.
const POLISH_ADJ = /(?:owy|arny|iczn[yae]|yczn[yae]|yjn[yae]|aln[yae]|szkoln[yae]|budowlan[yae]|mianowan[yae]|dyplomowan[yae]|wspomagajac[yae])$/;
const BARE_CAREER_STAGE = new RegExp(`^(?:${SHARED_WORK_STEMS.resident}(?:k[ai])?|${SHARED_WORK_STEMS.internship}yst(?:a|ka)|contractor|resident)$`);

// Recognized technical/domain acronyms that may trail an occupation without a preposition,
// mapped to the GUS occupation groups where each acronym actually fits (excluding geographic
// abbreviations such as NYC, LA, SF, TX, UAE and rejecting cross-domain mismatches like "nurse PHP").
const BARE_ACRONYM_DOMAINS = new Map<string, Set<string>>([
  ...['tig', 'mig', 'mag', 'mma'].map((k) => [k, WELD_CODES] as const),
  ...['cnc', 'cad', 'cam', 'cae', 'bim', 'plc', 'hmi', 'scada', 'hvac', 'bms', 'sep', 'tpm', 'smt', 'pcb', 'iot', 'fpga', 'vhdl', 'asic', 'dsp']
    .map((k) => [k, IND_CODES] as const),
  ...['udt', 'adr', 'hds', 'wms', 'tms', 'mrp', 'mes', 'ce', 'tir'].map((k) => [k, LOG_CODES] as const),
  ...['bhp', 'haccp', 'gmp', 'iso', 'hseq', 'ehs'].map((k) => [k, QUALITY_CODES] as const),
  ...[
    'php', 'sql', 'nosql', 'aws', 'gcp', 'k8s', 'api', 'rest', 'grpc', 'css', 'html', 'xml', 'json',
    'jvm', 'sdk', 'etl', 'elt', 'dbt', 'llm', 'nlp', 'ocr', 'ml', 'mlops', 'devops', 'siem', 'iam',
    'rpa', 'vba', 'qa', 'uat', 'tdd', 'bdd', 'sre', 'ios', 'mvc', 'orm', 'pwa', 'ssr', 'owasp', 'ciso', 'dtp',
  ].map((k) => [k, IT_CODES] as const),
  ...['oiom', 'nfz', 'poz', 'rtg', 'usg', 'ekg', 'ecg', 'mri', 'sor', 'icu', 'er', 'or'].map((k) => [k, HEALTH_CODES] as const),
  ...['vat', 'cit', 'pit', 'zus', 'ppk', 'kpir', 'jpk', 'ifrs', 'mssf', 'gaap', 'acca', 'cima', 'cfa', 'cpa', 'aml', 'kyc', 'esg', 'gdpr', 'rodo', 'dpo']
    .map((k) => [k, FINANCE_CODES] as const),
  ...['erp', 'crm', 'sap', 'abap', 'b2b', 'b2c', 'saas', 'fmcg', 'ats', 'bi'].map((k) => [k, BIZ_IT_CODES] as const),
]);

// Lowercase Polish clinical specialities that may trail a healthcare role (e.g. "lekarz dermatolog").
// Scoped to HEALTH_CODES and lowercase tokens so capitalized place names and cross-domain queries cannot be swallowed.
const HEALTH_BARE_SPECIALITIES = new Set([
  'alergolog', 'anestezjolog', 'angiolog', 'audiolog', 'bariatra', 'chirurg', 'dermatolog',
  'diabetolog', 'endokrynolog', 'epidemiolog', 'foniatra', 'gastroenterolog', 'gastrolog',
  'genetyk', 'geriatra', 'ginekolog', 'hematolog', 'hepatolog', 'hipertensjolog', 'immunolog',
  'instrumentariusz', 'instrumentariusza', 'instrumentariuszka', 'instrumentariuszki', 'instrumentariuszce', 'instrumentariuszke', 'instrumentariuszek',
  'internista', 'kardiochirurg', 'kardiolog', 'laryngolog', 'mikrobiolog', 'nefrolog',
  'neonatolog', 'neurochirurg', 'neurolog', 'okulista', 'okulistka', 'onkolog', 'ortopeda',
  'osteopata', 'osteopaty', 'osteopacie', 'osteopaci', 'osteopatow', 'osteopatka', 'osteopatki',
  'otolaryngolog', 'patomorfolog', 'pediatra', 'periodontolog', 'podolog', 'proktolog',
  'protetyk', 'psychiatra', 'pulmonolog', 'radiolog', 'radioterapeuta', 'reumatolog',
  'seksuolog', 'stomatolog', 'toksykolog', 'torakochirurg', 'transplantolog', 'traumatolog',
  'urolog', 'wenerolog',
  'cardiologist', 'surgeon',
  'rezydent', 'rezydenta', 'rezydentow', 'rezydentka', 'rezydentki', 'rezydentek',
]);

function isAcronymContextForRole(label: string, key: string, roleCodes: Set<string>): boolean {
  const allowedCodes = BARE_ACRONYM_DOMAINS.get(key);
  return Boolean(allowedCodes && !/^\p{Lu}\p{Ll}+$/u.test(label) && hasAnyCode(roleCodes, allowedCodes));
}

function isBareNonPlaceToken(tail: string, key: string, roleCodes: Set<string>): boolean {
  if (isKnownUnmappedPlace(key)) return false;
  if (isAcronymContextForRole(tail, key, roleCodes)) return true;
  if (!/^\p{Lu}/u.test(tail) && HEALTH_BARE_SPECIALITIES.has(key) && hasAnyCode(roleCodes, HEALTH_CODES)) return true;
  if (BARE_SPECIALISATION.test(key)) return true;
  if (!/^\p{Lu}/u.test(tail) && (BARE_CAREER_STAGE.test(key) || POLISH_ADJ.test(key))) return true;
  return false;
}

function isNonPlaceContext(key: string, rawLabel = ''): boolean {
  if (rawLabel && /^\p{Lu}[\p{L}\p{M}-]+\s+\p{Lu}/u.test(rawLabel)) return false;
  const descriptor = /^(?:(?:bardzo|now(?:a|ej|ym|e)|duz(?:a|ej|ym|e)|mal(?:a|ej|ym|e)|sredni(?:a|ej|m|e|ego)|wlasn(?:a|ej|ym|e|ego)|lokaln\w*|prywatn\w*|publiczn\w*|miedzynarodow\w*|a|an|the|new|large|small|local|private|public|international) )+/;
  const stripped = key.replace(descriptor, '');
  return NON_PLACE_CONTEXT.test(key) || NON_PLACE_CONTEXT.test(stripped)
    || NON_PLACE_EXACT.test(key) || NON_PLACE_EXACT.test(stripped);
}

function workPlacePhrase(tail: string): string {
  // A location label may contain a qualifier, e.g. "woj. lubuskim".
  const phrase = tail
    .replace(/^(?:w|we|in|na|z|ze|from)\s+/iu, '')
    .replace(PLACE_PREFIX, '')
    .replace(/^[„"“]/u, '');
  return phrase.split(PLACE_CLAUSE_END, 1)[0].trim().replace(/[”"».\s]+$/u, '').trim();
}

export const MAX_QUERY_LENGTH = 160;
export const MAX_REGION_LENGTH = MAX_QUERY_LENGTH;
export const MAX_SLUG_LENGTH = 100;
export const MAX_CODE_LENGTH = 20;
const MAX_RAW_INPUT_LENGTH = 512;

function isCueInsideRegisteredPhrase(
  prefix: string,
  cueWord: string,
  labelNorm: string,
  getFullCandidates: () => PhraseCandidate[],
): boolean {
  if (!cueWord || !labelNorm) return false;
  const { maxPhraseWords, phraseSet } = getPhraseIndex();
  const cueFragment = `${cueWord} ${labelNorm}`;
  const span = prefix ? `${prefix} ${cueFragment}` : cueFragment;
  let start = span.length;
  for (let count = 0; count < maxPhraseWords; count++) {
    if (start <= 0) break;
    start = span.lastIndexOf(' ', start - 1);
    const suffix = start < 0 ? span : span.slice(start + 1);
    if (suffix.length >= cueFragment.length && phraseSet.has(suffix)) return true;
    if (start < 0) break;
  }
  if (prefix) {
    const tailWord = prefix.slice(prefix.lastIndexOf(' ') + 1);
    const anchor = `${tailWord} ${cueFragment}`;
    for (const cand of getFullCandidates()) {
      if (cand.phrase.includes(anchor) && hasWord(cand.phrase, cueFragment)) return true;
    }
  }
  return false;
}

interface UnresolvedWorkPlaceContext {
  fullNorm?: string;
  locations?: ReturnType<typeof matchedLocations>;
  matchedLocationSpans?: { start: number; end: number }[] | null;
}

function unresolvedWorkPlaceSpans(
  query: string,
  includePunctuationComparison = false,
  context?: UnresolvedWorkPlaceContext,
): UnresolvedWorkPlaceSpan[] {
  if (!query) return [];
  if (query.length > MAX_QUERY_LENGTH) {
    throw new ToolInputError(`Input must be at most ${MAX_QUERY_LENGTH} characters.`);
  }
  const fullNorm = context?.fullNorm ?? norm(query);
  let fullPhraseCandidates: PhraseCandidate[] | undefined;
  const getFullPhraseCandidates = (): PhraseCandidate[] =>
    (fullPhraseCandidates ??= matchingPhraseCandidates(fullNorm));
  const hints: UnresolvedWorkPlaceSpan[] = [];
  const hintNormKeys = new Set<string>();
  const comparisons = [...query.matchAll(includePunctuationComparison ? PLACE_COMPARISON_PUNCT : PLACE_COMPARISON)];
  function inspect(
    cue: RegExpMatchArray,
    fromComparison = false,
    precomputed?: { label: string; labelNorm?: string; prefix: string; prefixEndsWithLoc: boolean },
  ) {
    const start = cue.index + cue[0].length;
    const rawTail = query.slice(start);
    const isPunctCue = fromComparison && PUNCT_COMPARISON_CUE.test(cue[0]);
    if (isPunctCue && (
      EMPLOYER_CLAUSE_START.test(rawTail)
      || /^(?:miejsce pracy|miasto|work location|city|kraj|country)\s*:/iu.test(rawTail)
      || /^(?:czy|albo|lub|vs\.?|versus|kontra|or|and|i|oraz)\s+/iu.test(rawTail)
    )) return;
    const hasGeoQualifier = /^[\p{L}\p{M} -]+,\s*[A-Z]{2}(?=\s|[.,;?!]|$)/u.test(rawTail);
    const explicitLocation = EXPLICIT_LOCATION_CUE.test(cue[0]) || EXPLICIT_LOCATION_PREFIX.test(rawTail) || hasGeoQualifier;
    const label = precomputed ? precomputed.label : workPlacePhrase(rawTail);
    const labelNorm = precomputed ? (precomputed.labelNorm ??= norm(label)) : norm(label);
    const key = labelNorm.replace(/^(?:calym|calej|calego|caly|the) /, '');
    const prefix = precomputed ? precomputed.prefix : norm(query.slice(0, cue.index));
    const roleCodes = !explicitLocation ? matchedOccupationCodes(prefix) : null;
    if (!key || !/^\p{L}/u.test(label)
      // A comma or dash after a city usually adds a district, address or job detail ("Warszawa, Mokotów",
      // "Warszawa, ul. Puławska", "Warszawa, po studiach"), so only a known place counts as a second location.
      || (isPunctCue && !explicitLocation && !isKnownUnmappedPlace(key))
      || (isPunctCue && (key === 'pl' || /^praca (?:zdaln\w*|hybryd\w*|stacjonarn\w*)$/.test(key)))
      || (!fromComparison && ORIGIN_PLACE_CUE.test(cue[0]) && !explicitLocation
        && !isKnownUnmappedPlace(key))
      || (!explicitLocation && (isNonPlaceContext(key, label) || isPayOrQueryWord(key)
        || isLevelOrTitleWord(key)
        || (roleCodes !== null && ((isTechTerm(key) && isTechContextForRole(key, roleCodes)) || isAcronymContextForRole(label, key, roleCodes)))
        || (!fromComparison && isCueInsideRegisteredPhrase(prefix, norm(cue[0]), labelNorm, getFullPhraseCandidates))))
      || isEmployerPlace(employerTail(query, start))) return;
    if (fromComparison) {
      const prefixEndsWithLoc = precomputed ? precomputed.prefixEndsWithLoc : endsWithLocation(prefix);
      if (!prefixEndsWithLoc && !hints.some(({ end }) => !norm(query.slice(end, cue.index)))) return;
    }
    if (startsWithLocation(key) || (!explicitLocation && startsWithPhrase(key))) return;
    const tailKey = norm(
      rawTail
        .replace(/^(?:w|we|in|na)\s+/iu, '')
        .replace(PLACE_PREFIX, '')
        .replace(/^[„"“]/u, ''),
    ).replace(/^(?:calym|calej|calego|caly|the) /, '');
    if (tailKey !== key && startsWithLocation(tailKey)) return;
    const labelIndex = query.indexOf(label, start);
    if (!hintNormKeys.has(key)) {
      hintNormKeys.add(labelNorm);
      hints.push({ label, start: labelIndex, end: labelIndex >= 0 ? labelIndex + label.length : start });
    }
  }
  for (const cue of query.matchAll(PLACE_CUE)) inspect(cue);
  let matchedLocationSpans: { start: number; end: number }[] = [];
  if (comparisons.length) {
    if (context?.matchedLocationSpans !== undefined) {
      matchedLocationSpans = context.matchedLocationSpans ?? [];
    } else {
      const locations = context?.locations ?? matchedLocations(fullNorm);
      matchedLocationSpans = locations.length
        ? (rawSpansForMatches(query, fullNorm, locations) ?? [])
        : [];
    }
  }
  for (const cue of comparisons) {
    const cueStart = cue.index;
    const cueEnd = cueStart + cue[0].length;
    if (matchedLocationSpans.some(({ start, end }) => cueStart >= start && cueEnd <= end)) continue;
    const start = cueEnd;
    const label = workPlacePhrase(query.slice(start));
    const left = query.slice(0, cue.index).trimEnd();
    const prefix = norm(left);
    const prefixEndsWithLoc = endsWithLocation(prefix);
    const precomputed: { label: string; labelNorm?: string; prefix: string; prefixEndsWithLoc: boolean } = {
      label,
      prefix,
      prefixEndsWithLoc,
    };
    inspect(cue, true, precomputed);
    // A bare proper name on the left of a comparison can inherit the location cue.
    if (prefixEndsWithLoc) continue;
    let barePlace: string | undefined;
    for (const [rx, isMultiWord] of TRAILING_PLACE_RXS) {
      const candidate = rx.exec(left)?.[1];
      if (!candidate) continue;
      if (isMultiWord && !isKnownUnmappedPlace(norm(candidate))) continue;
      barePlace = candidate;
      break;
    }
    if (!barePlace) continue;
    const right = precomputed.labelNorm ?? norm(label);
    if (!startsWithLocation(right)
      || isEmployerPlace(employerTail(left, left.length - barePlace.length))) continue;
    const key = norm(barePlace);
    // "Nowa Huta, Kraków" is a district with its city.
    if (PUNCT_COMPARISON_CUE.test(cue[0]) && !isKnownUnmappedPlace(key)) continue;
    const roleBefore = prefix.endsWith(' ' + key) && endsWithPhrase(prefix.slice(0, -(key.length + 1)), key);
    if ((roleBefore || /^\p{Lu}/u.test(barePlace) || isKnownUnmappedPlace(key)) && !isNonPlaceContext(key, barePlace) && !isPayOrQueryWord(key)
      && !isLevelOrTitleWord(key)
      && !endsWithPhrase(prefix)
      && !hintNormKeys.has(key)) {
      hintNormKeys.add(key);
      hints.push({ label: barePlace, start: left.length - barePlace.length, end: left.length });
    }
  }
  if (!hints.length) {
    // A parenthesized location such as "programista (Zakopane)" can specify the work place
    // when it carries a positive place signal (explicit location prefix or known unmapped place).
    for (const paren of query.matchAll(/\(\s*([^()]+?)\s*\)/g)) {
      const inner = paren[1].trim();
      const hasGeoQualifier = /^[\p{L}\p{M} -]+,\s*[A-Z]{2}$/u.test(inner);
      const explicitLocation = EXPLICIT_LOCATION_CUE.test(inner) || EXPLICIT_LOCATION_PREFIX.test(inner) || hasGeoQualifier;
      const label = workPlacePhrase(inner);
      const key = norm(label);
      if (!key || !/^\p{L}[\p{L}\p{M}\s-]*$/u.test(label)) continue;
      if (!explicitLocation && !isKnownUnmappedPlace(key)) continue;
      const outside = norm(`${query.slice(0, paren.index)} ${query.slice(paren.index + paren[0].length)}`);
      const roleCodes = matchedOccupationCodes(outside);
      const keyCodes = getPhraseIndex().phraseCodes.get(key);
      const sharesRoleCode = Boolean(keyCodes && hasAnyCode(roleCodes, keyCodes));
      if (!isNonPlaceContext(key, label)
        && !isTechContextForRole(key, roleCodes)
        && !isPayOrQueryWord(key)
        && !isBareNonPlaceToken(label, key, roleCodes)
        && !matchedLocations(key).length
        && !isLevelOrTitleWord(key)
        && !startsWithPhrase(key)
        && !sharesRoleCode
        && !isEmployerPlace(employerTail(query, paren.index))
        && !hintNormKeys.has(key)) {
        const labelIndex = query.indexOf(label, paren.index);
        hintNormKeys.add(key);
        hints.push({
          label,
          start: labelIndex,
          end: labelIndex >= 0 ? labelIndex + label.length : paren.index + paren[0].length,
        });
      }
    }
  }
  if (!hints.length) {
    // A standalone name after or before a known job title can be a place in a terse query.
    const shortQuery = query.split(/[,;]\s*(?=(?:firma|pracodawca|klient|siedziba|company|employer|client|headquarters)\b)/iu, 1)[0].replace(/[?!.\s]+$/u, '');
    const shortNormValue = shortQuery === query ? fullNorm : undefined;
    for (const [rx, isMultiWord] of TRAILING_PLACE_RXS) {
      const tail = rx.exec(shortQuery)?.[1];
      if (!tail) continue;
      const key = norm(tail);
      if (isMultiWord && !isKnownUnmappedPlace(key)) continue;
      const prefix = norm(shortQuery.slice(0, -tail.length));
      const roleBefore = endsWithPhrase(prefix, key);
      if (!roleBefore) continue;
      const roleCodes = endsWithPhraseCodes(prefix);
      const { phraseSet, phraseCodes } = getPhraseIndex();
      const isDomainGatedToken = BARE_ACRONYM_DOMAINS.has(key)
        || IT_TECH_TERMS.test(key) || BIZ_TECH_TERMS.test(key) || CAD_TECH_TERMS.test(key);
      const isKnownRoleToken = !isDomainGatedToken
        && (phraseSet.has(key) || phraseCodes.has(key))
        && !isKnownUnmappedPlace(key);
      if (!isNonPlaceContext(key, tail) && !isTechContextForRole(key, roleCodes)
        && !isPayOrQueryWord(key) && !isBareNonPlaceToken(tail, key, roleCodes)
        && !matchedLocations(key).length
        && !isLevelOrTitleWord(key)
        && !isKnownRoleToken
        && !matchesMultiWordPhraseEndingWith(shortQuery, key, shortNormValue)) {
        hints.push({ label: tail, start: shortQuery.length - tail.length, end: shortQuery.length });
        break;
      }
    }
    if (!hints.length) {
      // Sentence-initial capitalization is not a proper-noun signal, so a leading token before
      // a role only counts as an unresolved place when it matches a positive known-place signal.
      const shortNorm = shortNormValue ?? norm(shortQuery);
      if (!startsWithPhrase(shortNorm)) {
        for (const leadRx of LEADING_PLACE_RXS) {
          const leadMatch = leadRx.exec(shortQuery);
          if (!leadMatch) continue;
          const [, head, rest] = leadMatch;
          const key = norm(head);
          if (!isKnownUnmappedPlace(key) || matchedLocations(key).length) continue;
          const restNorm = norm(rest);
          const restAfterLevel = restNorm.replace(LEVEL_STRIP_RX, ' ').replace(/\s+/g, ' ').trim();
          const roleAfter = startsWithPhrase(restNorm)
            || (restAfterLevel !== restNorm && startsWithPhrase(restAfterLevel));
          if (roleAfter) {
            hints.push({ label: head, start: 0, end: head.length });
            break;
          }
        }
      }
    }
  }
  return hints;
}

function unresolvedWorkPlaces(query: string, context?: UnresolvedWorkPlaceContext): string[] {
  return unresolvedWorkPlaceSpans(query, false, context).map(({ label }) => label);
}

// English/international alias tokens present in ALIASES/UNIFORMED_PHRASES/OFFICIAL_PHRASES
// so role-backed Polish detection does not treat English occupation queries as Polish.
const ENGLISH_ALIAS_WORDS = new Set([
  'a', 'of', 'the', 'in', 'house', 'and', '&',
  'nurse', 'teacher', 'doctor', 'accountant', 'lawyer', 'cook', 'welder', 'driver', 'truck',
  'developer', 'software', 'engineer', 'engineering', 'manager', 'managing', 'director', 'head', 'chief',
  'operating', 'financial', 'officer', 'analyst', 'specialist', 'designer', 'graphic', 'architect', 'solution',
  'consultant', 'recruiter', 'talent', 'acquisition', 'coordinator', 'administrator', 'assistant', 'personal',
  'executive', 'representative', 'leader', 'shift', 'team', 'supervisor', 'planner', 'demand', 'buyer',
  'purchaser', 'broker', 'editor', 'translator', 'writer', 'copywriter', 'content', 'guard', 'worker',
  'operator', 'tester', 'test', 'automation', 'sales', 'sale', 'marketing', 'performance', 'social', 'media',
  'brand', 'category', 'trade', 'growth', 'event', 'communication', 'commerce', 'e', 'retail', 'store',
  'hotel', 'restaurant', 'facility', 'service', 'warehouse', 'logistics', 'supply', 'chain', 'procurement',
  'purchasing', 'maintenance', 'quality', 'site', 'construction', 'plant', 'production', 'process', 'mechanical',
  'electrical', 'hardware', 'project', 'program', 'product', 'owner', 'scrum', 'master', 'agile', 'coach',
  'business', 'development', 'partner', 'people', 'general', 'country', 'regional', 'area', 'export',
  'commercial', 'controlling', 'controller', 'auditor', 'tax', 'advisor', 'treasury', 'risk', 'reporting',
  'operations', 'legal', 'counsel', 'paralegal', 'compliance', 'payroll', 'benefits', 'compensation',
  'customer', 'success', 'support', 'client', 'account', 'key', 'inside', 'medical', 'freight', 'forwarder',
  'office', 'property', 'data', 'entry', 'scientist', 'system', 'network', 'database', 'security',
  'cybersecurity', 'cyber', 'helpdesk', 'help', 'desk', 'sysadmin', 'pentester', 'cloud', 'platform',
  'mobile', 'web', 'frontend', 'front', 'backend', 'back', 'fullstack', 'full', 'stack', 'devops', 'sre',
  'reliability', 'machine', 'learning', 'ml', 'mlops', 'ai', 'bi', 'qa', 'hr', 'hrbp', 'it', 'ux', 'ui',
  'ceo', 'cfo', 'cto', 'cio', 'cmo', 'coo', 'chro', 'pmo', 'dba', 'kam', 'bdr', 'sdr', 'seo', 'sem', 'ppc',
  'pr', 'public', 'relations', 'l', 'd', 'c', 'b', 'r', 'fp', 'ap', 'ar', 'gl', 'soc', 'erp', 'sap', 'vp',
  'delivery', 'generalist', 'employer', 'branding', 'java', 'python', 'javascript', 'typescript', 'react',
  'angular', 'node', '.net', 'c#', 'c++', 'php', 'ruby', 'golang', 'go', 'kotlin', 'swift', 'android', 'ios',
  'embedded', 'wordpress', 'salesforce', 'game', 'cnc', 'plc', 'picker', 'barman', 'barista', 'steward',
  'pilot', 'senator', 'minister', 'deputy', 'undersecretary', 'state', 'president', 'poland', 'polish', 'prime',
  'mayor', 'city', 'rural', 'municipality', 'judge', 'prosecutor', 'voivode', 'provincial', 'governor',
  'firefighter', 'fire', 'fighter', 'policeman', 'policewoman', 'police', 'probation', 'court', 'member',
  'parliament', 'sejm', 'mp', 'merchandiser', 'hostess', 'telemarketer', 'google', 'ads', 'pay', 'payable',
  'receivable', 'accounts', 'research', 'linux', 'windows',
  'finance', 'lean', 'programmer', 'end', 'tech', 'lead',
]);

interface PolishPhraseIndex {
  byFirstToken: Map<string, string[]>;
  fallback: string[];
}

let cachedPolishPhraseIndex: PolishPhraseIndex | null = null;

function getPolishPhraseIndex(): PolishPhraseIndex {
  if (cachedPolishPhraseIndex) return cachedPolishPhraseIndex;
  const byFirstToken = new Map<string, string[]>();
  const fallback: string[] = [];
  const seenPolishPhrases = new Set<string>();
  for (const cand of getPhraseIndex().phraseCandidates) {
    if (
      cand.addedEnglish ||
      seenPolishPhrases.has(cand.phrase) ||
      cand.phrase.split(/[\s/&-]+/).filter(Boolean).every((w) => ENGLISH_ALIAS_WORDS.has(w))
    ) {
      continue;
    }
    seenPolishPhrases.add(cand.phrase);
    const firstToken = FIRST_ALNUM_TOKEN.exec(cand.phrase)?.[0];
    if (!firstToken) {
      fallback.push(cand.phrase);
      continue;
    }
    const bucket = byFirstToken.get(firstToken);
    if (bucket) bucket.push(cand.phrase);
    else byFirstToken.set(firstToken, [cand.phrase]);
  }
  cachedPolishPhraseIndex = { byFirstToken, fallback };
  return cachedPolishPhraseIndex;
}

function isPolishQuestion(query: string, qNorm?: string): boolean {
  if (/[ąćęłńóśźż]/i.test(query)) return true;
  const normalized = qNorm ?? norm(query);
  if (/\b(?:ile|zarabia\w*|zarobk\w*|pensj\w*|wynagrodzen\w*|widelk\w*|stawk\w*|miejsce pracy|w|we|na|czy|albo|lub|oraz|firma|pracodawca|kraj|wojewodztw\w*|brutto|netto|sredni\w*|median[aye])\b/.test(normalized)) {
    return true;
  }
  if (/\b(?:in|for|or|and|salary|salaries|pay|earnings|wages?|compensation|work location|city|country)\b/.test(normalized)) {
    return false;
  }
  const { byFirstToken, fallback } = getPolishPhraseIndex();
  for (let i = 0; i < fallback.length; i++) {
    if (hasWord(normalized, fallback[i])) return true;
  }
  const seenTokens = new Set<string>();
  for (const match of normalized.matchAll(ALNUM_TOKENS_G)) {
    const token = match[0];
    if (seenTokens.has(token)) continue;
    seenTokens.add(token);
    const bucket = byFirstToken.get(token);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      if (hasWord(normalized, bucket[i])) return true;
    }
  }
  return false;
}

function workLocationQuestion(polish: boolean, unknown: string[], known: RequestedLocation[]): string {
  const labels = unknown.map((place) => '„' + place + '”').join(', ');
  const knownNames = known.map(({ name }) => name).join(', ');
  const context = knownNames ? (polish ? 'Rozpoznane miejsca pracy — ' : 'Recognised work locations — ') + knownNames + '. ' : '';
  return context + (polish
    ? unknown.length === 1
      ? 'Jakie miasto i kraj masz na myśli, pisząc ' + labels + '?'
      : 'Jakie miasta i kraje oznaczają miejsca pracy ' + labels + '?'
    : 'Which city and country do you mean by the work location ' + labels + '?');
}

interface FuzzyCandidate {
  kind: 'gus' | 'statutory_uniformed' | 'statutory_official';
  key: string;
  code: string | null;
  roleSlug: string | null;
  tokens: string[];
  bonus: number;
}

let cachedFuzzyCandidates: FuzzyCandidate[] | null = null;

function getFuzzyCandidates(): FuzzyCandidate[] {
  if (cachedFuzzyCandidates) return cachedFuzzyCandidates;
  const { phraseCandidates, aliasList } = getPhraseIndex();
  const fuzzyCandidates: FuzzyCandidate[] = [];
  for (const cand of phraseCandidates) {
    if (
      (cand.kind === 'statutory_uniformed' || cand.kind === 'statutory_official') &&
      cand.roleSlug &&
      !cand.phrase.includes(' ') &&
      cand.phrase !== 'mayor'
    ) {
      fuzzyCandidates.push({
        kind: cand.kind,
        key: `${cand.kind}:${cand.roleSlug}`,
        code: null,
        roleSlug: cand.roleSlug,
        tokens: [cand.phrase],
        bonus: 0.75,
      });
    } else if (
      cand.kind === 'gus' &&
      cand.roleSlug &&
      cand.priority === 2 &&
      !cand.fromRolePhrases &&
      !cand.phrase.includes('-') &&
      cand.code &&
      byCode.has(cand.code)
    ) {
      fuzzyCandidates.push({
        kind: 'gus',
        key: `gus:${cand.code}`,
        code: cand.code,
        roleSlug: cand.roleSlug,
        tokens: cand.phrase.split(' '),
        bonus: 0.75,
      });
    }
  }
  for (const x of aliasList) {
    if (byCode.has(x.code)) {
      fuzzyCandidates.push({
        kind: 'gus',
        key: `gus:${x.code}`,
        code: x.code,
        roleSlug: null,
        tokens: x.a.split(' '),
        bonus: 0.5,
      });
    }
  }
  for (const g of gusGroups) {
    if (g.c.length === 3 && byCode.has(g.c)) {
      fuzzyCandidates.push({
        kind: 'gus',
        key: `gus:${g.c}`,
        code: g.c,
        roleSlug: null,
        tokens: norm(g.n).split(' '),
        bonus: 0,
      });
    }
  }
  cachedFuzzyCandidates = fuzzyCandidates;
  return fuzzyCandidates;
}

function hasWord(text: string, phrase: string): boolean {
  if (!phrase) return false;
  for (let start = 0; ;) {
    const i = text.indexOf(phrase, start);
    if (i < 0) return false;
    const before = i === 0 ? ' ' : text[i - 1];
    const after = text[i + phrase.length] || ' ';
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
    start = i + 1;
  }
}

function eqSuffix(a: string, ai: number, b: string, bi: number): boolean {
  const rem = a.length - ai;
  if (rem !== b.length - bi) return false;
  for (let j = 0; j < rem; j++) {
    if (a.charCodeAt(ai + j) !== b.charCodeAt(bi + j)) return false;
  }
  return true;
}

function near(a: string, b: string): number {
  if (a === b) return 2;
  const lenA = a.length;
  const lenB = b.length;
  const minLen = lenA < lenB ? lenA : lenB;
  if (minLen < 4) return 0;
  let i = 0;
  while (i < minLen && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  const k = minLen - 2 > 4 ? minLen - 2 : 4;
  if (i >= k) return 1;
  if (lenA >= 5) {
    const diff = lenA - lenB;
    if (diff === 0) {
      if (eqSuffix(a, i + 1, b, i + 1)) return 1;
    } else if (diff === -1) {
      if (eqSuffix(a, i, b, i + 1)) return 1;
    } else if (diff === 1) {
      if (eqSuffix(a, i + 1, b, i)) return 1;
    }
  }
  return 0;
}

function commonPrefixLength(a: string, b: string): number {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) i++;
  return i;
}

function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev2 = new Array<number>(n + 1);
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ai === b.charCodeAt(j - 1) ? 0 : 1;
      let val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        ai === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev2;
    prev2 = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function suggestSlug(normalizedSlug: string, rawCode = ''): string | null {
  if (!normalizedSlug || getKnownAliasSlugs().has(normalizedSlug)) return null;
  let bestSlug: string | null = null;
  let bestDist = Infinity;
  let bestLenDiff = Infinity;
  let bestPrefix = -1;
  for (const candidate of CANONICAL_SLUGS) {
    if (rawCode) {
      const candidateCode = rolesBySlug.get(candidate)?.code ?? OFFICIAL_GUS_HINTS[candidate] ?? null;
      if (candidateCode !== rawCode) continue;
    }
    const maxDist = Math.min(2, Math.floor(Math.min(normalizedSlug.length, candidate.length) / 3));
    if (maxDist <= 0) continue;
    const dist = boundedEditDistance(normalizedSlug, candidate, maxDist);
    if (dist > maxDist) continue;
    const lenDiff = Math.abs(candidate.length - normalizedSlug.length);
    const prefix = commonPrefixLength(normalizedSlug, candidate);
    if (
      dist < bestDist ||
      (dist === bestDist && lenDiff < bestLenDiff) ||
      (dist === bestDist && lenDiff === bestLenDiff && prefix > bestPrefix)
    ) {
      bestSlug = candidate;
      bestDist = dist;
      bestLenDiff = lenDiff;
      bestPrefix = prefix;
    }
  }
  return bestSlug;
}

interface FuzzySuggestion {
  kind: 'gus' | 'statutory_uniformed' | 'statutory_official';
  code: string | null;
  roleSlug: string | null;
}

const STATUTORY_INFLECTION_ENDING_RX =
  /^(?:[aeiouy]|em|om|ow|ie|ej|im|ym|iu|ia|io|zy|iem|owi|ami|ach|ego|emu|ich|ych|ymi|imi|iom|iow|iej)$/;
// English institution noun that is edit-distance 1 from Polish genitive "ministra".
const STATUTORY_FUZZY_BLOCK = new Set(['ministry']);
// Different words one edit away from a statutory title (e.g. rezydent vs prezydent, premie vs premier).
const STATUTORY_FUZZY_BLOCK_RX = new RegExp(`^(?:${SHARED_WORK_STEMS.resident}\\w*|premi(?:e|i|om|ami|ach))$`);
const STATUTORY_PRESIDENT_PHRASE_RX = /\b(?:prezydent\w*|president\w*)\b/;
const STATUTORY_JUDGE_PHRASE_RX = /\b(?:sedzi\w*|judges?)\b/;
const STATUTORY_PRECEDING_QUALIFIER_RX = /(?:^|\s)(?:corporate|company)$/;
const STATUTORY_PRESIDENT_PRECEDING_QUALIFIER_RX =
  /(?:^|\s)(?:(?:senior|executive|assistant)\s+vice|vice|wice)$/;
const STATUTORY_JUDGE_PRECEDING_QUALIFIER_RX =
  /(?:^|\s)(?:sports|football|soccer|basketball|tennis|boxing|match)$/;
const STATUTORY_FOLLOWING_QUALIFIER_RX =
  /^(?:of (?:a |the )?)?(?:firm[ayie]?|spolk[aiye]|spolek|korporacj[ai]|przedsiebiorstw[ao]|zarzad[u]?|grup[ay]|bank[u]?|holding[u]?|fundacj[ai]|stowarzyszeni[ae]|klub[u]?|uczelni|uniwersytet[u]?|company|corp|corporation|enterprise|group|board|foundation|association|university|film(?:u|ow[aej]?)?|gr[ay]|ksiazk[ai]|serial[u]?|spektakl[u]?|sztuk[ai]|teatraln[aej]|plyt[ay]|album[u]?|utwor[u]?|produkt[u]?|telefon[u]?|aut[ao]|samochod[u]?|model[u]?|kolekcj[ai]|sezon[u]?|odcink[au]|aplikacj[ai]|uslug[ai]|wydarzeni[ae]|mark[ai]|kinow[aej]|movie|game|book|series|show|product|launch|release|season|episode|app)\b/;
const STATUTORY_PRESIDENT_FOLLOWING_QUALIFIER_RX =
  /^(?:(?:of (?:a |the )?)|(?:ds|do spraw) )?(?:engineering|sales|marketing|finance|operations|technology|hr|sprzedazy|finansow|marketingu|operacji)\b/;
const STATUTORY_JUDGE_FOLLOWING_QUALIFIER_RX =
  /^(?:of (?:a |the )?)?(?:sportow\w*|pilkars(?:k\w*|cy)|tenisow\w*|siatkars(?:k\w*|cy)|koszykars(?:k\w*|cy)|hokejow\w*|boksers(?:k\w*|cy)|zawodow|mecz(?:u|ow)?|sports|football|soccer|basketball|tennis|boxing|match)\b/;
const PREZYDENT_CITY_BEFORE_RX =
  /\bprezydent(?:a|em|owi|ow|om|ami|ach|k[ai]|ek|ce|cie)?(?:\s+(?:miasta|m\s*st))?$/;

// Head nouns that govern a following role noun in the genitive (e.g. "asystenta nauczyciela",
// "pomocnika kucharza"), so the head noun takes precedence over the genitive role phrase after it.
const GENITIVE_HEAD_NOUN_RX = /(?:^|\s)(?:asystent(?:a|ki|ce|ke|ow|ek)?|pomocnik(?:a|ow)?|pomocnic(?:y|a|e|ek)?|pomoc(?:y)?|praktykant(?:a|ki|ow|ek)?|stazyst(?:a|y|ki|ow|ek)?|zastepc(?:a|y|ow)?)$/;

function isPrecededByGenitiveHeadNoun(text: string, phrase: string): boolean {
  if (!phrase) return false;
  let foundAny = false;
  for (let start = 0; ;) {
    const i = text.indexOf(phrase, start);
    if (i < 0) return foundAny;
    const beforeChar = i === 0 ? ' ' : text[i - 1];
    const afterChar = text[i + phrase.length] || ' ';
    if (!/[a-z0-9]/.test(beforeChar) && !/[a-z0-9]/.test(afterChar)) {
      foundAny = true;
      const prefix = text.slice(0, i).trimEnd();
      if (!GENITIVE_HEAD_NOUN_RX.test(prefix)) return false;
    }
    start = i + 1;
  }
}

// Following qualifiers that change the occupation meaning of a ROLE_PHRASES entry
// (e.g. "architekta wnętrz" is an interior designer, not the licensed building architect page,
// and "nauczyciele akademiccy" are university professors in GUS group 231, not school teachers).
const ROLE_PHRASE_FOLLOWING_DISQUALIFIERS: Record<string, RegExp> = {
  architekt: /^wnetrz\b/,
  nauczyciel: /^akademic(?:k\w*|cy)\b/,
  lekarz: /^(?:weterynarii|dentyst\w*)\b/,
};

function isFollowedByRoleDisqualifier(text: string, roleSlug: string | null, phrase: string): boolean {
  if (!roleSlug || !phrase) return false;
  const rx = ROLE_PHRASE_FOLLOWING_DISQUALIFIERS[roleSlug];
  if (!rx) return false;
  let foundAny = false;
  for (let start = 0; ;) {
    const i = text.indexOf(phrase, start);
    if (i < 0) return foundAny;
    const beforeChar = i === 0 ? ' ' : text[i - 1];
    const afterChar = text[i + phrase.length] || ' ';
    if (!/[a-z0-9]/.test(beforeChar) && !/[a-z0-9]/.test(afterChar)) {
      foundAny = true;
      const tail = text.slice(i + phrase.length).trimStart();
      if (!rx.test(tail)) return false;
    }
    start = i + 1;
  }
}

function isStatutoryDisqualified(phrase: string, head: string, tail: string, roleSlug?: string | null): boolean {
  if ((head && STATUTORY_PRECEDING_QUALIFIER_RX.test(head)) || (tail && STATUTORY_FOLLOWING_QUALIFIER_RX.test(tail))) {
    return true;
  }
  const isPresident = roleSlug ? roleSlug === 'prezydent' : STATUTORY_PRESIDENT_PHRASE_RX.test(phrase);
  if (isPresident && (
    (head && STATUTORY_PRESIDENT_PRECEDING_QUALIFIER_RX.test(head))
    || (tail && STATUTORY_PRESIDENT_FOLLOWING_QUALIFIER_RX.test(tail))
  )) {
    return true;
  }
  const isJudge = roleSlug ? roleSlug === 'sedzia' : STATUTORY_JUDGE_PHRASE_RX.test(phrase);
  if (isJudge && (
    (head && STATUTORY_JUDGE_PRECEDING_QUALIFIER_RX.test(head))
    || (tail && STATUTORY_JUDGE_FOLLOWING_QUALIFIER_RX.test(tail))
  )) {
    return true;
  }
  return false;
}

function hasStatutoryDisqualifier(text: string, phrase: string, roleSlug?: string | null): boolean {
  if (!phrase) return false;
  let foundAny = false;
  for (let start = 0; ;) {
    const i = text.indexOf(phrase, start);
    if (i < 0) return foundAny;
    const before = i === 0 ? ' ' : text[i - 1];
    const afterIdx = i + phrase.length;
    const after = text[afterIdx] || ' ';
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
      foundAny = true;
      const head = text.slice(0, i).trimEnd();
      const tail = text.slice(afterIdx).trimStart();
      if (!isStatutoryDisqualified(phrase, head, tail, roleSlug)) return false;
    }
    start = i + 1;
  }
}

function isEditDistanceOne(a: string, b: string): boolean {
  const lenA = a.length;
  const lenB = b.length;
  const diff = lenA - lenB;
  if (diff < -1 || diff > 1) return false;
  const minLen = lenA < lenB ? lenA : lenB;
  let i = 0;
  while (i < minLen && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  if (diff === 0) return i < lenA && eqSuffix(a, i + 1, b, i + 1);
  if (diff === -1) return eqSuffix(a, i, b, i + 1);
  return eqSuffix(a, i + 1, b, i);
}

function nearStatutory(word: string, token: string): number {
  if (word === token) return 2;
  if (STATUTORY_FUZZY_BLOCK.has(word) || STATUTORY_FUZZY_BLOCK_RX.test(word)) return 0;
  const minLen = word.length < token.length ? word.length : token.length;
  if (minLen < 4) return 0;
  if (
    token.length >= 5 &&
    word.length > token.length &&
    word.length <= token.length + 3 &&
    word.startsWith(token) &&
    STATUTORY_INFLECTION_ENDING_RX.test(word.slice(token.length))
  ) {
    return 1;
  }
  if (isEditDistanceOne(word, token)) return 1;
  return 0;
}

function suggestCodes(raw: string, maxCount = 5, fullNormalized?: string): FuzzySuggestion[] {
  const normalized = norm(raw);
  const disqualifierText = fullNormalized ?? normalized;
  const { cityWords } = getRegionIndex();
  const words = normalized
    .replace(LEVEL_STRIP_RX, ' ')
    .split(' ')
    .filter((w) => w.length > 2 && !isPayOrQueryWord(w) && !cityWords.has(w));
  if (!words.length) return [];
  const fuzzyCandidates = getFuzzyCandidates();
  const best = new Map<string, { candidate: FuzzyCandidate; score: number }>();
  const wordCount = words.length;
  for (let c = 0; c < fuzzyCandidates.length; c++) {
    const candidate = fuzzyCandidates[c];
    const isStatutory = candidate.kind !== 'gus';
    const tokens = candidate.tokens;
    const tokenCount = tokens.length;
    let sc = 0;
    let matchedWords = 0;
    let matchedFirstToken = false;
    const matchedTokenIds = new Set();
    const isCanonicalRole = !isStatutory && candidate.roleSlug !== null;
    for (let wi = 0; wi < wordCount; wi++) {
      const w = words[wi];
      if (isStatutory && hasStatutoryDisqualifier(disqualifierText, w, candidate.roleSlug)) continue;
      if (
        isCanonicalRole &&
        (isFollowedByRoleDisqualifier(disqualifierText, candidate.roleSlug, w) ||
          isPrecededByGenitiveHeadNoun(disqualifierText, w))
      ) continue;
      let bestWordScore = 0;
      let bestToken = -1;
      for (let ti = 0; ti < tokenCount; ti++) {
        const s = isStatutory ? nearStatutory(w, tokens[ti]) : near(w, tokens[ti]);
        if (s > 0 && ti === 0) matchedFirstToken = true;
        if (s > bestWordScore) {
          bestWordScore = s;
          bestToken = ti;
          if (s === 2) break;
        }
      }
      if (bestWordScore > 0) {
        matchedWords++;
        matchedTokenIds.add(bestToken);
      }
      sc += bestWordScore;
    }
    if (!sc) continue;
    // Canonical role fuzzy candidates require every query word to match so multi-word
    // non-role queries (e.g. "hydraulika siłowa", "nauczyciele akademiccy") do not promote a roleSlug.
    if (isCanonicalRole && (matchedWords < wordCount || matchedTokenIds.size < tokenCount)) continue;
    // Guard against multi-word subordinate aliases (e.g. "asystent nauczyciela",
    // "pomocnik kucharza") outranking a single-word primary role when the query
    // contains only the inflected role noun.
    const subordinatePenalty = !isStatutory && wordCount === 1 && tokenCount > 1 && !matchedFirstToken ? 1.1 : 0;
    const v = sc + candidate.bonus - 0.05 * tokenCount - subordinatePenalty;
    const prev = best.get(candidate.key);
    if (!prev || v > prev.score) best.set(candidate.key, { candidate, score: v });
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.candidate.key.localeCompare(b.candidate.key))
    .slice(0, maxCount)
    .map(({ candidate }) => ({ kind: candidate.kind, code: candidate.code, roleSlug: candidate.roleSlug }));
}

const LEADING_REGION_WRAPPER = /^(?:(?:w|we|in|na)(?: |$))?(?:(?:woj|wojewodztwo|wojewodztwie|wojewodztwa|miasto|miescie|region|regionie|voivodeship|province)(?: |$))?$/;
const TRAILING_REGION_WRAPPER = /^(?:voivodeship|province|region)?(?: ?pl)?$/;

function isValidBetweenWrapper(gap: string): boolean {
  if (!gap || TRAILING_REGION_WRAPPER.test(gap) || LEADING_REGION_WRAPPER.test(gap)) return true;
  const parts = gap.split(' ');
  for (let i = 1; i < parts.length; i++) {
    if (TRAILING_REGION_WRAPPER.test(parts.slice(0, i).join(' '))
      && LEADING_REGION_WRAPPER.test(parts.slice(i).join(' '))) {
      return true;
    }
  }
  return false;
}

function resolveRegionSlug(input: unknown): string {
  if (input === undefined) return 'polska';
  if (typeof input !== 'string') {
    throw new ToolInputError('The region parameter must be a string, such as "polska", "warszawa", or "małopolskie".');
  }
  if (input.length > MAX_RAW_INPUT_LENGTH) {
    throw new ToolInputError(`The region parameter must be at most ${MAX_REGION_LENGTH} characters.`);
  }
  const trimmed = input.trim();
  if (trimmed.length > MAX_REGION_LENGTH) {
    throw new ToolInputError(`The region parameter must be at most ${MAX_REGION_LENGTH} characters.`);
  }
  const raw = trimmed.toLowerCase();
  const n = norm(raw);
  if (!raw || ['polska', 'cala polska', 'poland', 'nationwide', 'all of poland'].includes(n)) return 'polska';
  if (findForeignPlaces(n).length) {
    throw new ToolInputError(`The region "${trimmed}" is outside the scope of this tool. It covers Poland only.`);
  }
  if (Object.hasOwn(GUS_REGIONS, raw)) return raw;
  const { normalizedRegionSlugs, regionQualifierPhrases } = getRegionIndex();
  const normalizedSlug = normalizedRegionSlugs.get(n);
  if (normalizedSlug !== undefined) return normalizedSlug;
  const locations = matchedLocations(n);
  const detected = findRegion(n, locations);
  if (detected.slug === null) {
    throw new ToolInputError('Do you mean excluding only the city of Warsaw or the entire Warsaw capital region? Use "mazowieckie-reg" for the latter.');
  }
  const nonPoland = locations.filter(({ region }) => region !== 'polska');
  const cityMatches = nonPoland.filter(({ phrase }) => !regionQualifierPhrases.has(phrase));
  const qualifierMatches = nonPoland.filter(({ phrase }) => regionQualifierPhrases.has(phrase));
  const uniqueRegions = collapseMazoviaRegions(nonPoland.map(({ region }) => region));
  const uniqueCities = new Set(cityMatches.map(({ name }) => name));
  let matchedLocationSpans: { start: number; end: number }[] | null | undefined;
  const hasMultipleRegions = uniqueRegions.size > 1 || uniqueCities.size > 1
    || comparisonLocations(n, locations, trimmed, (spans) => {
      matchedLocationSpans = spans;
    }).length > 1;
  if (!hasMultipleRegions && detected.phrase && detected.index >= 0 && cityMatches.length <= 1 && qualifierMatches.length <= 1) {
    const kept = nonPoland.length
      ? nonPoland
      : locations.filter(({ index }) => index === detected.index);
    if (kept.length > 0) {
      const keptIndexes = new Set(kept.map(({ index }) => index));
      const rest = locations
        .filter(({ index, region }) => !keptIndexes.has(index) && region === 'polska')
        .reduceRight(
          (text, { index, phrase }) => text.slice(0, index) + ' '.repeat(phrase.length) + text.slice(index + phrase.length),
          n,
        );
      const first = kept[0];
      const last = kept[kept.length - 1];
      const before = rest.slice(0, first.index).trim();
      const after = rest.slice(last.index + last.phrase.length).trim();
      const betweenValid = kept.slice(1).every((match, i) => {
        const prev = kept[i];
        const gap = rest.slice(prev.index + prev.phrase.length, match.index).trim();
        return isValidBetweenWrapper(gap);
      });
      if (LEADING_REGION_WRAPPER.test(before) && TRAILING_REGION_WRAPPER.test(after) && betweenValid) {
        return detected.slug;
      }
    }
  }
  if (unresolvedWorkPlaces(trimmed, { fullNorm: n, locations, matchedLocationSpans }).length) {
    throw new ToolInputError('Could not resolve every work location. Use find_occupation to clarify the place before requesting pay.');
  }
  if (hasMultipleRegions) {
    throw new ToolInputError('Use one region per call. Call get_occupation_salary separately for each supported data region.');
  }
  throw new ToolInputError(
    `Unknown region "${trimmed}". Use "polska" for all of Poland, "warszawa", "mazowieckie-reg", or a voivodeship name such as "małopolskie".`,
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
  intent?: 'regional_pay' | 'median_pay' | 'clarify_region' | 'unsupported_geography' | 'compare_locations';
  locations?: RequestedLocation[];
  foreignPlaces?: string[];
  detectedContext: {
    level: LevelKey;
    region: string | null;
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
const SEARCH_FALLBACK_URL = withUtm('/widelki-dla-stanowiska/');

const B2B_CONTRACT_RX = new RegExp(`\\bb2b\\b|kontrakt|${SHARED_WORK_STEMS.invoice}|\\b(invoice|invoicing|self[ -]employed)\\b`);

export function searchOccupations(rawArgs: Record<string, unknown>): McpToolEnvelope<SearchOccupationResult> {
  assertAllowedKeys(rawArgs, SEARCH_ALLOWED_KEYS, 'find_occupation');

  if (typeof rawArgs.query !== 'string') {
    throw new ToolInputError(
      'Enter an occupation or job title in query, such as "software developer", "główna księgowa", or "nurse".',
    );
  }
  if (rawArgs.query.length > MAX_RAW_INPUT_LENGTH) {
    throw new ToolInputError(
      `Enter a job title of 1 to ${MAX_QUERY_LENGTH} characters in query, such as "software developer" or "księgowa".`,
    );
  }
  const query = rawArgs.query.trim();
  if (!query || query.length > MAX_QUERY_LENGTH) {
    throw new ToolInputError(
      `Enter a job title of 1 to ${MAX_QUERY_LENGTH} characters in query, such as "software developer" or "księgowa".`,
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
  let polishQuery: boolean | undefined;
  const isPolishQuery = () => (polishQuery ??= isPolishQuestion(query, qNorm));

  let detectedLevel: LevelKey = 'typical';
  for (const [k, rx] of LEVEL_RX) {
    if (rx.test(qNorm)) {
      detectedLevel = k;
      break;
    }
  }
  const locations = matchedLocations(qNorm);
  const { slug: detectedRegion, phrase: place, index: placeIndex } = findRegion(qNorm, locations);
  const foreignPlaces = findForeignPlaces(qNorm);
  const declaredCountry = /(?:^|[\s,(])(?:kraj|country)\s*:\s*([\p{L}][\p{L}\p{M} -]*)(?=[,;!?.)]|$)/iu.exec(query)?.[1]?.trim();
  if (declaredCountry && !['polska', 'poland', 'nie wiem', 'brak', 'unknown'].includes(norm(declaredCountry)) && !foreignPlaces.length) {
    foreignPlaces.push(declaredCountry);
  }
  let matchedLocationSpans: { start: number; end: number }[] | null | undefined;
  const compared = comparisonLocations(qNorm, locations, query, (spans) => {
    matchedLocationSpans = spans;
  });
  const unknownPlaceSpans = foreignPlaces.length || detectedRegion === null
    ? []
    : unresolvedWorkPlaceSpans(query, true, {
        fullNorm: qNorm,
        locations,
        matchedLocationSpans,
      });
  const unknownPlaces = unknownPlaceSpans.map(({ label }) => label);
  const { regionQualifierPhrases, regionAliases } = getRegionIndex();
  const hasComparisonCue = compared.length > 1 || [...query.matchAll(PLACE_COMPARISON_PUNCT)].some((cue) => {
    const before = norm(query.slice(0, cue.index));
    const rawAfter = query.slice(cue.index + cue[0].length);
    const after = norm(workPlacePhrase(rawAfter));
    if (PUNCT_COMPARISON_CUE.test(cue[0]) && (
      /^(?:(?:w|we|in)\s+)?(?:woj\.?|województw\p{L}*|wojewodztw\p{L}*|voivodeship)\b/iu.test(rawAfter)
      || regionQualifierPhrases.has(after)
      || regionAliases.get(after) === 'polska'
    )) return false;
    const names = [...locations.map(({ phrase }) => phrase), ...unknownPlaces.map(norm)];
    return names.some((name) => before.endsWith(name)) && names.some((name) => after === name);
  });
  const unknownSingleNorm = unknownPlaces.length === 1 ? norm(unknownPlaces[0]) : '';
  const hasExplicitLocalityPrefix = unknownPlaces.length === 1 && (() => {
    const unknownIdx = qNorm.indexOf(unknownSingleNorm);
    const beforeNorm = unknownIdx >= 0 ? qNorm.slice(0, unknownIdx) : '';
    const rawIdx = query.indexOf(unknownPlaces[0]);
    const beforeRaw = rawIdx >= 0 ? query.slice(0, rawIdx) : '';
    return /(?:^|\s)(?:miescie|miasto|miasta|miejscowosci|miejscowosc|wsi|wies|gminie|gminy|gmina|powiecie|powiatu|powiat|city of|the city of|the region of)\s+$/.test(beforeNorm)
      || /(?:^|[\s,(])(?:miejsce pracy|miasto|work location|city)\s*:\s*$/iu.test(beforeRaw);
  })();
  // "na Krzykach we Wrocławiu", "we Wrocławiu na Krzykach", or "w Warszawie w Śródmieściu": a district directly paired with its city.
  // Any punctuated or conjunction-separated list ("w Pcimiu, pracodawca Kraków", "w Krakowie, w Pcimiu") still needs a question.
  const isDistrictOfKnownCity = (): boolean => {
    const rawUnknown = unknownPlaceSpans[0];
    const unknownSpan = resolveUnknownPlaceSpan(query, qNorm, rawUnknown);
    // "w Pcimiu a w Krakowie" names two places, so the trailing conjunction rules out a district.
    if (!unknownSpan || !rawUnknown || rawUnknown.start < 0 || /\sa$/.test(unknownSpan.phrase)) return false;
    const rawLocationSpans = rawSpansForMatches(query, qNorm, locations);
    if (!rawLocationSpans) return false;
    const unknownEnd = unknownSpan.index + unknownSpan.phrase.length;
    return locations.some(({ index, phrase, region }, locIdx) => {
      if (region === 'polska' || regionQualifierPhrases.has(phrase)) return false;
      const rawCity = rawLocationSpans[locIdx];
      if (!rawCity) return false;
      if (
        index > unknownEnd
        && /^\s+(?:we?|in)\s+$/.test(qNorm.slice(unknownEnd, index))
        && rawCity.start > rawUnknown.end
        && /^\s+(?:we?|in)\s+$/iu.test(query.slice(rawUnknown.end, rawCity.start))
      ) return true;
      const cityEnd = index + phrase.length;
      const gapNorm = qNorm.slice(cityEnd, unknownSpan.index);
      const gapRaw = query.slice(rawCity.end, rawUnknown.start);
      if (!(cityEnd < unknownSpan.index && rawCity.end < rawUnknown.start)) return false;
      if (/^\s+na\s+$/.test(gapNorm) && /^\s+na\s+$/iu.test(gapRaw)) return true;
      // "w Warszawie w Śródmieściu" jest dzielnicą; "w Warszawie w Pcimiu" zostaje pytaniem o miejsce.
      return /^\s+(?:we?)\s+$/.test(gapNorm)
        && /^\s+(?:we?)\s+$/iu.test(gapRaw)
        && /^(?:mokotow|krzyk|srodmiesc|prag|wol[aeiy]|ochoci|ochot[aey]|zoliborz|ursynow|bemow|bialolek|targowk|rembertow|wilanow|ursus|wloch|wrzeszcz|podgorz|nowej? huc|nowa huta)/.test(unknownSpan.phrase);
    });
  };
  const explicitBroaderScope = !hasComparisonCue && unknownPlaces.length === 1 && (
    locations.some(({ index, phrase, region }) =>
      region !== 'polska' && (
        /\b(?:woj|wojewodztw\w*|voivodeship)\s*$/.test(qNorm.slice(0, index)) || CAPITAL_REGION.test(phrase)
      ))
    || (!isKnownUnmappedPlace(unknownSingleNorm) && !hasExplicitLocalityPrefix && isDistrictOfKnownCity())
  );
  const unresolvedLocation = unknownPlaces.length > 0 && !explicitBroaderScope;
  const isDeclaredDomestic = !hasComparisonCue && locations.some(({ region }) => region === 'polska');
  let detectedContract: 'uop' | 'b2b' = 'uop';
  if (B2B_CONTRACT_RX.test(qNorm)) detectedContract = 'b2b';

  const detectedContext = { level: detectedLevel, region: detectedRegion, contract: detectedContract };
  const availableRegions = ['polska', ...Object.keys(gus.regions)];
  const availableLevels: LevelKey[] = ['typical', 'junior', 'mid', 'senior', 'lead'];
  const searchBase = { query, detectedContext, availableRegions, availableLevels };
  // Detect Polish city-mayor phrases (e.g. "prezydent Warszawy") before stripping the city token.
  const isCityMayorQuery = locations.some(({ region, phrase, index }) => {
    if (region === 'polska' || regionQualifierPhrases.has(phrase)) return false;
    const beforeLoc = qNorm.slice(0, index).trimEnd();
    if (!PREZYDENT_CITY_BEFORE_RX.test(beforeLoc)) return false;
    const beforePrezydent = beforeLoc.replace(PREZYDENT_CITY_BEFORE_RX, '').trimEnd();
    return !isStatutoryDisqualified('prezydent', beforePrezydent, '', 'prezydent');
  });
  const effectiveLocationRegions = collapseMazoviaRegions(locations.map(({ region }) => region));
  const compatibleLocations =
    detectedRegion !== null &&
    (effectiveLocationRegions.size === 0 || (effectiveLocationRegions.size === 1 && effectiveLocationRegions.has(detectedRegion)));
  const resolvedUnknownPlaceSpan = explicitBroaderScope
    ? resolveUnknownPlaceSpan(query, qNorm, unknownPlaceSpans[0])
    : null;
  const unknownPlaceSpan = resolvedUnknownPlaceSpan
    && !locations.some((loc) => spansOverlap(loc, resolvedUnknownPlaceSpan))
    ? resolvedUnknownPlaceSpan
    : null;
  const knownPlaceSpans = compared.length > 1
    ? locations
    : compatibleLocations
      ? locations.filter(({ region }) => region !== 'polska')
      : place && placeIndex >= 0 && detectedRegion !== 'polska'
        ? [{ index: placeIndex, phrase: place }]
        : [];
  const placeSpans = unknownPlaceSpan
    && !knownPlaceSpans.some((loc) => spansOverlap(loc, unknownPlaceSpan))
    ? [...knownPlaceSpans, unknownPlaceSpan]
    : knownPlaceSpans;
  const withoutPlace = placeSpans.length ? stripLocationSpans(qNorm, placeSpans) : qNorm;
  const occupationQuery = withoutPlace.replace(REGIONAL_PAY_WORDS, ' ').replace(/\s+/g, ' ').trim();

  const median = /\bmedian(?:a|y|e|ie|owi)?\b/.test(qNorm);
  const average = /\b(?:sredni\w*|przecietn\w*|average|mean)\b/.test(qNorm);
  const aggregateSpans = compatibleLocations
    ? (unknownPlaceSpan ? [...locations, unknownPlaceSpan] : locations)
    : null;
  const aggregateWithoutPlace = aggregateSpans !== null
    ? stripLocationSpans(qNorm, aggregateSpans)
    : null;
  const aggregateQuery = compared.length > 1
    ? occupationQuery.replace(/\b(?:czy|albo|lub|oraz|porownaj|porownanie|compare|vs|versus|and|or|a|kontra)\b/g, ' ')
    : aggregateWithoutPlace !== null
      ? aggregateWithoutPlace
          .replace(REGIONAL_PAY_WORDS, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : occupationQuery;
  const aggregateOnly = (average || median) && !/[a-z0-9]/.test(aggregateQuery);
  const national = detectedRegion === 'polska' && compared.length < 2;

  let special: {
    intent: NonNullable<SearchOccupationResult['intent']>;
    explanation: string;
    source: SourceItem;
    path: string;
  } | undefined;
  if (foreignPlaces.length) {
    special = {
      intent: 'unsupported_geography',
      explanation: 'This MCP covers Poland only. The request names ' + foreignPlaces.join(', ') +
        ' outside that scope. No Polish salary is substituted and a cross-country comparison is unavailable.',
      source: serviceProvenance().source.sources[0],
      path: '/mcp/',
    };
  } else if (detectedRegion === null) {
    special = {
      intent: 'clarify_region',
      explanation: 'Do you mean excluding only the city of Warsaw or excluding the entire Warsaw capital region (Warsaw and surrounding districts)?',
      source: REGIONAL_PAY_SOURCE,
      path: REGIONAL_PAY_PATH,
    };
  } else if (unresolvedLocation) {
    const scope = serviceProvenance().source.sources[0];
    const polish = isPolishQuery();
    special = {
      intent: isDeclaredDomestic ? 'unsupported_geography' : 'clarify_region',
      explanation: isDeclaredDomestic
        ? (polish
            ? 'Miejsce pracy jest w Polsce, ale dostępne dane nie przypisują „' + unknownPlaces.join('”, „') +
              '” do obszaru płacowego. Szacunek dla tej miejscowości jest niedostępny.'
            : 'The work location is in Poland, but the available data cannot map “' + unknownPlaces.join('”, “') +
              '” to a pay region. An estimate for that locality is unavailable.')
        : workLocationQuestion(polish, unknownPlaces, locations),
      source: scope,
      path: '/mcp/',
    };
  } else if (median && aggregateOnly) {
    const nationalMedianSource = getNationalMedianSource();
    special = {
      intent: 'median_pay',
      explanation: national
        ? 'See the median section on the linked page for the national gross median from GUS and its reporting period.'
        : 'This tool has no median for the requested area. The linked GUS median section is a nationwide reference only.',
      source: nationalMedianSource,
      path: nationalMedianSource.url,
    };
  } else if (aggregateOnly || (place && !/[a-z0-9]/.test(aggregateQuery))) {
    special = {
      intent: 'regional_pay',
      explanation: national
        ? 'See the linked page for the national average from GUS and its reporting period.'
        : compared.length > 1
          ? 'See the linked regional pay directory for the requested places and each available GUS Local Data Bank (BDL) average, period and coverage.'
          : 'See the linked regional pay page for average monthly gross wages from the GUS Local Data Bank (BDL), with the period and geographic coverage stated there.' +
            (explicitBroaderScope && detectedRegion ? ' Requested broader data region: ' + dataRegionName(detectedRegion) + '.' : ''),
      source: national ? NATIONAL_AVERAGE_SOURCE : REGIONAL_PAY_SOURCE,
      path: national ? NATIONAL_AVERAGE_SOURCE.url : regionalPayPath(compared.length > 1 ? '' : place),
    };
  }
  if (special) {
    return createEnvelope<SearchOccupationResult>({
      ratesYear: null,
      data: {
        ...searchBase,
        intent: special.intent,
        detectedContext: { ...detectedContext, region: null },
        ...(foreignPlaces.length ? { foreignPlaces } : {}),
        ...(locations.length ? { locations: locations.map(({ name, region }) => ({ name, region })) } : {}),
        ambiguous: special.intent === 'clarify_region',
        matches: [],
      },
      explanation: special.explanation,
      nextSteps: [],
      primarySource: special.source.name,
      sources: [special.source],
      pathOrUrl: special.path,
      disclaimer: withContact('This result does not include a salary figure.'),
      method: 'Identifies scope and routes aggregate queries to the relevant published statistics.',
    });
  }

  const allMatches: OccupationMatch[] = [];
  const seenKey = new Set<string>();
  const pushMatch = (m: OccupationMatch) => {
    const key = m.kind === 'gus' ? `gus:${m.code}` : `${m.kind}:${m.roleSlug}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    allMatches.push(m);
  };

  // Handle group codes directly.
  // Reject amount cues anywhere in the query and require 3-digit codes when pay wording is present.
  const strippedCode = AMOUNT_CUE_RX.test(qNorm)
    ? ''
    : aggregateQuery
        .replace(LEVEL_STRIP_RX, ' ')
        .replace(CODE_LABEL_STRIP_RX, ' ')
        .replace(/\b(?:cala|calej|all)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
  const codeQuery = strippedCode.length < 3 && PAY_WORDING_RX.test(qNorm) ? '' : strippedCode;
  if (/^\d{1,3}$/.test(codeQuery) && byCode.has(codeQuery)) {
    const g = byCode.get(codeQuery)!;
    pushMatch({
      kind: 'gus',
      code: g.c,
      groupName: g.n,
      roleSlug: null,
      roleName: null,
      relatedCodes: [],
      matchQuality: 'exact',
      url: gusGroupUrl(g.c, g.n),
    });
  }

  const buildStatutoryMatch = (
    kind: 'statutory_uniformed' | 'statutory_official',
    roleSlug: string,
    matchQuality: 'statutory' | 'fuzzy',
  ): OccupationMatch | null => {
    if (kind === 'statutory_uniformed') {
      const u = uniformedBySlug.get(roleSlug);
      if (!u) return null;
      return {
        kind: 'statutory_uniformed',
        code: null,
        groupName: `${u.name} (uniformed service outside the GUS survey)`,
        roleSlug: u.slug,
        roleName: u.name,
        relatedCodes: [],
        matchQuality,
        url: `/zarobki/${u.slug}/`,
      };
    }
    const o = officialsBySlug.get(roleSlug);
    if (!o) return null;
    const hint = OFFICIAL_GUS_HINTS[o.slug];
    return {
      kind: 'statutory_official',
      code: null,
      groupName: `${o.name} (pay set by legislation)`,
      roleSlug: o.slug,
      roleName: o.name,
      relatedCodes: hint ? [hint] : [],
      matchQuality,
      url: `/zarobki/${o.slug}/`,
    };
  };

  if (isCityMayorQuery) {
    const mayorMatch = buildStatutoryMatch('statutory_official', 'burmistrz', 'statutory');
    if (mayorMatch) pushMatch(mayorMatch);
  }

  // Keep the existing precedence and avoid adding a less specific English
  // result inside an established title (e.g. architect in software architect),
  // or a shorter statutory phrase contained within a longer statutory title
  // (e.g. ministrow in prezesa rady ministrow, prezydenta in prezydenta miasta).
  const phraseMatches = matchingPhraseCandidates(withoutPlace);
  for (const cand of phraseMatches) {
    if (cand.addedEnglish && phraseMatches.some((known) =>
      !known.addedEnglish && known.phrase.length > cand.phrase.length && hasWord(known.phrase, cand.phrase))) continue;
    if (cand.fromRolePhrases && (
      isPrecededByGenitiveHeadNoun(withoutPlace, cand.phrase) ||
      isFollowedByRoleDisqualifier(withoutPlace, cand.roleSlug, cand.phrase)
    )) continue;
    if (isCityMayorQuery && cand.kind === 'statutory_official' && cand.roleSlug === 'prezydent') continue;
    if ((cand.kind === 'statutory_uniformed' || cand.kind === 'statutory_official') && (
      hasStatutoryDisqualifier(qNorm, cand.phrase, cand.roleSlug) ||
      phraseMatches.some((longer) =>
        (longer.kind === 'statutory_uniformed' || longer.kind === 'statutory_official')
        && longer.phrase.length > cand.phrase.length && hasWord(longer.phrase, cand.phrase))
    )) continue;

    if (cand.kind === 'statutory_uniformed' || cand.kind === 'statutory_official') {
      const statutoryMatch = buildStatutoryMatch(cand.kind, cand.roleSlug!, 'statutory');
      if (statutoryMatch) pushMatch(statutoryMatch);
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
      url: role ? `/zarobki/${role.slug}/` : gusGroupUrl(g.c, g.n),
    });
  }

  // Add related groups after the primary result.
  const firstMatch = allMatches[0];
  const hintOnly = new Set<OccupationMatch>();
  if (firstMatch && firstMatch.relatedCodes.length > 0) {
    for (const relCode of firstMatch.relatedCodes) {
      const rg = byCode.get(relCode);
      if (!rg) continue;
      const before = allMatches.length;
      pushMatch({
        kind: 'gus',
        code: rg.c,
        groupName: rg.n,
        roleSlug: null,
        roleName: null,
        relatedCodes: [],
        matchQuality: 'alias',
        url: gusGroupUrl(rg.c, rg.n),
      });
      if (firstMatch.kind === 'statutory_official' && allMatches.length > before) hintOnly.add(allMatches[allMatches.length - 1]);
    }
  }

  // Fall back to fuzzy matching for typos or inflected words.
  if (allMatches.length === 0) {
    for (const suggestion of suggestCodes(occupationQuery, limit, qNorm)) {
      if (suggestion.kind === 'statutory_uniformed' || suggestion.kind === 'statutory_official') {
        const statutoryMatch = buildStatutoryMatch(suggestion.kind, suggestion.roleSlug!, 'fuzzy');
        if (statutoryMatch) pushMatch(statutoryMatch);
        continue;
      }
      const g = suggestion.code ? byCode.get(suggestion.code) : undefined;
      if (!g) continue;
      const role = suggestion.roleSlug ? rolesBySlug.get(suggestion.roleSlug) ?? null : null;
      pushMatch({
        kind: 'gus',
        code: g.c,
        groupName: g.n,
        roleSlug: role?.slug ?? null,
        roleName: role?.name ?? null,
        relatedCodes: role?.extra ?? [],
        matchQuality: 'fuzzy',
        url: role ? `/zarobki/${role.slug}/` : gusGroupUrl(g.c, g.n),
      });
    }
  }

  // A GUS hint does not make an office ambiguous; suppress duplicate group hits.
  const officialHints = firstMatch?.kind === 'statutory_official' ? new Set(firstMatch.relatedCodes) : new Set<string>();
  const distinctTargets = new Set(
    allMatches.filter((m) => !hintOnly.has(m) && !(m.kind === 'gus' && m.code && officialHints.has(m.code))).map((m) => m.code ?? m.roleSlug),
  );
  const ambiguous = distinctTargets.size > 1 || (allMatches.length > 0 && allMatches[0].matchQuality === 'fuzzy');
  const matches = allMatches.slice(0, limit);
  for (const match of matches) {
    if (match.url.startsWith('/')) {
      match.url = withUtm(match.url);
    }
  }
  const top = matches[0];
  const topArgKey = top
    ? top.roleSlug
      ? `slug: "${top.roleSlug}"`
      : `code: "${top.code}"`
    : '';

  const explanation = top
    ? ambiguous
      ? `Several occupations match "${query}". The first match is ${top.groupName}${top.code ? ` (GUS code ${top.code})` : ''}. Clarify the duties or compare the matches with get_occupation_salary.`
      : `Matched ${top.groupName}${top.code ? ` (GUS code ${top.code})` : ''}. Call get_occupation_salary with ${topArgKey}${detectedRegion !== 'polska' ? `, region: "${detectedRegion}"` : ''}.`
    : `No occupation matched "${query}". Try a simpler title in English or Polish, such as "accountant", "programista", "electrician", or "kierowca C+E".`;

  const salaryContext = {
    ...(detectedLevel !== 'typical' ? { level: detectedLevel } : {}),
    ...(detectedRegion !== 'polska' ? { region: detectedRegion } : {}),
  };
  const nextSteps = top
    ? matches.slice(0, 2).map((match, index) => ({
        tool: 'get_occupation_salary' as const,
        description: index === 0
          ? `Look up pay for ${match.roleName ?? match.groupName}`
          : `Compare the next match: ${match.groupName}${match.code ? ` (GUS code ${match.code})` : ''}`,
        arguments: {
          ...(match.roleSlug && (index === 0 || !match.code) ? { slug: match.roleSlug } : { code: match.code }),
          ...salaryContext,
        },
      }))
    : [
        {
          tool: 'find_occupation' as const,
          description: 'Ask for a simpler occupation title in Polish or English and search again',
        },
      ];

  const comparisonRegions = [...new Set(compared.map(({ region }) => region))];
  const comparisonScopes = compared.map(({ name, region }) => name + ' → ' + dataRegionName(region)).join(', ');
  const primaryTargets = new Set(allMatches.filter((match) =>
    match === top || !(match.code && top?.relatedCodes.includes(match.code)))
    .map((match) => match.code ?? match.roleSlug));
  const canCompareOccupation = top?.kind === 'gus' && top.matchQuality !== 'fuzzy' && primaryTargets.size === 1;
  const isComparison = compared.length > 1;
  const comparisonExplanation = canCompareOccupation
    ? 'Using the same occupation and experience level for ' + comparisonScopes + '. ' +
      (comparisonRegions.length === 1
        ? 'The requested places share one data region. Only one regional estimate is available; there are no separate city figures.'
        : 'These are estimates for the named data regions. City-specific figures are unavailable.')
    : 'Requested comparison: ' + comparisonScopes + '. ' +
      (top?.kind.startsWith('statutory_')
        ? 'The statutory pay available for this role has nationwide scope.'
        : 'Clarify the occupation before comparing the locations.');
  const comparisonSteps = canCompareOccupation
    ? comparisonRegions.map((region) => ({
        tool: 'get_occupation_salary' as const,
        description: 'Look up pay for ' + (top.roleName ?? top.groupName) + ' in ' + dataRegionName(region),
        arguments: { ...(top.roleSlug ? { slug: top.roleSlug } : { code: top.code }), ...salaryContext, region },
      }))
    : [];
  const occupationScope = top?.kind === 'gus'
    ? ' GUS figures cover the occupation group; there are no separate estimates by specialisation or remote-work arrangement.' +
      (detectedRegion && detectedRegion !== 'polska'
        ? ' The available geographic estimate covers ' + dataRegionName(detectedRegion) + '.'
        : isPolishQuery() ? ' Zakres danych: Polska, dane ogólnokrajowe.' : ' Geographic scope: Poland, nationwide data.')
    : '';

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
      ...searchBase,
      ...(isComparison ? {
        intent: 'compare_locations' as const,
        locations: compared,
        detectedContext: { ...detectedContext, region: null },
      } : locations.length ? {
        locations: locations.map(({ name, region }) => ({ name, region })),
      } : {}),
      ambiguous: isComparison ? !canCompareOccupation : ambiguous,
      matches,
    },
    explanation: isComparison ? comparisonExplanation : explanation + occupationScope,
    nextSteps: isComparison ? comparisonSteps : nextSteps,
    primarySource: SOURCE.name,
    sources,
    asOfDate: UPDATED,
    pathOrUrl: top ? top.url : SEARCH_FALLBACK_URL,
    isTagged: true,
    disclaimer: withContact('An occupation match is not a pay calculation.'),
    method: 'Matches job titles to Statistics Poland (GUS) occupation groups in Poland’s Classification of Occupations and Specialisations (KZiS) and occupation pages on widelkiplacowe.pl. Longer matching phrases take precedence.',
  });
}

function deriveStatutoryRatesYear(entry: Uniformed): RatesYear {
  const match = entry.start.heading.match(/\b(20\d{2})\b/);
  if (match) {
    const year = Number(match[1]);
    if (year === 2026 || year === 2027) return year;
  }
  return 2026;
}

function buildStatutoryResponse(
  entry: Uniformed,
  kind: 'statutory_uniformed' | 'statutory_official',
  salaryContext: { region?: string; level?: LevelKey },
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
  const unappliedFilters = [
    ...(salaryContext.region ? [`region "${dataRegionName(salaryContext.region)}"`] : []),
    ...(salaryContext.level ? [`level "${salaryContext.level}"`] : []),
  ];
  const scopeNote = unappliedFilters.length
    ? ` Statutory pay tables are nationwide and do not adjust for the requested ${unappliedFilters.join(' or ')}.`
    : '';
  const explanation =
    `${entry.name}: ${summary.label} is ${summary.value} (${summary.unit}). ` +
    `${heroNote ?? method} Sources checked ${entry.checked}.${scopeNote}`;

  const nextSteps = [
    ...(gusHintCode && hintGroup
      ? [
          {
            tool: 'get_occupation_salary' as const,
            description: `Look up general pay data for the broad GUS group ${gusHintCode}: ${hintGroup.n}`,
            arguments: { code: gusHintCode, ...salaryContext },
          },
        ]
      : []),
    {
      tool: 'find_occupation' as const,
      description: 'Find another occupation to compare',
    },
  ];

  const canonicalUrl = withUtm(`/zarobki/${entry.slug}/`);

  return createEnvelope({
    ratesYear: deriveStatutoryRatesYear(entry),
    data: {
      kind,
      type: 'statutory',
      slug: entry.slug,
      name: entry.name,
      summary,
      payTable,
      secondaryTable,
      netNote,
      factors,
      gusBroadGroupCode: gusHintCode ?? null,
      gusBroadGroupName: hintGroup?.n ?? null,
    },
    explanation,
    nextSteps,
    primarySource: entry.sources[0].name,
    sources,
    asOfDate: entry.checked,
    pathOrUrl: canonicalUrl,
    isTagged: true,
    disclaimer: withContact(
      'Figures are based on the cited legislation and official recruitment notices. Actual pay may depend on rank, duties and length of service. This is not tax or legal advice.',
    ),
    method,
  });
}

export function getOccupationSalaries(rawArgs: Record<string, unknown>): McpToolEnvelope<Record<string, unknown>> {
  assertAllowedKeys(rawArgs, SALARY_ALLOWED_KEYS, 'get_occupation_salary');

  if (rawArgs.slug !== undefined) {
    if (typeof rawArgs.slug !== 'string') {
      throw new ToolInputError('The slug parameter must be a string from find_occupation, such as "programista".');
    }
    if (rawArgs.slug.length > MAX_RAW_INPUT_LENGTH) {
      throw new ToolInputError(`The slug parameter must be at most ${MAX_SLUG_LENGTH} characters.`);
    }
  }
  if (rawArgs.code !== undefined) {
    if (typeof rawArgs.code !== 'string') {
      throw new ToolInputError('The code parameter must be a GUS group code as a string, such as "251".');
    }
    if (rawArgs.code.length > MAX_RAW_INPUT_LENGTH) {
      throw new ToolInputError(`The code parameter must be at most ${MAX_CODE_LENGTH} characters.`);
    }
  }
  if (rawArgs.level !== undefined && (typeof rawArgs.level !== 'string' || rawArgs.level.length > MAX_RAW_INPUT_LENGTH)) {
    throw new ToolInputError('The level parameter must be one of: typical, junior, mid, senior, lead.');
  }

  const rawSlug = rawArgs.slug ? rawArgs.slug.trim().toLowerCase() : '';
  const rawCode = rawArgs.code ? rawArgs.code.trim() : '';

  if (rawSlug.length > MAX_SLUG_LENGTH) {
    throw new ToolInputError(`The slug parameter must be at most ${MAX_SLUG_LENGTH} characters.`);
  }
  if (rawCode.length > MAX_CODE_LENGTH) {
    throw new ToolInputError(`The code parameter must be at most ${MAX_CODE_LENGTH} characters.`);
  }

  if (!rawSlug && !rawCode) {
    throw new ToolInputError(
      'Provide a slug (such as "programista") or code (such as "251") from find_occupation.',
    );
  }

  const slug = rawSlug ? normalizeSlug(rawSlug) : '';

  const levelKey = (rawArgs.level === undefined ? 'typical' : rawArgs.level.trim().toLowerCase()) as LevelKey;
  if (!Object.hasOwn(LEVELS, levelKey)) {
    throw new ToolInputError('The level parameter must be one of: typical, junior, mid, senior, lead.');
  }
  const regionSlug = resolveRegionSlug(rawArgs.region);
  const salaryContext = {
    ...(regionSlug !== 'polska' ? { region: regionSlug } : {}),
    ...(levelKey !== 'typical' ? { level: levelKey } : {}),
  };

  // Uniformed services have no GUS occupation group code.
  if (slug && uniformedBySlug.has(slug)) {
    if (rawCode) {
      throw new ToolInputError(
        byCode.has(rawCode)
          ? `"${slug}" has no GUS survey group. Pass slug "${slug}" or code "${rawCode}" separately.`
          : `"${slug}" has no GUS survey group, and "${rawCode}" is not a valid GUS group code. Pass only slug "${slug}" or call find_occupation for a valid code.`,
      );
    }
    return buildStatutoryResponse(uniformedBySlug.get(slug)!, 'statutory_uniformed', salaryContext);
  }

  // Handle statutory public and judicial offices.
  if (slug && officialsBySlug.has(slug)) {
    const off = officialsBySlug.get(slug)!;
    const hintCode = OFFICIAL_GUS_HINTS[slug];
    if (rawCode && rawCode !== hintCode) {
      throw new ToolInputError(
        byCode.has(rawCode)
          ? `"${slug}" does not match GUS group code "${rawCode}". Call the tool with slug "${slug}" or code "${rawCode}" separately.`
          : `"${slug}" does not match unknown GUS group code "${rawCode}". Pass only slug "${slug}" or call find_occupation for a valid code.`,
      );
    }
    return buildStatutoryResponse(off, 'statutory_official', salaryContext, hintCode);
  }

  // Handle role pages and GUS groups.
  const role = slug ? rolesBySlug.get(slug) ?? null : null;
  if (rawSlug && !role) {
    const suggestion = suggestSlug(slug, rawCode);
    throw new ToolInputError(
      suggestion
        ? `Unknown occupation slug "${rawSlug}". Did you mean "${suggestion}"? Call find_occupation for a valid slug or GUS group code.`
        : `Unknown occupation slug "${rawSlug}". Call find_occupation for a valid slug or GUS group code.`,
    );
  }
  if (role && rawCode && role.code !== rawCode) {
    const isRelated = role.extra?.includes(rawCode);
    throw new ToolInputError(
      isRelated
        ? `Slug "${slug}" belongs to GUS group ${role.code}; "${rawCode}" is a related group. To look up the related group, pass code "${rawCode}" without the slug.`
        : `Slug "${slug}" belongs to GUS group ${role.code}, not "${rawCode}". Use the slug or code returned by find_occupation.`,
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
  const regionName = dataRegionName(regionSlug);
  const regionFactor = regionSlug === 'polska' ? 1 : Math.round(regionsMap[regionSlug].i * 100) / 10_000;
  const scaleFactor = INDEX.factor * regionFactor;
  const r10 = (v: number) => Math.round(v / 10) * 10;
  const scaledRaw = g0.raw.map((v) => v * scaleFactor);
  const rawBandLow = r10(pct(scaledRaw, levelInfo.lo));
  const rawBandMid = r10(pct(scaledRaw, levelInfo.mid));
  const rawBandHigh = r10(pct(scaledRaw, levelInfo.hi));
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
    (floored || bandFloored ? ` and raised values below the current full-time minimum wage to ${fmtPln(floor)} gross.` : '.');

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

  const canonicalUrl = matchedRole
    ? withUtm(`/zarobki/${matchedRole.slug}/`)
    : gusGroupUrl(code, g0.name);

  const labelTitle = matchedRole ? `${matchedRole.name} (GUS group ${code}: ${g0.name})` : `${g0.name} (GUS group ${code})`;

  // Handle a flat lower tail at the 2024 minimum wage.
  const spreadSentence =
    `Estimated nationwide median monthly pay on an employment contract is ${fmtPln(medianGross)} gross (about ${fmtPln(medianNetRounded10)} net under ${currentYear} rates). About one in ten earns more than ${fmtPln(d[8])} gross.` +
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

  // The nationwide median covers all experience levels, so a requested level uses its own midpoint.
  const usesMedian = regionSlug === 'polska' && levelKey === 'typical';
  const payrollGross = usesMedian ? medianGross : bandMid;
  const payrollBasis = usesMedian
    ? `the nationwide gross median of ${fmtPln(payrollGross)}`
    : `the estimated gross midpoint of ${fmtPln(payrollGross)} ${levelKey === 'typical' ? '' : `for ${levelInfo.n.toLowerCase()} level `}in ${regionName}`;
  const nextSteps = [
    {
      tool: 'calculate_net_pay' as const,
      description: `Calculate month-by-month take-home pay for ${payrollBasis}`,
      arguments: { amount: payrollGross, mode: 'gross', year: currentYear },
    },
    {
      tool: 'compare_contracts' as const,
      description: `Compare an employment contract, B2B and a civil-law mandate contract using ${payrollBasis} under ${currentYear} rates`,
      arguments: { gross: payrollGross, year: currentYear },
    },
    ...(relatedGroups[0]
      ? [
          {
            tool: 'get_occupation_salary' as const,
            description: `Compare with related GUS group ${relatedGroups[0].code}: ${relatedGroups[0].groupName}`,
            arguments: { code: relatedGroups[0].code, ...salaryContext },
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
        ...(floored ? { unflooredValues: g0.d } : {}),
      },
      netAndEmployerCostAtMedian: {
        type: 'calculation',
        ratesYear: currentYear,
        medianGross,
        medianNetUoPRounded10: medianNetRounded10,
        medianNetUoPExact: uopMedian.net,
        d1NetUoPRounded10: net10(d[0]),
        d9NetUoPRounded10: net10(d[8]),
        employerCostRounded10: Math.round(uopMedian.erCost / 10) * 10,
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
        ...(bandFloored
          ? {
              unflooredLowGross: rawBandLow,
              unflooredMidGross: rawBandMid,
              unflooredHighGross: rawBandHigh,
            }
          : {}),
        note: 'GUS deciles and Table 2 regional ratios, rounded to the nearest PLN 10 and floored at minimum wage; no separate city, specialisation or remote-work estimates or GUS experience levels.',
      },
      statutoryMinimum: roleCopy?.minimum ?? null,
      cbopOffers: cbop,
      relatedGroups,
      limitationsNote: roleCopy?.limitationsNote ??
        'GUS covers employment contracts in firms with at least 10 employees. It excludes self-employment (B2B), civil-law contracts and smaller firms.',
      factors: roleCopy?.factors ?? [],
    },
    explanation,
    nextSteps,
    primarySource: SOURCE.name,
    sources,
    // Report the dataset update date; each source has its own verification date.
    asOfDate: UPDATED,
    pathOrUrl: canonicalUrl,
    isTagged: true,
    disclaimer: SALARY_DISCLAIMER,
    method,
  });
}
