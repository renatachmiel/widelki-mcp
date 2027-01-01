// English presentation for the occupation snapshots. Amounts, dates and row arrays
// stay in the shared data; placeholders interpolate figures from the source text.
import type { Role } from '../../src/data/roles.ts';
import type { Uniformed } from '../../src/data/uniformed.ts';
import { reviewedRoleCopy, reviewedStatutoryCopy } from './occupation-copy-revisions.ts';

const enInt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const enNum = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 4 });
const enMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const fmtInt = (n: number) => enInt.format(n);
export const fmtNum = (n: number) => enNum.format(n);
export const fmtPln = (n: number) => `PLN ${fmtNum(n)}`;
export const englishPeriod = (period: string) => enMonth.format(new Date(`${period}-01T00:00:00Z`));

const seePage = 'See the linked occupation page for the original details.';

// Keep decimal precision (including trailing zeroes) as provided in the snapshot.
const numeral = /\d+(?:[ \u00a0\u202f]\d{3}(?!\d))*(?:,\d+)?/g;
// Guard positional templates against changes to the upstream wording or factor order.
// Numbers are kept live when the surrounding Polish text still matches.
function copyRevision(...fields: unknown[]): string {
  const text = JSON.stringify(fields, (_, value) => typeof value === 'string' ? value.replace(numeral, '#') : value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
export const roleCopyRevision = (role: Role) => copyRevision(role.note, role.factors, role.minimum?.heading, role.minimum?.lead);
export const statutoryCopyRevision = (entry: Uniformed) => copyRevision(
  entry.start.heading, entry.start.lead, entry.start.note,
  entry.table2?.heading, entry.table2?.lead, entry.table2?.note, entry.netNote, entry.factors, entry.heroNote,
);
const englishNumber = (raw: string, group: boolean) => {
  const [whole, fraction] = raw.replace(/[ \u00a0\u202f]/g, '').split(',');
  return (group ? enInt.format(Number(whole)) : whole) + (fraction ? `.${fraction}` : '');
};
const details = (source: string, template: string) => {
  const numbers = Array.from(source.matchAll(numeral), (m) =>
    englishNumber(m[0], /[ \u00a0\u202f]/.test(m[0]) || /^\s*zł(?!\p{L})/u.test(source.slice(m.index! + m[0].length))));
  if ([...template.matchAll(/\$(\d+)/g)].some((m) => Number(m[1]) > numbers.length)) return seePage;
  return template.replace(/\$(\d+)/g, (_, i: string) => numbers[Number(i) - 1]);
};
const amount = (source: string) => {
  const rendered = source.replace(/\bok\.\s*/gi, 'approx. ').replace(numeral, (n) => englishNumber(n, true));
  return rendered.replace(/([\d.,]+(?:[–-][\d.,]+)?)\s*zł(?!\p{L})/gu, 'PLN $1');
};

export function cbopNote(source: string, nationalMin: number, regionalMin: number): string {
  const hours = source.match(/×\s*(\d+)\s*h/)?.[1];
  const publishedMin = source.match(/od\s+(\d+)\s+ofert/)?.[1];
  return `Vacancies reported to Polish public employment offices. We use the midpoint of each advertised pay range or its stated starting amount, convert hourly rates to a full-time monthly equivalent${hours ? ` (${hours} hours)` : ''}, and exclude part-time postings.` +
    (publishedMin && Number(publishedMin) !== nationalMin ? ` The underlying dataset publishes groups from ${publishedMin} postings.` : '') +
    ` This tool requires at least ${nationalMin} national postings and at least ${regionalMin} for a regional breakdown.`;
}

type Copy = Readonly<Record<string, string>>;
const labels: Copy = {
  'Brutto': 'Gross',
  'Brutto miesięcznie': 'Monthly gross',
  'Kwota brutto': 'Gross amount',
  'Maksimum brutto': 'Maximum gross',
  'Minimum': 'Minimum',
  'Maksimum': 'Maximum',
  'Stopień': 'Rank',
  'Stanowisko': 'Position',
  'Gmina i składnik pensji': 'Municipality size and pay component',
  'Miasto': 'City',
  'Policjant po szkoleniu, na start': 'Police officer starting pay after training',
  'W czasie szkolenia': 'During training',
  'W oddziale prewencji': 'In a public-order unit',
  'Na rękę do # lat': 'Take-home pay, under age $1',
  'W czasie szkolenia podstawowego': 'During basic training',
  'Po szkoleniu podstawowym': 'After basic training',
  'Po szkoleniu, w oddziale prewencji': 'After training, in a public-order unit',
  'Na rękę: # zł do # lat, # zł od # lat': 'Take-home: PLN $1 under age $2; PLN $3 from age $4',
  'Strażak PSP na start': 'State Fire Service (PSP) firefighter starting pay',
  'Dodatek za stopień „strażak”': 'Firefighter rank allowance',
  'Dodatek na start w służbie': 'Starting-service allowance',
  'Kwota bazowa #': 'Base amount for $1',
  'Wschowa, ogłoszenie z marca #': 'Wschowa, March $1 notice',
  'Zabrze, ogłoszenie z czerwca #: pensja': 'Zabrze, June $1 notice: salary',
  'Zabrze: do tego dodatek na start w służbie': 'Zabrze: starting-service allowance',
  'Zabrze razem': 'Zabrze total',
  // PSP ranks are official Polish rank titles, not international rank equivalents.
  'Strażak': 'Firefighter (strażak)',
  'Starszy strażak': 'Senior firefighter (starszy strażak)',
  'Sekcyjny': 'Section rank (sekcyjny)',
  'Starszy sekcyjny': 'Senior section rank (starszy sekcyjny)',
  'Młodszy ogniomistrz': 'Junior fire master (młodszy ogniomistrz)',
  'Ogniomistrz': 'Fire master (ogniomistrz)',
  'Starszy ogniomistrz': 'Senior fire master (starszy ogniomistrz)',
  'Młodszy aspirant': 'Junior aspirant (młodszy aspirant)',
  'Aspirant': 'Aspirant',
  'Starszy aspirant': 'Senior aspirant (starszy aspirant)',
  'Aspirant sztabowy': 'Staff aspirant (aspirant sztabowy)',
  'Młodszy kapitan': 'Junior captain (młodszy kapitan)',
  'Kapitan': 'Captain (kapitan)',
  'Starszy kapitan': 'Senior captain (starszy kapitan)',
  'Młodszy brygadier': 'Junior brigadier (młodszy brygadier)',
  'Brygadier': 'Brigadier (brygadier)',
  'Starszy brygadier': 'Senior brigadier (starszy brygadier)',
  'Nadbrygadier': 'Chief brigadier (nadbrygadier)',
  'Generał brygadier': 'General brigadier (generał brygadier)',
  'Prezydent RP, miesięcznie': 'President of Poland',
  'Prezydent RP': 'President of Poland',
  'Pensja zasadnicza': 'Basic salary',
  'Dodatek funkcyjny': 'Position allowance',
  'Rocznie, bez dodatku za staż': 'Annual pay excluding seniority allowance',
  'Pensja zasadnicza (# kwoty bazowej)': 'Basic salary ($1 × base amount)',
  'Dodatek funkcyjny (# kwoty bazowej)': 'Position allowance ($1 × base amount)',
  'Razem': 'Total',
  'Bez dodatku za lata pracy': 'Excludes seniority allowance',
  'Dodatek za wieloletnią pracę, najwyżej': 'Maximum seniority allowance',
  '#% pensji zasadniczej po # latach zaliczonych do wysługi': '$1% of basic salary after $2 qualifying years',
  '#% pensji zasadniczej po # latach pracy': '$1% of basic salary after $2 years of service',
  'Premier, Marszałek Sejmu, Marszałek Senatu': 'Prime Minister, Speaker of the Sejm, Marshal of the Senate',
  'Premier': 'Prime Minister',
  'Wicepremier': 'Deputy Prime Minister',
  'Minister': 'Minister',
  'Sekretarz i podsekretarz stanu (wiceminister)': 'Secretary and Undersecretary of State (deputy minister)',
  'Sekretarz stanu': 'Secretary of State',
  'Podsekretarz stanu (wiceminister)': 'Undersecretary of State (deputy minister)',
  'Wiceminister': 'Deputy minister',
  'Wojewoda': 'Voivode',
  'Wicewojewoda': 'Deputy voivode',
  'Wicewojewoda razem (# i # kwoty bazowej)': 'Deputy voivode total ($1 and $2 × base amount)',
  'Marszałek województwa, maksimum': 'Voivodeship marshal, maximum',
  'Poseł i senator (uposażenie)': 'MP and senator (parliamentary salary)',
  'Uposażenie posła, miesięcznie': 'MP parliamentary salary',
  'Uposażenie senatora, miesięcznie': 'Senator parliamentary salary',
  'Prezes Rady Ministrów, miesięcznie': 'Prime Minister',
  'Minister, miesięcznie': 'Minister',
  'Wojewoda, miesięcznie': 'Voivode',
  'Na rękę średnio': 'Average take-home pay',
  'Na rękę średnio # zł': 'Average take-home pay: PLN $1',
  'Dieta parlamentarna': 'Parliamentary expense allowance',
  'Przewodniczący komisji: +#%': 'Committee chair: +$1%',
  'Uposażenie (#% pensji wiceministra)': 'Parliamentary salary ($1% of a deputy minister’s pay)',
  'Dieta parlamentarna (#% pensji wiceministra)': 'Parliamentary expense allowance ($1% of a deputy minister’s pay)',
  'Na koszty pracy posła w kraju': 'For expenses of an MP’s work in Poland',
  'Na koszty pracy senatora w kraju': 'For expenses of a senator’s work in Poland',
  'Dodatek przewodniczącego komisji (#% uposażenia)': 'Committee chair allowance ($1% of parliamentary salary)',
  'Dodatek zastępcy przewodniczącego komisji (#%)': 'Committee deputy chair allowance ($1%)',
  'Dodatek przewodniczącego stałej podkomisji (#%)': 'Standing subcommittee chair allowance ($1%)',
  'Wójt, gmina do # tys. mieszkańców': 'Rural mayor, municipality up to $1,000 residents',
  'Burmistrz, gmina od # do # tys.': 'Mayor, municipality with $1,000–$2,000 residents',
  'Na rękę przy maksimum': 'Take-home pay at maximum',
  'Gmina powyżej # tys., maksimum': 'Municipality over $1,000 residents, maximum',
  'Gmina do # tys., maksimum': 'Municipality up to $1,000 residents, maximum',
  'Prezydent Warszawy, maksimum': 'Mayor of Warsaw, maximum',
  'Górna granica dla wszystkich': 'Overall statutory ceiling',
  'Gmina do # tys. mieszkańców': 'Municipality up to $1,000 residents',
  'Gmina od # do # tys. mieszkańców': 'Municipality with $1,000–$2,000 residents',
  'Gmina powyżej # tys. mieszkańców': 'Municipality over $1,000 residents',
  'Prezydent miasta na prawach powiatu do # tys. mieszkańców': 'Mayor of a city with county status, up to $1,000 residents',
  'Prezydent miasta na prawach powiatu powyżej # tys. mieszkańców': 'Mayor of a city with county status, over $1,000 residents',
  'Prezydent m.st. Warszawy': 'Mayor of Warsaw',
  'Sędzia sądu rejonowego na start': 'District court judge starting pay',
  'Sąd okręgowy na start': 'Regional court starting pay',
  'Sąd apelacyjny, najwyższa stawka': 'Court of appeal, highest rate',
  'Prokurator w prokuraturze rejonowej, na start': 'District prosecutor’s office starting pay',
  'Prokuratura okręgowa na start': 'Circuit prosecutor’s office starting pay',
  'Prokuratura regionalna, najwyższa stawka': 'Regional prosecutor’s office, highest rate',
  'Kurator zawodowy, miesięcznie': 'Professional probation officer',
  'Dodatek za pracę w terenie': 'Fieldwork allowance',
  'Aplikant kuratorski': 'Probation officer trainee',
  'Kurator zawodowy': 'Professional probation officer',
  'Starszy kurator zawodowy': 'Senior professional probation officer',
  'Kurator specjalista': 'Specialist probation officer',
  'Dyplomowany kurator specjalista (tytuł honorowy)': 'Certified specialist probation officer (honorary title)',
  'Z dodatkiem terenowym # zł': 'With fieldwork allowance: PLN $1',
  'Magister z przygotowaniem pedagogicznym': 'Master’s degree with teacher training',
  'Stopień i wykształcenie': 'Grade and education',
  'Wymagane na stanowisku': 'Qualifications required for the position',
  'Nauczyciel początkujący': 'Beginning teacher',
  'Nauczyciel mianowany': 'Appointed teacher',
  'Nauczyciel dyplomowany': 'Chartered teacher',
  'Początkujący, magister z przygotowaniem pedagogicznym': 'Beginning teacher, master’s degree with teacher training',
  'Mianowany, magister z przygotowaniem pedagogicznym': 'Appointed teacher, master’s degree with teacher training',
  'Dyplomowany, magister z przygotowaniem pedagogicznym': 'Chartered teacher, master’s degree with teacher training',
  'Początkujący, inne wykształcenie': 'Beginning teacher, other qualifications',
  'Mianowany, inne wykształcenie': 'Appointed teacher, other qualifications',
  'Dyplomowany, inne wykształcenie': 'Chartered teacher, other qualifications',
  'Szeregowy, uposażenie zasadnicze': 'Private, basic pay',
  'Na rękę od # lat': 'Take-home pay, age $1 and over',
  'Generał, grupa #, brutto': 'General, group $1, gross',
  'Na rękę: ok. # zł do # lat, ok. # zł od # lat': 'Take-home: approx. PLN $1 under age $2; approx. PLN $3 from age $4',
  'Stopień i grupa': 'Rank and pay group',
  'Uposażenie zasadnicze': 'Basic pay',
  'Starszy szeregowy specjalista, grupa #A': 'Senior private specialist (starszy szeregowy specjalista), group $1A',
  'Strażnik graniczny, służba stała': 'Border Guard officer, permanent service',
  'Na rękę, służba stała': 'Take-home pay, permanent service',
  'Służba przygotowawcza, brutto': 'Preparatory service, gross',
  'Na rękę w przygotowawczej': 'Take-home pay, preparatory service',
  'Strażnik graniczny, służba stała, grupa #': 'Border Guard officer, permanent service, group $1',
  'Strażnik graniczny, służba przygotowawcza i kontraktowa, grupa #': 'Border Guard officer, preparatory and contract service, group $1',
  'Kursant, grupa #': 'Trainee, group $1',
  'Służba kandydacka': 'Candidate service',
  '#% najniższej stawki po zaokrągleniu, czyli grupy #': '$1% of the lowest rate after rounding (group $2)',
  'Grupa': 'Pay group',
  'Grupa #, kursant': 'Group $1, trainee',
  'Grupa #, strażnik graniczny': 'Group $1, Border Guard officer',
  'Grupa #': 'Group $1',
  'Pielęgniarka z tytułem magistra i specjalizacją': 'Nurse with a master’s degree and specialisation',
  'Pielęgniarka z magistrem albo ze specjalizacją po licencjacie lub szkole średniej': 'Nurse with a master’s degree, or a bachelor’s or secondary qualification plus specialisation',
  'Pielęgniarka po licencjacie albo szkole średniej, bez specjalizacji': 'Nurse with a bachelor’s or secondary qualification, without specialisation',
  'Lekarz specjalista': 'Specialist physician',
  'Lekarz bez specjalizacji': 'Physician without specialisation',
  'Lekarz stażysta': 'Intern physician',
  'Ratownik medyczny, gdy na stanowisku wymagany jest magister': 'Paramedic where a master’s degree is required',
  'Ratownik medyczny po licencjacie albo szkole średniej': 'Paramedic with a bachelor’s or secondary qualification',
  'Fizjoterapeuta z magistrem i specjalizacją': 'Physiotherapist with a master’s degree and specialisation',
  'Fizjoterapeuta z magistrem': 'Physiotherapist with a master’s degree',
  'Fizjoterapeuta po licencjacie albo szkole średniej': 'Physiotherapist with a bachelor’s or secondary qualification',
  'Psycholog kliniczny (magister ze specjalizacją)': 'Clinical psychologist (master’s degree with specialisation)',
  'Psycholog z magistrem': 'Psychologist with a master’s degree',
  'Opiekun medyczny': 'Healthcare assistant',
  'Lekarz dentysta specjalista': 'Specialist dentist',
  'Lekarz dentysta bez specjalizacji': 'Dentist without specialisation',
  'Farmaceuta z magistrem i specjalizacją': 'Pharmacist with a master’s degree and specialisation',
  'Farmaceuta z magistrem': 'Pharmacist with a master’s degree',
  'Położna z tytułem magistra i specjalizacją': 'Midwife with a master’s degree and specialisation',
  'Położna z magistrem albo ze specjalizacją po licencjacie lub szkole średniej': 'Midwife with a master’s degree, or a bachelor’s or secondary qualification plus specialisation',
  'Położna po licencjacie albo szkole średniej, bez specjalizacji': 'Midwife with a bachelor’s or secondary qualification, without specialisation',
  'Diagnosta laboratoryjny z magistrem i specjalizacją': 'Medical laboratory scientist with a master’s degree and specialisation',
  'Diagnosta laboratoryjny z magistrem': 'Medical laboratory scientist with a master’s degree',
  'Elektroradiolog, gdy na stanowisku wymagany jest magister': 'Radiographer where a master’s degree is required',
  'Elektroradiolog po licencjacie albo szkole średniej': 'Radiographer with a bachelor’s or secondary qualification',
  'Gdy na stanowisku wymagane jest wykształcenie średnie': 'Where secondary education is required for the position',
  'Gdy wymagane jest wykształcenie niższe niż średnie': 'Where education below secondary level is required',
};

const courtNames: Copy = {
  'Sąd rejonowy': 'District court',
  'Sąd okręgowy': 'Regional court',
  'Sąd apelacyjny': 'Court of appeal',
  'Prokuratura rejonowa': 'District prosecutor’s office',
  'Prokuratura okręgowa': 'Circuit prosecutor’s office',
  'Prokuratura regionalna': 'Regional prosecutor’s office',
};
const rateDescriptions: Copy = { 'na start': 'starting rate', 'najwyższa': 'highest rate' };
const sizeLabels: Copy = { 'do # tys.': 'Up to $1,000 residents', 'od # do # tys.': '$1,000–$2,000 residents', 'powyżej # tys.': 'Over $1,000 residents' };

const militaryRanks: Copy = {
  'Szeregowy (marynarz)': 'Private / Seaman (szeregowy / marynarz)',
  'Starszy szeregowy (starszy marynarz)': 'Senior private / Senior seaman (starszy szeregowy)',
  'Starszy szeregowy specjalista (starszy marynarz specjalista)': 'Senior private specialist (starszy szeregowy specjalista)',
  'Kapral (mat)': 'Corporal / Petty officer (kapral / mat)',
  'Starszy kapral (starszy mat)': 'Senior corporal (starszy kapral)',
  'Plutonowy (bosmanmat)': 'Platoon sergeant (plutonowy / bosmanmat)',
  'Sierżant (bosman)': 'Sergeant / Boatswain (sierżant / bosman)',
  'Starszy sierżant (starszy bosman)': 'Senior sergeant (starszy sierżant)',
  'Młodszy chorąży (młodszy chorąży marynarki)': 'Junior warrant officer (młodszy chorąży)',
  'Chorąży (chorąży marynarki)': 'Warrant officer (chorąży)',
  'Starszy chorąży (starszy chorąży marynarki)': 'Senior warrant officer (starszy chorąży)',
  'Starszy chorąży sztabowy (starszy chorąży sztabowy marynarki)': 'Senior staff warrant officer (starszy chorąży sztabowy)',
  'Podporucznik (podporucznik marynarki)': 'Second lieutenant / Ensign (podporucznik)',
  'Porucznik (porucznik marynarki)': 'First lieutenant / Lieutenant (porucznik)',
  'Kapitan (kapitan marynarki)': 'Captain / Lieutenant commander (kapitan)',
  'Major (komandor podporucznik)': 'Major / Lieutenant commander (major)',
  'Podpułkownik (komandor porucznik)': 'Lieutenant colonel / Commander (podpułkownik)',
  'Pułkownik (komandor)': 'Colonel / Captain (pułkownik / komandor)',
  'Generał brygady (kontradmirał)': 'Brigadier general / Rear admiral (generał brygady)',
  'Generał dywizji (wiceadmirał)': 'Major general / Vice admiral (generał dywizji)',
  'Generał broni (admirał floty)': 'Lieutenant general / Admiral of the fleet (generał broni)',
  'Generał (admirał)': 'General / Admiral (generał / admirał)',
};

function label(source: string): string {
  const signature = source.replace(numeral, '#');
  if (Object.hasOwn(labels, signature)) return details(source, labels[signature]);
  const military = source.match(/^(.+), grupa (\d+[A-C]?)$/);
  if (military && Object.hasOwn(militaryRanks, military[1])) {
    return `${militaryRanks[military[1]]}, group ${military[2]}`;
  }
  const rate = source.match(/^(.+), stawka (\d+) \((.+)\)$/);
  if (rate && Object.hasOwn(courtNames, rate[1])) {
    const years = rate[3].match(/^po (\d+) latach$/);
    const term = years ? `after ${years[1]} years` : rateDescriptions[rate[3]];
    if (term) return `${courtNames[rate[1]]}, rate ${rate[2]} (${term})`;
  }
  const local = source.match(/^(.+ tys\.): (.+)$/);
  if (local) {
    const size = sizeLabels[local[1].replace(numeral, '#')];
    const component = local[2].replace(/^./, (c) => c.toUpperCase());
    const cash = component.match(/^Dodatek specjalny \((\d+)%\)$/);
    if (size) return `${details(local[1], size)}: ${cash ? `special allowance (${cash[1]}%)` : label(component)}`;
  }
  return 'See the corresponding label on the linked occupation page';
}

const employeeNet = 'Standard employee ZUS contributions and income tax apply. Above the PLN $1 annual threshold, part of earnings is taxed at $2%. Take-home figures are annual monthly averages.';
const parliamentNet = 'The parliamentary salary is treated as employment income (Article $1). Income tax, pension, disability and health contributions apply; sickness insurance does not. The parliamentary expense allowance is tax-free only up to PLN $2 per month. Take-home pay shown is for the parliamentary salary alone.';
const judicialNet = 'Judges and prosecutors pay health contributions and income tax, but no pension, disability or sickness contributions (courts act Article $1 § $2; prosecutors act Article $3 § $4). Above the PLN $5 annual threshold, part of earnings is taxed at $6%. Take-home figures average the full year and exclude seniority pay.';
const uniformNet = 'Uniformed personnel have their own pension system and do not pay ZUS pension or disability contributions. Take-home pay can therefore be higher than for an employee with the same gross pay.';
const parliamentLead = 'Monthly gross figures under the legislation on parliamentary office and the $1 base amount.';
const parliamentNote = 'In $1, deputy minister pay is PLN $2 gross excluding seniority. Combined role allowances cannot exceed $3% of the parliamentary salary.';
const localLead = 'Monthly gross from $1 January $2, including position and special allowances but excluding seniority.';
const localNote = 'The maximum combines the highest basic salary and position allowance plus the special allowance ($1% of their sum). The minimum is $2% of the maximum (Article $3($4) of the local-government employees act). Excludes seniority.';
const stateLead = 'Monthly gross figures calculated using the multipliers in the presidential regulation.';
const stateRounding = 'The $1 base amount is PLN $2. The regulation rounds basic salary and the position allowance up to $3 groszy.';
const stateBase = 'The Budget Act sets the base amount each year; in $1 it is PLN $2.';
const seniorityRates = 'From the sixth year, the seniority allowance starts at $1% of basic salary, rises by $2% per year, and is capped at $3%.';
const judicialLead = (instrument: string) => `Monthly gross basic salary: ${instrument} multiplier × PLN $1 base amount. Excludes allowances.`;

interface StatutoryCopy {
  heading: string;
  lead: string;
  note: string;
  secondary?: readonly [string, string, string];
  net: string;
  factors: readonly string[];
  hero?: string;
}

const statutoryCopy: Record<string, StatutoryCopy> = {
  policjant: {
    heading: 'Police starting pay in $1',
    lead: 'Monthly gross and take-home amounts advertised by the Police. Excludes the Warsaw allowance and housing benefit.',
    note: 'Take-home pay is higher under age $1 because of the youth income-tax relief.',
    net: uniformNet,
    factors: [
      'Position determines the basic pay group: neighbourhood officers, lab technicians and commanders are in different groups.',
      'Rank allowance increases with promotion, for example from constable to sergeant.',
      'The seniority allowance increases with each year of service.',
      'Warsaw and surrounding areas have a capital-city allowance. Public-order units and hazardous duties may receive additional allowances.',
      'The annual Budget Act sets the base amount for service pay; in $1 it is PLN $2.',
    ],
  },
  strazak: {
    heading: 'State Fire Service starting pay in $1',
    lead: 'Gross monthly trainee pay from two official recruitment notices. Local units present the figures differently.',
    note: 'A new firefighter in the first pay group receives the PLN $1 starting-service allowance.',
    secondary: ['State Fire Service rank allowances from $1 January $2', 'A fixed monthly allowance that rises with promotion.', 'This is only the allowance. Total pay also includes basic salary for the position and seniority pay.'],
    net: uniformNet,
    factors: [
      'Basic pay depends on the pay group assigned to trainee, rescuer, senior rescuer, crew commander or shift commander.',
      'Rank allowances range from PLN $1 for a firefighter to PLN $2 for a general brigadier.',
      'The seniority allowance rises with each year of service.',
      'Rescue and firefighting units work in shifts. Callouts and hazardous duties bring extra pay.',
      'After basic training, benefits include an annual award (one twelfth of annual pay), holiday support and housing benefit.',
    ],
  },
  zolnierz: {
    heading: 'Private’s basic pay in $1',
    lead: 'Lowest basic pay rate for a professional soldier. Gross pay comes from the regulation annex. Take-home pay is estimated on this amount alone, excluding allowances, with the $1% health contribution and income tax.',
    note: 'Under age $1, pay up to PLN $2 per year is exempt from income tax, while the health contribution still applies. The estimate assumes PLN $3 monthly deductible expenses and the PLN $4 monthly tax reduction (PIT-$5 filed). Without PIT-$6, monthly tax is PLN $7 higher.',
    secondary: [
      'Professional soldiers’ pay scale from $1 January $2',
      'Monthly basic pay by rank and pay group. A single rank may span several groups depending on the position. Take-home pay is estimated from basic pay alone.',
      'Basis: annex to the Ministry of National Defence (MON) regulation of $1 February $2 (Dz.U. $3 item $4), effective from $5 January $6. Monthly basic pay excludes special, service, long-service, incentive and compensatory allowances. Take-home pay is a monthly average for age $7 and over with PLN $8 expenses and PLN $9 tax reduction; where the $10% tax bracket applies during the year, monthly take-home varies. Territorial Defence Force soldiers receive a daily rate under a separate regulation.',
    ],
    net: 'Professional soldiers are covered by the military pension system and do not pay ZUS pension or disability contributions. Deductions comprise the $1% health contribution and income tax, assuming PLN $2 monthly expenses and the PLN $3 monthly tax reduction (PIT-$4). Calculations cover basic pay only; allowances increase both pay and the contribution base. A private does not reach the $5% tax bracket during the year, so take-home pay is equal each month.',
    factors: [
      'Pay group: each rank has one or more groups (e.g. group $1 for a private; groups $2, $3A or $4B for a captain), assigned by position.',
      'Allowances: special, service, long-service, incentive and compensatory allowances are paid on top of basic pay and excluded from the table.',
      'Age: under age $1, pay up to PLN $2 per year is exempt from income tax, though the health contribution still applies.',
      'Type of service: the table covers monthly basic pay for professional soldiers; Territorial Defence Force soldiers receive a separate daily rate.',
    ],
    hero: 'Gross rates from Ministry of National Defence (MON) regulations; take-home pay is estimated on basic pay alone.',
  },
  'straznik-graniczny': {
    heading: 'Border Guard officer pay in $1',
    lead: 'Group $1 is the Border Guard officer position, group $2 is for trainees, and candidate service receives $3% of the lowest rate.',
    note: 'Take-home pay is for age $1 and over, with the $2% health contribution, PLN $3 monthly expenses and the PLN $4 monthly tax reduction (PIT-$5). For candidate service, only gross pay is shown.',
    secondary: [
      'Border Guard pay scale from $1 January $2',
      'Monthly basic pay for permanent service (category I), excluding seniority increases.',
      'Basis: Annex $1 to the Ministry of the Interior and Administration (MSWiA) regulation of $2 October $3 (Dz.U. $4 item $5) and the PLN $6 base amount from the $7 Budget Act (Dz.U. $8 item $9, Article $10($11)($12)(d)). Multiplied amounts are rounded to the nearest PLN $13 (PLN $14 and up rounded up; below PLN $15 rounded down). Take-home pay is a monthly average for age $16 and over with PLN $17 expenses and PLN $18 tax reduction; where the $19% tax bracket applies during the year, monthly take-home varies.',
    ],
    net: 'Border Guard officers are covered by the uniformed services pension system and do not pay ZUS pension or disability contributions. Deductions comprise the $1% health contribution and income tax, assuming PLN $2 monthly expenses and the PLN $3 monthly tax reduction (PIT-$4). Calculations cover basic pay only, excluding seniority and allowances.',
    factors: [
      'Pay group: positions span groups $1 to $2 (group $3 for a Border Guard officer, group $4 for a trainee), with higher multipliers in higher groups.',
      'Service category: permanent service uses category I, while preparatory and contract service use category II; groups $1 and $2 have category I only.',
      'Seniority: basic pay increases with years of service under Article $1($2) of the Border Guard Act; table rates exclude seniority increases.',
      'Allowances: officers also receive a rank allowance plus a service or position allowance (Border Guard Act, Article $1($2)), which are excluded from the table.',
      'Age: under age $1, pay up to PLN $2 per year is exempt from income tax, though the health contribution still applies.',
    ],
    hero: 'Gross rates equal the group multiplier × the PLN $1 base amount, rounded to PLN $2. Take-home pay is estimated on basic pay alone.',
  },
  prezydent: {
    heading: 'President’s pay in $1',
    lead: 'Monthly gross amounts based on legislation and the $1 base amount.',
    note: 'The Budget Act sets the $1 base amount at PLN $2. The President’s pay is fourteen times that amount.',
    secondary: ['President compared with other public office holders', 'Monthly gross basic salary plus position allowance in $1, excluding seniority.', 'The presidential regulation sets multipliers for the Prime Minister, ministers and voivodes. MPs and senators receive $1% of a deputy minister’s pay.'],
    net: 'No take-home figure is provided. The legislation specifies gross pay, and the cited material does not verify the applicable tax and contributions.',
    factors: [
      'The act assigns $1 × the base amount to basic salary and $2 × the base amount to the position allowance.',
      stateBase,
      'Seniority takes account of work before assuming office. Refer to Article $1($2) of the state-office employees act and its implementing rules.',
    ],
    hero: 'Based on the cited legislation and $1 Budget Act.',
  },
  posel: {
    heading: 'MP’s pay in $1', lead: parliamentLead, note: parliamentNote, net: parliamentNet,
    factors: [
      'The statutory parliamentary salary is $1% of a deputy minister’s pay, without seniority.',
      'Sejm committee chair, deputy chair and standing subcommittee chair roles add $1%, $2% and $3%, respectively.',
      'An MP with outside employment who has not taken unpaid leave, who runs a business, or who has not suspended a pension usually forgoes the parliamentary salary. MPs of retirement age may receive both salary and pension (Article $1($2a)).',
      'Unexcused Sejm absences reduce the salary and expense allowance by $1/$2 per day, then $3/$4 from the fourth day in a month. Unexcused committee absences cost $5/$6 per day if more than one fifth of meetings are missed (Sejm rules, Article $7). Disruption of proceedings is dealt with separately (mandate act, Article $8($9)).',
    ],
    hero: 'Based on the cited legislation and $1 Budget Act.',
  },
  senator: {
    heading: 'Senator’s pay in $1', lead: parliamentLead, note: parliamentNote, net: parliamentNet,
    factors: [
      'The statutory parliamentary salary is $1% of a deputy minister’s pay, without seniority.',
      'Senate committee chair, deputy chair and standing subcommittee chair roles add $1%, $2% and $3%, respectively.',
      'A senator with outside employment who has not taken unpaid leave, who runs a business, or who has not suspended a pension usually forgoes the parliamentary salary. Senators of retirement age may receive both salary and pension (Article $1($2a)).',
      'The Marshal of the Senate is paid at the Prime Minister’s rate.',
    ],
    hero: 'Based on the cited legislation and $1 Budget Act.',
  },
  wojt: {
    heading: 'Rural mayor pay ranges in $1', lead: localLead, note: localNote, net: employeeNet,
    secondary: ['Components of maximum rural mayor pay', 'Maximum monthly gross amounts under the regulation from $1 January $2.', 'Rural mayors are entitled to the special allowance (Article $1($2)). It is $3% of combined basic salary and position allowance (§ $4).'],
    factors: [
      'The regulation uses three population bands: up to $1,000, $2,000–$3,000, and over $4,000. Larger municipalities have higher maxima.',
      'The municipal council sets pay between the regulatory maximum and $1% of that maximum.',
      'After $1 years the seniority allowance is $2% of basic salary, increasing by $3% per year to $4% (Article $5).',
      'Rural mayors receive additional annual pay as local-government employees (Article $1($2)).',
    ],
    hero: 'Rates under the local-government pay regulation from $1 January $2.',
  },
  burmistrz: {
    heading: 'Mayor pay ranges in $1', lead: localLead, note: localNote, net: employeeNet,
    secondary: ['City mayor pay', 'Maximum gross monthly pay from $1 January $2, including basic salary, position allowance and special allowance.', 'Minimum pay is $1% of these figures: PLN $2, PLN $3 and PLN $4. Warsaw’s maximum is one grosz under the statutory ceiling of $5 × the base amount.'],
    factors: [
      'Mayors and rural mayors share the same pay bands by population: up to $1,000, $2,000–$3,000, and over $4,000.',
      'The city council sets pay between the regulatory maximum and $1% of that maximum.',
      'After $1 years the seniority allowance is $2% of basic salary, increasing by $3% per year to $4% (Article $5).',
      'The mayor receives a special allowance of $1% of combined basic salary and position allowance.',
    ],
    hero: 'Rates under the local-government pay regulation from $1 January $2.',
  },
  premier: {
    heading: 'Prime Minister’s pay in $1', lead: stateLead, note: stateRounding, net: employeeNet,
    secondary: ['Prime Minister compared with other government office holders', 'Monthly gross basic salary plus position allowance in $1, excluding seniority.', 'A Deputy Prime Minister who is also a minister chooses which of the two salaries to receive (Article $1($2)).'],
    factors: [
      'Presidential regulation multipliers: $1 for basic salary and $2 for the position allowance.',
      stateBase,
      'The seniority allowance counts work before taking office.',
    ],
    hero: 'Based on the cited act, presidential regulation and $1 Budget Act.',
  },
  minister: {
    heading: 'Ministerial pay in $1', lead: stateLead, net: employeeNet,
    note: 'The $1 base amount is PLN $2. The heads of the President’s and Prime Minister’s chanceries and the Commissioner for Human Rights are among those paid the same rate as a minister.',
    secondary: ['Ministry pay in $1', 'Monthly gross basic salary plus position allowance, excluding seniority.', 'Secretaries and undersecretaries of state have the same multipliers: $1 for basic salary and $2 for the position allowance.'],
    factors: [
      'Presidential regulation multipliers set the same basic rate for all ministers.',
      stateBase,
      'The seniority allowance counts work before taking office.',
      'A minister who is also an MP receives ministerial pay and retains the parliamentary expense allowance, but does not receive MP pay.',
    ],
    hero: 'Based on the cited act, presidential regulation and $1 Budget Act.',
  },
  wojewoda: {
    heading: 'Voivode pay in $1', lead: stateLead, note: stateRounding, net: employeeNet,
    factors: [
      'A voivode represents the national government; presidential regulation multipliers determine pay.',
      'Voivodes receive the same rate regardless of province. Province size matters for the local-government marshal only.',
      stateBase,
      'The seniority allowance accounts for all qualifying work.',
    ],
    hero: 'Based on the cited act, presidential regulation and $1 Budget Act.',
  },
  sedzia: {
    heading: 'Judge’s pay in $1', lead: judicialLead('statutory'), net: judicialNet,
    note: 'The $1 base is the GUS average wage for the second quarter of $2 (PLN $3). The courts act annex specifies multipliers from $4 to $5.',
    factors: [
      'District court judges start at the first pay rate, regional court judges at the fourth, and appellate judges at the seventh (Article $1a).',
      'The pay rate increases every $1 years in the same position. Disciplinary sanctions other than a warning delay it by $2 years (Article $3a § $4).',
      seniorityRates,
      'Court presidents, deputy presidents and heads of divisions receive position allowances under the justice ministry regulation.',
    ],
    hero: 'Based on the courts act and the GUS wage announcement.',
  },
  prokurator: {
    heading: 'Prosecutor’s pay in $1', lead: judicialLead('regulatory'), net: judicialNet,
    note: 'The $1 base is the average wage for the second quarter of $2 (PLN $3; prosecutors act, Article $4). The regulation sets multipliers of $5 to $6, the same as for judges.',
    factors: [
      'District prosecutors start at the first rate, circuit prosecutors at the fourth, and regional prosecutors at the seventh (Article $1 § $2).',
      'The pay rate increases every $1 years in the same position. Disciplinary sanctions delay it by $2 years.',
      seniorityRates,
      'Heads, deputies and division heads in prosecutors’ offices receive position allowances under the regulation.',
    ],
    hero: 'Based on the prosecutors act, Council of Ministers regulation and GUS wage announcement.',
  },
  'kurator-sadowy': {
    heading: 'Court probation officer pay in $1', lead: judicialLead('regulatory'),
    note: 'The $1 base amount is PLN $2 (Budget Act, Article $3). Regulatory multipliers run from $4 to $5; the fieldwork allowance is $6% of the base amount.',
    net: 'Standard employee ZUS contributions and income tax apply. Take-home figures are annual monthly averages without seniority.',
    factors: [
      'Pay multipliers rise with professional rank. Promotion is possible after $1 years of distinguished work (Article $2($3)).',
      'Fieldwork allowance is $1% of the base amount for a professional officer, $2% for team leaders, and none for district probation officers or deputies (Article $3($4)).',
      'The seniority allowance, from $1% to $2% of basic salary, starts in the sixth year.',
      'District probation officers, deputies and team leaders receive position allowances.',
    ],
    hero: 'Based on the probation officers act, Council of Ministers regulation and $1 Budget Act.',
  },
};

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const prop of Object.values(value)) deepFreeze(prop);
  return value;
}

