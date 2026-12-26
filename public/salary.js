// Generated snapshot for widelkiplacowe.pl MCP.
(function () {
  const norm = s => String(s || '').toLowerCase()
    .replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9+#.&/ -]+/g, ' ').replace(/\.(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();

  /* Słownik: fraza (bez polskich znaków) → kod grupy zawodów GUS (KZiS). Dłuższa fraza wygrywa. */
  const ALIASES = {
    112: ['ceo', 'prezes', 'prezes zarzadu', 'dyrektor generalny', 'managing director', 'general manager', 'country manager', 'czlonek zarzadu', 'dyrektor zarzadzajacy', 'coo', 'chief operating officer'],
    121: ['hr manager', 'kierownik hr', 'dyrektor hr', 'head of hr', 'head of people', 'people manager', 'dyrektor personalny', 'kierownik dzialu kadr', 'cfo', 'dyrektor finansowy', 'finance manager', 'kierownik dzialu finansowego', 'controlling manager', 'kierownik controllingu', 'kierownik administracji', 'dyrektor administracyjny', 'chief financial officer', 'chro', 'operations manager', 'kierownik operacyjny', 'dyrektor operacyjny', 'head of operations', 'kierownik biura', 'legal manager'],
    122: ['sales manager', 'kierownik sprzedazy', 'dyrektor sprzedazy', 'head of sales', 'sales director', 'regional sales manager', 'kierownik regionalny', 'area sales manager', 'marketing manager', 'kierownik marketingu', 'dyrektor marketingu', 'head of marketing', 'cmo', 'business development manager', 'product manager', 'kierownik produktu', 'r&d manager', 'kierownik dzialu badan i rozwoju', 'export manager', 'kierownik eksportu', 'commercial director', 'dyrektor handlowy', 'kierownik handlowy', 'e-commerce manager', 'growth manager', 'brand manager', 'category manager', 'trade marketing manager', 'customer success manager', 'pr manager'],
    132: ['kierownik produkcji', 'dyrektor produkcji', 'plant manager', 'production manager', 'dyrektor zakladu', 'kierownik zakladu', 'kierownik budowy', 'kierownik robot', 'kierownik magazynu', 'warehouse manager', 'logistics manager', 'kierownik logistyki', 'dyrektor logistyki', 'supply chain manager', 'procurement manager', 'kierownik zakupow', 'dyrektor zakupow', 'purchasing manager', 'maintenance manager', 'kierownik utrzymania ruchu', 'quality manager', 'kierownik jakosci', 'site manager', 'construction manager', 'kierownik transportu'],
    133: ['it manager', 'kierownik it', 'dyrektor it', 'head of it', 'cto', 'cio', 'engineering manager', 'head of engineering', 'vp engineering', 'kierownik dzialu it', 'delivery manager', 'it director', 'head of data', 'head of product', 'kierownik zespolu programistow', 'development manager', 'kierownik dzialu informatyki'],
    134: ['dyrektor szkoly', 'kierownik przychodni', 'dyrektor szpitala', 'kierownik placowki', 'ordynator', 'kierownik osrodka', 'dyrektor przedszkola', 'kierownik przedszkola'],
    141: ['kierownik restauracji', 'manager restauracji', 'restaurant manager', 'kierownik hotelu', 'hotel manager', 'manager hotelu'],
    142: ['kierownik sklepu', 'store manager', 'manager sklepu', 'area manager', 'kierownik salonu', 'kierownik hurtowni', 'retail manager'],
    143: ['kierownik call center', 'kierownik centrum obslugi', 'facility manager', 'kierownik serwisu', 'service manager', 'kierownik osrodka sportowego'],
    214: ['inzynier', 'inzynier mechanik', 'konstruktor', 'inzynier konstruktor', 'process engineer', 'inzynier procesu', 'inzynier procesow', 'quality engineer', 'inzynier jakosci', 'inzynier produkcji', 'production engineer', 'inzynier budownictwa', 'project engineer', 'inzynier utrzymania ruchu', 'maintenance engineer', 'mechanical engineer', 'inzynier lean', 'lean manager', 'inzynier sprzedazy', 'sales engineer', 'inzynier chemik', 'inzynier srodowiska', 'specjalista bhp', 'inspektor bhp', 'inzynier logistyki', 'inzynier projektu', 'r&d engineer'],
    215: ['inzynier elektryk', 'elektryk inzynier', 'inzynier elektronik', 'inzynier automatyk', 'automation engineer', 'electrical engineer', 'hardware engineer', 'inzynier telekomunikacji', 'inzynier automatyki', 'plc programmer', 'programista plc', 'elektronik', 'inzynier energetyk', 'energetyk'],
    216: ['architekt', 'projektant', 'ux designer', 'ui designer', 'ux/ui designer', 'product designer', 'grafik', 'grafik komputerowy', 'graphic designer', 'web designer', 'geodeta', 'urbanista', 'architekt wnetrz', 'projektant wnetrz', 'designer'],
    221: ['lekarz', 'lekarz specjalista', 'doctor', 'chirurg', 'anestezjolog', 'internista', 'pediatra', 'kardiolog'],
    222: ['pielegniarka', 'pielegniarz', 'nurse'],
    223: ['polozna'],
    224: ['ratownik medyczny'],
    225: ['lekarz weterynarii', 'weterynarz'],
    226: ['dentysta', 'stomatolog', 'lekarz dentysta'],
    227: ['diagnosta laboratoryjny', 'diagnosta'],
    228: ['farmaceuta', 'magister farmacji'],
    229: ['fizjoterapeuta', 'logopeda', 'neurologopeda', 'psychoterapeuta', 'optometrysta', 'audiolog'],
    231: ['wykladowca', 'nauczyciel akademicki', 'adiunkt', 'profesor'],
    233: ['nauczyciel liceum', 'nauczyciel szkoly sredniej'],
    234: ['nauczyciel', 'nauczycielka', 'nauczyciel przedszkola', 'wychowawca', 'teacher'],
    235: ['lektor', 'lektor jezyka', 'pedagog', 'trener biznesu', 'metodyk', 'korepetytor'],
    241: ['analityk finansowy', 'financial analyst', 'controller', 'kontroler finansowy', 'specjalista ds controllingu', 'glowny ksiegowy', 'glowna ksiegowa', 'chief accountant', 'audytor', 'auditor', 'doradca podatkowy', 'tax advisor', 'tax specialist', 'specjalista ds podatkow', 'treasury', 'fp&a', 'analityk kredytowy', 'doradca inwestycyjny', 'risk analyst', 'analityk ryzyka', 'aktuariusz', 'bieg ly rewident', 'bieg rewident', 'bieg ly', 'ekonomista', 'finance business partner', 'specjalista ds finansow', 'reporting specialist'],
    242: ['hr', 'specjalista ds hr', 'hr specialist', 'hr business partner', 'hrbp', 'rekruter', 'rekruterka', 'recruiter', 'talent acquisition', 'specjalista ds rekrutacji', 'specjalista ds kadr', 'specjalista ds personalnych', 'hr generalist', 'employer branding', 'specjalista ds szkolen', 'l&d', 'analityk biznesowy', 'business analyst', 'project manager', 'kierownik projektu', 'pmo', 'konsultant', 'consultant', 'specjalista ds administracji', 'compliance', 'compliance officer', 'scrum master', 'product owner', 'agile coach', 'analityk procesow', 'specjalista ds zarzadzania', 'kierownik projektow', 'program manager', 'specjalista ds jakosci', 'iod', 'inspektor ochrony danych', 'specjalista ds wynagrodzen', 'compensation & benefits', 'c&b'],
    243: ['marketing', 'specjalista ds marketingu', 'marketing specialist', 'seo', 'sem', 'seo specialist', 'specjalista seo', 'performance marketing', 'content marketing', 'content manager', 'pr', 'public relations', 'specjalista ds pr', 'social media', 'social media manager', 'key account manager', 'kam', 'account manager', 'specjalista ds sprzedazy', 'sales specialist', 'business development', 'bdr', 'sdr', 'business development representative', 'sales development representative', 'specjalista ds e-commerce', 'e-commerce specialist', 'marketing automation', 'trade marketing', 'specjalista ds komunikacji', 'communication specialist', 'event manager', 'customer success', 'specjalista ds marketingu internetowego', 'ppc', 'google ads'],
    244: ['agent nieruchomosci', 'posrednik nieruchomosci', 'zarzadca nieruchomosci', 'property manager', 'rzeczoznawca majatkowy'],
    251: ['programista', 'developer', 'software engineer', 'software developer', 'inzynier oprogramowania', 'frontend', 'front-end', 'frontend developer', 'backend', 'back-end', 'backend developer', 'fullstack', 'full stack', 'full-stack', 'java developer', 'java', 'python developer', 'python', 'javascript', 'typescript', 'react', 'angular', 'node', '.net', 'c#', 'php', 'ruby', 'golang', 'go developer', 'kotlin', 'swift', 'c++', 'devops', 'devops engineer', 'sre', 'site reliability', 'data scientist', 'data engineer', 'data analyst', 'analityk danych', 'bi developer', 'bi analyst', 'analityk bi', 'analityk systemowy', 'system analyst', 'analityk it', 'tester', 'qa', 'qa engineer', 'tester oprogramowania', 'automation tester', 'test engineer', 'architekt it', 'solution architect', 'software architect', 'architekt oprogramowania', 'machine learning', 'ml engineer', 'ai engineer', 'mobile developer', 'android', 'ios', 'embedded', 'programista embedded', 'game developer', 'salesforce developer', 'sap', 'konsultant sap', 'sap consultant', 'erp consultant', 'tech lead', 'team lead it', 'web developer', 'wordpress developer', 'cloud engineer', 'platform engineer', 'mlops'],
    252: ['administrator sieci', 'network engineer', 'administrator baz danych', 'dba', 'database administrator', 'administrator systemow', 'sysadmin', 'system administrator', 'administrator it', 'cybersecurity', 'cyber security', 'security engineer', 'specjalista ds bezpieczenstwa it', 'security analyst', 'soc analyst', 'pentester', 'administrator linux', 'administrator windows', 'network administrator', 'inzynier sieci', 'it security', 'security specialist', 'specjalista ds cyberbezpieczenstwa', 'cyberbezpieczenstwo'],
    261: ['prawnik', 'radca prawny', 'adwokat', 'legal counsel', 'aplikant', 'aplikant radcowski', 'notariusz', 'in-house lawyer', 'lawyer', 'specjalista ds prawnych'],
    263: ['psycholog', 'socjolog', 'coach', 'doradca zawodowy', 'pracownik socjalny'],
    264: ['copywriter', 'dziennikarz', 'redaktor', 'tlumacz', 'translator', 'content writer', 'korektor', 'editor'],
    265: ['artysta', 'muzyk', 'aktor', 'rezyser', 'animator 3d', 'ilustrator'],
    311: ['technik', 'technik mechanik', 'technik budownictwa', 'kreslarz', 'technik elektryk', 'technik automatyk', 'automatyk', 'automatyk utrzymania ruchu', 'technik mechatronik', 'kontroler jakosci', 'technik jakosci', 'laborant', 'technik technolog', 'technolog', 'inspektor nadzoru', 'diagnosta samochodowy'],
    312: ['mistrz produkcji', 'brygadzista', 'kierownik zmiany', 'lider produkcji', 'lider zmiany', 'majster', 'shift leader', 'team leader produkcji', 'supervisor produkcji'],
    313: ['operator procesu', 'operator sterowni', 'dyspozytor energii'],
    314: ['lesniczy', 'podlesniczy', 'technik lesnik', 'technik rolnik', 'technik technologii zywnosci'],
    315: ['pilot', 'pilot samolotu', 'pilot liniowy', 'kapitan statku', 'oficer na statku', 'kontroler ruchu lotniczego', 'oficer pokladowy', 'nawigator'],
    321: ['technik farmaceutyczny', 'technik radiologii', 'technik elektroradiologii', 'technik elektroradiolog', 'elektroradiolog', 'technik dentystyczny'],
    322: ['dietetyk'],
    324: ['technik weterynarii', 'laborant weterynaryjny'],
    325: ['terapeuta zajeciowy', 'terapeuta', 'terapeuta uzaleznien', 'asystentka stomatologiczna', 'asystent stomatologiczny', 'higienistka stomatologiczna'],
    331: ['ksiegowa', 'ksiegowy', 'specjalista ds ksiegowosci', 'accountant', 'samodzielny ksiegowy', 'samodzielna ksiegowa', 'specjalista ds rozliczen', 'accounts payable', 'accounts receivable', 'ap specialist', 'ar specialist', 'gl accountant', 'specjalista ds finansowo-ksiegowych', 'kasjer walutowy'],
    /* „sale” i „sales” bez własnego aliasu dostają ten sam wynik co „sales engineer”.
       Krótki alias stawia handlowca (332) przed inżynierem. Dłuższe frazy dalej wygrywają. */
    332: ['przedstawiciel handlowy', 'handlowiec', 'sale', 'sales', 'sales representative', 'account executive', 'inside sales', 'specjalista ds zakupow', 'kupiec', 'zakupowiec', 'buyer', 'purchaser', 'agent ubezpieczeniowy', 'doradca handlowy', 'doradca klienta', 'telemarketer', 'sprzedawca b2b', 'medical representative', 'przedstawiciel medyczny', 'opiekun klienta'],
    333: ['spedytor', 'freight forwarder', 'forwarder', 'specjalista ds spedycji', 'agent celny', 'organizator imprez', 'broker'],
    334: ['asystentka zarzadu', 'asystent zarzadu', 'office manager', 'specjalista ds administracyjnych', 'asystentka', 'asystent', 'personal assistant', 'executive assistant', 'koordynator biura', 'administrator biura', 'sekretarz medyczny', 'rejestratorka medyczna'],
    335: ['inspektor', 'urzednik', 'kontroler skarbowy', 'inspektor pracy', 'celnik'],
    341: ['asystent prawny', 'paralegal', 'kurator', 'specjalista ds socjalnych', 'opiekun osoby starszej', 'opiekunka osob starszych', 'opiekun osob starszych', 'opiekunka osoby starszej', 'opiekun w dps', 'opiekun w domu pomocy spolecznej', 'opiekunka srodowiskowa', 'asystent rodziny'],
    342: ['trener personalny', 'instruktor fitness', 'trener', 'instruktor jazdy konnej'],
    343: ['fotograf', 'operator kamery', 'dekorator', 'szef kuchni'],
    351: ['helpdesk', 'help desk', 'service desk', 'wsparcie it', 'it support', 'technik informatyk', 'specjalista ds wsparcia it', 'it specialist', 'informatyk', 'serwisant komputerowy', 'specjalista it', 'administrator stron'],
    352: ['technik telekomunikacji', 'technik radiowy', 'realizator dzwieku'],
    411: ['pracownik biurowy', 'referent', 'pracownik administracyjny', 'specjalista ds obslugi biura'],
    412: ['sekretarka', 'sekretarz'],
    413: ['operator wprowadzania danych', 'data entry'],
    421: ['krupier', 'krupierka', 'bukmacher', 'kasjer bankowy', 'doradca bankowy', 'windykator', 'specjalista ds windykacji', 'kasjer w banku'],
    422: ['agent turystyczny', 'pracownik biura podrozy', 'obsluga klienta', 'customer service', 'konsultant call center', 'konsultant infolinii', 'specjalista ds obslugi klienta', 'customer support', 'recepcjonista', 'recepcjonistka', 'konsultant telefoniczny', 'customer service specialist', 'pracownik recepcji'],
    431: ['specjalista ds plac', 'payroll', 'payroll specialist', 'kadry i place', 'specjalista ds kadr i plac', 'fakturzysta', 'fakturzystka', 'pracownik ksiegowosci'],
    432: ['magazynier', 'logistyk', 'specjalista ds logistyki', 'planista', 'planista produkcji', 'dyspozytor', 'dyspozytor transportu', 'koordynator logistyki', 'specjalista ds planowania', 'kontroler magazynu', 'logistics specialist', 'supply chain specialist', 'demand planner', 'dyspozytor magazynu'],
    441: ['archiwista', 'kurier wewnetrzny', 'pracownik poczty', 'listonosz'],
    511: ['steward', 'stewardessa', 'konduktor', 'przewodnik turystyczny', 'pilot wycieczek'],
    512: ['kucharz', 'cook', 'kucharka', 'kucharz zmianowy'],
    513: ['kelner', 'kelnerka', 'barman', 'barista', 'barmanka'],
    514: ['fryzjer', 'fryzjerka', 'kosmetyczka', 'stylistka paznokci', 'manicurzystka'],
    515: ['gospodarz domu', 'zarzadca obiektu', 'konserwator'],
    516: ['instruktor nauki jazdy', 'instruktor jazdy', 'instruktor prawa jazdy'],
    /* „sprzedaz” i drugie „sales” ciągną sprzedawcę nad dopasowanie po przedrostku „sale”. */
    522: ['sprzedawca', 'sprzedawczyni', 'sprzedaz', 'sales', 'ekspedientka', 'doradca sprzedazy', 'pracownik sklepu', 'merchandiser'],
    523: ['kasjer', 'kasjerka', 'kasjer-sprzedawca'],
    524: ['promotor', 'hostessa', 'konsultant sprzedazy', 'sprzedawca na stacji'],
    531: ['opiekunka dziecieca', 'niania', 'asystent nauczyciela', 'opiekunka w zlobku'],
    532: ['opiekun medyczny', 'sanitariusz'],
    541: ['ochroniarz', 'pracownik ochrony', 'straznik', 'agent ochrony', 'security guard', 'pracownik security', 'portier'],
    611: ['ogrodnik', 'rolnik'],
    621: ['drwal', 'pilarz drzew', 'robotnik lesny', 'wozak zrywkarz'],
    711: ['murarz', 'ciesla', 'zbrojarz', 'betoniarz', 'robotnik budowlany', 'stolarz budowlany'],
    712: ['hydraulik', 'monter instalacji', 'glazurnik', 'dekarz', 'instalator', 'monter instalacji sanitarnych', 'tynkarz', 'monter klimatyzacji'],
    713: ['malarz', 'lakiernik', 'kominiarz', 'mistrz kominiarski'],
    721: ['spawacz', 'blacharz', 'monter konstrukcji', 'welder', 'slusarz-spawacz'],
    722: ['slusarz', 'operator cnc', 'frezer', 'tokarz', 'narzedziowiec', 'programista cnc', 'cnc'],
    723: ['mechanik', 'mechanik samochodowy', 'mechanik maszyn', 'mechanik utrzymania ruchu', 'serwisant', 'technik serwisu'],
    731: ['jubiler', 'zegarmistrz', 'optyk'],
    741: ['elektryk', 'elektromonter', 'elektromechanik', 'monter elektryk', 'elektryk utrzymania ruchu', 'monter instalacji elektrycznych', 'monter fotowoltaiki', 'monter instalacji fotowoltaicznych'],
    742: ['monter elektronik', 'mechatronik', 'monter mechatronik', 'monter sieci', 'technik serwisu elektroniki'],
    751: ['piekarz', 'cukiernik', 'rzeznik', 'masarz'],
    752: ['stolarz', 'stolarz meblowy'],
    753: ['krawiec', 'krawcowa', 'szwaczka', 'tapicer'],
    811: ['gornik', 'gornik dolowy', 'gornik strzalowy', 'kombajnista'],
    812: ['operator maszyn', 'operator prasy', 'operator linii'],
    818: ['operator produkcji', 'operator maszyn produkcyjnych', 'operator wtryskarki'],
    821: ['monter', 'pracownik montazu', 'monter podzespolow'],
    831: ['maszynista', 'maszynista kolejowy', 'dyzurny ruchu'],
    832: ['kierowca', 'kierowca kat b', 'kurier', 'kierowca dostawczy', 'driver'],
    833: ['kierowca ciezarowki', 'kierowca c+e', 'kierowca tira', 'kierowca autobusu', 'kierowca mpk', 'kierowca pks', 'kierowca autokaru', 'motorniczy', 'kierowca zawodowy', 'truck driver', 'kierowca tir', 'kierowca smieciarki'],
    834: ['operator wozka widlowego', 'operator wozka', 'operator koparki', 'operator dzwigu', 'wozkowy'],
    835: ['marynarz', 'starszy marynarz', 'bosman', 'matros'],
    911: ['sprzataczka', 'sprzatacz', 'pracownik porzadkowy', 'pokojowa'],
    931: ['grabarz', 'kopacz', 'robotnik drogowy'],
    932: ['pracownik produkcji', 'pakowacz', 'pracownik fizyczny', 'pomocnik', 'operator pakowania', 'sortowacz'],
    933: ['pracownik magazynu', 'kompletujacy', 'picker', 'pracownik magazynowy'],
    941: ['pomoc kuchenna', 'pomocnik kucharza'],
    961: ['smieciarz', 'ladowacz nieczystosci', 'pracownik oczyszczania miasta', 'zamiatacz ulic', 'sortowacz odpadow']
  };
  const ALIAS_LIST = [];
  Object.entries(ALIASES).forEach(([code, list]) => list.forEach(a => {
    const n = norm(a);
    ALIAS_LIST.push({ a: n, code, tw: n.split(' ') });
  }));
  ALIAS_LIST.sort((x, y) => y.a.length - x.a.length);
  const LEVEL_RX = [
    ['lead', /\b(lead|leader|principal|staff|ekspert|expert|glowny|naczelny)\b/],
    ['senior', /\b(senior|sr|starszy|starsza|doswiadczony|doswiadczona)\b/],
    ['junior', /\b(junior|jr|mlodszy|mlodsza|stazysta|stazystka|staz|intern|internship|trainee|praktykant|asystent|absolwent)\b/],
    ['mid', /\b(mid|regular|samodzielny|samodzielna)\b/]
  ];
  const CITIES = {
    warszawa: ['warszawa', 'warszawie', 'warsaw', 'piaseczno', 'pruszkow', 'legionowo', 'otwock', 'grodzisk mazowiecki'],
    'mazowieckie-reg': ['radom', 'radomiu', 'plock', 'plocku', 'siedlce', 'ostroleka', 'ciechanow'],
    mazowieckie: ['mazowieckie'],
    'małopolskie': ['krakow', 'krakowie', 'cracow', 'tarnow', 'nowy sacz', 'malopolska', 'malopolskie'],
    'dolnośląskie': ['wroclaw', 'wroclawiu', 'legnica', 'walbrzych', 'jelenia gora', 'dolnoslaskie', 'dolny slask'],
    'wielkopolskie': ['poznan', 'poznaniu', 'kalisz', 'konin', 'pila', 'leszno', 'wielkopolska', 'wielkopolskie'],
    'pomorskie': ['gdansk', 'gdansku', 'gdynia', 'gdyni', 'sopot', 'trojmiasto', 'trojmiescie', 'slupsk', 'pomorskie'],
    'łódzkie': ['lodz', 'lodzi', 'piotrkow', 'pabianice', 'lodzkie'],
    'śląskie': ['katowice', 'katowicach', 'gliwice', 'gliwicach', 'zabrze', 'bytom', 'sosnowiec', 'tychy', 'bielsko-biala', 'bielsko', 'rybnik', 'czestochowa', 'slask', 'slaskie'],
    'lubelskie': ['lublin', 'lublinie', 'zamosc', 'chelm', 'lubelskie'],
    'podlaskie': ['bialystok', 'bialymstoku', 'suwalki', 'lomza', 'podlaskie'],
    'podkarpackie': ['rzeszow', 'rzeszowie', 'przemysl', 'krosno', 'mielec', 'podkarpackie'],
    'zachodniopomorskie': ['szczecin', 'szczecinie', 'koszalin', 'zachodniopomorskie'],
    'kujawsko-pomorskie': ['bydgoszcz', 'bydgoszczy', 'torun', 'toruniu', 'wloclawek', 'grudziadz', 'kujawsko-pomorskie'],
    'świętokrzyskie': ['kielce', 'kielcach', 'swietokrzyskie'],
    'warmińsko-mazurskie': ['olsztyn', 'olsztynie', 'elblag', 'warminsko-mazurskie'],
    'opolskie': ['opole', 'opolu', 'opolskie'],
    'lubuskie': ['zielona gora', 'gorzow', 'gorzow wielkopolski', 'lubuskie']
  };
  const CITY_WORDS = new Set(Object.values(CITIES).flat().join(' ').split(' '));

  let DATA = null;
  const byCode = {};
  const hasWord = (text, phrase) => {
    const i = text.indexOf(phrase);
    if (i < 0) return false;
    const before = i === 0 ? ' ' : text[i - 1], after = text[i + phrase.length] || ' ';
    return !/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after);
  };

  /* Rozpoznanie roli z krótkiego zapytania albo z całego ogłoszenia. */
  function parse(raw, options = false) {
    const fromAdField = typeof options === 'object' && options !== null ? Boolean(options.fromAdField) : Boolean(options);
    const useSuggest = typeof options === 'object' && options !== null ? options.suggest !== false : true;
    const full = norm(raw);
    const lines = String(raw || '').split(/\n+/).map(norm).filter(Boolean);
    const head = lines.slice(0, 3).join(' ');
    const isAd = fromAdField || String(raw || '').length > 160;
    const pick = (text) => ALIAS_LIST.find(x => hasWord(text, x.a));
    let hit = pick(isAd ? head : full) || (isAd ? pick(full) : null);
    let code = hit ? hit.code : null, quality = hit ? 'alias' : 'none';
    if (!code && DATA && useSuggest) {
      // Zapasowo: najbliższy zawód mimo literówki lub innej odmiany.
      const s1 = suggest(isAd ? head : full)[0];
      if (s1) { code = s1; quality = 'words'; }
    }
    let level = 'typowy';
    for (const [k, rx] of LEVEL_RX) { if (rx.test(isAd ? head : full)) { level = k; break; } }
    let region = 'polska';
    const scan = isAd ? full : full;
    outer: for (const [slug, list] of Object.entries(CITIES)) {
      for (const c of list) { if (hasWord(scan, c)) { region = slug; break outer; } }
    }
    let contract = 'uop';
    if (/\bb2b\b|kontrakt|faktur/.test(full)) contract = 'b2b';
    if (/umow[aey] o prace|\buop\b|etat/.test(full) && !/\bb2b\b/.test(full)) contract = 'uop';
    const ad = adSalary(String(raw || ''));
    return { code, quality, level, region, contract, ad, isAd, title: guessTitle(raw, isAd) };
  }

  /* Gdy nie rozpoznamy stanowiska: do 3 najbliższych zawodów (literówki, inna odmiana, inne słowa). */
  const STOP = new Set(['praca', 'pracownik', 'specjalista', 'specjalistka', 'osoba', 'oferta', 'stanowisko', 'firma', 'zarobki', 'ile', 'zarabia', 'widelki', 'pensja']);
  const near = (a, b) => {
    if (a === b) return 2;
    const al = a.length, bl = b.length;
    if (al < 4 || bl < 4) return 0;
    const min = al < bl ? al : bl;
    let i = 0;
    while (i < min && a.charCodeAt(i) === b.charCodeAt(i)) i++;
    const k = min - 2 > 4 ? min - 2 : 4;
    if (i >= k) return 1;
    if (al >= 5) {
      const diff = al - bl;
      if (diff === 0) {
        for (let j = i + 1; j < al; j++) if (a.charCodeAt(j) !== b.charCodeAt(j)) return 0;
        return 1;
      }
      if (diff === -1) {
        for (let j = i; j < al; j++) if (a.charCodeAt(j) !== b.charCodeAt(j + 1)) return 0;
        return 1;
      }
      if (diff === 1) {
        for (let j = i; j < bl; j++) if (a.charCodeAt(j + 1) !== b.charCodeAt(j)) return 0;
        return 1;
      }
    }
    return 0;
  };
  let suggestGroupsData = null, suggestGroups = [];
  function getSuggestGroups() {
    if (!DATA) return [];
    if (DATA !== suggestGroupsData) {
      suggestGroupsData = DATA;
      suggestGroups = DATA.groups.filter(g => g.c.length === 3).map(g => ({ code: g.c, tw: norm(g.n).split(' ') }));
    }
    return suggestGroups;
  }
  function suggest(raw, skip) {
    const words = norm(raw).split(' ').filter(w => w.length > 2 && !STOP.has(w) && !CITY_WORDS.has(w) && !LEVEL_RX.some(([, rx]) => rx.test(w)));
    if (!words.length) return [];
    const best = {};
    const wlen = words.length;
    const add = (code, tw, bonus) => {
      if (!byCode[code]) return;
      let sc = 0;
      const tlen = tw.length;
      for (let i = 0; i < wlen; i++) {
        const w = words[i];
        let m = 0;
        for (let j = 0; j < tlen; j++) {
          const n = near(w, tw[j]);
          if (n > m) {
            m = n;
            if (m === 2) break;
          }
        }
        sc += m;
      }
      if (!sc) return;
      const v = sc + bonus - 0.05 * tlen;
      if (!best[code] || v > best[code]) best[code] = v;
    };
    for (let i = 0; i < ALIAS_LIST.length; i++) {
      const x = ALIAS_LIST[i];
      add(x.code, x.tw, 0.5);
    }
    const groups = getSuggestGroups();
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      add(g.code, g.tw, 0);
    }
    return Object.entries(best).filter(([c]) => c !== skip).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
  }

  function guessTitle(raw, isAd) {
    const first = String(raw || '').split(/\n/).map(s => s.trim()).find(Boolean) || '';
    return (isAd ? first : String(raw || '').trim()).slice(0, 80);
  }

  /* Widełki wpisane w ogłoszeniu, np. „12 000 – 16 000 zł brutto” albo „18-24k PLN netto + VAT”. */
  function adSalary(raw) {
    const t = raw.replace(/ /g, ' ');
    const num = '(\\d{1,3}(?:[ .]\\d{3})+|\\d{1,6}(?:[.,]\\d+)?)(\\s?k)?';
    const rx = new RegExp(num + '\\s*(?:-|–|—|do)\\s*' + num + '\\s*(zł|zl|pln)', 'i');
    const m = t.match(rx);
    if (!m) return null;
    const val = (s, k) => { let v = Number(s.replace(/[ .]/g, '').replace(',', '.')); if (k) v *= 1000; return v; };
    let a = val(m[1], m[2] || (m[4] && Number(m[1]) < 1000 ? m[4] : '')), b = val(m[3], m[4] || m[2]);
    const tail = t.slice(m.index, m.index + m[0].length + 60).toLowerCase();
    // Okres czytamy tylko z najbliższego kontekstu kwoty (z pierwszeństwem etykiet miesięcznych),
    // żeby „min. rok doświadczenia”, „szeroki pakiet”, „umowa na rok” czy „elastyczne godziny pracy” nie zmieniały okresu.
    const W = '(?![a-ząćęłńóśźż])';
    const PL = '[a-ząćęłńóśźż]*';
    const billingNoteRx = new RegExp(
      '^(?:(?:paid|billed|invoiced)\\s+monthly(?:\\s+separately)?' +
      '|monthly(?:,\\s*|\\s+)(?:billing|invoic[a-z]*|pay[a-z]*|instal[a-z]*)' +
      '|miesi[eę]czn(?:ie|e)\\s+(?:na\\s+faktur' + PL + '|faktur' + PL + '|wyp[łl]at' + PL + '|rozlicz' + PL + '|p[łl]atn' + PL + '))' + W
    );
    const monthRx = new RegExp(
      '^(?:\\/\\s*(?:mies\\.?|miesi[aą]c|m-?c|mo\\.?|month)' +
      '|(?:na|za|co)\\s+(?:mies\\.?|miesi[aą]c|m-?c)' +
      '|miesi[eę]czn(?:ie|y|a|e)|mies\\.|m-?c' +
      '|(?:per|a|each|every)\\s+month|monthly)' + W
    );
    const hourRx = new RegExp(
      '^(?:\\/\\s*(?:h|hr|hrs|hour|godz\\.?|godzin[ęea])' +
      '|(?:na|za)\\s+(?:godz\\.?|godzin[ęe])' +
      '|godzinow[oae]|(?:per|an?)\\s+(?:hour|hr)|hourly)' + W
    );
    const yearContractOkRx = new RegExp(
      '^(?:\\/\\s*(?:rok|year|yr)|w\\s+skali\\s+roku|rocznie(?!\\s+(?:do\\s+)?\\d)' +
      '|(?:per|a|each|every)(?:\\s+calendar)?\\s+year(?!\\s+of\\b)' +
      '|(?:yearly|annually)(?!\\s*(?:\\/|\\b(?:bonus|bonuses|review|reviews|reviewed|adjust|adjusted|adjustments|meeting|meetings|leave|vacation|holiday|holidays|and\\s+(?:quarterly|performance-based)|or\\s+quarterly)\\b))' +
      '|annual(?:\\s+(?:gross|net|brutto|netto|base|salary|pay|on-target\\s+earnings|ote|compensation|total))+(?!\\s+(?:gross|net|brutto|netto|base|salary|pay|on-target|ote|compensation|total|bonus|bonuses|review|reviews|reviewed|adjust|adjusted|adjustments|and\\s+(?:pension|performance\\s+reviews?))\\b)' +
      '|annual(?=\\s*(?:$|[,.);\\/])))' + W
    );
    const yearPrepRx = new RegExp('^(?:na|za|w)(?:\\s+(?:ca[łl]y|ci[aą]gu))?\\s+rok(?!\\s*\\d)' + W);
    const modRx = new RegExp(
      '^(?:[\\s,.:-]+|(?:\\+\\s*(?:23%\\s*)?vat|brutto|netto|gross|net|vat|23%|base|salary|pay|total)' + W + ')'
    );
    const contractRx = new RegExp(
      '^(?:(?:na|z)\\s+)?(?:umowi?e\\s+(?:o\\s+prac[ęe]|zleceni[ea]|o\\s+dzie[łl]o)' +
      '|kontrak(?:t|cie|tu)(?:\\s+(?:b2b|uop))?|b2b|uop|uz)' + W
    );
    const stripPrefix = s => {
      let rest = s, hasContract = false;
      while (rest.length) {
        let step = rest.match(billingNoteRx);
        if (!step) step = rest.match(modRx);
        if (!step) {
          step = rest.match(contractRx);
          if (step) hasContract = true;
        }
        if (!step || !step[0].length) break;
        rest = rest.slice(step[0].length);
      }
      return { rest, hasContract };
    };
    const isPeriodUnit = (s, hasContract) =>
      monthRx.test(s) || hourRx.test(s) || yearContractOkRx.test(s) ||
      (yearPrepRx.test(s) && (!hasContract || a >= 45000));
    const line = tail.slice(m[0].length).split(/[\r\n;]/)[0].replace(/\([^()]*\)/g, g => {
      const inner = g.slice(1, -1).trim();
      const { rest, hasContract } = stripPrefix(inner);
      return isPeriodUnit(rest, hasContract) ? ' ' + rest + ' ' : ' ';
    });
    const { rest: u, hasContract } = stripPrefix(line);
    let per = 'month';
    if (monthRx.test(u)) per = 'month';
    else if (hourRx.test(u)) per = 'hour';
    else if (yearContractOkRx.test(u) || (yearPrepRx.test(u) && (!hasContract || a >= 45000))) per = 'year';
    if (per === 'hour') { a *= 168; b *= 168; }
    if (per === 'year') { a /= 12; b /= 12; }
    if (!(a > 1000 && b >= a && b < 200000)) return null;
    const basis = /netto|\+ ?vat|b2b/.test(tail) ? 'netto' : 'brutto';
    return { from: Math.round(a), to: Math.round(b), basis, per };
  }
  module.exports = { parse, _setData(d) { DATA = d; d.groups.forEach(g => { byCode[g.c] = g; }); } };
})();
