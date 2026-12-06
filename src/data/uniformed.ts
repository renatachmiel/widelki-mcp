// Generated snapshot for widelkiplacowe.pl MCP.
export interface Uniformed {
  slug: string; name: string; checked: string;
  answer: { label: string; value: string; unit: string; rows: { k: string; v: string }[] };
  start: { heading: string; lead: string; cols: string[]; rows: { label: string; values: (number | null)[]; sub?: string }[]; note: string };
  table2?: { heading: string; lead: string; th: string; col?: string; rows: { label: string; value: number }[]; note: string };
  factors: string[]; netNote: string; sources: { name: string; url: string }[]; sourcesIntro?: string; heroNote?: string;
}
export const UNIFORMED: Uniformed[] = [
  {
    "slug": "policjant",
    "name": "policjant",
    "checked": "2026-11-04",
    "answer": {
      "label": "Policjant po szkoleniu, na start",
      "value": "6676 zł",
      "unit": "brutto",
      "rows": [
        {
          "k": "W czasie szkolenia",
          "v": "6306 zł"
        },
        {
          "k": "W oddziale prewencji",
          "v": "7176 zł"
        },
        {
          "k": "Na rękę do 26 lat",
          "v": "6075 zł"
        }
      ]
    },
    "start": {
      "heading": "Pensja na start w Policji w 2026",
      "lead": "Kwoty miesięcznie, które Policja podaje kandydatom w naborze, brutto i na rękę. Bez dodatku w Warszawie i bez świadczenia mieszkaniowego.",
      "cols": [
        "Brutto"
      ],
      "rows": [
        {
          "label": "W czasie szkolenia podstawowego",
          "values": [
            6306
          ],
          "sub": "Na rękę: 5738 zł do 26 lat, 5311 zł od 26 lat"
        },
        {
          "label": "Po szkoleniu podstawowym",
          "values": [
            6676
          ],
          "sub": "Na rękę: 6075 zł do 26 lat, 5604 zł od 26 lat"
        },
        {
          "label": "Po szkoleniu, w oddziale prewencji",
          "values": [
            7176
          ],
          "sub": "Na rękę: 6530 zł do 26 lat, 5999 zł od 26 lat"
        }
      ],
      "note": "Do 26 lat na rękę zostaje więcej, bo nie płacisz podatku od dochodu (ulga dla młodych)."
    },
    "factors": [
      "Stanowisko. Każde stanowisko ma swoją grupę uposażenia, a od niej zależy pensja zasadnicza. Dzielnicowy, technik w laboratorium i komendant mają różne grupy.",
      "Stopień. Do pensji dochodzi stały dodatek za stopień, który rośnie przy awansie, na przykład z posterunkowego na sierżanta.",
      "Lata służby. Dodatek za wysługę lat rośnie z każdym rokiem, więc policjant z dwudziestoletnim stażem dostaje wyraźnie więcej niż nowy.",
      "Miejsce i rodzaj służby. W Warszawie i okolicach dochodzi dodatek stołeczny, a w oddziałach prewencji i przy niebezpiecznych zadaniach są dodatki za warunki służby.",
      "Kwota bazowa. Co roku ustawa budżetowa ustala kwotę, od której liczy się pensje w służbach. W 2026 roku wynosi ona 2259,01 zł."
    ],
    "netNote": "Policjant nie płaci składek emerytalnych i rentowych do ZUS, bo ma własny system emerytur służb mundurowych. Dlatego z tej samej kwoty brutto zostaje mu na rękę więcej niż osobie na etacie w firmie.",
    "sources": [
      {
        "name": "Komenda Powiatowa Policji w Kędzierzynie-Koźlu, „Zostań policjantem! Rekrutacja do służby w Policji trwa”, 4 sierpnia 2026",
        "url": "https://kedzierzyn-kozle.policja.gov.pl/ok/kpp-kedzierzyn-kozle/aktualnosci/180175,Zostan-policjantem-Rekrutacja-do-sluzby-w-Policji-trwa.html"
      },
      {
        "name": "Ustawa budżetowa na rok 2026 z 9 stycznia 2026, art. 9 ust. 1 pkt 2 lit. d (Dz.U. 2026 poz. 62)",
        "url": "https://eli.gov.pl/eli/DU/2026/62/ogl"
      }
    ]
  },
  {
    "slug": "strazak",
    "name": "strażak",
    "checked": "2026-11-04",
    "answer": {
      "label": "Strażak PSP na start",
      "value": "ok. 6100–6300 zł",
      "unit": "brutto",
      "rows": [
        {
          "k": "Dodatek za stopień „strażak”",
          "v": "1632 zł"
        },
        {
          "k": "Dodatek na start w służbie",
          "v": "544 zł"
        },
        {
          "k": "Kwota bazowa 2026",
          "v": "2259,01 zł"
        }
      ]
    },
    "start": {
      "heading": "Pensja na start w PSP w 2026",
      "lead": "Kwoty brutto miesięcznie dla stażysty, czyli osoby przyjętej do służby, z ogłoszeń o naborze. Komendy podają je trochę inaczej, więc pokazujemy dwa przykłady.",
      "cols": [
        "Brutto"
      ],
      "rows": [
        {
          "label": "Wschowa, ogłoszenie z marca 2026",
          "values": [
            6126
          ]
        },
        {
          "label": "Zabrze, ogłoszenie z czerwca 2026: pensja",
          "values": [
            5742
          ]
        },
        {
          "label": "Zabrze: do tego dodatek na start w służbie",
          "values": [
            544
          ]
        },
        {
          "label": "Zabrze razem",
          "values": [
            6286
          ]
        }
      ],
      "note": "Dodatek na start w służbie (544 zł) dostaje strażak w pierwszej grupie uposażenia, czyli na początku służby."
    },
    "table2": {
      "heading": "Dodatek za stopień w PSP od 1 stycznia 2026",
      "lead": "Stały dodatek doliczany do pensji co miesiąc. Rośnie z każdym awansem.",
      "th": "Stopień",
      "rows": [
        {
          "label": "Strażak",
          "value": 1632
        },
        {
          "label": "Starszy strażak",
          "value": 1652
        },
        {
          "label": "Sekcyjny",
          "value": 1692
        },
        {
          "label": "Starszy sekcyjny",
          "value": 1720
        },
        {
          "label": "Młodszy ogniomistrz",
          "value": 1748
        },
        {
          "label": "Ogniomistrz",
          "value": 1776
        },
        {
          "label": "Starszy ogniomistrz",
          "value": 1804
        },
        {
          "label": "Młodszy aspirant",
          "value": 1859
        },
        {
          "label": "Aspirant",
          "value": 1887
        },
        {
          "label": "Starszy aspirant",
          "value": 1915
        },
        {
          "label": "Aspirant sztabowy",
          "value": 1943
        },
        {
          "label": "Młodszy kapitan",
          "value": 1998
        },
        {
          "label": "Kapitan",
          "value": 2026
        },
        {
          "label": "Starszy kapitan",
          "value": 2054
        },
        {
          "label": "Młodszy brygadier",
          "value": 2082
        },
        {
          "label": "Brygadier",
          "value": 2110
        },
        {
          "label": "Starszy brygadier",
          "value": 2138
        },
        {
          "label": "Nadbrygadier",
          "value": 2288
        },
        {
          "label": "Generał brygadier",
          "value": 2438
        }
      ],
      "note": "To tylko dodatek. Całą pensję tworzy jeszcze pensja zasadnicza za stanowisko i dodatek za lata służby."
    },
    "factors": [
      "Stanowisko. Stażysta, ratownik, starszy ratownik, dowódca zastępu i dowódca zmiany mają różne grupy uposażenia, a od grupy zależy pensja zasadnicza.",
      "Stopień. Do pensji dochodzi dodatek za stopień, od 1632 zł dla strażaka do 2438 zł dla generała brygadiera.",
      "Lata służby. Dodatek za wysługę lat rośnie z każdym rokiem, więc doświadczony strażak zarabia wyraźnie więcej niż nowy.",
      "Rodzaj służby. Strażacy w jednostkach ratowniczo-gaśniczych pracują w systemie zmianowym. Za akcje i niebezpieczne zadania są dodatkowe pieniądze.",
      "Dodatki raz w roku. Po szkoleniu podstawowym dochodzą: nagroda roczna (jedna dwunasta rocznej pensji), pieniądze na wypoczynek i świadczenie mieszkaniowe."
    ],
    "netNote": "Strażak PSP nie płaci składek emerytalnych i rentowych do ZUS, bo ma własny system emerytur służb mundurowych. Dlatego z tej samej kwoty brutto zostaje mu na rękę więcej niż osobie na etacie w firmie.",
    "sources": [
      {
        "name": "Komendant Powiatowy PSP we Wschowie, ogłoszenie nr 1/2026 o naborze do służby, 2 marca 2026",
        "url": "https://www.gov.pl/attachment/0940ed14-e99d-4bb7-a062-df350a51b7f2"
      },
      {
        "name": "Komendant Miejski PSP w Zabrzu, ogłoszenie o naborze do służby, 22 czerwca 2026",
        "url": "https://www.gov.pl/attachment/8d848c58-df99-460d-9374-937d9728e682"
      },
      {
        "name": "Rozporządzenie MSWiA z 17 kwietnia 2026 zmieniające rozporządzenie w sprawie uposażenia strażaków PSP (Dz.U. 2026 poz. 552), stawki od 1 stycznia 2026",
        "url": "https://api.sejm.gov.pl/eli/acts/DU/2026/552/text.pdf"
      },
      {
        "name": "Rozporządzenie MSWiA z 24 maja 2024 zmieniające rozporządzenie w sprawie uposażenia strażaków PSP (Dz.U. 2024 poz. 803), dodatek wprowadzający do służby",
        "url": "https://eli.gov.pl/eli/DU/2024/803/ogl"
      },
      {
        "name": "Ustawa budżetowa na rok 2026 z 9 stycznia 2026, art. 9 ust. 1 pkt 2 lit. d (Dz.U. 2026 poz. 62)",
        "url": "https://eli.gov.pl/eli/DU/2026/62/ogl"
      }
    ]
  },
  {
    "slug": "zolnierz",
    "name": "żołnierz",
    "checked": "2026-12-06",
    "answer": {
      "label": "Szeregowy, uposażenie zasadnicze",
      "value": "6500 zł",
      "unit": "brutto",
      "rows": [
        {
          "k": "Na rękę od 26 lat",
          "v": "ok. 5465 zł"
        },
        {
          "k": "Na rękę do 26 lat",
          "v": "ok. 5915 zł"
        },
        {
          "k": "Generał, grupa 20, brutto",
          "v": "22 610 zł"
        }
      ]
    },
    "start": {
      "heading": "Uposażenie szeregowego w 2026",
      "lead": "Najniższa stawka żołnierza zawodowego. Brutto jest z załącznika. Na rękę liczymy od tej kwoty, bez dodatków, ze składką zdrowotną 9% i z podatkiem.",
      "cols": [
        "Brutto"
      ],
      "rows": [
        {
          "label": "Szeregowy (marynarz), grupa 0",
          "values": [
            6500
          ],
          "sub": "Na rękę: ok. 5915 zł do 26 lat, ok. 5465 zł od 26 lat"
        },
        {
          "label": "Starszy szeregowy (starszy marynarz), grupa 1",
          "values": [
            6710
          ]
        },
        {
          "label": "Starszy szeregowy specjalista, grupa 1A",
          "values": [
            7040
          ]
        }
      ],
      "note": "Do 26. roku życia uposażenie do 85 528 zł w roku jest bez podatku. Składka zdrowotna zostaje. Wyliczenie zakłada koszty 250 zł i kwotę zmniejszającą podatek 300 zł, czyli złożony PIT-2. Bez PIT-2 podatek jest wyższy o 300 zł miesięcznie."
    },
    "table2": {
      "heading": "Siatka płac żołnierzy zawodowych od 1 stycznia 2026",
      "lead": "Uposażenie zasadnicze według stopnia etatowego i grupy. Jeden stopień ma czasem kilka grup, bo o grupie decyduje stanowisko. Na rękę liczymy od samej tej kwoty.",
      "th": "Stopień i grupa",
      "col": "Uposażenie zasadnicze",
      "rows": [
        {
          "label": "Szeregowy (marynarz), grupa 0",
          "value": 6500
        },
        {
          "label": "Starszy szeregowy (starszy marynarz), grupa 1",
          "value": 6710
        },
        {
          "label": "Starszy szeregowy specjalista (starszy marynarz specjalista), grupa 1A",
          "value": 7040
        },
        {
          "label": "Kapral (mat), grupa 2",
          "value": 7470
        },
        {
          "label": "Starszy kapral (starszy mat), grupa 3",
          "value": 7570
        },
        {
          "label": "Plutonowy (bosmanmat), grupa 4",
          "value": 7690
        },
        {
          "label": "Sierżant (bosman), grupa 5",
          "value": 7790
        },
        {
          "label": "Starszy sierżant (starszy bosman), grupa 6",
          "value": 7900
        },
        {
          "label": "Młodszy chorąży (młodszy chorąży marynarki), grupa 7",
          "value": 8000
        },
        {
          "label": "Chorąży (chorąży marynarki), grupa 8",
          "value": 8440
        },
        {
          "label": "Starszy chorąży (starszy chorąży marynarki), grupa 9",
          "value": 8550
        },
        {
          "label": "Starszy chorąży sztabowy (starszy chorąży sztabowy marynarki), grupa 10",
          "value": 8650
        },
        {
          "label": "Podporucznik (podporucznik marynarki), grupa 11",
          "value": 9090
        },
        {
          "label": "Porucznik (porucznik marynarki), grupa 12",
          "value": 9200
        },
        {
          "label": "Porucznik (porucznik marynarki), grupa 12A",
          "value": 9300
        },
        {
          "label": "Kapitan (kapitan marynarki), grupa 13",
          "value": 9410
        },
        {
          "label": "Kapitan (kapitan marynarki), grupa 13A",
          "value": 9520
        },
        {
          "label": "Kapitan (kapitan marynarki), grupa 13B",
          "value": 9630
        },
        {
          "label": "Major (komandor podporucznik), grupa 14",
          "value": 9850
        },
        {
          "label": "Major (komandor podporucznik), grupa 14A",
          "value": 9950
        },
        {
          "label": "Major (komandor podporucznik), grupa 14B",
          "value": 10170
        },
        {
          "label": "Major (komandor podporucznik), grupa 14C",
          "value": 10380
        },
        {
          "label": "Podpułkownik (komandor porucznik), grupa 15",
          "value": 10820
        },
        {
          "label": "Podpułkownik (komandor porucznik), grupa 15A",
          "value": 11030
        },
        {
          "label": "Podpułkownik (komandor porucznik), grupa 15B",
          "value": 11250
        },
        {
          "label": "Podpułkownik (komandor porucznik), grupa 15C",
          "value": 11790
        },
        {
          "label": "Pułkownik (komandor), grupa 16",
          "value": 12550
        },
        {
          "label": "Pułkownik (komandor), grupa 16A",
          "value": 13090
        },
        {
          "label": "Pułkownik (komandor), grupa 16B",
          "value": 13630
        },
        {
          "label": "Pułkownik (komandor), grupa 16C",
          "value": 14280
        },
        {
          "label": "Generał brygady (kontradmirał), grupa 17",
          "value": 15250
        },
        {
          "label": "Generał brygady (kontradmirał), grupa 17A",
          "value": 15690
        },
        {
          "label": "Generał brygady (kontradmirał), grupa 17B",
          "value": 16220
        },
        {
          "label": "Generał dywizji (wiceadmirał), grupa 18",
          "value": 16870
        },
        {
          "label": "Generał dywizji (wiceadmirał), grupa 18A",
          "value": 17420
        },
        {
          "label": "Generał dywizji (wiceadmirał), grupa 18B",
          "value": 18070
        },
        {
          "label": "Generał broni (admirał floty), grupa 19",
          "value": 18820
        },
        {
          "label": "Generał broni (admirał floty), grupa 19A",
          "value": 19470
        },
        {
          "label": "Generał broni (admirał floty), grupa 19B",
          "value": 20120
        },
        {
          "label": "Generał (admirał), grupa 20",
          "value": 22610
        }
      ],
      "note": "Podstawa: załącznik do rozporządzenia MON z 20 lutego 2026 r. (Dz.U. 2026 poz. 212). Stawki od 1 stycznia 2026. To podstawa miesięczna, bez dodatku specjalnego, służbowego, za długoletnią służbę, motywacyjnego i kompensacyjnego. Na rękę jest dla osoby od 26. roku życia, średnio w miesiącu, przy kosztach 250 zł i kwocie zmniejszającej podatek 300 zł. Gdy w ciągu roku wchodzi stawka 32%, miesiące nie są równe. Żołnierz terytorialnej służby wojskowej dostaje stawkę za dzień, z innego rozporządzenia."
    },
    "factors": [
      "Grupa uposażenia. Stopień etatowy ma jedną albo kilka grup. Szeregowy ma grupę 0, kapitan grupę 13, 13A albo 13B. W tabeli jest stawka grupy przypisanej do stanowiska.",
      "Dodatki. Do podstawy dochodzą dodatek specjalny, służbowy, za długoletnią służbę wojskową, motywacyjny i kompensacyjny. Ich kwot w tej tabeli nie ma.",
      "Wiek. Przed 26. urodzinami uposażenie do limitu 85 528 zł w roku jest bez podatku. Składka zdrowotna i tak schodzi z wypłaty.",
      "Rodzaj służby. Tabela jest dla żołnierza zawodowego i stawki miesięcznej. Terytorialna służba wojskowa ma osobną stawkę za dzień służby."
    ],
    "netNote": "Z uposażenia żołnierza zawodowego nie schodzą składki emerytalna i rentowa do ZUS. Ma zaopatrzenie emerytalne wojska. Schodzi składka zdrowotna, 9% uposażenia, i zaliczka na podatek. Koszty uzyskania bierzemy 250 zł miesięcznie, a podatek zmniejszamy o 300 zł, tak jak po złożeniu PIT-2. Liczymy samo uposażenie zasadnicze. Dodatki zwiększają wypłatę i podstawę składki. Przy szeregowym podatek 32% w ciągu roku nie wchodzi, więc kwota na rękę jest taka sama w każdym miesiącu.",
    "sources": [
      {
        "name": "Rozporządzenie MON z 20 lutego 2026 r. w sprawie stawek uposażenia zasadniczego żołnierzy zawodowych (Dz.U. 2026 poz. 212). Stawki z załącznika stosuje się od 1 stycznia 2026, rozporządzenie weszło w życie 26 lutego 2026.",
        "url": "https://eli.gov.pl/eli/DU/2026/212/ogl"
      },
      {
        "name": "Rozporządzenie MON z 17 maja 2022 r. w sprawie określenia grup uposażenia (Dz.U. 2022 poz. 1090). Załącznik łączy stopień etatowy z grupą.",
        "url": "https://eli.gov.pl/eli/DU/2022/1090/ogl"
      },
      {
        "name": "Ustawa z 11 marca 2022 r. o obronie Ojczyzny, tekst jednolity Dz.U. 2025 poz. 825, art. 431, art. 437 i art. 439.",
        "url": "https://eli.gov.pl/eli/DU/2025/825/ogl"
      },
      {
        "name": "Ustawa o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych, tekst jednolity Dz.U. 2025 poz. 1461, art. 66 ust. 1 pkt 5, art. 79 ust. 1, art. 81 ust. 3 i art. 85 ust. 1. Składka wynosi 9% uposażenia i jest pobierana z dochodu.",
        "url": "https://eli.gov.pl/eli/DU/2025/1461/ogl"
      },
      {
        "name": "Ustawa o podatku dochodowym od osób fizycznych, tekst jednolity Dz.U. 2026 poz. 592. Koszty 250 zł miesięcznie (art. 22 ust. 2 pkt 1), skala 12% i 32% oraz próg 120 000 zł (art. 27 ust. 1), ulga dla młodych do 85 528 zł (art. 21 ust. 1 pkt 148), kwota zmniejszająca 300 zł miesięcznie po PIT-2.",
        "url": "https://eli.gov.pl/eli/DU/2026/592/ogl"
      },
      {
        "name": "Ustawa o systemie ubezpieczeń społecznych, tekst jednolity Dz.U. 2026 poz. 1474, art. 6 ust. 1 i art. 8 ust. 15. Żołnierz zawodowy jest osobą w stosunku służby. Obowiązkowe składki emerytalna i rentowa obejmują żołnierzy niezawodowych, nie zawodowych.",
        "url": "https://eli.gov.pl/eli/DU/2026/1474/ogl"
      }
    ],
    "sourcesIntro": "Nie podajemy tu mediany jak przy innych zawodach. Badanie płac GUS, na którym liczymy pozostałe strony, nie obejmuje żołnierzy. Dlatego pokazujemy stawki z rozporządzeń MON.",
    "heroNote": "Kwoty brutto z rozporządzeń MON. Kwota na rękę to szacunek od samego uposażenia zasadniczego."
  },
  {
    "slug": "straznik-graniczny",
    "name": "strażnik graniczny",
    "checked": "2026-12-06",
    "answer": {
      "label": "Strażnik graniczny, służba stała",
      "value": "4400 zł",
      "unit": "brutto",
      "rows": [
        {
          "k": "Na rękę, służba stała",
          "v": "3806 zł"
        },
        {
          "k": "Służba przygotowawcza, brutto",
          "v": "4260 zł"
        },
        {
          "k": "Na rękę w przygotowawczej",
          "v": "3695,60 zł"
        }
      ]
    },
    "start": {
      "heading": "Uposażenie strażnika granicznego w 2026",
      "lead": "Grupa 02 to stanowisko strażnika granicznego. Kursant ma grupę 01. Służba kandydacka dostaje 13% najniższej stawki.",
      "cols": [
        "Brutto"
      ],
      "rows": [
        {
          "label": "Strażnik graniczny, służba stała, grupa 02",
          "values": [
            4400
          ]
        },
        {
          "label": "Strażnik graniczny, służba przygotowawcza i kontraktowa, grupa 02",
          "values": [
            4260
          ]
        },
        {
          "label": "Kursant, grupa 01",
          "values": [
            4210
          ]
        },
        {
          "label": "Służba kandydacka",
          "values": [
            547.3
          ],
          "sub": "13% najniższej stawki po zaokrągleniu, czyli grupy 01"
        }
      ],
      "note": "Na rękę jest dla osoby od 26. roku życia, ze składką zdrowotną 9% i z podatkiem. Koszty uzyskania bierzemy 250 zł, a podatek zmniejszamy o 300 zł, tak jak po złożeniu PIT-2. Przy służbie kandydackiej podajemy samo brutto."
    },
    "table2": {
      "heading": "Siatka płac Straży Granicznej od 1 stycznia 2026",
      "lead": "Uposażenie zasadnicze służby stałej, kategoria I. Bez wzrostu za wysługę lat.",
      "th": "Grupa",
      "col": "Uposażenie zasadnicze",
      "rows": [
        {
          "label": "Grupa 01, kursant",
          "value": 4210
        },
        {
          "label": "Grupa 02, strażnik graniczny",
          "value": 4400
        },
        {
          "label": "Grupa 03",
          "value": 4520
        },
        {
          "label": "Grupa 04",
          "value": 4580
        },
        {
          "label": "Grupa 05",
          "value": 4780
        },
        {
          "label": "Grupa 06",
          "value": 4860
        },
        {
          "label": "Grupa 07",
          "value": 5060
        },
        {
          "label": "Grupa 08",
          "value": 5130
        },
        {
          "label": "Grupa 09",
          "value": 5240
        },
        {
          "label": "Grupa 10",
          "value": 5310
        },
        {
          "label": "Grupa 11",
          "value": 5420
        },
        {
          "label": "Grupa 12",
          "value": 5500
        },
        {
          "label": "Grupa 13",
          "value": 5930
        },
        {
          "label": "Grupa 14",
          "value": 6010
        },
        {
          "label": "Grupa 15",
          "value": 6580
        },
        {
          "label": "Grupa 16",
          "value": 7260
        },
        {
          "label": "Grupa 17",
          "value": 7930
        },
        {
          "label": "Grupa 18",
          "value": 11550
        },
        {
          "label": "Grupa 19",
          "value": 12900
        }
      ],
      "note": "Podstawa: załącznik nr 1 do rozporządzenia MSWiA z 20 października 2025 r. (Dz.U. 2025 poz. 1455) oraz kwota bazowa 2259,01 zł z ustawy budżetowej na 2026 rok (Dz.U. 2026 poz. 62, art. 9 ust. 1 pkt 2 lit. d). Iloczyn zaokrąglamy do pełnych 10 zł: końcówka od 5 zł w górę, poniżej 5 zł w dół. Na rękę liczymy średnio w miesiącu, od 26. roku życia, przy kosztach 250 zł i kwocie zmniejszającej podatek 300 zł. Gdy w ciągu roku wchodzi stawka 32%, miesiące nie są równe."
    },
    "factors": [
      "Grupa uposażenia. Stanowisko ma grupę od 01 do 19. Strażnik graniczny ma grupę 02, kursant grupę 01. Wyższa grupa ma wyższy mnożnik.",
      "Kategoria. Służba stała dostaje kategorię I. Służba przygotowawcza i kontraktowa dostaje kategorię II. Grupy 18 i 19 mają tylko kategorię I.",
      "Wysługa lat. Uposażenie zasadnicze rośnie z latami służby według art. 106 ust. 1 ustawy o Straży Granicznej. W tabeli jest stawka bez tego wzrostu.",
      "Dodatki. Każdy funkcjonariusz dostaje dodatek za stopień oraz dodatek służbowy albo funkcyjny (art. 108 ust. 1 ustawy o Straży Granicznej). W tej tabeli ich nie ma.",
      "Wiek. Przed 26. urodzinami uposażenie do 85 528 zł w roku jest bez podatku. Składka zdrowotna zostaje."
    ],
    "netNote": "Z uposażenia funkcjonariusza Straży Granicznej nie schodzą składki emerytalna i rentowa do ZUS. Ma zaopatrzenie emerytalne służb mundurowych. Schodzi składka zdrowotna, 9% uposażenia, i zaliczka na podatek. Koszty uzyskania bierzemy 250 zł miesięcznie, a podatek zmniejszamy o 300 zł, tak jak po złożeniu PIT-2. Liczymy samo uposażenie zasadnicze, bez wysługi lat i bez dodatków.",
    "sources": [
      {
        "name": "Rozporządzenie MSWiA z 20 października 2025 r. w sprawie uposażenia zasadniczego funkcjonariuszy Straży Granicznej (Dz.U. 2025 poz. 1455). Ogłoszone 23 października 2025, weszło w życie 24 października 2025. Załącznik nr 1: mnożniki. § 3 ust. 1: zaokrąglenie do 10 zł. § 4: kategoria I dla służby stałej, II dla przygotowawczej i kontraktowej, 13% najniższej stawki dla służby kandydackiej.",
        "url": "https://eli.gov.pl/eli/DU/2025/1455/ogl"
      },
      {
        "name": "Rozporządzenie MSWiA z 24 września 2026 r. zmieniające rozporządzenie w sprawie uposażenia zasadniczego funkcjonariuszy Straży Granicznej (Dz.U. 2026 poz. 1264). Od 1 października 2026 zmienia załącznik nr 2, czyli przypisanie stanowisk do grup. Mnożników nie zmienia. Strażnik graniczny w Komendzie Głównej doszedł w grupie 02.",
        "url": "https://eli.gov.pl/eli/DU/2026/1264/ogl"
      },
      {
        "name": "Ustawa z 12 października 1990 r. o Straży Granicznej, tekst jednolity Dz.U. 2026 poz. 367, art. 103 ust. 3 (kwota bazowa), art. 105 (grupa i kategoria), art. 106 ust. 1 (wzrost uposażenia zasadniczego z wysługą lat) i art. 108 ust. 1 (dodatek za stopień oraz dodatek służbowy albo funkcyjny).",
        "url": "https://eli.gov.pl/eli/DU/2026/367/ogl"
      },
      {
        "name": "Ustawa budżetowa na rok 2026 z 9 stycznia 2026, art. 9 ust. 1 pkt 2 lit. d (Dz.U. 2026 poz. 62)",
        "url": "https://eli.gov.pl/eli/DU/2026/62/ogl"
      },
      {
        "name": "Ustawa o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych, tekst jednolity Dz.U. 2025 poz. 1461, art. 66 ust. 1 pkt 10, art. 79 ust. 1, art. 81 ust. 3 i art. 85 ust. 1. Funkcjonariusz Straży Granicznej podlega ubezpieczeniu zdrowotnemu. Składka wynosi 9% uposażenia i jest pobierana z dochodu.",
        "url": "https://eli.gov.pl/eli/DU/2025/1461/ogl"
      },
      {
        "name": "Ustawa o podatku dochodowym od osób fizycznych, tekst jednolity Dz.U. 2026 poz. 592. Koszty 250 zł miesięcznie (art. 22 ust. 2 pkt 1), skala 12% i 32% oraz próg 120 000 zł (art. 27 ust. 1), ulga dla młodych do 85 528 zł (art. 21 ust. 1 pkt 148), kwota zmniejszająca 300 zł miesięcznie po PIT-2.",
        "url": "https://eli.gov.pl/eli/DU/2026/592/ogl"
      },
      {
        "name": "Ustawa o systemie ubezpieczeń społecznych, tekst jednolity Dz.U. 2026 poz. 1474, art. 6 ust. 1 i art. 8 ust. 15 pkt 3. Funkcjonariusz Straży Granicznej jest osobą w stosunku służby. Obowiązkowe składki emerytalna i rentowa go nie obejmują.",
        "url": "https://eli.gov.pl/eli/DU/2026/1474/ogl"
      }
    ],
    "sourcesIntro": "Nie podajemy tu mediany jak przy innych zawodach. Badanie płac GUS, na którym liczymy pozostałe strony, nie obejmuje funkcjonariuszy Straży Granicznej. Dlatego pokazujemy stawki z rozporządzenia MSWiA.",
    "heroNote": "Kwoty brutto to mnożnik grupy razy kwota bazowa 2259,01 zł, zaokrąglone do 10 zł. Kwota na rękę to szacunek od samego uposażenia zasadniczego."
  }
];
