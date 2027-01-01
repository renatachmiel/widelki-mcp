[English](README.md) | [Polski](README.pl.md)

# Widełki Płacowe – Polish salary data and net pay calculator

Zapytaj asystenta, ile zarabia się w danym zawodzie, ile zostaje na rękę z pensji brutto albo jak wypada etat w porównaniu z ofertą B2B. Serwer liczy tak samo jak [widelkiplacowe.pl](https://widelkiplacowe.pl/).

[![CI](https://github.com/renatachmiel/widelki-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/renatachmiel/widelki-mcp/actions/workflows/ci.yml) [![Kod: MIT](https://img.shields.io/badge/kod-MIT-blue)](LICENSE) [![Wydanie](https://img.shields.io/github/v/release/renatachmiel/widelki-mcp)](https://github.com/renatachmiel/widelki-mcp/releases/latest)

## Sprawdź serwer w Glamie

Narzędzia i ocenę jakości zobaczysz na [Glamie](https://glama.ai/mcp/connectors/pl.widelkiplacowe/kalkulatory-plac). Serwer możesz też wypróbować online w [MCP Inspector](https://glama.ai/mcp/inspector).

## Jak podłączyć serwer

[![Add to Grok Build](https://img.shields.io/badge/Add_to-Grok_Build-183C30)](https://cursor.com/install-mcp?name=widelki-mcp&config=eyJ1cmwiOiJodHRwczovL21jcC53aWRlbGtpcGxhY293ZS5wbC9tY3AifQ%3D%3D) [![Install in VS Code](https://img.shields.io/badge/Install_in-VS_Code-176CA4)](https://vscode.dev/redirect/mcp/install?name=widelki-mcp&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.widelkiplacowe.pl%2Fmcp%22%7D)

Adres: `https://mcp.widelkiplacowe.pl/mcp`. Połączenie przez Streamable HTTP, tylko do odczytu. Korzystasz za darmo, bez konta i klucza API.

| Aplikacja | Instrukcja |
| --- | --- |
| Grok Build, dawniej Cursor (na komputerze) | Kliknij przycisk powyżej albo w `.cursor/mcp.json` w sekcji `mcpServers` dodaj `"widelki-mcp": {"url": "https://mcp.widelkiplacowe.pl/mcp"}` (Grok Build nadal używa tej ścieżki). Serwer włączysz i wyłączysz w **Customize → MCPs**. |
| Grok Build (w terminalu) | Wpisz `grok mcp add --transport http widelki-mcp https://mcp.widelkiplacowe.pl/mcp`. Połączenie sprawdzisz poleceniem `grok mcp doctor widelki-mcp`. |
| VS Code (ręcznie) | W palecie poleceń wybierz **MCP: Add Server → HTTP**, wklej adres i nadaj serwerowi nazwę `widelki-mcp`. |
| Claude (w przeglądarce i na komputerze) | Otwórz [Widełki Płacowe w katalogu Claude](https://claude.ai/directory/widelki-placowe) i połącz. Jeśli wolisz dodać serwer ręcznie, otwórz [**Customize → Connectors**](https://claude.ai/customize/connectors), wybierz **Add → Add custom connector**, wklej adres i wpisz nazwę `Widełki Płacowe`. |
| Claude Code | Jeśli logujesz się kontem claude.ai, połącz serwer w [katalogu Claude](https://claude.ai/directory/widelki-placowe), a pojawi się też w Claude Code. W innym przypadku wpisz w terminalu `claude mcp add --transport http widelki-mcp https://mcp.widelkiplacowe.pl/mcp`. Połączenie sprawdzisz poleceniem `/mcp`. |
| ChatGPT (w przeglądarce) | Zainstaluj [wtyczkę Widełki Płacowe](https://chatgpt.com/plugins/plugin_asdk_app_6b1412d2a4388191b75acb2408c97eac) i wybierz ją przez `@` w rozmowie. Jeśli wolisz dodać serwer ręcznie i masz dostęp do własnych serwerów MCP, wybierz **Plugins → + → Add custom MCP server**, wklej adres i zaznacz **No authentication**. |

Na próbę zapytaj: „Użyj Widełek Płacowych. Ile zostanie na rękę z 8 000 zł brutto na etacie w 2027 roku? Pokaż styczeń i średnią miesięczną z całego roku”. Rozwiń wywołanie narzędzia, żeby zobaczyć kwoty i ich źródło.

## Jedenaście narzędzi

Od wersji 0.2.0 nazwy narzędzi, parametry, opisy i komunikaty serwera są po angielsku. Zawodów nadal możesz szukać po polsku i angielsku, np. wpisując `programista` albo `software engineer`. Nazwy zawodów i źródeł zostają w oryginale.

| Narzędzie | Co robi | Przykładowe pytanie |
| --- | --- | --- |
| `find_occupation` | Znajduje zawód i zwraca jego identyfikator (`slug`) lub kod grupy GUS. | Do której grupy GUS należy programista? |
| `get_occupation_salary` | Pokazuje decyle GUS, szacunki płac i – dla wybranych stanowisk – stawki z przepisów. | Jaka była mediana w znalezionym zawodzie? Jakie widełki szacujecie dla seniora w Warszawie? |
| `calculate_net_pay` | Liczy wypłaty na etacie miesiąc po miesiącu i koszt firmy w 2027 roku. Działa też w drugą stronę, od styczniowej wypłaty na rękę. | Ile brutto na umowie da mi 7 000 zł na rękę w styczniu 2027 roku bez PPK? |
| `compare_contracts` | Porównuje etat, B2B i umowę zlecenie według stawek na 2027 rok. Liczy też, ile trzeba zafakturować na B2B, żeby zostało tyle samo co na etacie (`year` przyjmuje też 2026). | Porównaj 10 000 zł brutto na etacie z fakturą na 13 000 zł netto bez VAT miesięcznie. |
| `calculate_sick_pay` | Liczy wynagrodzenie chorobowe i wypłatę na rękę w miesiącu z L4. | Ile mniej dostanę na rękę po 10 dniach L4 przy 6 000 zł brutto? |
| `calculate_maternity_pay` | Liczy miesięczny zasiłek macierzyński i rodzicielski w obu wariantach. | Ile wyniesie macierzyński przy 6 000 zł brutto? |
| `calculate_annual_leave` | Podaje wymiar urlopu i ekwiwalent za niewykorzystane dni. | Ile dostanę za 10 dni niewykorzystanego urlopu przy 6 000 zł brutto? |
| `calculate_notice_period` | Podaje okres wypowiedzenia i ostatni dzień umowy. | Pracuję od 1 stycznia 2024 r., wypowiedzenie dałem 11 stycznia 2027 r. Kiedy kończy się umowa? |
| `calculate_severance` | Liczy odprawę przy zwolnieniu albo emerytalną, brutto i na rękę. | Jaka odprawa należy się po 5 latach przy 8 000 zł brutto, gdy firma likwiduje stanowisko? |
| `calculate_overtime` | Liczy nadgodziny i dodatek nocny w wybranym miesiącu. | Ile dostanę za 10 nadgodzin w listopadzie 2027 r. przy 6 000 zł brutto? |
| `adjust_pay_for_inflation` | Pokazuje, ile dawna pensja powinna wynosić dziś według cen i płac z GUS. | Od 2020 roku zarabiam 6 000 zł brutto. Ile to powinno być teraz? |

Przy pytaniu o zawód najpierw wywołaj `find_occupation`, a otrzymany `slug` lub `code` przekaż do `get_occupation_salary`. Gdy pasują dwa stanowiska, dopytaj użytkownika, o które chodzi.

Do każdego wywołania o zarobki w zawodzie przekaż wykryty region i poziom doświadczenia. `warszawa` obejmuje Warszawę i okolice, `mazowieckie` całe województwo, a `mazowieckie-reg` część poza regionem stołecznym. `regional_pay` odsyła do średniej, a `median_pay` do sekcji o medianie krajowej. `unsupported_geography` oznacza miejsce pracy poza dostępnym zakresem danych. Dotyczy też polskiej miejscowości, której narzędzie nie potrafi przypisać do obszaru danych. Przy `compare_locations` zachowaj wskazane miejsca i wywołaj narzędzie dla tego samego zawodu raz na każdy obszar danych. Przy `clarify_region` zadaj jedno pytanie z pola `explanation`, a po odpowiedzi przekaż do `find_occupation` dane potrzebne do odpowiedzi, w tym doprecyzowane miejsce pracy.

Przykładowe argumenty `tools/call`:

- `find_occupation`: `{"query":"software engineer"}`
- `get_occupation_salary`: `{"code":"251","level":"typical"}`
- `calculate_net_pay`: `{"amount":7000,"mode":"net","year":2027,"ppk":false}`. Jeśli podajesz kwotę brutto, użyj `"mode":"gross"`.
- `compare_contracts`: `{"year":2027,"gross":10000,"b2bRate":13000,"b2bForm":"flat_rate","b2bFlatRate":0.12,"b2bSocialInsurance":"full","mandateGross":9000}`
- `calculate_sick_pay`: `{"monthlyGross":6000,"sickDays":10}`
- `calculate_maternity_pay`: `{"monthlyGross":6000}`
- `calculate_annual_leave`: `{"yearsWorked":6,"education":"general_secondary","monthlyGross":6000,"unusedDays":10}`
- `calculate_notice_period`: `{"contract":"permanent","startedOn":"2024-01-01","deliveredOn":"2027-01-11"}`
- `calculate_severance`: `{"type":"redundancy","monthlyGross":8000,"yearsWithEmployer":5}`
- `calculate_overtime`: `{"monthlyGross":6000,"month":11,"hours50":10}`
- `adjust_pay_for_inflation`: `{"monthlyGross":6000,"sinceYear":2020}`

Siedem kalkulatorów dodanych w wersji 2.0.0 dotyczy umowy o pracę. Tam, gdzie jest parametr `year`, możesz podać `2026` albo `2027`; domyślnie liczymy dla `2027`.

Porównanie umów obsługuje parametr `year` (`2026` lub `2027`) i domyślnie przyjmuje `2027`, gdy `year` zostanie pominięty. Dla ryczałtu B2B (`flat_rate`) w 2027 roku składka zdrowotna jest szacowana na podstawie przeciętnego wynagrodzenia z IV kwartału 2025 (9 228,64 zł), dopóki GUS nie ogłosi danych za IV kwartał 2026 pod koniec stycznia 2027. Dodatkowe pole `uop.netAvgMonthly2027` dotyczy wyłącznie etatu. W `compare_contracts` zamiast kwoty brutto (`gross`) możesz podać styczniową wypłatę na rękę (`employmentNet`). Pozostałe wartości `b2bForm` to `flat_tax` (podatek liniowy) i `progressive` (skala). W `b2bSocialInsurance` możesz też wybrać `reduced` (preferencyjny ZUS) albo `start_relief` (ulga na start). Opcje umowy zlecenia ustawisz przez `mandateSick`, `mandatePit2`, `mandateStudent` i `mandateUnder26`. W obu kalkulatorach włączysz podwyższone koszty uzyskania przychodu na etacie przez `higherDeductibleExpenses`.

Przechodzisz z wersji 0.1.0? Odśwież listę narzędzi w aplikacji i popraw zapisane wywołania oraz kod, który odczytuje wyniki. Serwer nie przyjmuje starych nazw ani zastąpionych wartości. Szczegóły znajdziesz w [historii zmian](CHANGELOG.md#020).

## Jak czytać i cytować wynik

Wynik znajdziesz w `result.structuredContent` oraz jako tekst JSON w `result.content[0].text`. Przy udanym wywołaniu dostaniesz m.in. metodę (`method`), opis (`explanation`), walutę (`currency`), datę sprawdzenia (`asOfDate`), możliwe kolejne pytania (`nextSteps`) i zastrzeżenie (`disclaimer`). Przy kwocie podaj okres, rodzaj kwoty (brutto, na rękę lub netto na fakturze), założenia i źródła. Jako źródło wskaż **widelkiplacowe.pl** z pełnym linkiem z pola `url`.

Przykład: dla `find_occupation` z argumentami `{"query":"software engineer","limit":0}` serwer zwraca `result.isError: true`. Tak wygląda całe `result.structuredContent`:

```json
{
  "error": "The limit parameter must be an integer from 1 to 15.",
  "url": "https://widelkiplacowe.pl/widelki-dla-stanowiska/?utm_source=mcp",
  "ratesYear": null,
  "source": {
    "primary": "widelkiplacowe.pl Terms of Service",
    "sources": [{"name": "widelkiplacowe.pl Terms of Service", "url": "https://widelkiplacowe.pl/regulamin/?utm_source=mcp", "checked": "2027-01-01"}]
  },
  "disclaimer": "No result or calculation was returned. Contact: kontakt@widelkiplacowe.pl."
}
```

`ratesYear` to rok przepisów, a nie rok badania. Wartość `null` oznacza, że rok stawek nie ma tu zastosowania. Błąd nie oznacza zerowej pensji. Przy błędach protokołu JSON-RPC źródła znajdziesz w `error.data`.

## Skąd są dane

| Rodzaj kwoty | Źródło i ograniczenia |
| --- | --- |
| Pensje z badania (`rawDeciles2024`) | [Badanie GUS za październik 2024](https://stat.gov.pl/obszary-tematyczne/rynek-pracy/pracujacy-zatrudnieni-wynagrodzenia-koszty-pracy/struktura-wynagrodzen-wedlug-zawodow-za-pazdziernik-2024-r-,4,12.html), tablice 13 i 2, sprawdzone 2.11.2026. Decyle według zawodu dotyczą osób na pełnym etacie w podmiotach zatrudniających co najmniej 10 osób. Nie obejmują kontraktów B2B ani mikrofirm. |
| Szacunki (`decilesIndexed`, `bandEstimate`) | Kwoty z października 2024 podnosimy o wzrost przeciętnej płacy w sektorze przedsiębiorstw. Dane dołączone do serwera korzystają ze [wskaźnika za listopad 2026](https://stat.gov.pl/sygnalne/komunikaty-i-obwieszczenia/lista-komunikatow-i-obwieszczen/obwieszczenie-w-sprawie-przecietnego-miesiecznego-wynagrodzenia-w-sektorze-przedsiebiorstw-w-listopadzie-2026-r-,56,157.html), sprawdzonego 21.12.2026. Tak przeliczone kwoty nie pochodzą z nowego badania zawodów. Widełki według regionu i doświadczenia też są szacunkiem. |
| Pensje w ofertach (`cbopOffers`, jeśli są dostępne) | Zestawienia z [ofert zgłoszonych do urzędów pracy](https://oferty.praca.gov.pl/). Dane dołączone do serwera pobrano 5.12.2026. Kwota w ogłoszeniu to propozycja, nie wypłacona pensja. |
| Stawki z przepisów i wyliczenia | Tabele płac, minima ustawowe, podatki i składki mają odnośniki do aktów prawnych (Dz.U., M.P.) i źródeł ZUS. Na przykład [stawki składek społecznych ZUS](https://www.zus.pl/baza-wiedzy/skladki-wskazniki-odsetki/skladki/wysokosc-skladek-na-ubezpieczenia-spoleczne) sprawdzono 2.11.2026. Każde źródło w `source.sources` ma własną datę `checked`. |

Wyliczenia i szacunki służą do porównań. Nie są poradą podatkową ani prawną i nie przesądzają o ofercie czy wypłacie konkretnej osoby. Zobacz [metodologię](https://widelkiplacowe.pl/metodologia/).

## Limit, prywatność i status

Wysyłaj tylko potrzebne zapytania. Limit wynosi **60 żądań POST na minutę z jednego adresu IP** (w IPv6 z jednej sieci /64), liczonych osobno w każdej lokalizacji brzegowej Cloudflare; każdy komunikat w pakiecie JSON-RPC liczy się jako jedno żądanie. Po HTTP `429` odczekaj czas z nagłówka `Retry-After` (60 sekund).

Aplikacja nie zapisuje w logach surowych argumentów narzędzi ani treści żądań. Do wyliczenia wystarczy nazwa zawodu lub przykładowa kwota. Nie przesyłaj nazwisk, identyfikatorów ani pasków płacowych. Mechanizm limitowania używa adresu IP połączenia. Hosting i aplikacja, z której korzystasz, mogą oddzielnie przetwarzać lub rejestrować metadane żądań. [Polityka prywatności](https://widelkiplacowe.pl/polityka-prywatnosci/).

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

Wydania serwera numerujemy zgodnie z [SemVer](https://semver.org/). Zobacz [historię zmian](CHANGELOG.md). Kod: [MIT](LICENSE). Dane opracowane przez projekt: [CC BY 4.0](LICENSE-DATA), z podaniem źródła i zachowaniem praw dostawców danych pierwotnych.

## Co jest dopiero w planie

Fazę 2 zaczęlibyśmy od osobnego repozytorium danych na CC BY 4.0. JSON API z opisem OpenAPI 3.1 powstałoby później **tylko wtedy, gdy ruch na serwerze MCP potwierdzi zapotrzebowanie**.

Serwer jest dostępny w [katalogu Claude](https://claude.ai/directory/widelki-placowe), [katalogu wtyczek ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6b1412d2a4388191b75acb2408c97eac), [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=pl.widelkiplacowe/kalkulatory-plac) (`pl.widelkiplacowe/kalkulatory-plac`), [Glamie](https://glama.ai/mcp/connectors/pl.widelkiplacowe/kalkulatory-plac), [mcptry](https://mcptry.com/servers/pl.widelkiplacowe/kalkulatory-plac), [mcpservers.org](https://mcpservers.org/servers/renatachmiel/widelki-mcp), [Grok Build Directory](https://grok-build.directory/plugins/wideki-pacowe) (dawniej `cursor.directory`), [MCPpedia](https://mcppedia.com/servers/renatachmiel-widelki-mcp) oraz [agentage](https://catalog.agentage.io/mcp/pl-widelkiplacowe-kalkulatory-plac).