function buildStatutoryCopy(entry: Uniformed) {
  const copy = reviewedStatutoryCopy[entry.slug] === statutoryCopyRevision(entry) ? statutoryCopy[entry.slug] : undefined;
  const secondary = entry.table2;
  const secondaryCopy = copy?.secondary;
  const summaryUnit = entry.answer.unit === 'brutto' ? 'gross per month'
    : entry.answer.unit === 'netto' ? 'net per month' : 'per month';
  return {
    summary: {
      label: label(entry.answer.label),
      value: amount(entry.answer.value),
      unit: summaryUnit,
      highlights: entry.answer.rows.map(({ k, v }) => ({ k: label(k), v: amount(v) })),
    },
    payTable: {
      heading: copy ? details(entry.start.heading, copy.heading) : 'Pay table',
      lead: copy ? details(entry.start.lead, copy.lead) : seePage,
      columns: entry.start.cols.map(label),
      rows: entry.start.rows.map(({ label: name, sub, ...row }) => ({
        ...row,
        label: label(name),
        ...(sub === undefined ? {} : { sub: label(sub) }),
      })),
      note: copy ? details(entry.start.note, copy.note) : seePage,
    },
    secondaryTable: secondary ? {
      heading: secondaryCopy ? details(secondary.heading, secondaryCopy[0]) : 'Additional pay figures',
      lead: secondaryCopy ? details(secondary.lead, secondaryCopy[1]) : seePage,
      rowHeader: label(secondary.th),
      valueHeader: label(secondary.col ?? 'Kwota brutto'),
      rows: secondary.rows.map((row) => ({ ...row, label: label(row.label) })),
      note: secondaryCopy ? details(secondary.note, secondaryCopy[2]) : seePage,
    } : null,
    netNote: copy ? details(entry.netNote, copy.net) : seePage,
    factors: entry.factors.map((s, i) => copy?.factors[i] ? details(s, copy.factors[i]) : seePage),
    heroNote: entry.heroNote && copy?.hero ? details(entry.heroNote, copy.hero) : undefined,
  };
}

