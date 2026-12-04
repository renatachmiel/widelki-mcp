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
  }
];
