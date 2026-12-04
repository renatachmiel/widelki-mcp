// Tool schemas, read-only annotations and dispatch for the Polish wire contract.

import { INDEX, periodGen } from '../../src/lib/pay.ts';
import { ERROR_DISCLAIMER, ToolInputError, serviceProvenance, type ToolName } from './envelope.ts';
import { searchOccupations, getOccupationSalaries } from './occupations.ts';
import { calculateNetPay, calculatorErrorProvenance, compareContracts } from './calculators.ts';

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    title: string;
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const currentIndexLabel = periodGen(INDEX.to.period);

export const TOOLS: McpToolDefinition[] = [
  {
    name: 'szukaj_zawodu',
    title: 'Wyszukaj zawód i kod grupy GUS',
    description:
      'Zamienia polską lub angielską nazwę stanowiska (np. „programista”, „główna księgowa”, „lekarz weterynarii”, „kierowca tira”, „pielęgniarka”) na kanoniczny slug zawodu i trzycyfrowy kod grupy zawodów GUS (KZiS). Zawsze wywołaj to narzędzie przed sprawdz_zarobki_zawodu, żeby nie zgadywać identyfikatorów.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Nazwa zawodu, stanowiska lub kod grupy GUS, np. „programista”, „główna księgowa”, „magazynier”, „senior java Warszawa”.',
          minLength: 1,
          maxLength: 160,
        },
        limit: {
          type: 'integer',
          description: 'Maksymalna liczba zwracanych dopasowań (od 1 do 15, domyślnie 5).',
          minimum: 1,
          maximum: 15,
          default: 5,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      title: 'Wyszukaj zawód i kod grupy GUS',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'sprawdz_zarobki_zawodu',
    title: 'Sprawdź pensje i decyle GUS dla zawodu',
    description:
      `Zwraca dane o pensjach w zawodzie: surowe decyle od D1 do D9 z badania GUS za październik 2024 r. (obserwacja), szacunek po przeliczeniu wskaźnikiem płac GUS do ${currentIndexLabel} (szacunek), kwotę na rękę i koszt firmy przy medianie, szacunkowe widełki dla poziomu doświadczenia i województwa, ustawowe minimum lub stawki z przepisów dla służb i urzędów (przepis), pole method, źródła z datą oraz link do widelkiplacowe.pl z utm_source=mcp. Wymaga parametru slug albo code z narzędzia szukaj_zawodu.`,
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description: 'Kanoniczny slug zawodu z wyniku szukaj_zawodu, np. „programista”, „ksiegowa”, „pielegniarka”, „nauczyciel”, „policjant”, „sedzia”.',
        },
        code: {
          type: 'string',
          description: 'Kod grupy zawodów GUS (KZiS) z wyniku szukaj_zawodu, np. „251”, „241”, „331”, „222”.',
        },
        level: {
          type: 'string',
          enum: ['typowy', 'junior', 'mid', 'senior', 'lead'],
          description: 'Poziom doświadczenia do szacunku widełek (domyślnie „typowy”).',
          default: 'typowy',
        },
        region: {
          type: 'string',
          description: 'Region Polski z bazy GUS: „polska”, „warszawa”, „mazowieckie-reg” lub nazwa województwa (np. „małopolskie”, „dolnośląskie”, „śląskie”, „pomorskie”). Domyślnie „polska”.',
          default: 'polska',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Sprawdź pensje i decyle GUS dla zawodu',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'policz_netto',
    title: 'Policz pensję brutto i na rękę na umowie o pracę (2026 i 2027)',
    description:
      'Liczy pensję na umowie o pracę w Polsce na rok 2026 lub 2027 (brutto na rękę oraz odwrotnie: z kwoty na rękę ze stycznia na brutto) tym samym kodem co widelkiplacowe.pl. Zwraca średnią miesięczną wypłatę, wszystkie 12 miesięcy (próg PIT 120 000 zł i limit 30-krotności ZUS), składki ZUS, zdrowotną, zaliczkę PIT, PPK, ulgę dla młodych, łączny koszt firmy, status skali PIT 2027, źródła prawne oraz link z utm_source=mcp.',
    inputSchema: {
      type: 'object',
      properties: {
        amount: {
          type: 'number',
          description: 'Miesięczna kwota w PLN (od 1 do 1 000 000).',
          minimum: 1,
          maximum: 1000000,
        },
        mode: {
          type: 'string',
          enum: ['brutto', 'netto'],
          description: 'Czy podana kwota to pensja brutto na umowie ("brutto"), czy wypłata na rękę ze stycznia ("netto"). Domyślnie "brutto".',
          default: 'brutto',
        },
        year: {
          type: 'integer',
          enum: [2026, 2027],
          description: 'Rok stawek podatkowych i składkowych (2026 lub 2027; gdy pominięty, serwer wybiera bieżący rok kalendarzowy).',
        },
        ppk: {
          type: 'boolean',
          description: 'Uczestnictwo w PPK (wpłata pracownika 2%, wpłata firmy 1,5%). Domyślnie false.',
          default: false,
        },
        under26: {
          type: 'boolean',
          description: 'Ulga dla młodych do 26. roku życia (zwolnienie z PIT do 85 528 zł przychodu w roku). Domyślnie false.',
          default: false,
        },
        kupPodwyzszone: {
          type: 'boolean',
          description: 'Podwyższone koszty uzyskania przychodu 300 zł miesięcznie (dojazd z innej miejscowości) zamiast 250 zł. Domyślnie false.',
          default: false,
        },
      },
      required: ['amount'],
      additionalProperties: false,
    },
    annotations: {
      title: 'Policz pensję brutto i na rękę na umowie o pracę (2026 i 2027)',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
  {
    name: 'porownaj_umowy',
    title: 'Porównaj umowę o pracę, B2B i umowę zlecenie',
    description:
      'Porównuje wypłatę na rękę i koszty dla umowy o pracę (UoP), działalności gospodarczej (B2B: ryczałt, liniowy 19%, skala 12% i 32%; pełny ZUS, preferencyjny ZUS, ulga na start; koszty i dni bez faktury) oraz umowy zlecenia. Wylicza stawkę równoważną B2B (break-even) i pozwala porównać dwie konkretne oferty (np. gross na etacie wobec b2bRate netto na fakturze). Zawsze zawiera stałe pole disclaimer (wyliczenie, nie porada podatkowa).',
    inputSchema: {
      type: 'object',
      properties: {
        gross: {
          type: 'number',
          description: 'Miesięczna pensja brutto na umowie o pracę w PLN (wymagane, jeśli nie podano uopNet).',
          minimum: 1,
          maximum: 1000000,
        },
        uopNet: {
          type: 'number',
          description: 'Miesięczna wypłata na rękę na etacie ze stycznia w PLN (alternatywa dla gross).',
          minimum: 1,
          maximum: 700000,
        },
        b2bRate: {
          type: 'number',
          description: 'Opcjonalna konkretna miesięczna stawka netto na fakturze B2B (bez VAT) do bezpośredniego porównania dwóch ofert.',
          minimum: 1,
          maximum: 1000000,
        },
        zlecenieGross: {
          type: 'number',
          description: 'Opcjonalna kwota brutto na umowie zleceniu (domyślnie równa gross z etatu).',
          minimum: 1,
          maximum: 1000000,
        },
        ppk: {
          type: 'boolean',
          description: 'PPK na umowie o pracę (domyślnie false).',
          default: false,
        },
        under26: {
          type: 'boolean',
          description: 'Ulga dla młodych do 26. roku życia na etacie (domyślnie false).',
          default: false,
        },
        kupPodwyzszone: {
          type: 'boolean',
          description: 'Podwyższone koszty uzyskania przychodu 300 zł na etacie (domyślnie false).',
          default: false,
        },
        b2bForm: {
          type: 'string',
          enum: ['ryczalt', 'liniowy', 'skala'],
          description: 'Forma opodatkowania na B2B: "ryczalt", "liniowy" (19%) lub "skala" (12% i 32%). Domyślnie "ryczalt".',
          default: 'ryczalt',
        },
        b2bRyczaltRate: {
          type: 'number',
          description: 'Ustawowa stawka ryczałtu na B2B jako ułamek (np. 0.085, 0.12, 0.14, 0.15, 0.17). Domyślnie 0.12.',
          default: 0.12,
        },
        b2bZus: {
          type: 'string',
          enum: ['full', 'pref', 'start'],
          description: 'Składki ZUS na B2B: "full" (pełny ZUS), "pref" (preferencyjny ZUS przez 24 mies.) lub "start" (ulga na start przez 6 mies.). Domyślnie "full".',
          default: 'full',
        },
        b2bSick: {
          type: 'boolean',
          description: 'Dobrowolna składka chorobowa na B2B (domyślnie true).',
          default: true,
        },
        b2bCosts: {
          type: 'number',
          description: 'Miesięczne koszty prowadzenia firmy na B2B bez VAT w PLN (domyślnie 300).',
          minimum: 0,
          maximum: 500000,
          default: 300,
        },
        b2bUnpaidDays: {
          type: 'integer',
          description: 'Liczba dni roboczych w roku bez faktury na B2B, np. urlop i święta (domyślnie 28: 20 dni urlopu + 8 świąt w dni robocze 2026 r.). Wpisz 0 przy płatnym urlopie na B2B.',
          minimum: 0,
          maximum: 261,
          default: 28,
        },
        zlecenieSick: {
          type: 'boolean',
          description: 'Dobrowolna składka chorobowa na umowie zleceniu (domyślnie false).',
          default: false,
        },
        zleceniePit2: {
          type: 'boolean',
          description: 'Złożony PIT-2 na umowie zleceniu (300 zł mniej zaliczki PIT miesięcznie, domyślnie true).',
          default: true,
        },
        zlecenieStudent: {
          type: 'boolean',
          description: 'Uczeń lub student do 26. roku życia na umowie zleceniu (brak ZUS i PIT, domyślnie false).',
          default: false,
        },
        zlecenieUnder26: {
          type: 'boolean',
          description: 'Ulga dla młodych do 26. roku życia na umowie zleceniu bez statusu ucznia lub studenta (domyślnie dziedziczy parametr under26).',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Porównaj umowę o pracę, B2B i umowę zlecenie',
      ...READ_ONLY_ANNOTATIONS,
    },
  },
];

export interface CallToolOutcome {
  content: { type: 'text'; text: string }[];
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}

const handlers = {
  szukaj_zawodu: searchOccupations,
  sprawdz_zarobki_zawodu: getOccupationSalaries,
  policz_netto: calculateNetPay,
  porownaj_umowy: compareContracts,
} satisfies Record<ToolName, unknown>;

function isToolName(name: string): name is ToolName {
  return Object.hasOwn(handlers, name);
}

function toolResult(payload: Record<string, unknown>): CallToolOutcome {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }], structuredContent: payload };
}

export function toolInputFailure(name: string, args: unknown, error: string): CallToolOutcome {
  const context = name === 'policz_netto' || name === 'porownaj_umowy'
    ? calculatorErrorProvenance(name, args)
    : serviceProvenance('/widelki-dla-stanowiska/');
  return { ...toolResult({ error, ...context, disclaimer: ERROR_DISCLAIMER }), isError: true };
}

export function callMcpTool(name: string, rawArgs: unknown): CallToolOutcome {
  if (!isToolName(name)) {
    throw Object.assign(new Error(`Nieznane narzędzie: ${name}`), { code: -32602 });
  }
  if (rawArgs !== undefined && (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs))) {
    throw new ToolInputError('Argumenty wywołania narzędzia muszą być obiektem JSON.');
  }
  const args = (rawArgs ?? {}) as Record<string, unknown>;

  return toolResult({ ...handlers[name](args) });
}