const statutoryCopyCache = new WeakMap<Uniformed, ReturnType<typeof buildStatutoryCopy>>();

export function describeStatutory(entry: Uniformed) {
  const cached = statutoryCopyCache.get(entry);
  if (cached) return cached;
  const result = deepFreeze(buildStatutoryCopy(entry));
  statutoryCopyCache.set(entry, result);
  return result;
}

// Keep role-specific caveats and pay factors separate from the shared survey scope.
const roleCopy: Readonly<Record<string, readonly [string, ...string[]]>> = {
  nauczyciel: ['Group $1 includes primary teachers and early-childhood specialists; secondary teachers are in a related group.',
    'Professional grade (beginning, appointed or chartered) determines the basic salary minimum.', 'Allowances under the Teachers’ Charter and local rules include seniority, merit, responsibilities and working conditions.', 'Extra teaching hours and cover lessons.'],
  pielegniarka: ['October total pay includes shift allowances; B2B contracts are excluded.',
    'Education and specialisation determine the statutory basic pay minimum, updated each $1 July.', 'Night, public holiday and shift premiums.', 'Public hospital, private clinic, long-term care or contract work.'],
  lekarz: ['GUS covers employment contracts; it does not capture physicians’ contract rates, which can be higher.',
    'Training stage (intern, resident or specialist); statutory basic pay minima are updated each $1 July.', 'On-call work can make up a large share of monthly pay.', 'The survey excludes contract work.'],
  'ratownik-medyczny': ['Group $1 covers emergency medical specialists; non-employment contracts are excluded.',
    'Qualifications determine the basic pay minimum, updated each $1 July.', '$1- and $2-hour shifts, nights and public holidays.', 'Employment versus contract work; hourly rates and number of shifts matter on contracts.'],
  elektryk: ['Group $1 includes employed building electricians, electromechanics and electrical fitters; self-employment is excluded.',
    'Electrical operation and supervision (SEP) credentials and the voltage range covered.', 'Construction, industrial maintenance or power engineering; maintenance often pays more steadily.', 'Travel, including overseas assignments, and overtime.'],
  ksiegowa: ['Group $1 covers associate finance professionals; chief accountants are in group $2 and controllers in group $3.',
    'Responsibility: accounting assistant, independent accountant or chief accountant.', 'Accountancy practice versus in-house finance; large firms may require group reporting and English.', 'Accounting and audit qualifications, including ACCA.'],
  programista: ['Group $1 covers employed software developers and systems analysts; advertised B2B rates can be higher.',
    'Experience level: junior, mid, senior or lead.', 'Technology stack and industry; specialist stacks and finance or medical experience can command more.', 'GUS excludes B2B. Account for your own costs and contributions when comparing B2B offers.'],
  'sales-manager': ['Group $1 covers sales, marketing and development managers. Company size contributes to a wide pay spread.',
    'Bonuses and commissions can be a large share of annual pay. Ask what the team earns, not just the maximum.', 'Scope: small team, region or national sales leadership.', 'Market and product: long-cycle B2B sales often pay more than transactional sales.'],
  stewardessa: ['Group $1 combines cabin crew, train conductors and tour guides. Foreign airlines and agencies are excluded.',
    'Airline and base: traditional versus low-cost carriers and domestic versus foreign bases.', 'Flight-hour allowances and seasonality.', 'Seniority and responsibility, from cabin crew to cabin manager.'],
  fizjoterapeuta: ['Group $1 includes physiotherapists, speech therapists and optometrists; technicians and massage therapists are in group $2.',
    'Public healthcare, private clinic or sports club. Public healthcare has statutory basic pay minima.', 'Qualifications and specialisation; a specialist with a master’s degree has a higher hospital minimum than a bachelor’s graduate.', 'Independent and per-visit contract earnings are excluded.'],
  psycholog: ['Group $1 includes psychologists, sociologists, social workers and careers advisers. Its median may be below pay for psychologists alone.',
    'School, counselling centre, hospital, corporate role or private practice.', 'Specialisation and certification; clinical psychologists have a higher statutory hospital minimum.', 'Private consultations are outside the survey.'],
  weterynarz: ['Group $1 covers employed veterinarians; veterinary technicians are in group $2.',
    'Small-animal practice, agricultural or equine practice, or public inspection. Fieldwork and on-call duty may add pay.', 'Specialisation, such as surgery, cardiology or imaging.', 'Private practice and B2B earnings are not surveyed.'],
  prawnik: ['Group $1 covers employed legal specialists, including judges and prosecutors; legal assistants and court referendaries are in group $2.',
    'Qualification and bar admission.', 'Law firm, in-house team, public office or court; large Warsaw firms often pay more.', 'B2B and own-practice income are outside GUS.'],
  'opiekun-medyczny': ['Group $1 covers healthcare personal care workers, including healthcare assistants, orderlies and dental assistants.',
    'Hospital, publicly funded care facility, social assistance home or private care home. Healthcare facilities have statutory basic pay minima.', '$1-hour shifts, nights and public holidays and their allowances.', 'Household employment in Poland or abroad, including Germany, is not covered.'],
  dentysta: ['Group $1 covers employed dentists. It excludes the contract and private practice work that accounts for much of the profession.',
    'Specialisation; public healthcare rules set the same basic minimum as for physicians.', 'Private versus publicly funded practice; private pay is often a percentage of procedures.', 'Clinic ownership produces business profit, not surveyed wages.'],
  farmaceuta: ['Group $1 covers employed pharmacists; pharmacy technicians are in group $2.',
    'Community or hospital pharmacy, pharmaceutical industry or clinical research.', 'Staff pharmacist versus pharmacy manager.', 'Specialisation and on-call duties; specialist pharmacists have a higher hospital minimum.'],
  maszynista: ['Group $1 includes locomotive drivers, railway traffic controllers and related jobs; conductors are in group $2.',
    'Passenger, freight or shunting work and the employer’s pay scales.', 'Night, Sunday, public holiday and overtime allowances.', 'Driver’s licence and certificates for particular vehicles and lines. More certificates can mean more routes and higher rates.'],
  'kierowca-tira': ['Group $1 covers employed truck and bus drivers. Domestic trip allowances reimburse expenses and are excluded, as is self-employment.',
    'Domestic versus international routes. Domestic per diems reimburse expenses; international trips have not used those per diems since February $1.', 'Working pattern: home daily, a week on the road, or several weeks abroad.', 'C+E licence, professional qualification and driver card; ADR for dangerous goods.'],
  spawacz: ['Group $1 covers moulders, welders, sheet-metal workers and metal structure fitters; overseas and self-employed welders are excluded.',
    'Methods and certificates, e.g. MAG, TIG, pipe welding and difficult positions.', 'Shipyards, steel structures, pipelines or serial production.', 'Travel assignments, overtime and weekend work.'],
  architekt: ['Group $1 combines architects, surveyors and designers, including graphic and interior designers. Practices with at most $2 staff are outside the survey.',
    'Design licence and chamber registration allow independent sign-off.', 'Building, urban or interior design.', 'B2B and own-practice earnings are outside the survey.'],
  'inzynier-budownictwa': ['Group $1 includes civil, mechanical, chemical and production engineers but not electrical engineers. Construction and industrial managers are in group $2.',
    'Construction qualifications are required to run work as a site manager.', 'Responsibility: assistant, site engineer, works manager, site manager or contract manager.', 'Employer and project size; large road, rail and building contracts often pay more.'],
  'mechanik-samochodowy': ['Group $1 covers machinery mechanics, including vehicle, agricultural and industrial mechanics. Owners and workshops with at most $2 staff are excluded.',
    'Authorised dealership, repair chain or small workshop.', 'Electrical and computer diagnostics, hybrids, EVs or trucks.', 'Bonuses tied to billable hours.'],
  polozna: ['Group $1 covers midwives on employment contracts; contract and private practices are excluded.',
    'Education and specialisation determine statutory basic pay minima, as for nurses.', 'Night and public holiday premiums in maternity wards.', 'Hospital, clinic, publicly funded community midwifery or private practice.'],
  'operator-koparki': ['Group $1 includes excavator, bulldozer, crane, forklift and agricultural machinery operators.',
    'Machine qualifications and equipment size; authorisation across several machines can open better-paid work.', 'Roads, railway projects, open-pit mines or small earthworks.', 'Seasonality and overtime.'],
  gornik: ['Group $1 covers machine operators and related mining occupations; elementary mining work is in group $2.',
    'Underground work can bring higher pay and eligibility for earlier mining retirement.', 'Role and qualifications: miner, shotfirer, machine operator or supervisor.', 'Mine and employer; collective agreements and annual awards differ.'],
  'diagnosta-laboratoryjny': ['Group $1 covers employed medical laboratory scientists; technicians are in group $2. Hospital minima rose twice since the October $3 survey. From $4 July $5 the minimum basic salary for a master’s-qualified scientist is PLN $6 gross.',
    'Specialisation, e.g. microbiology or laboratory diagnostics; this affects the statutory minimum.', 'Hospital or private lab, blood donation centre or pharmaceutical company.', 'On-call, night and public holiday work in hospital labs.'],
  dietetyk: ['Group $1 covers employed dietitians and nutritionists; it excludes self-employed dietitians.',
    'Private or online consultations charged per visit are excluded.', 'Hospital, clinic, meal service, sports club or food company.', 'Qualifications and specialisation, such as clinical or sports nutrition.'],
  elektroradiolog: ['Group $1 combines radiography, laboratory, pharmacy and dental technicians. Degree-qualified radiographers are in group $2.',
    'Imaging or treatment: X-ray, CT, MRI or radiotherapy.', 'Hospital shifts and night or public holiday allowances.', 'Public hospital or private imaging centre; healthcare institutions have statutory basic minima.'],
  logopeda: ['Health-sector speech therapists are in group $1 with other health specialists. School speech therapists are in teaching groups; group $2 covers other teaching specialists. Private practice is excluded.',
    'School, preschool, counselling centre, clinic, hospital or private practice.', 'In a public school or preschool, teacher grades and qualifications determine basic pay.', 'Per-session private practice earnings are excluded.'],
  'kierowca-autobusu': ['Group $1 combines bus and truck drivers. Travel allowances reimburse expenses and are not included.',
    'Local bus shifts versus long-distance or international coach work.', 'Night, Sunday, public holiday and overtime pay.', 'Category D licence and code $1 professional qualification; tachograph use requires a driver card.'],
  'opiekunka-w-zlobku': ['Group $1 includes nursery and childcare club staff, employed nannies, and school and preschool assistants.',
    'Public nursery pay rules versus private employer rates.', 'Childcare, nursing, preschool teaching or nursery caregiver course qualifications.', 'Experience and seniority allowances in municipal nurseries.'],
  'opiekun-osob-starszych': ['The occupation code is $1, but GUS publishes only group $2, which also includes legal, social and religious associate professionals. Group $3 includes healthcare and home care workers.',
    'Social assistance home, home-care service or private care home.', 'Residential shifts, nights and weekends versus home visits.', 'Care in private households, including in Germany, is not in the survey.'],
  terapeuta: ['Occupational therapists are in group $1. Group $2 covers other health specialists, including psychotherapists and addiction specialists; group $3 includes psychologists.',
    'Therapy type and required training or credentials.', 'Social care home, occupational therapy workshop, hospital, clinic or private practice.', 'Private per-session psychotherapy is not in GUS.'],
  hydraulik: ['Group $1 combines employed plumbers and fitters with other finishing trades; group $2 covers structural trades. Self-employed plumbers are excluded.',
    'Employment versus jobs billed by a self-employed plumber.', 'New builds, renovations, boiler and heat pump service, and emergency callouts.', 'Qualifications such as authorisation to work on gas installations.'],
  automatyk: ['Automation technicians are in group $1. Maintenance roles can fall under electronics fitters ($2) or electrical trades ($3); graduate electrical automation engineers are in group $4.',
    'Factories, power, treatment plants or automated buildings.', 'Shop-floor shifts and on-call work versus office PLC programming.', 'SEP electrical credentials and knowledge of specific control systems.'],
  mechatronik: ['Mechatronics fitters are in group $1, mechatronics technicians in $2, and machinery mechanics in $3.',
    'Vehicle and parts factories, machine manufacturing, or servicing robots and production lines.', 'Vocational fitter versus technical-school technician qualifications.', 'Shift and on-call supplements.'],
  'monter-instalacji': ['Water, heating and gas installers share group $1 with plumbers. Electrical and telecoms installers are in groups $2 and $3.',
    'Water, sewer, heating, gas, ventilation, air conditioning or electrical work.', 'Credentials for gas or refrigerants used in air conditioners and heat pumps.', 'Travel and overtime on major projects, including abroad.'],
  'pilot-samolotu': ['Group $1 combines pilots, air traffic controllers and marine officers and captains. Contract pilots and staff of foreign carriers are excluded.',
    'First officer or captain; promotion depends on flight hours.', 'Airline and aircraft type: traditional, low-cost, charter, cargo or business aviation.', 'Contract and agency rates are outside the survey.'],
  marynarz: ['Group $1 covers seafarers and related crew employed in Poland, including inland vessels. Officers and captains are in group $2.',
    'Flag and employer; foreign shipowners are not covered by GUS.', 'Rank: seafarer, able seafarer, boatswain or officer.', 'Months at sea followed by time ashore.'],
  'asystentka-stomatologiczna': ['Occupation code $1 belongs to group $2, which also includes hygienists, occupational therapists, massage technicians and safety inspectors. The group median may overstate dental assistant pay. Groups $3 and $4 cover healthcare assistants and dentists.',
    'Private practice, clinic chain or publicly funded clinic.', 'Experience and duties such as chairside, surgical and implant assistance.', 'City size and local rates.'],
  'dyrektor-szkoly': ['Group $1 combines school heads with managers in hospitals, clinics, care homes and financial institutions. A small-school head may earn less than the median. Groups $2 and $3 cover teachers.',
    'Basic pay for public school heads who are teachers depends on teaching grade.', 'The local authority sets the position allowance, taking school size into account.', 'Seniority and other statutory teacher allowances.'],
  informatyk: ['The main reference is GUS group $1 for IT technicians and support staff. Groups $2 and $3 cover network and database administrators and developers.',
    'Help desk, network or server administration, or development are classified separately.', 'Public institution, small employer or IT company.', 'GUS excludes B2B.'],
  kurier: ['Occupation code $1 is in group $2 with postal workers. The primary comparison is group $3 for van, car and motorcycle drivers; employers may use either group. Self-employment and civil-law contracts are excluded.',
    'Direct employment, subcontractors or self-employment.', 'Fixed pay versus a per-package rate and delivery volumes.', 'Route and seasonal peaks.'],
  aktor: ['Group $1 combines actors and other creative and performing artists. The group median excludes civil-law and per-production work. Compare groups $2 and $3 for associate arts jobs and writers or journalists.',
    'A theatre salary versus pay per role or shooting day.', 'Established actors can command more per shooting day; these rates are outside the survey.', 'Performances and rehearsals; theatres may pay a per-performance supplement.'],
  kominiarz: ['Group $1 combines employed chimney sweeps, construction painters and related cleaning trades. Owners are excluded; groups $2 and $3 are related construction trades.',
    'Employee wages versus per-inspection and cleaning fees for business owners.', 'Periodic chimney inspections require a master chimney sweep or appropriate construction qualifications (Construction Law, Article $1($2), Dz.U. $3 item $4).', 'Number of buildings; chimney flues generally require annual inspections.'],
  krupier: ['Group $1 combines croupiers with bank tellers, bookmakers, pawnbrokers and debt collectors. Tips are excluded. Groups $2 and $3 are other customer-facing work.',
    'Shared tips may add to earnings but are excluded by GUS.', 'Games the dealer is qualified to run, e.g. roulette, blackjack and poker.', 'Night and weekend casino shifts; night work earns a supplement.'],
  dziennikarz: ['Group $1 covers employed journalists, writers, editors and translators. Group $2 includes presenters, and $3 public relations specialists.',
    'TV, radio, online, national or local newsrooms.', 'Responsibility: reporter, producer, commissioning editor or editor-in-chief.', 'Per-piece civil-law and B2B earnings are excluded.'],
  listonosz: ['Group $1 combines postal workers, couriers and other clerical support roles. Groups $2 and $3 cover related delivery and warehouse work.',
    'Poczta Polska uses a collective agreement; private operators use their own terms.', 'Walking or cycling urban routes versus driving rural routes.', 'Allowances and bonuses under employer rules or collective agreements.'],
  'instruktor-jazdy': ['Instructors have classification group $1, but GUS reports them in the broader group $2 with other personal services. Self-employed instructors and civil-law work are excluded. Groups $3 and $4 cover drivers.',
    'Self-employed and civil-law lesson-hour rates are not surveyed.', 'Categories the instructor is authorised to teach, such as B, C, CE or D.', 'Hours taught depend on student numbers and season.'],
  fryzjer: ['Group $1 combines employed hairdressers and beauticians. In October $2 at least six in ten earned no more than the then minimum (PLN $3 gross). Self-employed and chair-rental workers are excluded; groups $4 and $5 provide comparisons.',
    'Employment, self-employment or salon chair rental.', 'Service and product commission; tips are not reported by GUS.', 'City, clientele and repeat bookings.'],
  'kierownik-budowy': ['Group $1 combines employed construction, mining, industry and distribution managers. Groups $2 and $3 cover engineers and supervisors.',
    'Construction qualifications are required, with limited qualifications restricted to smaller sites (Construction Law, Article $1).', 'Project scale and type, including residential, roads, bridges and industrial buildings.', 'B2B and civil-law site management work is not surveyed.'],
  'agent-nieruchomosci': ['Group $1 also includes property valuers and managers, so its median may exceed an agency employee’s pay. Compare business services agents in $2 and sales representatives in $3. Commission-only invoiced work is excluded.',
    'Sales and letting commissions, alone or in addition to salary.', 'B2B and civil-law mandate contracts are outside GUS.', 'City and property values influence commissions.'],
  kucharz: ['Group $1 covers employed cooks. In October $2 at least two in ten earned no more than the then minimum (PLN $3 gross). Civil-law mandate work and employers with at most $4 staff are excluded. Compare groups $5, $6 and $7.',
    'Shift cook, head chef or kitchen assistant; head chefs and assistants are classified separately.', 'Restaurant, hotel, school or hospital kitchen, or fast food.', 'Civil-law and other off-payroll seasonal work are excluded.'],
  kelner: ['Group $1 combines employed waiters and bartenders. In October $2 at least four in ten earned no more than the then minimum (PLN $3 gross). Cash tips, civil-law mandates and employers with at most $4 staff are excluded. Compare groups $5 and $6.',
    'Cash tips are not part of the survey.', 'Venue and city; higher-end restaurants, hotels and larger cities often pay more.', 'Civil-law, casual and off-payroll seasonal work are not surveyed.'],
  stolarz: ['Group $1 covers employed woodworkers, including furniture joiners and machine operators. In October $2 at least two in ten earned no more than the then minimum (PLN $3 gross). Self-employed workers and employers with at most $4 staff are excluded. Construction carpenters are in group $5.',
    'Furniture manufacturing and construction carpentry are classified separately.', 'Bespoke work in one’s own business is excluded.', 'Experience, CNC machinery and made-to-measure work.'],
  smieciarz: ['Group $1 combines employed waste collectors, street cleaners and sorters. Groups $2 and $3 cover drivers (including refuse trucks) and other elementary occupations.',
    'Refuse loaders and drivers are classified separately.', 'Municipal and private operators have different pay rules, supplements and bonuses.', 'Early starts and a premium for each hour of night work (Labour Code, Article $1⁸).'],
  'przedstawiciel-handlowy': ['GUS groups sales representatives together with insurance agents and buyers, so the data does not separate pay for sales representatives alone.',
    'Commission structure: companies may calculate commission on total order value or on sales margin.', 'Commission payout timing: if paid only after the customer settles the invoice, commission arrives later than the monthly base salary.'],
  magazynier: ['Group $1 covers warehouse clerks who receive, issue and track inventory, alongside production planners and transport dispatchers. GUS does not publish a separate median for warehouse workers.',
    'Scope of duties: some roles focus on inventory systems and goods receipt, while others centre on loading and unloading lorries.', 'Shifts and night work: shift schedules include night-work premiums, so compare pay on day shifts alone.'],
  kasjer: ['GUS combines retail cashiers and ticket clerks rather than reporting supermarket cashiers separately; bank tellers are in a different group. Employers with at most $1 staff are excluded.',
    'Working hours: part-time pay scales down proportionally, so compare offers on a full-time equivalent basis.', 'Bonuses: where adverts include an attendance bonus, check the base salary and conditions for receiving the full bonus.'],
  sprzedawca: ['GUS combines shop assistants across grocery, clothing and other retail stores with sales floor supervisors, without separate medians by store type. Employers with at most $1 staff are excluded.',
    'Sales bonuses: these may depend on individual sales targets or overall store turnover.', 'Additional duties: running a shift, scheduling staff or reconciling tills may carry an extra allowance.'],
  lesniczy: ['The classification has no separate code for foresters; the closest match is forestry technician ($1) in GUS group $2 alongside agricultural and food-technology technicians. Compare groups $3 (forestry engineers) and $4 (forestry workers).',
    'Position in the forest district: assistant forester, forester and district forester carry different responsibilities and pay.', 'Seniority and promotion: seniority allowances grow with years of service, and promotion from assistant forester to forester increases pay.', 'Employer: State Forests districts, national parks and private forests each apply different pay rules.'],
  'trener-personalny': ['The classification has no code for personal trainers; the closest matches are sports coach ($1) and fitness instructor ($2) in GUS group $3. Self-employed trainers and civil-law mandate contracts are excluded.',
    'Client volume: earnings depend directly on how many training sessions a coach runs each week.', 'Gym employment versus self-employment: many trainers work independently and set their own session rates.', 'City and club tier: session rates are typically higher in large cities and premium fitness clubs.'],
  spedytor: ['Freight forwarders ($1) belong to GUS group $2 (business services agents) alongside customs agents, event organisers and property agents. Compare group $3 (warehouse staff, planners and transport dispatchers).',
    'Performance bonuses: pay often includes a share of the profit margin on organised shipments.', 'Transport mode: road, sea, air and rail forwarding pay differently, and international freight usually requires foreign languages.', 'Experience and client book: an established carrier network and regular clients support higher pay.'],
  fotograf: ['Photographers ($1) belong to GUS group $2 alongside interior decorators, museum staff and head chefs. Self-employed photographers are excluded; compare group $3 (creative artists, including art photographers).',
    'Type of photography: weddings, product shoots, advertising, press and studio work are priced differently.', 'Employment versus self-employment: many photographers bill per session or shooting day on their own account.', 'Equipment and portfolio: a strong portfolio and owned gear enable higher-value commissions.'],
  'technik-weterynarii': ['Veterinary technicians ($1) belong to GUS group $2 with veterinary laboratory assistants. In October $3 at least one in ten earned no more than the then minimum (PLN $4 gross). Compare group $5 (veterinarians).',
    'Workplace: animal clinics, veterinary inspection, abattoirs and livestock farms pay differently.', 'On-call and shift work: 24-hour clinics add night and public holiday allowances.', 'Experience: experienced technicians often take on a wider share of procedures and diagnostics.'],
  cukiernik: ['Pastry chefs ($1) belong to GUS group $2 (food processing trades) alongside bakers and butchers. In October $3 at least one in ten earned no more than the then minimum (PLN $4 gross). Employers with at most $5 staff are excluded.',
    'Employer type: small bakeries, large food plants and hotels offer different pay scales.', 'Working hours: baking often starts at night or early morning, which carries a statutory night-work premium (Labour Code, Article $1⁸).', 'Craft skills: bespoke cakes and specialist decoration can command higher pay.'],
  grabarz: ['Gravediggers ($1) belong to GUS group $2 (mining and construction labourers) alongside road workers and construction helpers. In October $3 at least two in ten earned no more than the then minimum (PLN $4 gross). Compare group $5 (funeral service workers).',
    'Employer: municipal cemetery authorities, parishes and private funeral homes set different pay terms.', 'Seasonality: digging in frozen winter ground takes longer, and burial volumes vary across the year.', 'Additional duties: grounds maintenance and assisting at funerals can increase pay.'],
  ochroniarz: ['Security guards ($1) belong to GUS group $2 (protective services) alongside concierges, municipal guards and lifeguards. In October $3 at least one in ten earned no more than the then minimum (PLN $4 gross), and half earned at most PLN $5. Civil-law mandate contracts are excluded.',
    'Hours and shifts: 12-hour, night and weekend shifts are common; night hours carry a statutory premium (Labour Code, Article $1⁸).', 'Licence and permits: registered qualified security staff with a firearms permit can earn more.', 'Contract type: many security guards work on civil-law mandate contracts, which are outside GUS data.'],
  'doradca-podatkowy': ['Tax advisers ($1) belong to GUS group $2 (finance professionals) alongside statutory auditors, accounting specialists and financial analysts. Compare group $3 (associate finance professionals and accountants).',
    'Credentials: becoming a licensed tax adviser requires a state exam and registration; without it, roles are typically tax specialist positions.', 'Employer: large advisory firms and corporate tax departments generally pay more than small practices.', 'Own practice: self-employed tax advisers’ income is outside GUS employment data.'],
  'operator-zurawia': ['Tower crane operators have occupation code $1 and mobile crane operators $2. GUS groups them in $3 alongside excavator, forklift and overhead crane operators as well as tractor drivers, so high-tower crane operators may earn more than the median.',
    'Crane type: tower, mobile and loader cranes require separate licences; the heavier the machine, the fewer operators are qualified to run it.', 'Site hours: cranes run as long as crews are working underneath, making overtime common, while strong winds halt work.', 'Contract type: some operators work through crane-hire firms while others are self-employed and excluded from GUS data.'],
  'operator-wozka-widlowego': ['Forklift operators ($1) belong to GUS group $2 alongside excavator, crane and overhead crane operators working on heavier machinery. Warehouse forklift pay can therefore be lower than the group median, as seen in job adverts.',
    'Truck type: reach trucks and telehandlers require more skill than standard counterbalance forklifts.', 'Scope of duties: in many warehouses operators also pick orders and use scanners, with pay similar to warehouse workers.', 'Shifts and seasonality: logistics centres extend hours and pay overtime during pre-holiday peaks.'],
  'diagnosta-samochodowy': ['Licensed vehicle inspectors ($1) are included in GUS group $2 alongside physical and engineering science technicians across construction, electrical, chemical and drafting fields. The median covers the whole group.',
    'Authorisation: only a county-licensed inspector can sign off roadworthiness tests, so a station must have one on every shift.', 'Station type: basic stations inspect vehicles up to $1 tonnes, while district stations also test lorries, buses and post-accident vehicles.', 'Opening hours: many inspection stations operate into the evening and on Saturdays.'],
  barman: ['Bartenders ($1) belong to GUS group $2 alongside waiters and baristas. Many employed staff in this group are on minimum wage on paper with tips making up the rest; civil-law mandate contracts, common in bars, are excluded.',
    'Tips: at busy venues on weekends, tips can exceed the hourly wage and do not appear in salary statistics.', 'Venue type: nightclubs, cocktail bars, hotels and pubs pay differently, with cocktail craft demanding the highest skill.', 'Working hours: bars do most business in the evenings, at night and from Friday to Sunday, shaping shift schedules.'],
  'kierowca-karetki': ['Ambulance drivers are classified as emergency vehicle drivers ($1) in GUS group $2 alongside taxi and van drivers. Because the group median poorly reflects ambulance services, statutory healthcare minima are also shown below.',
    'Emergency response versus patient transport: emergency teams drive under blue lights, while medical transport transfers patients to procedures and home.', 'Medical qualifications: in many ambulance crews the driver is a paramedic and is paid on the paramedic scale.', 'Shift allowances: night, Sunday and public holiday duties in emergency services carry premiums that strongly affect take-home pay.'],
  konduktor: ['Train conductors ($1) and train managers ($2) belong to GUS group $3 alongside cabin crew, tour guides and ticket inspectors. Airline cabin crew can pull the median up, so conductors may earn less than the group median.',
    'Role: conductors check tickets, whereas train managers are responsible for the entire train and typically earn more.', 'Operator and routes: long-distance services involve overnight stays away from home, while regional trains return the same day.', 'Allowances: base pay is supplemented by night-work premiums and, at many operators, public holiday and seniority allowances.'],
  kosmetyczka: ['Beauticians ($1) are grouped with hairdressers and manicurists in GUS group $2, where most salaried staff are contracted at minimum wage. Commissions paid under employment contracts are included, while tips and self-employed salon income are excluded.',
    'Service commission: salons commonly pair a low base wage with a percentage of treatment and product sales.', 'Treatments offered: device-based procedures command higher prices than brow tinting or basic facials.', 'Regular clientele: after a few years many beauticians rent a chair or open their own salon, leaving GUS employment data.'],
  'stylistka-paznokci': ['Nail technicians are classified as manicurists ($1) in GUS group $2 alongside hairdressers and beauticians. Because many work independently or in small salons outside the GUS survey, the median covers only employees at larger firms.',
    'Daily client volume: each set takes one to two hours, capping daily earnings and tying them to working pace.', 'Rented desk versus salon employment: renting a desk lets you keep the full fee, but you cover polishes, utilities and quiet hours.', 'Portfolio and referrals: clients pick nail technicians from online photos, so bookings build slowly at first.'],
  masazysta: ['Massage technicians ($1) belong to GUS group $2 alongside dental hygienists and assistants, opticians, health-and-safety inspectors and some paramedics. The median spans the whole group, so massage therapists may earn less; private sessions are excluded.',
    'Workplace: hospital or sanatorium, spa hotel, sports club, or independent practice and home visits.', 'Qualification: hospitals and clinics require a qualified massage technician (technik masażysta) for therapeutic massage, whereas short courses usually lead to spa work.', 'Physical stamina: massage is physically demanding, limiting daily sessions and capping per-treatment earnings.'],
  dekarz: ['Roofers have occupation code $1 and belong to GUS group $2 (building finishers and related trades workers) alongside plumbers, tilers and plasterers. GUS does not publish a separate median for roofers.',
    'Roofing material: standing-seam metal, roof tiles, felt and shingles require different skills; roofers who also do their own sheet-metal flashing get more jobs.', 'Seasonality: fewer roofs are built in winter and rainy weather, so monthly earnings vary widely when paid per square metre.', 'Role on the crew: helper, independent roofer, or crew lead who also quotes the job.'],
  brukarz: ['In the occupation classification, pavers ($1) sit alongside bricklayers in GUS group $2, which also includes carpenters, steel fixers and general construction workers. The table shows employment-contract pay for the entire group.',
    'Type of projects: residential driveways and patios, municipal pavements, or large yards and roads. Large sites rely on machinery, while residential work requires precision cutting and patterns.', 'Machine operation: a paver who can operate a plate compactor and mini-excavator to prepare the sub-base is more valuable to an employer.', 'Seasonality: most paving takes place from spring to autumn, when overtime is common.'],
  glazurnik: ['Tilers ($1) are included in GUS group $2 alongside roofers, plasterers and plumbers, with a single median reported for the entire group.',
    'Self-employment versus salaried work: many tilers work on their own account and quote per square metre or per bathroom; their earnings are outside GUS data.', 'Materials: large-format slabs, mosaics and mitred edges take longer and command higher prices than standard tiles.', 'Precision and referrals: clients entrust an entire flat to the tiler, so those with strong reviews can pick and choose jobs.'],
  ciesla: ['Construction carpenters have occupation code $1 and formwork carpenters $2. Both belong to GUS group $3 (building frame and related trades workers) alongside bricklayers and pavers; the headline figure is the median for the whole group.',
    'Specialisation: formwork carpenters build concrete forms on large sites, while roof carpenters frame roof trusses; they are virtually separate trades and employment offices list them separately.', 'Reading blueprints: carpenters who can lay out formwork or roof framing directly from drawings lead crews and earn more.', 'Away-from-home and overseas work: pay from jobs abroad is not included in GUS data.'],
  malarz: ['House and building painters have occupation code $1. GUS group $2 also includes spray painters, varnishers and chimney sweeps; factory and bodyshop painters can earn differently from interior painters, so job-advert figures are shown alongside the median.',
    'Type of work: painting apartment walls differs from applying protective coatings to bridges, industrial halls and steel structures.', 'Additional skills: skim coating, wallpapering and spray painting let one tradesperson finish an entire flat.', 'Working at height: facade and structural coating jobs require medical clearance and safety training, and attract fewer applicants.'],
  tynkarz: ['Plasterers have occupation code $1 and building insulation installers $2. Both belong to GUS group $3 alongside roofers, tilers and plumbers, so a single median covers several distinct trades.',
    'Manual versus machine plastering: a crew with a plastering machine covers far more square metres per day, and the machine operator is the hardest role to replace.', 'Indoor versus exterior work: interior plastering runs almost year-round, while facade rendering depends on fair weather.', 'Site scale: on housing estates a crew moves from flat to flat, whereas small single-family houses eat up time on travel and equipment setup.'],
  zbrojarz: ['Steel fixers ($1) and concrete-steel fixers ($2) belong to GUS group $3 alongside bricklayers, carpenters and general construction workers. GUS does not report separate pay figures for steel fixers alone.',
    'Per-tonne versus hourly rate: on large construction sites, steel fixers are often paid per tonne of rebar placed.', 'Project scale: bridges, tunnels, high-rises and industrial halls require the most steel, so steel fixers travel nationwide for major sites.', 'Concrete-pour deadlines: reinforcement must be finished before the concrete arrives, making overtime and evening shifts common.'],
  'monter-konstrukcji-stalowych': ['Structural steel erectors have occupation code $1. GUS group $2 also includes welders, sheet-metal workers and foundry moulders, so the group median is heavily influenced by welders’ pay.',
    'Workshop versus construction site: fabricating assemblies indoors pays less than bolting structures together at height and away from home on site.', 'Welding certification: an erector with welding tickets is needed throughout assembly, whereas one without them is limited to bolting.', 'Working at height and aerial-lift operation: both require medical clearance and formal licences.'],
  'operator-cnc': ['CNC machine operators have occupation code $1. GUS groups them in $2 alongside locksmiths, lathe operators and grinders; those who programme machines and hold a degree may be classified as engineers (CNC process programmer, code $3).',
    'Scope of duties: loading and unloading parts pays the least, while setting up machines, measuring tolerances and editing programmes pays more.', 'Machine and controller complexity: fewer operators can run five-axis mills and multi-spindle lathes than basic three-axis machines.', 'Shift patterns: expensive CNC machines typically run two or three shifts, adding night-work premiums to base pay.'],
};

