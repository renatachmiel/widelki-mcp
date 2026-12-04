[English](README.md) | [Polski](README.pl.md)

# Widełki Płacowe MCP

Zapytaj asystenta, ile zarabia się w danym zawodzie, ile zostaje na rękę z pensji brutto albo jak wypada etat w porównaniu z ofertą B2B. Serwer liczy tak samo jak [widelkiplacowe.pl](https://widelkiplacowe.pl/).

[![CI](https://github.com/renatachmiel/widelki-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/renatachmiel/widelki-mcp/actions/workflows/ci.yml) [![Kod: MIT](https://img.shields.io/badge/kod-MIT-blue)](LICENSE) [![Wydanie](https://img.shields.io/github/v/release/renatachmiel/widelki-mcp)](https://github.com/renatachmiel/widelki-mcp/releases/latest)

## Jak podłączyć serwer

[![Add to Cursor](https://img.shields.io/badge/Add_to-Cursor-183C30)](https://cursor.com/install-mcp?name=widelki-mcp&config=eyJ1cmwiOiJodHRwczovL21jcC53aWRlbGtpcGxhY293ZS5wbC9tY3AifQ%3D%3D) [![Install in VS Code](https://img.shields.io/badge/Install_in-VS_Code-176CA4)](https://vscode.dev/redirect/mcp/install?name=widelki-mcp&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.widelkiplacowe.pl%2Fmcp%22%7D)

Adres: `https://mcp.widelkiplacowe.pl/mcp`. Połączenie przez Streamable HTTP, tylko do odczytu. Korzystasz za darmo, bez konta i klucza API.

| Aplikacja | Instrukcja |
| --- | --- |
| Cursor (ręcznie) | W `.cursor/mcp.json` w sekcji `mcpServers` dodaj `"widelki-mcp": {"url": "https://mcp.widelkiplacowe.pl/mcp"}`. Włącz serwer w ustawieniach MCP. |
| VS Code (ręcznie) | W palecie poleceń wybierz **MCP: Add Server → HTTP**, wklej adres i nadaj serwerowi nazwę `widelki-mcp`. |
| Claude Desktop | Wybierz **Settings → Connectors → Add custom connector**. Wpisz nazwę `Widełki Płacowe`, wklej adres i połącz się z serwerem. |
| Claude Code | W terminalu wpisz `claude mcp add --transport http widelki-mcp https://mcp.widelkiplacowe.pl/mcp`. Połączenie sprawdzisz poleceniem `/mcp`. |
| ChatGPT (w przeglądarce) | Jeśli masz dostęp do własnych serwerów MCP, wybierz **Plugins → + → Add custom MCP server**, wklej adres i zaznacz **No authentication**. Zainstaluj wtyczkę i wybierz ją przez `@` w rozmowie. |

Na próbę zapytaj: „Użyj Widełek Płacowych. Ile zostanie na rękę z 8 000 zł brutto na etacie w 2026 roku? Pokaż styczeń i średnią miesięczną z całego roku”. Rozwiń wywołanie narzędzia, żeby zobaczyć kwoty i ich źródło.

## Cztery narzędzia

| Narzędzie | Co robi | Przykładowe pytanie |
| --- | --- | --- |
| `szukaj_zawodu` | Znajduje zawód i zwraca jego identyfikator (`slug`) lub kod grupy GUS. | Do której grupy GUS należy programista? |
| `sprawdz_zarobki_zawodu` | Pokazuje decyle GUS, szacunki płac i – dla wybranych stanowisk – stawki z przepisów. | Jaka była mediana w znalezionym zawodzie? Jakie widełki szacujecie dla seniora w Warszawie? |
| `policz_netto` | Liczy wypłaty na etacie miesiąc po miesiącu i koszt firmy w 2026 lub 2027 roku. Działa też w drugą stronę, od styczniowej wypłaty na rękę. | Ile brutto na umowie da mi 7 000 zł na rękę w styczniu 2027 roku bez PPK? |
| `porownaj_umowy` | Porównuje etat, B2B i umowę zlecenie według stawek na 2026 rok. Liczy też, ile trzeba zafakturować na B2B, żeby zostało tyle samo co na etacie. | Porównaj 10 000 zł brutto na etacie z fakturą na 13 000 zł netto bez VAT miesięcznie. |

Przy pytaniu o zawód najpierw wywołaj `szukaj_zawodu`, a otrzymany `slug` lub `code` przekaż do `sprawdz_zarobki_zawodu`. Gdy pasują dwa stanowiska, dopytaj użytkownika, o które chodzi.

## Jak czytać i cytować wynik

Wynik znajdziesz w `result.structuredContent` oraz jako tekst JSON w `result.content[0].text`. Przy udanym wywołaniu dostaniesz m.in. metodę (`method`), opis (`explanation`), walutę (`currency`), datę sprawdzenia (`asOfDate`), możliwe kolejne pytania (`nextSteps`) i zastrzeżenie (`disclaimer`). Przy kwocie podaj okres, rodzaj kwoty (brutto, na rękę lub netto na fakturze), założenia i źródła. Jako źródło wskaż **widelkiplacowe.pl** z pełnym linkiem z pola `url`.

Przykład: dla `szukaj_zawodu` z argumentami `{"query":"programista","limit":0}` serwer zwraca `result.isError: true`. Tak wygląda całe `result.structuredContent`:

```json
{
  "error": "Wpisz w polu limit liczbę całkowitą od 1 do 15.",
  "url": "https://widelkiplacowe.pl/widelki-dla-stanowiska/?utm_source=mcp",
  "ratesYear": null,
  "source": {
    "primary": "Regulamin widełkipłacowe.pl",
    "sources": [{"name": "Regulamin widełkipłacowe.pl", "url": "https://widelkiplacowe.pl/regulamin/?utm_source=mcp", "checked": "2026-11-03"}]
  },
  "disclaimer": "Nie zwrócono wyniku ani wyliczenia. Kontakt: kontakt@widelkiplacowe.pl."
}
```

`ratesYear` to rok przepisów, a nie rok badania. Wartość `null` oznacza, że rok stawek nie ma tu zastosowania. Błąd nie oznacza zerowej pensji. Przy błędach protokołu JSON-RPC źródła znajdziesz w `error.data`.

## Skąd są dane

| Rodzaj kwoty | Źródło i ograniczenia |
| --- | --- |
| Pensje z badania (`rawDeciles2024`) | [Badanie GUS za październik 2024](https://stat.gov.pl/obszary-tematyczne/rynek-pracy/pracujacy-zatrudnieni-wynagrodzenia-koszty-pracy/struktura-wynagrodzen-wedlug-zawodow-za-pazdziernik-2024-r-,4,12.html), tablice 13 i 2, sprawdzone 2.11.2026. Decyle według zawodu dotyczą osób na pełnym etacie w podmiotach zatrudniających co najmniej 10 osób. Nie obejmują kontraktów B2B ani mikrofirm. |
| Szacunki (`decilesIndexed`, `bandEstimate`) | Kwoty z października 2024 podnosimy o wzrost przeciętnej płacy w sektorze przedsiębiorstw. W wersji 0.1.0 [wskaźnik sięga października 2026](https://stat.gov.pl/sygnalne/komunikaty-i-obwieszczenia/lista-komunikatow-i-obwieszczen/obwieszczenie-w-sprawie-przecietnego-miesiecznego-wynagrodzenia-w-sektorze-przedsiebiorstw-w-pazdzierniku-2026-r-,56,156.html); sprawdzono go 24.11.2026. Tak przeliczone kwoty nie pochodzą z nowego badania zawodów. Widełki według regionu i doświadczenia też są szacunkiem. |
| Pensje w ofertach (`cbopOffers`, jeśli są dostępne) | Zestawienia z [ofert zgłoszonych do urzędów pracy](https://oferty.praca.gov.pl/). Dane dla wersji 0.1.0 pobrano 1.12.2026. Kwota w ogłoszeniu to propozycja, nie wypłacona pensja. |
| Stawki z przepisów i wyliczenia | Tabele płac, minima ustawowe, podatki i składki mają odnośniki do aktów prawnych (Dz.U., M.P.) i źródeł ZUS. Na przykład [stawki składek społecznych ZUS](https://www.zus.pl/baza-wiedzy/skladki-wskazniki-odsetki/skladki/wysokosc-skladek-na-ubezpieczenia-spoleczne) sprawdzono 2.11.2026. Każde źródło w `source.sources` ma własną datę `checked`. |

Wyliczenia i szacunki służą do porównań. Nie są poradą podatkową ani prawną i nie przesądzają o ofercie czy wypłacie konkretnej osoby. Zobacz [metodologię](https://widelkiplacowe.pl/metodologia/).

## Limit, prywatność i status

Wysyłaj tylko potrzebne zapytania. Limit wynosi **60 żądań POST na minutę z jednego adresu IP**, liczonych osobno w każdej lokalizacji brzegowej Cloudflare. Po HTTP `429` odczekaj czas z nagłówka `Retry-After` (60 sekund).

Aplikacja nie zapisuje w logach surowych argumentów narzędzi ani treści żądań. Do wyliczenia wystarczy nazwa zawodu lub przykładowa kwota. Nie przesyłaj nazwisk, identyfikatorów ani pasków płacowych. Mechanizm limitowania używa adresu IP połączenia. Hosting i aplikacja, z której korzystasz, mogą oddzielnie przetwarzać lub rejestrować metadane żądań.

Serwer jest testowany po każdej zmianie. [Stan serwera i wersja](https://mcp.widelkiplacowe.pl/health) · [Wyniki CI](https://github.com/renatachmiel/widelki-mcp/actions). Jeśli widzisz błędną kwotę lub nie możesz podłączyć serwera, [otwórz zgłoszenie](https://github.com/renatachmiel/widelki-mcp/issues/new/choose) albo napisz na [kontakt@widelkiplacowe.pl](mailto:kontakt@widelkiplacowe.pl). Odpowiadamy zwykle w 3 dni robocze. Problemy z bezpieczeństwem [zgłaszaj prywatnie](SECURITY.md).

## Praca lokalna i aktualizacje

W katalogu głównym repozytorium wykonaj poniższe polecenia. Wersję Node.js znajdziesz w [`package.json`](package.json).

```sh
npm ci
npm test
npm run build
npm run smoke
```

`build` przygotowuje paczkę Workera bez wdrażania. `smoke` domyślnie sprawdza publiczny serwer. Aby sprawdzić lokalne zmiany, uruchom `npx wrangler dev --config mcp/wrangler.jsonc`, a w drugim terminalu `npm run smoke -- http://localhost:8787/mcp`.

Kod Workera rozwijamy tutaj, w `mcp/`. Wspólne moduły obliczeń i dane pochodzą ze strony. Automat otwiera PR z dokładną kopią zatwierdzonych plików z `src/lib/`, `src/data/` oraz `public/data/gus-2024.json` i `public/data/oferty.json`. Nie kopiuj ani nie poprawiaj tych plików ręcznie. CI sprawdza na 20 kwotach, czy wyniki zgadzają się co do grosza. Więcej: [jak pomóc w projekcie](CONTRIBUTING.md).

Wydania serwera numerujemy zgodnie z [SemVer](https://semver.org/); `0.x` to seria początkowa. Zobacz [historię zmian](CHANGELOG.md). Kod: [MIT](LICENSE). Dane opracowane przez projekt: [CC BY 4.0](LICENSE-DATA), z podaniem źródła i zachowaniem praw dostawców danych pierwotnych.

## Co jest dopiero w planie

Fazę 2 zaczęlibyśmy od osobnego repozytorium danych na CC BY 4.0. JSON API z opisem OpenAPI 3.1 powstałoby później **tylko wtedy, gdy ruch na serwerze MCP potwierdzi zapotrzebowanie**. W planach są też zgłoszenia do Official MCP Registry, Glama, mcpservers.org, cursor.directory i mcprush. Nie wysłaliśmy żadnego zgłoszenia.
