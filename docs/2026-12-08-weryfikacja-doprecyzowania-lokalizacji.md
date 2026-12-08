# Weryfikacja lokalna doprecyzowania miejsca pracy w MCP

8 grudnia 2026 · `renatachmiel/widelki-mcp` · `codex/mcp-clarify-location` · baza `d78c58e` (produkcyjny PR #9)

Publiczny konektor przed zmianą zwrócił dla „Ile zarabia pielęgniarka w Augsburgu?” kod `222` i domyślną `polska`, z sugestią wywołania płacowego.

## Wynik

W lokalnym `find_occupation` niepewne, jawnie podane miejsce pracy zwraca dotychczasowe `intent: "clarify_region"`, `ambiguous: true`, `region: null`, `ratesYear: null` i puste `matches` oraz `nextSteps`. Dla Augsburga `explanation` brzmi „Jakie miasto i kraj masz na myśli, pisząc «Augsburgu»?”. Przy porównaniu odpowiedź zachowuje rozpoznane miejsce i wstrzymuje całe porównanie. Nazwy narzędzi, schematy wejścia, transport i konfiguracja pozostają zgodne z bazą.

| Sprawdzenie | Wynik |
|---|---|
| Augsburg, Augsburgu, również bez przyimka i przy dopisku o pracodawcy | Jedno pytanie o miejsce, bez danych płacowych |
| Sapporo, Krkaowie, Opocznie, Sochaczewie | Doprecyzowanie przy braku wiarygodnego przypisania |
| Opoczno z podaną Polską | Informacja o braku lokalnej estymacji, bez kolejnego pytania lub kwoty |
| Opoczno z podanym województwem łódzkim | Jawnie opisana estymacja wojewódzka |
| Augsburg po dopisaniu Niemiec, Berlin, Czechy, Sapporo w Japonii | Komunikat o zakresie, bez polskiej kwoty i bez pytania |
| Warszawa i Augsburg, w obu kolejnościach | Zatrzymanie porównania, Warszawa zachowana w danych i pytaniu |
| Wrocław dla firmy z Niemiec, Warszawa dla firmy z Augsburga | Region wynika z miejsca pracy |
| Bez miejscowości, w branży IT, w 2027, w euro i JPY | Polska z etykietą danych ogólnokrajowych |
| Backend, technologia, oddział szpitala, opieka paliatywna i miesiąc | Brak pytania o miasto |
| Mazowsze, średnia Krakowa, mediana krajowa i UoP 2027 | Przeszły wcześniej ustalone regresje |

## Testy

- Pełny zestaw, w tym 15 przypadków z wcześniejszego audytu, przeszedł na Node 22 i Node 24 (38 testów i podtestów). `npm run build` przeszedł jako dry-run.
- Przez lokalne HTTP `/mcp` przeszły scenariusze doprecyzowania, ograniczeń i kontekstów zawodowych. Smoke sprawdził inicjalizację, listę narzędzi, wszystkie cztery narzędzia i format błędu.
- Prosta kontrola klienta z protokołem `2024-11-05` sprawdziła inicjalizację, listę czterech narzędzi i polskie pytanie o Augsburg. JSON ze zwykłego pola tekstowego jest identyczny ze `structuredContent`.

## Dalszy przebieg rozmowy

Klient pokazuje jedno pytanie z `explanation`. Po odpowiedzi użytkownika ponawia `find_occupation` z całym pierwotnym pytaniem i podanym miastem, krajem lub województwem. Zachowuje zawód, drugi obszar w porównaniu i rok. Kontynuuje do danych płacowych wyłącznie po wiarygodnym ustaleniu zakresu. Jeżeli odpowiedź dalej nie pozwala obliczyć wyniku, klient wyjaśnia ograniczenie bez ponawiania pytania i dobierania innej kwoty. MCP jest bezstanowe, więc klient musi zachować kontekst rozmowy.

Rozpoznawanie działa lokalnie i opiera się na znanych aliasach oraz wskazówkach w tekście. Szczególne ryzyko to wieloznaczne skróty, rzadkie opisy specjalizacji i nieoznaczone kilkuwyrazowe nazwy. Nie dodano geokodera ani telemetrii treści zapytań. Dane źródłowe, stawki i kalkulatory pozostały bez zmian.

## Checklista testu klienta

1. W osobnym czacie testowym uruchomić pytanie o Augsburg i zapisać wywołanie oraz końcową odpowiedź. Oczekiwane jedno pytanie, brak kalkulatora i kwoty.
2. Odpowiedzieć „Augsburg, Niemcy”. Sprawdzić, czy klient przekazał pełny kontekst i wyświetlił ograniczenie bez kolejnego pytania. Powtórzyć dla Opoczna z podanym województwem oraz porównania z Warszawą.
3. Zapytać o Wrocław dla firmy z Niemiec, pracę w branży IT i UoP 2027. Sprawdzić rozdzielenie miejsca pracy, sektora i roku oraz brak cichego przejścia do B2B 2026.

Zachowanie rzeczywistych klientów Antigravity, Claude i ChatGPT oraz akceptacja ich zgłoszeń pozostają niezweryfikowane. Zmiany są w lokalnym worktree, bez publikacji.