function buildRoleCopy(role: Role) {
  const reviewed = reviewedRoleCopy[role.slug] === roleCopyRevision(role);
  const [note, ...factors] = reviewed ? roleCopy[role.slug] ?? [] : [];
  const minimum = role.minimum;
  const teacher = role.slug === 'nauczyciel';
  return {
    limitationsNote: role.note ? note ? details(role.note, note) : seePage : undefined,
    factors: role.factors.map((s, i) => factors[i] ? details(s, factors[i]) : seePage),
    minimum: minimum ? {
      type: 'statutory' as const,
      heading: reviewed ? details(minimum.heading, teacher
        ? 'Teacher pay scale in $1'
        : 'Healthcare basic pay minima from $1 July $2') : 'Statutory minimum basic pay',
      lead: !reviewed ? seePage : teacher
        ? details(minimum.lead, 'Gross monthly minimum basic pay for full-time public school teachers, excluding allowances and overtime. Applies from $1 January $2. Take-home figures are calculated on this basic amount under an employment contract.')
        : details(minimum.lead, 'Gross monthly minimum basic pay on an employment contract in healthcare facilities, excluding on-call duty and allowances. Listed rates apply through $1 June $2. Where present, next is an estimate from the following July, not a confirmed statutory amount.'),
      columnHeader: label(minimum.th),
      rows: minimum.rows.map((row) => ({ ...row, label: label(row.label) })),
      checked: minimum.checked,
    } : null,
  };
}

const roleCopyCache = new WeakMap<Role, ReturnType<typeof buildRoleCopy>>();

export function describeRole(role: Role) {
  const cached = roleCopyCache.get(role);
  if (cached) return cached;
  const result = deepFreeze(buildRoleCopy(role));
  roleCopyCache.set(role, result);
  return result;
}
