// Generated snapshot for widelkiplacowe.pl MCP.
export interface Role {
  slug: string; name: string; code: string; q: string; extra?: string[]; factors: string[]; note: string;
  minimum?: { heading: string; lead: string; th: string; checked: string;
    rows: { label: string; value: number; next?: number }[]; sources: { name: string; url: string }[] };
}
export const ROLES: Role[] = [
  {
    "slug": "nauczyciel",
    "name": "nauczyciel",
    "code": "234",
    "q": "nauczyciel",
    "extra": [
      "233",
      "232"
    ],
    "factors": [
      "Stopień awansu zawodowego: nauczyciel początkujący, mianowany, dyplomowany. Od niego zależy minimalna stawka wynagrodzenia zasadniczego.",
      "Dodatki z Karty Nauczyciela i regulaminu samorządu: za wysługę lat, motywacyjny, funkcyjny (np. wychowawstwo), za warunki pracy.",
      "Godziny ponadwymiarowe i zastępstwa. To one najczęściej robią różnicę między dwiema osobami z tym samym stopniem."
    ],
    "note": "Grupa GUS 234 obejmuje nauczycieli szkół podstawowych i specjalistów wychowania małego dziecka. Nauczycieli liceów i techników pokazujemy w osobnym wierszu tabeli.",
    "minimum": {
      "heading": "Siatka płac nauczycieli w 2026",
      "lead": "Tyle co najmniej wynosi pensja zasadnicza nauczyciela na cały etat w szkole publicznej, bez dodatków i nadgodzin. Stawki obowiązują od 1 stycznia 2026 roku. Na rękę liczymy samą tę kwotę na umowie o pracę.",
      "th": "Stopień i wykształcenie",
      "checked": "2026-12-06",
      "rows": [
        {
          "label": "Początkujący, magister z przygotowaniem pedagogicznym",
          "value": 5308
        },
        {
          "label": "Mianowany, magister z przygotowaniem pedagogicznym",
          "value": 5469
        },
        {
          "label": "Dyplomowany, magister z przygotowaniem pedagogicznym",
          "value": 6397
        },
        {
          "label": "Początkujący, inne wykształcenie",
          "value": 5178
        },
        {
          "label": "Mianowany, inne wykształcenie",
          "value": 5311
        },
        {
          "label": "Dyplomowany, inne wykształcenie",
          "value": 5567
        }
      ],
      "sources": [
        {
          "name": "Rozporządzenie Ministra Edukacji z 18 marca 2026 r., Dz.U. 2026 poz. 379. Ogłoszone 20 marca 2026, weszło w życie 21 marca 2026, z mocą od 1 stycznia 2026. Minimalne stawki wynagrodzenia zasadniczego nauczycieli.",
          "url": "https://eli.gov.pl/eli/DU/2026/379/ogl"
        }
      ]
    }
  },
  {
    "slug": "pielegniarka",
    "name": "pielęgniarka",
    "code": "222",
    "q": "pielęgniarka",
    "extra": [
      "223",
      "532"
    ],
    "factors": [
      "Wykształcenie i specjalizacja. W publicznej ochronie zdrowia od nich zależy ustawowe minimum wynagrodzenia zasadniczego, podnoszone co roku od 1 lipca.",
      "Dyżury nocne i świąteczne oraz dodatki za pracę w zmianowym systemie.",
      "Miejsce pracy: szpital publiczny, prywatna przychodnia, opieka długoterminowa albo kontrakt."
    ],
    "note": "GUS liczy wynagrodzenie całkowite z października, razem z dodatkami za dyżury z tego miesiąca. Kontrakty B2B nie są w tych danych.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Pielęgniarka z tytułem magistra i specjalizacją",
          "value": 11485.59,
          "next": 12151.8
        },
        {
          "label": "Pielęgniarka z magistrem albo ze specjalizacją po licencjacie lub szkole średniej",
          "value": 9081.63,
          "next": 9608.4
        },
        {
          "label": "Pielęgniarka po licencjacie albo szkole średniej, bez specjalizacji",
          "value": 8369.35,
          "next": 8854.8
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "lekarz",
    "name": "lekarz",
    "code": "221",
    "q": "lekarz",
    "extra": [
      "226",
      "225"
    ],
    "factors": [
      "Etap kariery: lekarz stażysta, rezydent, specjalista. W publicznej ochronie zdrowia minimum zasadnicze określa ustawa, aktualizowana co roku od 1 lipca.",
      "Dyżury medyczne. U wielu lekarzy to duża część miesięcznej kwoty.",
      "Forma współpracy. Duża część lekarzy pracuje na kontrakcie, a te kwoty nie trafiają do badania GUS."
    ],
    "note": "Dane GUS dotyczą osób na umowie o pracę. Lekarze na kontraktach często zarabiają więcej, ale te stawki nie są tu ujęte.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Lekarz specjalista",
          "value": 12910.16,
          "next": 13659
        },
        {
          "label": "Lekarz bez specjalizacji",
          "value": 10595.24,
          "next": 11209.8
        },
        {
          "label": "Lekarz stażysta",
          "value": 8458.38,
          "next": 8949
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "ratownik-medyczny",
    "name": "ratownik medyczny",
    "code": "224",
    "q": "ratownik medyczny",
    "factors": [
      "Wykształcenie: w publicznej ochronie zdrowia ustawa wyznacza minimalne wynagrodzenie zasadnicze dla ratowników, podnoszone co roku od 1 lipca.",
      "System pracy w zespołach ratownictwa: dyżury 12- i 24-godzinne, noce, święta.",
      "Umowa o pracę albo kontrakt. Na kontraktach liczy się stawka godzinowa i liczba dyżurów."
    ],
    "note": "Grupa GUS 224 to specjaliści do spraw ratownictwa medycznego. Kontrakty nie są ujęte w danych.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Ratownik medyczny, gdy na stanowisku wymagany jest magister",
          "value": 9081.63,
          "next": 9608.4
        },
        {
          "label": "Ratownik medyczny po licencjacie albo szkole średniej",
          "value": 8369.35,
          "next": 8854.8
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "elektryk",
    "name": "elektryk",
    "code": "741",
    "q": "elektryk",
    "extra": [
      "215"
    ],
    "factors": [
      "Uprawnienia SEP (eksploatacja, dozór) i zakres napięć. Bez uprawnień trudno wyjść ponad dolne widełki.",
      "Branża: budowa, utrzymanie ruchu w zakładzie, przemysł energetyczny. Utrzymanie ruchu często płaci więcej i stabilniej.",
      "Delegacje i nadgodziny. Wyjazdy, także za granicę, mocno podnoszą miesięczną kwotę."
    ],
    "note": "Grupa GUS 741 to elektrycy budowlani, elektromechanicy i elektromonterzy na umowie o pracę. Osoby z własną działalnością nie są w danych."
  },
  {
    "slug": "ksiegowa",
    "name": "księgowa",
    "code": "331",
    "q": "księgowa",
    "extra": [
      "241",
      "431"
    ],
    "factors": [
      "Samodzielność: pomoc księgowej, samodzielna księgowa, główna księgowa. Każdy krok to zwykle wyraźnie wyższa kwota.",
      "Biuro rachunkowe czy dział finansowy firmy. W dużych firmach dochodzą raportowanie grupowe i angielski.",
      "Certyfikaty: licencja na usługowe prowadzenie ksiąg, ścieżka ACCA albo biegłego rewidenta."
    ],
    "note": "Grupa GUS 331 to średni personel finansowy. Główni księgowi i kontrolerzy są w grupie 241, pokazanej w tabeli."
  },
  {
    "slug": "programista",
    "name": "programista",
    "code": "251",
    "q": "programista",
    "extra": [
      "252",
      "351"
    ],
    "factors": [
      "Poziom: junior, mid, senior, lead. W IT rozstrzał między poziomami jest większy niż w większości zawodów.",
      "Technologia i domena. Niszowe stosy i doświadczenie w finansach czy medycynie podnoszą stawkę.",
      "Umowa. Wielu programistów pracuje na B2B, a te kwoty nie trafiają do badania GUS. Porównując ofertę B2B, odejmij koszty i składki po swojej stronie."
    ],
    "note": "Grupa GUS 251 obejmuje analityków systemów i programistów na umowie o pracę. Stawki B2B w ogłoszeniach bywają wyższe."
  },
  {
    "slug": "sales-manager",
    "name": "sales manager",
    "code": "122",
    "q": "sales manager",
    "extra": [
      "243",
      "332"
    ],
    "factors": [
      "Część zmienna. W sprzedaży premia i prowizja mogą stanowić dużą część rocznych zarobków. Pytaj o poziom osiągany przez zespół, nie tylko o maksimum.",
      "Zakres: lider małego zespołu, kierownik regionu czy dyrektor sprzedaży kraju.",
      "Rynek i produkt: sprzedaż B2B z długim cyklem płaci zwykle więcej niż sprzedaż transakcyjna."
    ],
    "note": "Grupa GUS 122 to kierownicy sprzedaży, marketingu i rozwoju. Pensje kierownicze zależą mocno od wielkości firmy, więc rozrzut jest duży."
  },
  {
    "slug": "stewardessa",
    "name": "stewardessa",
    "code": "511",
    "q": "stewardessa",
    "factors": [
      "Linia lotnicza i baza. Przewoźnicy tradycyjni i tani płacą według różnych siatek, a baza za granicą zmienia całą kwotę.",
      "Godziny w powietrzu. Duża część pensji to dodatek za każdą godzinę lotu, więc w sezonie letnim zarabia się więcej niż zimą.",
      "Staż i stanowisko: od członka załogi do szefa pokładu, który odpowiada za całą kabinę."
    ],
    "note": "Grupa GUS 511 to stewardzi, konduktorzy i przewodnicy razem. Załogi zatrudnione przez zagraniczne linie albo przez agencje spoza Polski nie są w tych danych."
  },
  {
    "slug": "fizjoterapeuta",
    "name": "fizjoterapeuta",
    "code": "229",
    "q": "fizjoterapeuta",
    "extra": [
      "325"
    ],
    "factors": [
      "Miejsce pracy: szpital lub przychodnia z NFZ, prywatny gabinet, klub sportowy. W publicznej ochronie zdrowia ustawa wyznacza minimum pensji zasadniczej.",
      "Wykształcenie i specjalizacja. Magister ze specjalizacją ma w szpitalu wyraźnie wyższe minimum niż osoba po licencjacie.",
      "Własna działalność. Wielu fizjoterapeutów przyjmuje prywatnie albo pracuje na kontrakcie i rozlicza się od wizyty. Tych kwot nie ma w danych GUS."
    ],
    "note": "Grupa GUS 229 to inni specjaliści ochrony zdrowia: fizjoterapeuci, logopedzi, optometryści. Technicy fizjoterapii i masażyści są w grupie 325, pokazanej w tabeli.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Fizjoterapeuta z magistrem i specjalizacją",
          "value": 11485.59,
          "next": 12151.8
        },
        {
          "label": "Fizjoterapeuta z magistrem",
          "value": 9081.63,
          "next": 9608.4
        },
        {
          "label": "Fizjoterapeuta po licencjacie albo szkole średniej",
          "value": 8369.35,
          "next": 8854.8
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "psycholog",
    "name": "psycholog",
    "code": "263",
    "q": "psycholog",
    "factors": [
      "Gdzie pracujesz: szkoła i poradnia, szpital, firma (HR, rekrutacja, szkolenia) albo własny gabinet. Każde z tych miejsc płaci inaczej.",
      "Specjalizacja i uprawnienia. Psycholog kliniczny i psychoterapeuta z certyfikatem zarabiają zwykle więcej. W szpitalu psycholog kliniczny ma wyższe minimum z ustawy.",
      "Prywatna praktyka. Wielu psychologów łączy etat z wizytami w gabinecie. Zarobki z gabinetu nie trafiają do badania GUS."
    ],
    "note": "Grupa GUS 263 to specjaliści z dziedzin społecznych: psycholodzy, socjolodzy, pracownicy socjalni i doradcy zawodowi razem. Dlatego środek grupy może być niższy niż typowa pensja samego psychologa.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Psycholog kliniczny (magister ze specjalizacją)",
          "value": 11485.59,
          "next": 12151.8
        },
        {
          "label": "Psycholog z magistrem",
          "value": 9081.63,
          "next": 9608.4
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "weterynarz",
    "name": "weterynarz",
    "code": "225",
    "q": "weterynarz",
    "extra": [
      "324"
    ],
    "factors": [
      "Rodzaj praktyki: lecznica dla psów i kotów, praca z końmi i bydłem, inspekcja weterynaryjna. Praca w terenie i dyżury podnoszą kwotę.",
      "Specjalizacja, np. chirurgia, kardiologia, diagnostyka obrazowa.",
      "Własny gabinet. Część lekarzy weterynarii prowadzi praktykę albo pracuje na umowie B2B. Te kwoty nie są w danych GUS."
    ],
    "note": "Grupa GUS 225 to lekarze weterynarii na umowie o pracę. Technicy weterynarii są w grupie 324, pokazanej w tabeli."
  },
  {
    "slug": "prawnik",
    "name": "prawnik",
    "code": "261",
    "q": "prawnik",
    "extra": [
      "341"
    ],
    "factors": [
      "Uprawnienia: aplikant, radca prawny, adwokat. Wpis na listę zwykle oznacza wyraźny skok pensji.",
      "Miejsce pracy: duża kancelaria, dział prawny firmy, urząd, sąd. Największe kancelarie w Warszawie płacą najwięcej.",
      "Forma współpracy. Adwokaci i radcowie często pracują na B2B albo w swojej kancelarii, a te kwoty nie trafiają do GUS."
    ],
    "note": "Grupa GUS 261 to specjaliści z dziedziny prawa na umowie o pracę, także sędziowie i prokuratorzy. Asystenci prawni i referendarze są w grupie 341, pokazanej w tabeli."
  },
  {
    "slug": "opiekun-medyczny",
    "name": "opiekun medyczny",
    "code": "532",
    "q": "opiekun medyczny",
    "extra": [
      "531"
    ],
    "factors": [
      "Miejsce pracy: szpital lub zakład opiekuńczy z NFZ, dom pomocy społecznej, prywatny dom opieki. W podmiotach leczniczych ustawa wyznacza minimum pensji zasadniczej.",
      "System pracy: dyżury 12-godzinne, noce i święta, za które przysługują dodatki.",
      "Opieka w domu i za granicą. Praca u rodziny, także w Niemczech, jest liczona inaczej i nie ma jej w danych GUS."
    ],
    "note": "Grupa GUS 532 to pracownicy opieki osobistej w ochronie zdrowia: opiekunowie medyczni, sanitariusze, asystentki stomatologiczne.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Opiekun medyczny",
          "value": 7657.06,
          "next": 8101.2
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "dentysta",
    "name": "dentysta",
    "code": "226",
    "q": "dentysta",
    "factors": [
      "Specjalizacja, np. ortodoncja, chirurgia stomatologiczna, protetyka. W publicznej ochronie zdrowia ustawa wyznacza dla dentystów to samo minimum co dla lekarzy.",
      "Gabinet prywatny czy NFZ. Większość dentystów pracuje prywatnie i rozlicza się procentem od zabiegów.",
      "Własna praktyka. Właściciel gabinetu zarabia na zysku firmy, którego nie ma w danych o pensjach."
    ],
    "note": "Grupa GUS 226 to lekarze dentyści na umowie o pracę. Dentyści na kontraktach i z własnym gabinetem, czyli większość zawodu, nie są w tych danych.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Lekarz dentysta specjalista",
          "value": 12910.16,
          "next": 13659
        },
        {
          "label": "Lekarz dentysta bez specjalizacji",
          "value": 10595.24,
          "next": 11209.8
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "farmaceuta",
    "name": "farmaceuta",
    "code": "228",
    "q": "farmaceuta",
    "extra": [
      "321"
    ],
    "factors": [
      "Apteka ogólnodostępna, szpitalna czy firma farmaceutyczna. Praca w przemyśle i badaniach klinicznych płaci zwykle więcej niż za ladą.",
      "Stanowisko: farmaceuta, kierownik apteki. Kierownik odpowiada za całą aptekę i ma wyższą pensję.",
      "Specjalizacja i dyżury. W szpitalu magister farmacji ze specjalizacją ma wyższe minimum z ustawy."
    ],
    "note": "Grupa GUS 228 to farmaceuci na umowie o pracę. Technicy farmaceutyczni są w grupie 321, pokazanej w tabeli.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Farmaceuta z magistrem i specjalizacją",
          "value": 11485.59,
          "next": 12151.8
        },
        {
          "label": "Farmaceuta z magistrem",
          "value": 9081.63,
          "next": 9608.4
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "maszynista",
    "name": "maszynista",
    "code": "831",
    "q": "maszynista",
    "factors": [
      "Rodzaj pociągów: pasażerskie, towarowe, manewry na bocznicy. Przewoźnicy towarowi i pasażerscy mają różne regulaminy płac.",
      "Godziny i noce. Duża część pensji to dodatki za pracę w nocy, w niedziele, w święta i za godziny ponad normę.",
      "Uprawnienia i staż. Do prowadzenia pociągu potrzebna jest licencja maszynisty i świadectwo na dany typ pojazdu i linię. Każde nowe świadectwo to więcej tras i zwykle wyższa stawka."
    ],
    "note": "Grupa GUS 831 to maszyniści kolejowi, dyżurni ruchu i pokrewne zawody kolejowe razem. Konduktorzy są w grupie 511 razem ze stewardami."
  },
  {
    "slug": "kierowca-tira",
    "name": "kierowca tira",
    "code": "833",
    "q": "kierowca C+E",
    "extra": [
      "832"
    ],
    "factors": [
      "Trasy krajowe czy międzynarodowe. Na trasach po Polsce kierowca dostaje diety za dni w trasie. Na trasach międzynarodowych od lutego 2022 roku diet już nie ma i cały zarobek jest pensją.",
      "System pracy: codzienny powrót do domu, tydzień w trasie albo kilka tygodni za granicą.",
      "Uprawnienia: prawo jazdy kategorii C+E, kwalifikacja zawodowa, karta kierowcy, a przy przewozie towarów niebezpiecznych także ADR."
    ],
    "note": "Grupa GUS 833 to kierowcy ciężarówek i autobusów na umowie o pracę. Diety na trasach po Polsce to zwrot kosztów, więc nie ma ich w danych GUS. Kierowcy z własną działalnością też nie są w danych."
  },
  {
    "slug": "spawacz",
    "name": "spawacz",
    "code": "721",
    "q": "spawacz",
    "extra": [
      "722"
    ],
    "factors": [
      "Metoda spawania i certyfikaty. Spawacz z uprawnieniami na kilka metod, np. MAG i TIG, oraz na rury i trudne pozycje dostaje więcej niż osoba z jednym podstawowym certyfikatem.",
      "Branża: stocznia, konstrukcje stalowe, rurociągi, produkcja seryjna. Prace przy dużych konstrukcjach i rurociągach płacą zwykle najlepiej.",
      "Wyjazdy i nadgodziny. Praca w delegacji, także za granicą, i weekendy mocno podnoszą miesięczną kwotę."
    ],
    "note": "Grupa GUS 721 to formierze, spawacze, blacharze i monterzy konstrukcji metalowych razem. Spawacze pracujący za granicą albo na własnej działalności nie są w tych danych."
  },
  {
    "slug": "architekt",
    "name": "architekt",
    "code": "216",
    "q": "architekt",
    "factors": [
      "Uprawnienia budowlane do projektowania i wpis do izby architektów. Dopiero z nimi można samodzielnie podpisywać projekty, co zwykle oznacza wyraźny skok pensji.",
      "Rodzaj pracy: projekty budynków, urbanistyka, wnętrza. Architekci wnętrz zarabiają zwykle mniej niż projektanci budynków.",
      "Własna pracownia. Wielu architektów pracuje na B2B albo prowadzi biuro, a tych kwot nie ma w danych GUS."
    ],
    "note": "Grupa GUS 216 to architekci, geodeci i projektanci razem, także projektanci grafiki i wnętrz. Dlatego mediana jest wspólna dla kilku zawodów. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych pracowni nie ma w danych."
  },
  {
    "slug": "inzynier-budownictwa",
    "name": "inżynier budownictwa",
    "code": "214",
    "q": "inżynier budowy",
    "extra": [
      "132",
      "311"
    ],
    "factors": [
      "Uprawnienia budowlane. Z uprawnieniami do kierowania robotami można zostać kierownikiem budowy, a to zwykle najwyżej płatne stanowisko na budowie.",
      "Stanowisko: asystent, inżynier budowy, kierownik robót, kierownik budowy, kierownik kontraktu. Każdy krok to większa odpowiedzialność i wyższa pensja.",
      "Wielkość firmy i inwestycji. Duzi generalni wykonawcy przy drogach, kolei i dużych budynkach płacą zwykle więcej niż małe firmy."
    ],
    "note": "Grupa GUS 214 to wszyscy inżynierowie poza elektrykami: budownictwa, mechanicy, chemicy, inżynierowie produkcji. Kierownicy w budownictwie i przemyśle są w grupie 132, pokazanej w tabeli."
  },
  {
    "slug": "mechanik-samochodowy",
    "name": "mechanik samochodowy",
    "code": "723",
    "q": "mechanik samochodowy",
    "factors": [
      "Rodzaj warsztatu: autoryzowany serwis marki, sieć warsztatów, mały warsztat. Serwisy marek płacą zwykle stabilniej i szkolą na nowe modele.",
      "Specjalizacja: elektryka i diagnostyka komputerowa, auta hybrydowe i elektryczne, ciężarówki. Mechanik od elektroniki zarabia zwykle więcej niż od prostych napraw.",
      "Premia od wykonanej pracy. W wielu warsztatach część pensji zależy od liczby godzin rozliczonych z klientami."
    ],
    "note": "Grupa GUS 723 to mechanicy maszyn i urządzeń, w tym mechanicy pojazdów samochodowych, maszyn rolniczych i przemysłowych. Właściciele warsztatów nie są w danych. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych warsztatów nie ma w danych."
  },
  {
    "slug": "polozna",
    "name": "położna",
    "code": "223",
    "q": "położna",
    "extra": [
      "222"
    ],
    "factors": [
      "Wykształcenie i specjalizacja. W szpitalach i przychodniach od nich zależy ustawowe minimum pensji zasadniczej, takie samo jak u pielęgniarek.",
      "Dyżury nocne i świąteczne na porodówce. Za każdą godzinę w nocy i w święta należy się dodatek.",
      "Miejsce pracy: szpital, przychodnia, położna środowiskowa z kontraktem z NFZ albo prywatna praktyka. Kontrakty i praktyki nie trafiają do danych GUS."
    ],
    "note": "Grupa GUS 223 to położne na umowie o pracę. Położne na kontraktach i z własną praktyką nie są w tych danych.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Położna z tytułem magistra i specjalizacją",
          "value": 11485.59,
          "next": 12151.8
        },
        {
          "label": "Położna z magistrem albo ze specjalizacją po licencjacie lub szkole średniej",
          "value": 9081.63,
          "next": 9608.4
        },
        {
          "label": "Położna po licencjacie albo szkole średniej, bez specjalizacji",
          "value": 8369.35,
          "next": 8854.8
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "operator-koparki",
    "name": "operator koparki",
    "code": "834",
    "q": "operator koparki",
    "factors": [
      "Uprawnienia na konkretne maszyny i ich wielkość. Operator, który może pracować na kilku typach maszyn, np. koparce, ładowarce i spycharce, łatwiej znajduje lepiej płatną pracę.",
      "Rodzaj budowy: drogi, kolej, kopalnie odkrywkowe, małe roboty ziemne. Duże inwestycje płacą zwykle więcej.",
      "Sezon i nadgodziny. Latem budowy pracują dłużej, więc miesięczna kwota jest wyższa niż zimą."
    ],
    "note": "Grupa GUS 834 to operatorzy pojazdów wolnobieżnych: koparek, spycharek, dźwigów, wózków widłowych i maszyn rolniczych razem."
  },
  {
    "slug": "gornik",
    "name": "górnik",
    "code": "811",
    "q": "górnik",
    "extra": [
      "931"
    ],
    "factors": [
      "Praca pod ziemią czy na powierzchni. Praca pod ziemią jest lepiej płatna i daje prawo do wcześniejszej emerytury górniczej.",
      "Stanowisko: górnik, górnik strzałowy, kombajnista, sztygar. Każde wymaga innych uprawnień i ma inną stawkę.",
      "Kopalnia i spółka. Kopalnie węgla, miedzi i soli mają własne układy zbiorowe, a w wielu z nich dochodzą nagrody roczne, np. z okazji Dnia Górnika."
    ],
    "note": "Grupa GUS 811 to operatorzy maszyn górniczych i pokrewni. Pracownicy wykonujący proste prace w górnictwie są w grupie 931, pokazanej w tabeli."
  },
  {
    "slug": "diagnosta-laboratoryjny",
    "name": "diagnosta laboratoryjny",
    "code": "227",
    "q": "diagnosta laboratoryjny",
    "extra": [
      "321"
    ],
    "factors": [
      "Specjalizacja, np. z mikrobiologii albo laboratoryjnej diagnostyki medycznej. W szpitalach i przychodniach od niej zależy ustawowe minimum pensji zasadniczej.",
      "Miejsce pracy: laboratorium szpitalne, sieć prywatnych laboratoriów, stacja krwiodawstwa, firma farmaceutyczna.",
      "Dyżury w laboratorium szpitalnym, które działa całą dobę, i dodatki za noce oraz święta."
    ],
    "note": "Grupa GUS 227 to diagności laboratoryjni na umowie o pracę. Technicy analityki medycznej są w grupie 321, pokazanej w tabeli. Dane GUS są z października 2024 roku, a ustawowe minimum w szpitalach od tego czasu wzrosło dwa razy: w szpitalu i przychodni diagnosta z magistrem ma od 1 lipca 2026 roku co najmniej 9081,63 zł brutto pensji zasadniczej.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Diagnosta laboratoryjny z magistrem i specjalizacją",
          "value": 11485.59,
          "next": 12151.8
        },
        {
          "label": "Diagnosta laboratoryjny z magistrem",
          "value": 9081.63,
          "next": 9608.4
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "dietetyk",
    "name": "dietetyk",
    "code": "322",
    "q": "dietetyk",
    "factors": [
      "Etat czy własny gabinet. Wielu dietetyków przyjmuje prywatnie albo online i rozlicza się od wizyty. Tych kwot nie ma w danych GUS.",
      "Miejsce pracy: szpital, poradnia, catering dietetyczny, klub sportowy, firma spożywcza.",
      "Wykształcenie i specjalizacja, np. dietetyka kliniczna albo sportowa. Dietetyk kliniczny w szpitalu pracuje z chorymi i ma zwykle stabilniejszą pensję."
    ],
    "note": "Grupa GUS 322 to dietetycy i żywieniowcy na umowie o pracę. Dietetycy z własną działalnością nie są w danych."
  },
  {
    "slug": "elektroradiolog",
    "name": "elektroradiolog",
    "code": "321",
    "q": "technik elektroradiolog",
    "extra": [
      "229"
    ],
    "factors": [
      "Rodzaj badań: RTG, tomografia komputerowa, rezonans magnetyczny, radioterapia.",
      "Dyżury. Pracownie w szpitalach działają całą dobę, a za noce i święta należą się dodatki.",
      "Szpital publiczny czy prywatna pracownia. W podmiotach leczniczych obowiązuje ustawowe minimum pensji zasadniczej dla zawodów medycznych."
    ],
    "note": "Grupa GUS 321 to technicy medyczni i farmaceutyczni razem: technicy elektroradiolodzy, technicy analityki medycznej, technicy farmaceutyczni i dentystyczni, także spoza szpitali. Elektroradiolodzy po studiach są w grupie 229, pokazanej w tabeli.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Elektroradiolog, gdy na stanowisku wymagany jest magister",
          "value": 9081.63,
          "next": 9608.4
        },
        {
          "label": "Elektroradiolog po licencjacie albo szkole średniej",
          "value": 8369.35,
          "next": 8854.8
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "logopeda",
    "name": "logopeda",
    "code": "229",
    "q": "logopeda",
    "extra": [
      "235"
    ],
    "factors": [
      "Miejsce pracy: szkoła lub przedszkole, poradnia psychologiczno-pedagogiczna, przychodnia, szpital albo własny gabinet.",
      "W publicznej szkole i przedszkolu logopeda jest nauczycielem. Wtedy pensję zasadniczą wyznacza stopień awansu i wykształcenie, tak samo jak u innych nauczycieli.",
      "Praca prywatna. Logopeda z własnym gabinetem rozlicza się od zajęć i takich kwot nie ma w danych GUS."
    ],
    "note": "Logopedów pracujących w ochronie zdrowia GUS liczy w grupie 229 razem z fizjoterapeutami i innymi specjalistami ochrony zdrowia. Logopedzi w szkołach są w grupach nauczycieli; w tabeli pokazujemy też grupę 235, czyli innych specjalistów nauczania. Logopedzi z własną działalnością nie są w danych."
  },
  {
    "slug": "kierowca-autobusu",
    "name": "kierowca autobusu",
    "code": "833",
    "q": "kierowca autobusu",
    "factors": [
      "Komunikacja miejska czy autokary. Kierowca w mieście pracuje na zmiany i wraca codziennie do domu. Kierowca autokaru jeździ w trasy, także za granicę.",
      "Dodatki za pracę w nocy, w niedziele i święta oraz za nadgodziny. W komunikacji miejskiej takie dodatki są częste.",
      "Uprawnienia: prawo jazdy kategorii D i kwalifikacja zawodowa (kod 95 w prawie jazdy). Kierowca autokaru, który jeździ z tachografem, potrzebuje też karty kierowcy."
    ],
    "note": "GUS liczy kierowców autobusów razem z kierowcami ciężarówek w grupie 833, więc mediana dotyczy obu zawodów. Diety za podróże służbowe to zwrot kosztów i nie ma ich w danych."
  },
  {
    "slug": "opiekunka-w-zlobku",
    "name": "opiekunka w żłobku",
    "code": "531",
    "q": "opiekunka w zlobku",
    "factors": [
      "Żłobek publiczny czy prywatny. W żłobku gminnym opiekunka jest pracownikiem samorządowym i pensję ustala regulamin wynagradzania żłobka, w prywatnym właściciel.",
      "Kwalifikacje: opiekunka dziecięca, pielęgniarka, nauczycielka wychowania przedszkolnego albo kurs dla opiekunów w żłobku.",
      "Staż pracy i dodatki. W żłobkach gminnych dochodzi zwykle dodatek za wysługę lat."
    ],
    "note": "Grupa GUS 531 to opiekunowie dziecięcy i asystenci nauczycieli: opiekunki w żłobkach i klubach dziecięcych, nianie zatrudnione na umowę o pracę, asystenci w szkołach i przedszkolach."
  },
  {
    "slug": "opiekun-osob-starszych",
    "name": "opiekun osób starszych",
    "code": "341",
    "q": "opiekun osoby starszej",
    "extra": [
      "532"
    ],
    "factors": [
      "Miejsce pracy: dom pomocy społecznej, ośrodek pomocy społecznej (usługi opiekuńcze w domu), prywatny dom opieki.",
      "System pracy: zmiany, noce i weekendy w domach opieki albo wizyty u kilku osób dziennie przy opiece w domu.",
      "Opieka u rodziny, także w Niemczech. Taką pracę rozlicza się inaczej i nie ma jej w danych GUS."
    ],
    "note": "Zawód opiekun osoby starszej ma w klasyfikacji kod 341202. GUS podaje pensje tylko dla całej grupy 341, w której oprócz pracowników pomocy społecznej są też sekretarze sądowi i notarialni oraz pracownicy parafii. Dlatego w tabeli „Podobne zawody” pokazujemy też grupę 532, w której są opiekunowie medyczni i opiekunki domowe."
  },
  {
    "slug": "terapeuta",
    "name": "terapeuta",
    "code": "325",
    "q": "terapeuta zajeciowy",
    "extra": [
      "229",
      "263"
    ],
    "factors": [
      "Rodzaj terapii. Terapeuta zajęciowy, psychoterapeuta, terapeuta uzależnień i terapeuta dzieci z autyzmem to różne zawody, a do każdego prowadzi inna szkoła i inne uprawnienia.",
      "Miejsce pracy: dom pomocy społecznej, warsztaty terapii zajęciowej, szpital, poradnia albo własny gabinet.",
      "Etat czy prywatna praktyka. Psychoterapeuci często przyjmują prywatnie i rozliczają się od sesji. Takich kwot nie ma w danych GUS."
    ],
    "note": "Terapeuta zajęciowy jest w grupie GUS 325 (inny średni personel do spraw zdrowia). W tabeli pokazujemy też grupę 229 (inni specjaliści ochrony zdrowia), w której są psychoterapeuci, specjaliści terapii uzależnień, fizjoterapeuci i logopedzi, oraz grupę 263, w której są psycholodzy."
  },
  {
    "slug": "hydraulik",
    "name": "hydraulik",
    "code": "712",
    "q": "hydraulik",
    "extra": [
      "711"
    ],
    "factors": [
      "Etat czy własna firma. Wielu hydraulików pracuje na swoim i rozlicza się od zlecenia. Takich kwot nie ma w danych GUS.",
      "Rodzaj prac: instalacje w nowych budynkach, remonty, serwis kotłów i pomp ciepła, awarie w nocy i w weekendy.",
      "Uprawnienia, np. świadectwo kwalifikacyjne do pracy przy instalacjach gazowych. Z nimi można brać więcej zleceń."
    ],
    "note": "Grupa GUS 712 to robotnicy robót wykończeniowych: hydraulicy i monterzy instalacji razem z glazurnikami, dekarzami i tynkarzami, na umowie o pracę. W tabeli pokazujemy też grupę 711, czyli robotników budowlanych robót stanu surowego. Hydraulicy z własną działalnością nie są w danych."
  },
  {
    "slug": "automatyk",
    "name": "automatyk",
    "code": "311",
    "q": "automatyk",
    "extra": [
      "742",
      "741",
      "215"
    ],
    "factors": [
      "Branża: fabryki, energetyka, oczyszczalnie, budynki z automatyką.",
      "Praca przy maszynach na zmiany albo w biurze przy programowaniu sterowników PLC. Za zmiany i dyżury należą się dodatki.",
      "Uprawnienia elektryczne SEP i znajomość konkretnych systemów sterowania."
    ],
    "note": "Technik automatyk jest w grupie GUS 311 razem z innymi technikami, np. mechanikami i budowlanymi. W tabeli pokazujemy też grupy 742 (monterzy elektronicy) i 741 (elektrycy i elektromonterzy), w których pracują automatycy utrzymania ruchu. Inżynierowie elektrycy automatycy po studiach są w grupie 215, też pokazanej w tabeli."
  },
  {
    "slug": "mechatronik",
    "name": "mechatronik",
    "code": "742",
    "q": "monter mechatronik",
    "extra": [
      "311",
      "723"
    ],
    "factors": [
      "Branża: fabryki samochodów i części, produkcja maszyn, serwis robotów i linii produkcyjnych.",
      "Szkoła: monter mechatronik po szkole branżowej albo technik mechatronik po technikum. Technik zwykle zarabia więcej.",
      "Zmiany i dyżury przy liniach produkcyjnych, za które należą się dodatki."
    ],
    "note": "Monter mechatronik jest w grupie GUS 742 (monterzy elektronicy i monterzy urządzeń telekomunikacyjnych), a technik mechatronik w grupie 311 (technicy), pokazanej w tabeli. Grupa 723 to mechanicy maszyn i urządzeń."
  },
  {
    "slug": "monter-instalacji",
    "name": "monter instalacji budowlanych",
    "code": "712",
    "q": "monter instalacji",
    "extra": [
      "741",
      "742"
    ],
    "factors": [
      "Rodzaj instalacji: wodne i kanalizacyjne, grzewcze, gazowe, wentylacja i klimatyzacja, elektryczne.",
      "Uprawnienia, np. do instalacji gazowych albo do pracy z czynnikami chłodniczymi przy klimatyzacji i pompach ciepła.",
      "Delegacje i nadgodziny przy dużych budowach, także za granicą."
    ],
    "note": "Monterzy instalacji wodnych, grzewczych i gazowych są w grupie GUS 712 razem z hydraulikami, dlatego liczby są takie same jak na stronie ile zarabia hydraulik. Monterzy instalacji elektrycznych są w grupie 741, a telekomunikacyjnych w 742, obie pokazujemy w tabeli."
  },
  {
    "slug": "pilot-samolotu",
    "name": "pilot samolotu",
    "code": "315",
    "q": "pilot",
    "factors": [
      "Stanowisko: drugi pilot zarabia mniej niż kapitan. Awans na kapitana zależy od liczby wylatanych godzin.",
      "Rodzaj linii i samolotu: linie tradycyjne, tanie linie, czartery, loty cargo, małe samoloty biznesowe.",
      "Forma umowy. W części linii piloci latają na kontraktach albo przez agencje i takich kwot nie ma w danych GUS."
    ],
    "note": "Grupa GUS 315 to pracownicy transportu lotniczego i morskiego razem: piloci, kontrolerzy ruchu lotniczego, oficerowie i kapitanowie statków. GUS nie podaje pensji samych pilotów, więc mediana dotyczy całej grupy. Piloci na kontraktach i w liniach zagranicznych nie są w danych."
  },
  {
    "slug": "marynarz",
    "name": "marynarz",
    "code": "835",
    "q": "marynarz",
    "extra": [
      "315"
    ],
    "factors": [
      "Bandera i armator. Wielu polskich marynarzy pracuje u zagranicznych armatorów i takich pensji nie ma w danych GUS.",
      "Stanowisko: marynarz, starszy marynarz, bosman, oficer. Oficerowie są w innej grupie GUS.",
      "System pracy: kontrakty po kilka miesięcy na morzu i potem przerwa na lądzie."
    ],
    "note": "Grupa GUS 835 to marynarze i pokrewni na umowie o pracę w Polsce, także na statkach śródlądowych. Oficerowie i kapitanowie są w grupie 315, pokazanej w tabeli."
  },
  {
    "slug": "asystentka-stomatologiczna",
    "name": "asystentka stomatologiczna",
    "code": "325",
    "q": "asystentka stomatologiczna",
    "extra": [
      "532",
      "226"
    ],
    "factors": [
      "Miejsce pracy: prywatny gabinet, sieć klinik albo przychodnia z umową z NFZ.",
      "Doświadczenie i zakres pracy, np. praca na cztery ręce, pomoc przy zabiegach chirurgicznych i implantach.",
      "Miasto. W dużych miastach gabinety płacą zwykle więcej niż w małych."
    ],
    "note": "Zawód asystentka stomatologiczna ma w klasyfikacji kod 325101, w grupie GUS 325 (inny średni personel do spraw zdrowia). W grupie są też m.in. higienistki stomatologiczne, terapeuci zajęciowi, technicy masażyści i inspektorzy BHP, więc sama asystentka może zarabiać mniej, niż pokazuje mediana. W tabeli pokazujemy też grupę 532 (opiekunowie medyczni i pokrewni) i 226 (lekarze dentyści)."
  },
  {
    "slug": "dyrektor-szkoly",
    "name": "dyrektor szkoły",
    "code": "134",
    "q": "dyrektor szkoly",
    "extra": [
      "233",
      "234"
    ],
    "factors": [
      "Dyrektor szkoły publicznej to zwykle nauczyciel. Jego pensja zasadnicza zależy wtedy od stopnia awansu, tak jak u innych nauczycieli.",
      "Dodatek funkcyjny. Jego wysokość ustala gmina albo powiat, który prowadzi szkołę, w regulaminie wynagradzania. Zależy m.in. od wielkości szkoły.",
      "Dodatek za wysługę lat i inne dodatki z Karty Nauczyciela."
    ],
    "note": "Grupa GUS 134 to kierownicy w instytucjach usług wyspecjalizowanych: dyrektorzy szkół razem z kierownikami w szpitalach i przychodniach, pielęgniarkami oddziałowymi, kierownikami domów pomocy społecznej i placówek bankowych. Dyrektor małej szkoły może więc zarabiać mniej, niż pokazuje mediana. W tabeli pokazujemy też grupy nauczycieli (233 i 234)."
  },
  {
    "slug": "informatyk",
    "name": "informatyk",
    "code": "351",
    "q": "informatyk",
    "extra": [
      "252",
      "251"
    ],
    "factors": [
      "Zakres pracy: pomoc użytkownikom (helpdesk), administrowanie siecią i serwerami albo programowanie. Każda z tych prac jest w innej grupie GUS.",
      "Firma: urząd, szkoła, szpital, mała firma albo firma informatyczna. Firmy IT płacą zwykle więcej.",
      "Umowa. Część informatyków pracuje na B2B i takich kwot nie ma w danych GUS."
    ],
    "note": "Słowo „informatyk” oznacza różne prace. Główną liczbą jest grupa GUS 351: technicy informatycy i pracownicy pomocy technicznej. W tabeli pokazujemy też grupę 252 (administratorzy sieci i baz danych) i 251 (programiści)."
  },
  {
    "slug": "kurier",
    "name": "kurier",
    "code": "832",
    "q": "kurier",
    "extra": [
      "441"
    ],
    "factors": [
      "Umowa: etat w firmie kurierskiej, umowa z podwykonawcą albo własna działalność. Wielu kurierów pracuje u podwykonawców albo na swoim.",
      "Sposób płacenia: stała pensja albo stawka za każdą paczkę. Przy stawce za paczkę zarobek zależy od liczby przesyłek.",
      "Rejon i sezon. Przed świętami paczek jest więcej."
    ],
    "note": "W klasyfikacji zawodów „kurier” ma kod 441202 i jest w grupie 441 (pozostali pracownicy obsługi biura), razem z listonoszami. Kurier, który rozwozi paczki samochodem, pracuje jak kierowca samochodu dostawczego, dlatego główną liczbą jest grupa GUS 832: kierowcy samochodów osobowych, dostawczych i motocykli, w tym taksówkarze i kurierzy na motocyklach. Grupę 441 pokazujemy w tabeli, bo GUS nie podaje, w której z nich firmy zgłaszają kurierów. To pensje na umowie o pracę. Kurierzy z własną działalnością i na umowach cywilnych nie są w danych."
  },
  {
    "slug": "aktor",
    "name": "aktor",
    "code": "265",
    "q": "aktor",
    "extra": [
      "343",
      "264"
    ],
    "factors": [
      "Etat w teatrze czy praca od roli. Aktor na etacie dostaje stałą pensję z teatru. Za role w filmie, serialu czy reklamie płaci się osobno, zwykle za dzień zdjęciowy.",
      "Rozpoznawalność. Za dzień zdjęciowy znany aktor dostaje dużo więcej niż debiutant. Takich stawek nie ma w danych GUS.",
      "Liczba spektakli i prób w miesiącu. W wielu teatrach do pensji dochodzi dodatek za każde zagrane przedstawienie."
    ],
    "note": "Grupa GUS 265 to twórcy i artyści na umowie o pracę: aktorzy razem z muzykami, śpiewakami, tancerzami, plastykami, reżyserami i prezenterami. GUS nie podaje pensji samych aktorów, więc mediana dotyczy całej grupy. Umowy o dzieło i umowy za udział w filmie czy serialu nie są w danych. W tabeli pokazujemy też grupy 343 (m.in. muzycy i aktorzy cyrkowi w grupie średniego personelu) i 264 (literaci i dziennikarze)."
  },
  {
    "slug": "kominiarz",
    "name": "kominiarz",
    "code": "713",
    "q": "kominiarz",
    "extra": [
      "712",
      "711"
    ],
    "factors": [
      "Etat czy własny zakład. Wielu kominiarzy prowadzi swoją firmę i bierze opłatę za każdy przegląd i czyszczenie. Takich kwot nie ma w danych GUS.",
      "Tytuł mistrza w rzemiośle kominiarskim. Okresową kontrolę przewodów kominowych w budynku robi mistrz kominiarski albo osoba z uprawnieniami budowlanymi (art. 62 ust. 6 Prawa budowlanego, Dz.U. 2026 poz. 524). Kominiarz bez tytułu mistrza i bez takich uprawnień nie może jej przeprowadzić.",
      "Liczba budynków w rejonie. Kontrolę przewodów kominowych trzeba zrobić co najmniej raz w roku, więc każdy budynek z kominem to stała praca."
    ],
    "note": "Kominiarze są w grupie GUS 713 (malarze, pracownicy czyszczący konstrukcje budowlane i pokrewni), razem z malarzami budowlanymi i lakiernikami. GUS nie podaje pensji samych kominiarzy, więc mediana dotyczy całej grupy na umowie o pracę. Kominiarze z własną firmą nie są w danych. W tabeli pokazujemy też grupy 712 i 711, czyli innych robotników budowlanych."
  },
  {
    "slug": "krupier",
    "name": "krupier",
    "code": "421",
    "q": "krupier",
    "extra": [
      "523",
      "513"
    ],
    "factors": [
      "Napiwki. W części kasyn krupierzy dzielą się napiwkami od graczy. To może być duża część miesięcznego zarobku, a GUS jej nie wlicza do pensji.",
      "Gry, które krupier umie prowadzić: ruletka, blackjack, poker.",
      "Praca w nocy i w weekendy. Kasyna działają do rana, więc do pensji dochodzi dodatek za pracę w nocy."
    ],
    "note": "Krupierzy są w grupie GUS 421 (pracownicy obrotu pieniężnego), razem z kasjerami bankowymi, bukmacherami, pracownikami lombardów i windykatorami. GUS nie podaje pensji samych krupierów, więc mediana dotyczy całej grupy na umowie o pracę. Napiwki nie są w danych. W tabeli pokazujemy też grupy 523 (kasjerzy) i 513 (kelnerzy i barmani), czyli inne prace przy obsłudze klientów, często na zmiany."
  },
  {
    "slug": "dziennikarz",
    "name": "dziennikarz",
    "code": "264",
    "q": "dziennikarz",
    "extra": [
      "265",
      "243"
    ],
    "factors": [
      "Rodzaj redakcji: telewizja, radio, portal, gazeta ogólnopolska albo lokalna. Pensje w dużych i lokalnych mediach mogą się bardzo różnić.",
      "Stanowisko: reporter, wydawca, redaktor prowadzący, redaktor naczelny. Pensja rośnie z odpowiedzialnością za wydanie.",
      "Umowa. Wielu dziennikarzy pracuje na umowie o dzieło albo na B2B i dostaje wierszówkę, czyli stawkę za tekst albo materiał. Takich kwot nie ma w danych GUS."
    ],
    "note": "Grupa GUS 264 to literaci, dziennikarze i filolodzy na umowie o pracę: dziennikarze razem z redaktorami, autorami tekstów i tłumaczami. GUS nie podaje pensji samych dziennikarzy, więc mediana dotyczy całej grupy. Prezenterzy radiowi i telewizyjni są w grupie 265, a specjaliści do spraw public relations w grupie 243. Obie pokazujemy w tabeli."
  },
  {
    "slug": "listonosz",
    "name": "listonosz",
    "code": "441",
    "q": "listonosz",
    "extra": [
      "832",
      "933"
    ],
    "factors": [
      "Firma: Poczta Polska albo prywatny operator. W Poczcie Polskiej stawki ustala układ zbiorowy pracy zawarty ze związkami zawodowymi.",
      "Rejon. Listonosz w mieście chodzi pieszo albo jeździ rowerem, a na wsi zwykle samochodem.",
      "Dodatki i premie, które ustala regulamin wynagradzania albo układ zbiorowy w firmie."
    ],
    "note": "Listonosze są w grupie GUS 441 (pozostali pracownicy obsługi biura), razem z kurierami, pracownikami kadr, archiwistami, korektorami i pomocnikami w bibliotekach. Dlatego pensja listonosza może być inna niż mediana całej grupy. GUS nie podaje pensji samych listonoszy, więc mediana dotyczy całej grupy na umowie o pracę. W tabeli pokazujemy też grupę 832 (kierowcy samochodów osobowych i dostawczych, w tym kurierzy) i 933 (proste prace w transporcie i w magazynach)."
  },
  {
    "slug": "instruktor-jazdy",
    "name": "instruktor jazdy",
    "code": "516",
    "q": "instruktor nauki jazdy",
    "extra": [
      "833",
      "832"
    ],
    "factors": [
      "Umowa. Wielu instruktorów pracuje na swoim albo na umowie zlecenie i dostaje stawkę za godzinę jazdy. Takich kwot nie ma w danych GUS.",
      "Kategorie prawa jazdy, których uczysz. Instruktor może uczyć tylko tych kategorii, na które ma uprawnienia, np. tylko B albo także C, CE i D.",
      "Liczba godzin w miesiącu. Przy płacy za godzinę zarobek zależy od liczby kursantów, a zimą i w wakacje bywa ich różnie."
    ],
    "note": "Instruktorzy nauki jazdy mają w klasyfikacji zawodów osobną grupę 5165, ale GUS pokazuje ich w większej grupie 516 (pozostali pracownicy usług osobistych), razem z opiekunami zwierząt i pracownikami zakładów pogrzebowych. Mediana dotyczy więc całej grupy na umowie o pracę. Instruktorzy z własną szkołą jazdy i na zleceniu nie są w danych. W tabeli pokazujemy też grupy kierowców 833 i 832."
  },
  {
    "slug": "fryzjer",
    "name": "fryzjer",
    "code": "514",
    "q": "fryzjer",
    "extra": [
      "516",
      "522"
    ],
    "factors": [
      "Etat czy fotel w salonie. Wielu fryzjerów ma własną działalność albo wynajmuje stanowisko w salonie. Takich kwot nie ma w danych GUS.",
      "Prowizja od usług i kosmetyków. W części salonów do pensji dochodzi procent od usług, a do tego napiwki. GUS nie wlicza napiwków.",
      "Miasto i klienci. W dużych miastach usługi są droższe, a stali klienci to stała liczba wizyt w miesiącu."
    ],
    "note": "Grupa GUS 514 to fryzjerzy, kosmetyczki i pokrewni na umowie o pracę. GUS nie podaje pensji samych fryzjerów, więc mediana dotyczy całej grupy. W październiku 2024 roku co najmniej sześć na dziesięć osób w tej grupie dostało pensję nie wyższą niż ówczesna najniższa krajowa (4300 zł brutto). Dlatego kilka kwot w tabeli jest takich samych. Fryzjerzy na swoim i z wynajętym fotelem nie są w danych. W tabeli pokazujemy też grupy 516 (inne usługi osobiste) i 522 (sprzedawcy)."
  },
  {
    "slug": "kierownik-budowy",
    "name": "kierownik budowy",
    "code": "132",
    "q": "kierownik budowy",
    "extra": [
      "214",
      "312"
    ],
    "factors": [
      "Uprawnienia budowlane. Bez nich nie można być kierownikiem budowy (art. 12 Prawa budowlanego). Uprawnienia w ograniczonym zakresie pozwalają kierować tylko mniejszymi budowami.",
      "Wielkość i rodzaj budowy: domy jednorodzinne, osiedla, drogi, mosty, hale. Duże firmy, które prowadzą całą budowę, płacą zwykle więcej.",
      "Umowa. Część kierowników budowy pracuje na B2B albo prowadzi kilka mniejszych budów na zlecenie. Takich kwot nie ma w danych GUS."
    ],
    "note": "Kierownicy budowy są w grupie GUS 132 (kierownicy w górnictwie, przemyśle, budownictwie i dystrybucji), razem z kierownikami produkcji, magazynów i logistyki. GUS nie podaje pensji samych kierowników budowy, więc mediana dotyczy całej grupy na umowie o pracę. W tabeli pokazujemy też grupy 214 (inżynierowie, w tym inżynierowie budownictwa) i 312 (mistrzowie i brygadziści)."
  },
  {
    "slug": "agent-nieruchomosci",
    "name": "agent nieruchomości",
    "code": "244",
    "q": "agent nieruchomosci",
    "extra": [
      "333",
      "332"
    ],
    "factors": [
      "Prowizja. Część agentów dostaje do pensji prowizję od sprzedanych i wynajętych mieszkań, a część pracuje na samej prowizji. Wtedy zarobek zmienia się co miesiąc.",
      "Umowa. Część agentów pracuje na B2B albo na umowie zlecenie. Takich kwot nie ma w danych GUS.",
      "Miasto i rynek. W dużych miastach mieszkania są droższe, więc prowizja od jednej transakcji też jest wyższa."
    ],
    "note": "Agenci i pośrednicy nieruchomości mogą być w jednej z dwóch grup GUS. Główną liczbą jest grupa 244 (specjaliści do spraw rynku nieruchomości), w której są też rzeczoznawcy majątkowi i zarządcy nieruchomości. Dlatego mediana tej grupy może być wyższa niż pensja agenta w biurze. W tabeli pokazujemy też grupę 333 (pośrednicy usług biznesowych), w której jest podgrupa agentów i administratorów nieruchomości, oraz grupę 332 (przedstawiciele handlowi). GUS nie podaje, ile osób firmy zgłaszają w każdej z nich. To pensje na umowie o pracę. Agenci na samej prowizji z faktury nie są w danych."
  },
  {
    "slug": "kucharz",
    "name": "kucharz",
    "code": "512",
    "q": "kucharz",
    "extra": [
      "343",
      "941",
      "513"
    ],
    "factors": [
      "Stanowisko w kuchni. Szef kuchni zwykle zarabia więcej niż kucharz na zmianie. Szefowie kuchni i pomoc kuchenna są w innych grupach GUS, które pokazujemy w tabeli.",
      "Rodzaj miejsca. Inaczej płaci restauracja, hotel, stołówka w szkole czy szpitalu, a inaczej bar szybkiej obsługi.",
      "Umowa. W gastronomii wiele osób pracuje na umowie zlecenie albo w sezonie. Takich kwot nie ma w danych GUS."
    ],
    "note": "Grupa GUS 512 to kucharze na umowie o pracę. W październiku 2024 roku co najmniej dwie na dziesięć osób w tej grupie dostały pensję nie wyższą niż ówczesna najniższa krajowa (4300 zł brutto). Kucharze na umowie zlecenie nie są w danych. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych restauracji i barów nie ma w danych. W tabeli pokazujemy też grupy 343 (m.in. szefowie kuchni, razem z fotografami i dekoratorami), 941 (pomoc kuchenna i inne prace przy posiłkach) i 513 (kelnerzy i barmani)."
  },
  {
    "slug": "kelner",
    "name": "kelner",
    "code": "513",
    "q": "kelner",
    "extra": [
      "512",
      "941"
    ],
    "factors": [
      "Napiwki. Kelner często dostaje napiwki od gości. Napiwków, które goście dają do ręki, nie ma w danych GUS.",
      "Rodzaj lokalu i miasto. W droższych restauracjach, hotelach i dużych miastach pensje i napiwki są zwykle wyższe.",
      "Umowa. Wielu kelnerów pracuje na umowie zlecenie, dorywczo albo w sezonie. Takich kwot nie ma w danych GUS."
    ],
    "note": "Grupa GUS 513 to kelnerzy i barmani na umowie o pracę. GUS nie podaje pensji samych kelnerów, więc mediana dotyczy całej grupy. W październiku 2024 roku co najmniej cztery na dziesięć osób w tej grupie dostały pensję nie wyższą niż ówczesna najniższa krajowa (4300 zł brutto), dlatego kilka kwot w tabeli jest takich samych. Napiwków, które goście dają do ręki, i umów zlecenie nie ma w danych. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych lokali też nie ma w danych. W tabeli pokazujemy też grupy 512 (kucharze) i 941 (pomoc kuchenna)."
  },
  {
    "slug": "stolarz",
    "name": "stolarz",
    "code": "752",
    "q": "stolarz",
    "extra": [
      "711"
    ],
    "factors": [
      "Rodzaj pracy. Stolarz meblowy w fabryce mebli pracuje inaczej niż stolarz budowlany, który montuje okna, drzwi i schody. Stolarze budowlani są w innej grupie GUS, którą pokazujemy w tabeli.",
      "Własny zakład. Wielu stolarzy robi meble na zamówienie we własnej firmie. Takich kwot nie ma w danych GUS.",
      "Doświadczenie i maszyny. Stolarz, który obsługuje maszyny sterowane komputerowo (CNC) albo robi meble na wymiar, zwykle zarabia więcej."
    ],
    "note": "Grupa GUS 752 to robotnicy obróbki drewna, stolarze meblowi i pokrewni na umowie o pracę, m.in. stolarze i operatorzy maszyn do drewna. GUS nie podaje pensji samych stolarzy, więc mediana dotyczy całej grupy. W październiku 2024 roku co najmniej dwie na dziesięć osób w tej grupie dostały pensję nie wyższą niż ówczesna najniższa krajowa (4300 zł brutto). Stolarze z własnym zakładem nie są w danych. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych zakładów stolarskich nie ma w danych. W tabeli pokazujemy też grupę 711, w której są cieśle i stolarze budowlani."
  },
  {
    "slug": "smieciarz",
    "name": "śmieciarz",
    "code": "961",
    "q": "smieciarz",
    "extra": [
      "833",
      "962"
    ],
    "factors": [
      "Ładowacz czy kierowca śmieciarki. Ładowacz pracuje przy pojemnikach, a kierowca prowadzi ciężarówkę. Kierowcy są w innej grupie GUS, którą pokazujemy w tabeli.",
      "Firma. Odpady wywożą spółki miejskie i prywatne firmy. Każda ma własne zasady płac, dodatki i premie.",
      "Godziny pracy. Praca zaczyna się często bardzo wcześnie rano. Za każdą godzinę w porze nocnej należy się dodatek (art. 151⁸ Kodeksu pracy)."
    ],
    "note": "Śmieciarze, czyli ładowacze nieczystości, są w grupie GUS 961 (ładowacze nieczystości i pokrewni) na umowie o pracę. W tej grupie są też m.in. zamiatacze ulic i sortowacze odpadów, więc mediana dotyczy całej grupy. W tabeli pokazujemy też grupy 833 (kierowcy ciężarówek, w tym śmieciarek) i 962 (m.in. dozorcy, woźni i gońcy)."
  },
  {
    "slug": "przedstawiciel-handlowy",
    "name": "przedstawiciel handlowy",
    "code": "332",
    "q": "przedstawiciel handlowy",
    "factors": [
      "Sposób liczenia prowizji. Firma może ją liczyć od całej wartości zamówienia albo od marży, czyli tego, ile zarabia na sprzedaży.",
      "Termin wypłaty prowizji. Jeśli firma płaci ją dopiero po zapłacie faktury przez klienta, pieniądze trafiają na konto później niż podstawa za dany miesiąc."
    ],
    "note": "GUS liczy razem przedstawicieli handlowych, agentów ubezpieczeniowych i zaopatrzeniowców. Z tych danych nie da się odczytać pensji samych przedstawicieli handlowych."
  },
  {
    "slug": "magazynier",
    "name": "magazynier",
    "code": "432",
    "q": "magazynier",
    "extra": [
      "933",
      "834"
    ],
    "factors": [
      "Zakres pracy. W jednej firmie magazynier przyjmuje dostawy i pilnuje stanów w systemie, a w innej głównie rozładowuje ciężarówki.",
      "Zmiany i noce. Przy pracy zmianowej do pensji dochodzi dodatek za noce, więc zapytaj, ile wynosi pensja za miesiąc z samymi dziennymi zmianami."
    ],
    "note": "Do grupy 432 należą magazynierzy, którzy przyjmują i wydają towar oraz prowadzą jego ewidencję. W tej samej grupie są też planiści produkcji i dyspozytorzy transportu. GUS nie podaje osobnej mediany dla magazynierów."
  },
  {
    "slug": "kasjer",
    "name": "kasjer",
    "code": "523",
    "q": "kasjer",
    "factors": [
      "Wymiar etatu. Przy tej samej stawce za godzinę pensja za pół etatu jest o połowę niższa niż za cały, więc porównuj oferty po przeliczeniu na pełny etat.",
      "Premie. Jeśli sklep podaje kwotę z premią za obecność, zapytaj, ile wynosi podstawa i kiedy dostaniesz pełną premię."
    ],
    "note": "GUS podaje wspólny wynik dla kasjerów handlowych i osób sprzedających bilety. Nie podaje tu osobnej pensji za pracę na kasie w sklepie. Kasjerzy bankowi należą do innej grupy. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych sklepów nie ma w danych."
  },
  {
    "slug": "sprzedawca",
    "name": "sprzedawca",
    "code": "522",
    "q": "sprzedawca",
    "factors": [
      "Premia od sprzedaży. Może zależeć od Twoich wyników albo od obrotu całego sklepu.",
      "Dodatkowe obowiązki. Jeśli masz też prowadzić zmianę, układać grafik lub rozliczać kasy, zapytaj, czy dostaniesz za to dodatek i czy firma ujęła go w proponowanej pensji."
    ],
    "note": "GUS liczy razem m.in. sprzedawców w sklepach spożywczych i odzieżowych oraz kierowników sali sprzedaży. Nie podaje oddzielnej mediany dla sprzedawców w każdym rodzaju sklepu. GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych sklepów nie ma w danych."
  },
  {
    "slug": "lesniczy",
    "name": "leśniczy",
    "code": "314",
    "q": "lesniczy",
    "extra": [
      "213",
      "621"
    ],
    "factors": [
      "Stanowisko w nadleśnictwie. Podleśniczy, leśniczy i nadleśniczy mają różny zakres obowiązków, a pensja rośnie razem z odpowiedzialnością.",
      "Staż i stanowisko. Z latami pracy rośnie dodatek za staż, a awans z podleśniczego na leśniczego daje wyższą pensję.",
      "Pracodawca. Leśniczy pracuje w nadleśnictwie Lasów Państwowych, w parku narodowym albo w lasach prywatnych. Każdy z nich ma własne zasady płac."
    ],
    "note": "W klasyfikacji zawodów nie ma osobnego kodu leśniczego ani podleśniczego. Najbliższy zawód to technik leśnik (kod 314301), który należy do grupy GUS 314 (technicy nauk biologicznych, rolniczych i technologii żywności). W tej grupie są też m.in. technicy rolnictwa i technologii żywności, więc mediana dotyczy całej grupy na umowie o pracę. GUS nie podaje pensji samych leśniczych. W tabeli pokazujemy też grupy 213 (m.in. inżynierowie leśnictwa) i 621 (robotnicy leśni)."
  },
  {
    "slug": "trener-personalny",
    "name": "trener personalny",
    "code": "342",
    "q": "trener personalny",
    "factors": [
      "Liczba klientów. Trener zarabia za godziny treningów, więc pensja zależy od tego, ilu klientów prowadzi w tygodniu.",
      "Siłownia czy własna działalność. Część trenerów jest zatrudniona w klubie fitness, a wielu pracuje na własny rachunek i samo ustala stawkę za trening.",
      "Miasto i rodzaj klubu. W dużych miastach i w droższych klubach stawki za trening są zwykle wyższe."
    ],
    "note": "Klasyfikacja zawodów nie ma kodu trenera personalnego. Najbliższe zawody to trener sportu (342207) i instruktor fitness (342301), oba w grupie GUS 342 (sportowcy, trenerzy, instruktorzy i działacze sportowi). GUS nie podaje pensji samych trenerów personalnych, więc mediana dotyczy całej grupy na umowie o pracę. Trenerzy na własnej działalności albo na umowie zlecenie nie są w danych."
  },
  {
    "slug": "spedytor",
    "name": "spedytor",
    "code": "333",
    "q": "spedytor",
    "extra": [
      "432"
    ],
    "factors": [
      "Premie od wyników. W spedycji często część pensji to premia od zysku na przewozach, które spedytor zorganizował.",
      "Rodzaj transportu. Inaczej płaci spedycja drogowa, morska, lotnicza czy kolejowa. Przewozy międzynarodowe wymagają zwykle znajomości języków.",
      "Doświadczenie i własni klienci. Spedytor z siecią przewoźników i stałymi klientami może wynegocjować wyższą pensję."
    ],
    "note": "Spedytor ma w klasyfikacji zawodów kod 333105, czyli należy do grupy GUS 333 (pośrednicy usług biznesowych). W tej grupie są też m.in. agenci celni, organizatorzy imprez oraz agenci i administratorzy nieruchomości, więc mediana dotyczy całej grupy na umowie o pracę. GUS nie podaje pensji samych spedytorów. W tabeli pokazujemy też grupę 432 (m.in. magazynierzy, planiści i dyspozytorzy transportu)."
  },
  {
    "slug": "fotograf",
    "name": "fotograf",
    "code": "343",
    "q": "fotograf",
    "extra": [
      "265"
    ],
    "factors": [
      "Rodzaj zdjęć. Inaczej płaci się za śluby, sesje produktowe, reklamy, a inaczej za zdjęcia w gazecie albo w studiu.",
      "Etat czy własna działalność. Wielu fotografów pracuje na własny rachunek i bierze stawkę za sesję albo za dzień zdjęć.",
      "Sprzęt i portfolio. Dobre portfolio i własny sprzęt pozwalają brać droższe zlecenia."
    ],
    "note": "Fotograf ma w klasyfikacji zawodów kod 343101, czyli należy do grupy GUS 343 (średni personel w zakresie działalności artystycznej, kulturalnej i kulinarnej). W tej grupie są też m.in. dekoratorzy wnętrz, pracownicy bibliotek i muzeów oraz szefowie kuchni, więc mediana dotyczy całej grupy na umowie o pracę. Fotografowie na własnej działalności nie są w danych. W tabeli pokazujemy też grupę 265 (twórcy i artyści, m.in. artyści fotograficy)."
  },
  {
    "slug": "technik-weterynarii",
    "name": "technik weterynarii",
    "code": "324",
    "q": "technik weterynarii",
    "extra": [
      "225"
    ],
    "factors": [
      "Miejsce pracy. Technik weterynarii pracuje w lecznicy dla zwierząt, w inspekcji weterynaryjnej, w rzeźni albo w hodowli. Każde z tych miejsc płaci inaczej.",
      "Dyżury. W lecznicach całodobowych do pensji dochodzą dodatki za pracę w nocy i w święta.",
      "Doświadczenie. Z czasem technik może przejąć więcej zadań przy zabiegach i badaniach."
    ],
    "note": "Technik weterynarii ma w klasyfikacji zawodów kod 324002, czyli należy do grupy GUS 324 (technicy weterynarii), razem z laborantami weterynaryjnymi. Mediana dotyczy tej grupy na umowie o pracę. W październiku 2024 roku co najmniej jedna na dziesięć osób w tej grupie dostała najniższą krajową (4300 zł brutto). W tabeli pokazujemy też grupę 225 (lekarze weterynarii)."
  },
  {
    "slug": "cukiernik",
    "name": "cukiernik",
    "code": "751",
    "q": "cukiernik",
    "factors": [
      "Rodzaj zakładu. Inaczej płaci mała cukiernia, a inaczej duży zakład produkcyjny albo hotel.",
      "Godziny pracy. Ciasta piecze się często w nocy albo wcześnie rano. Za każdą godzinę w porze nocnej należy się dodatek (art. 151⁸ Kodeksu pracy).",
      "Umiejętności. Cukiernik, który robi torty na zamówienie i dekoracje, może zarabiać więcej."
    ],
    "note": "Cukiernik ma w klasyfikacji zawodów kod 751201, czyli należy do grupy GUS 751 (robotnicy w przetwórstwie spożywczym), razem z piekarzami, rzeźnikami i masarzami. GUS nie podaje pensji samych cukierników, więc mediana dotyczy całej grupy na umowie o pracę. W październiku 2024 roku co najmniej jedna na dziesięć osób w tej grupie dostała najniższą krajową (4300 zł brutto). GUS bada firmy, w których pracuje więcej niż 9 osób, więc małych cukierni nie ma w danych."
  },
  {
    "slug": "grabarz",
    "name": "grabarz",
    "code": "931",
    "q": "grabarz",
    "extra": [
      "516"
    ],
    "factors": [
      "Pracodawca. Grabarze pracują w zarządach cmentarzy komunalnych, przy parafiach albo w prywatnych zakładach pogrzebowych.",
      "Pora roku. Zimą kopanie grobu w zmarzniętej ziemi trwa dłużej, a liczba pogrzebów zmienia się w ciągu roku.",
      "Dodatkowe zadania. Grabarz często dba też o porządek na cmentarzu albo pomaga przy pogrzebie, co może podnieść pensję."
    ],
    "note": "Grabarz ma w klasyfikacji zawodów kod 931201, czyli należy do grupy GUS 931 (robotnicy wykonujący prace proste w górnictwie i budownictwie), razem z m.in. kopaczami, robotnikami przy budowie dróg i pomocniczymi robotnikami budowlanymi. GUS nie podaje pensji samych grabarzy, więc mediana dotyczy całej grupy na umowie o pracę. W październiku 2024 roku co najmniej dwie na dziesięć osób w tej grupie dostały najniższą krajową (4300 zł brutto). W tabeli pokazujemy też grupę 516, w której są m.in. pracownicy zakładów pogrzebowych."
  },
  {
    "slug": "ochroniarz",
    "name": "ochroniarz",
    "code": "541",
    "q": "ochroniarz",
    "factors": [
      "Liczba godzin. W ochronie często pracuje się na dwunastogodzinne zmiany, także w nocy i w weekendy. Za pracę w nocy należy się dodatek (art. 151⁸ Kodeksu pracy).",
      "Licencja i uprawnienia. Kwalifikowany pracownik ochrony z wpisem na listę i pozwoleniem na broń może zarabiać więcej.",
      "Umowa. Wielu ochroniarzy pracuje na umowie zlecenie. Takich kwot nie ma w danych GUS."
    ],
    "note": "Pracownik ochrony fizycznej ma w klasyfikacji zawodów kod 541307, czyli należy do grupy GUS 541 (pracownicy usług ochrony), razem z m.in. portierami, strażnikami miejskimi i ratownikami. Mediana dotyczy całej grupy na umowie o pracę. W październiku 2024 roku co najmniej jedna na dziesięć osób w tej grupie dostała najniższą krajową (4300 zł brutto), a połowa najwyżej 4674 zł. Ochroniarze na umowie zlecenie nie są w danych."
  },
  {
    "slug": "doradca-podatkowy",
    "name": "doradca podatkowy",
    "code": "241",
    "q": "doradca podatkowy",
    "extra": [
      "331"
    ],
    "factors": [
      "Uprawnienia. Doradcą podatkowym zostaje się po egzaminie państwowym i wpisie na listę. Bez wpisu pracuje się jako specjalista do spraw podatków.",
      "Firma. Duże firmy doradcze i działy podatkowe w korporacjach płacą zwykle więcej niż małe biura.",
      "Własna kancelaria. Część doradców prowadzi własną działalność. Takich zarobków nie ma w danych GUS."
    ],
    "note": "Doradca podatkowy ma w klasyfikacji zawodów kod 241204, czyli należy do grupy GUS 241 (specjaliści do spraw finansowych), razem z m.in. biegłymi rewidentami, specjalistami do spraw rachunkowości, analitykami finansowymi i doradcami inwestycyjnymi. GUS nie podaje pensji samych doradców podatkowych, więc mediana dotyczy całej grupy na umowie o pracę. W tabeli pokazujemy też grupę 331 (m.in. księgowi)."
  },
  {
    "slug": "dekarz",
    "name": "dekarz",
    "code": "712",
    "q": "dekarz",
    "extra": [
      "711",
      "721"
    ],
    "factors": [
      "Pokrycie dachu. Blacha na rąbek, dachówka, papa i gont to różne umiejętności. Dekarz, który sam robi obróbki blacharskie, ma więcej zleceń.",
      "Sezon. Zimą i w czasie deszczu dachów robi się mniej, więc przy płaceniu za metr miesiące bardzo się od siebie różnią.",
      "Rola w ekipie: pomocnik, samodzielny dekarz albo osoba, która prowadzi ekipę i wycenia dach."
    ],
    "note": "Dekarz ma kod zawodu 712101 i należy do grupy GUS 712, czyli robotników budowlanych robót wykończeniowych. Są w niej też m.in. hydraulicy, glazurnicy i tynkarze. Osobnej mediany dla dekarzy GUS nie podaje."
  },
  {
    "slug": "brukarz",
    "name": "brukarz",
    "code": "711",
    "q": "brukarz",
    "extra": [
      "834",
      "712"
    ],
    "factors": [
      "Rodzaj zleceń: podjazdy i tarasy u ludzi, chodniki dla gminy albo duże place i drogi. Przy dużych zleceniach pracuje się przy maszynach, a przy domach liczy się docinanie i wzory.",
      "Umiejętność obsługi zagęszczarki i minikoparki. Brukarz, który sam przygotuje podłoże, jest dla firmy więcej wart.",
      "Pora roku. Najwięcej kostki układa się od wiosny do jesieni i wtedy dochodzą nadgodziny."
    ],
    "note": "W klasyfikacji zawodów brukarz (kod 711205) stoi obok murarza i należy do grupy GUS 711. Razem z nim są tam m.in. cieśle, zbrojarze i robotnicy budowlani. Tabela pokazuje pensje całej tej grupy na umowie o pracę."
  },
  {
    "slug": "glazurnik",
    "name": "glazurnik",
    "code": "712",
    "q": "glazurnik",
    "extra": [
      "713",
      "711"
    ],
    "factors": [
      "Własna firma czy etat. Dużo płytkarzy pracuje na swoim i umawia się z klientem na cenę za metr albo za całą łazienkę. Ich zarobków w danych GUS nie ma.",
      "Materiał. Duże płyty, mozaika i cięcie pod kątem zajmują więcej czasu i kosztują klienta więcej niż zwykłe płytki.",
      "Dokładność i polecenia. Klienci zostawiają glazurnikowi całe mieszkanie, więc ten z dobrymi opiniami może wybierać zlecenia."
    ],
    "note": "Glazurnik, nazywany też płytkarzem albo kafelkarzem, ma kod zawodu 712202. GUS wlicza go do grupy 712, w której są też m.in. dekarze, tynkarze i hydraulicy, i podaje jedną medianę dla nich wszystkich."
  },
  {
    "slug": "ciesla",
    "name": "cieśla",
    "code": "711",
    "q": "ciesla",
    "extra": [
      "752",
      "712"
    ],
    "factors": [
      "Specjalizacja. Cieśla szalunkowy robi formy pod beton na dużych budowach, a cieśla dachowy stawia więźby. To prawie dwa osobne zawody i urzędy pracy szukają ich oddzielnie.",
      "Czytanie rysunku. Kto sam rozmierzy szalunek albo więźbę z projektu, prowadzi innych i dostaje więcej.",
      "Praca na wyjeździe, także za granicą. Zagranicznych pensji nie ma w danych GUS."
    ],
    "note": "Cieśla ma kod 711501, a cieśla szalunkowy 711502. Oba zawody są w grupie GUS 711 (robotnicy budowlani robót stanu surowego), gdzie są też m.in. murarze i brukarze. Kwota u góry to środek pensji całej grupy."
  },
  {
    "slug": "malarz",
    "name": "malarz budowlany",
    "code": "713",
    "q": "malarz",
    "extra": [
      "712",
      "711"
    ],
    "factors": [
      "Co malujesz. Malowanie ścian w mieszkaniach to inna praca niż zabezpieczanie farbą mostów, hal i konstrukcji ze stali.",
      "Dodatkowe umiejętności: gładzie, tapety, malowanie natryskowe. Dzięki nim jedna osoba wykończy całe mieszkanie.",
      "Praca na wysokości. Przy elewacjach i konstrukcjach potrzebne są badania i szkolenie, a chętnych jest mniej."
    ],
    "note": "Malarz budowlany ma kod zawodu 713102. W grupie GUS 713 są razem z nim m.in. lakiernicy i kominiarze. Lakiernicy w fabrykach i warsztatach mogą zarabiać inaczej niż malarze ścian, dlatego obok mediany pokazujemy kwoty z ogłoszeń."
  },
  {
    "slug": "tynkarz",
    "name": "tynkarz",
    "code": "712",
    "q": "tynkarz",
    "extra": [
      "711",
      "713"
    ],
    "factors": [
      "Tynk ręczny czy maszynowy. Ekipa z agregatem robi w ciągu dnia dużo więcej metrów, a operator agregatu jest w niej najtrudniejszy do zastąpienia.",
      "Miejsce pracy: tynki w środku budynku można robić prawie cały rok, a elewacje tylko w dobrej pogodzie.",
      "Wielkość budowy. Na osiedlach ekipa przechodzi z mieszkania do mieszkania, a przy małych domach traci czas na dojazdy i rozstawianie sprzętu."
    ],
    "note": "Tynkarz to w klasyfikacji zawodów kod 712303, a monter ociepleń 712301. Obaj należą do grupy GUS 712, razem m.in. z dekarzami, glazurnikami i hydraulikami. Jedna mediana obejmuje więc kilka różnych fachów."
  },
  {
    "slug": "zbrojarz",
    "name": "zbrojarz",
    "code": "711",
    "q": "zbrojarz",
    "extra": [
      "721",
      "931"
    ],
    "factors": [
      "Stawka za tonę albo za godzinę. Na dużych budowach zbrojarzom płaci się często za tonę ułożonej stali.",
      "Wielkość budowy. Mosty, tunele, wieżowce i hale potrzebują najwięcej stali, dlatego zbrojarze jeżdżą za takimi budowami po całym kraju.",
      "Terminy betonowania. Zbrojenie musi być gotowe, zanim przyjedzie beton, więc często dochodzą nadgodziny i praca wieczorem."
    ],
    "note": "Zbrojarz (kod 711404) i betoniarz-zbrojarz (711402) są w grupie GUS 711. Oprócz nich liczy się tam m.in. murarzy, cieślów i robotników budowlanych. GUS nie pokazuje, ile z tej grupy zarabiają sami zbrojarze."
  },
  {
    "slug": "operator-zurawia",
    "name": "operator żurawia",
    "code": "834",
    "q": "operator zurawia",
    "extra": [
      "711",
      "833"
    ],
    "factors": [
      "Rodzaj żurawia. Uprawnienia na żuraw wieżowy, samojezdny i przenośny wyrabia się osobno. Im cięższy sprzęt, tym mniej osób może go obsługiwać.",
      "Godziny pracy budowy. Żuraw pracuje, dopóki pracują ekipy pod nim, więc nadgodziny są częste, a przy silnym wietrze praca staje.",
      "Umowa. Część operatorów wynajmuje się razem z firmą od dźwigów, a część pracuje na własnej działalności i tych drugich nie ma w danych."
    ],
    "note": "Operator żurawia wieżowego ma kod zawodu 834317, a jezdniowego 834316. GUS liczy ich w grupie 834 razem m.in. z operatorami koparek, wózków widłowych i suwnic oraz kierowcami ciągników. Na wysokim żurawiu można więc zarabiać więcej, niż pokazuje mediana."
  },
  {
    "slug": "monter-konstrukcji-stalowych",
    "name": "monter konstrukcji stalowych",
    "code": "721",
    "q": "monter konstrukcji stalowych",
    "extra": [
      "711",
      "722"
    ],
    "factors": [
      "Hala produkcyjna czy budowa. W zakładzie składa się elementy pod dachem, a na budowie skręca się je na wysokości i na wyjeździe, za co płaci się więcej.",
      "Spawanie. Monter z uprawnieniami spawacza jest potrzebny przez cały montaż, a bez nich tylko przy skręcaniu.",
      "Praca na wysokości i obsługa podnośnika. Do obu potrzebne są badania i uprawnienia."
    ],
    "note": "Kod zawodu to 721404. W grupie GUS 721 są razem z monterami konstrukcji m.in. spawacze, blacharze i formierze z odlewni. Mediana całej grupy zależy więc mocno od zarobków spawaczy."
  },
  {
    "slug": "operator-cnc",
    "name": "operator CNC",
    "code": "722",
    "q": "operator cnc",
    "extra": [
      "311",
      "812"
    ],
    "factors": [
      "Zakres pracy. Najmniej zarabia osoba, która tylko wkłada i wyjmuje detale. Więcej dostaje ten, kto sam ustawia maszynę, mierzy części i poprawia program.",
      "Maszyna i sterowanie. Frezarki pięcioosiowe i tokarki z kilkoma wrzecionami obsłuży mniej osób niż proste maszyny trzyosiowe.",
      "System zmianowy. Drogie maszyny pracują zwykle na dwie albo trzy zmiany, więc do pensji dochodzi dodatek za noc."
    ],
    "note": "Operator obrabiarek sterowanych numerycznie ma kod 722308. GUS liczy go w grupie 722, razem m.in. ze ślusarzami, tokarzami i szlifierzami. Kto programuje maszyny i ma studia, może trafić do inżynierów (technolog programista, kod 214931)."
  },
  {
    "slug": "operator-wozka-widlowego",
    "name": "operator wózka widłowego",
    "code": "834",
    "q": "operator wozka widlowego",
    "extra": [
      "432",
      "933"
    ],
    "factors": [
      "Rodzaj wózka. Wózki wysokiego składowania i z wysięgnikiem wymagają większej wprawy niż zwykły wózek czołowy.",
      "Sam wózek czy też inne zadania. W wielu magazynach operator także kompletuje towar i obsługuje skaner, a wtedy pensja jest podobna jak u magazyniera.",
      "Zmiany i sezon. Przed świętami centra logistyczne pracują dłużej i płacą za nadgodziny."
    ],
    "note": "Operator wózka ma kod zawodu 834401. W grupie GUS 834 są też m.in. operatorzy koparek, żurawi i suwnic, którzy pracują na droższym sprzęcie. W magazynie pensja może być więc niższa niż mediana, co widać w ogłoszeniach."
  },
  {
    "slug": "diagnosta-samochodowy",
    "name": "diagnosta samochodowy",
    "code": "311",
    "q": "diagnosta samochodowy",
    "extra": [
      "723",
      "741"
    ],
    "factors": [
      "Uprawnienia. Bez uprawnień od starosty nie wolno podbić przeglądu, więc stacja musi mieć takiego człowieka na każdej zmianie.",
      "Rodzaj stacji. Stacja podstawowa bada auta do 3,5 tony, a okręgowa także ciężarówki, autobusy i auta po wypadku.",
      "Godziny otwarcia. Dużo stacji pracuje do wieczora i w soboty."
    ],
    "note": "Diagnosta z uprawnieniami do przeglądów ma kod zawodu 311501. GUS wlicza go do grupy 311, w której są technicy z wielu branż, m.in. budowlani, elektrycy, chemicy i kreślarze. Mediana mówi o nich wszystkich."
  },
  {
    "slug": "barman",
    "name": "barman",
    "code": "513",
    "q": "barman",
    "extra": [
      "512",
      "522"
    ],
    "factors": [
      "Napiwki. W dobrym lokalu w weekend mogą być większą częścią zarobku niż stawka za godzinę, a w żadnych danych o pensjach ich nie widać.",
      "Lokal. Klub nocny, bar koktajlowy, hotel i pub płacą różnie, a najwięcej umieć trzeba przy koktajlach.",
      "Pora pracy. Bary zarabiają wieczorem i w nocy, od piątku do niedzieli, więc grafik ustala się pod te dni."
    ],
    "note": "Barman (kod 513202) jest w grupie GUS 513 razem z kelnerami i baristami. Na umowie o pracę wiele osób w tej grupie ma wpisaną najniższą krajową, a resztę stanowią napiwki. Zleceń, których w barach jest dużo, GUS tu nie liczy."
  },
  {
    "slug": "kierowca-karetki",
    "name": "kierowca karetki",
    "code": "832",
    "q": "kierowca karetki",
    "extra": [
      "224",
      "833"
    ],
    "factors": [
      "Pogotowie czy transport chorych. W zespole ratownictwa jeździ się na sygnale, a w transporcie wozi się pacjentów na zabiegi i do domu.",
      "Kwalifikacje medyczne. W wielu zespołach za kierownicą siedzi ratownik medyczny i ma wtedy pensję ratownika.",
      "Dyżury. Noce, niedziele i święta w pogotowiu są płatne z dodatkiem, więc grafik mocno zmienia wypłatę."
    ],
    "note": "Kierowca karetki to w klasyfikacji kierowca pojazdu uprzywilejowanego (kod 832206). GUS liczy go w grupie 832 razem m.in. z taksówkarzami i kierowcami aut dostawczych. Ta mediana słabo pokazuje pogotowie, dlatego niżej podajemy też ustawowe minimum.",
    "minimum": {
      "heading": "Minimum w szpitalu i przychodni od 1 lipca 2026",
      "lead": "Tyle co najmniej musi wynosić pensja zasadnicza na umowie o pracę w szpitalu, przychodni czy pogotowiu. Bez dyżurów i dodatków. Kwoty obowiązują do 30 czerwca 2027.",
      "th": "Wymagane na stanowisku",
      "checked": "2026-11-03",
      "rows": [
        {
          "label": "Gdy na stanowisku wymagane jest wykształcenie średnie",
          "value": 6944.78,
          "next": 7347.6
        },
        {
          "label": "Gdy wymagane jest wykształcenie niższe niż średnie",
          "value": 5787.31,
          "next": 6123
        }
      ],
      "sources": [
        {
          "name": "Ustawa z 8 czerwca 2017 r. o sposobie ustalania najniższego wynagrodzenia zasadniczego niektórych pracowników zatrudnionych w podmiotach leczniczych, tekst jednolity Dz.U. 2022 poz. 2139 (załącznik: współczynniki pracy)",
          "url": "https://eli.gov.pl/eli/DU/2022/2139/ogl"
        },
        {
          "name": "Komunikat Prezesa GUS z 9 lutego 2026 r., M.P. 2026 poz. 192: przeciętne wynagrodzenie w 2025 r. 8903,56 zł",
          "url": "https://eli.gov.pl/eli/MP/2026/192/ogl"
        }
      ]
    }
  },
  {
    "slug": "konduktor",
    "name": "konduktor",
    "code": "511",
    "q": "konduktor",
    "extra": [
      "831",
      "523"
    ],
    "factors": [
      "Stanowisko. Konduktor sprawdza bilety, a kierownik pociągu odpowiada za cały skład i zarabia zwykle więcej.",
      "Przewoźnik i trasy. Pociągi dalekobieżne oznaczają noce poza domem, a regionalne powrót tego samego dnia.",
      "Dodatki. Do pensji dochodzi dodatek za noce, a u wielu pracodawców także za święta i za staż."
    ],
    "note": "Konduktor ma kod zawodu 511202, a kierownik pociągu 511201. W grupie GUS 511 są razem z nimi stewardessy i stewardzi, przewodnicy turystyczni i kontrolerzy biletów. Personel samolotów może podnosić medianę, więc konduktor może zarabiać mniej, niż ona pokazuje."
  },
  {
    "slug": "kosmetyczka",
    "name": "kosmetyczka",
    "code": "514",
    "q": "kosmetyczka",
    "extra": [
      "229",
      "325"
    ],
    "factors": [
      "Procent od zabiegów. W salonach częsta jest niska podstawa i prowizja od tego, co klientki zapłacą za zabiegi i kosmetyki.",
      "Zabiegi, które robisz. Zabiegi z użyciem drogich urządzeń kosztują klientkę więcej niż henna czy oczyszczanie twarzy.",
      "Stałe klientki. Po kilku latach wiele kosmetyczek wynajmuje fotel albo otwiera gabinet i wtedy znika z danych GUS."
    ],
    "note": "Kosmetyczka ma kod 514202. GUS liczy ją z fryzjerkami i manikiurzystkami w grupie 514, w której większość osób na etacie ma w umowie najniższą krajową. Prowizje wypłacane na umowie o pracę są w danych, a napiwków i dochodu własnych gabinetów w nich nie ma."
  },
  {
    "slug": "stylistka-paznokci",
    "name": "stylistka paznokci",
    "code": "514",
    "q": "stylistka paznokci",
    "extra": [
      "516",
      "522"
    ],
    "factors": [
      "Liczba klientek w ciągu dnia. Jedne paznokcie zajmują zwykle od godziny do dwóch, więc zarobek ma swój sufit i zależy od tempa.",
      "Własne stanowisko czy salon. Przy wynajętym stoliku całość jest dla Ciebie, ale to Ty płacisz za lakiery, prąd i puste godziny.",
      "Zdjęcia i polecenia. Klientki wybierają stylistkę po zdjęciach w internecie, więc na początku grafik zapełnia się powoli."
    ],
    "note": "W klasyfikacji zawodów stylistka paznokci to manikiurzystka (kod 514203). Należy do grupy GUS 514 z fryzjerkami i kosmetyczkami. Wiele stylistek pracuje na swoim albo w małych salonach, których GUS nie bada, więc ta mediana dotyczy tylko etatów w większych firmach."
  },
  {
    "slug": "masazysta",
    "name": "masażysta",
    "code": "325",
    "q": "masazysta",
    "extra": [
      "229",
      "516"
    ],
    "factors": [
      "Miejsce pracy: szpital i sanatorium, hotel ze spa, klub sportowy albo własny gabinet z dojazdem do klienta.",
      "Tytuł zawodowy. W szpitalu i przychodni masaż leczniczy robi technik masażysta po szkole. Po krótkim kursie zostaje zwykle praca w spa.",
      "Siły. Masaż to ciężka praca fizyczna, więc liczba zabiegów w ciągu dnia jest ograniczona i na niej kończy się zarobek od zabiegu."
    ],
    "note": "Technik masażysta ma kod 325402. W grupie GUS 325 są też m.in. higienistki i asystentki stomatologiczne, optycy, inspektorzy BHP i część ratowników medycznych. Mediana dotyczy ich wszystkich, więc masażysta może zarabiać mniej. Zabiegów prywatnych GUS nie liczy."
  }
];
