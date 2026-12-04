// Keep the initialize response identical to mcp/instructions.md.

import { CONTACT_EMAIL } from '../../src/data/site.ts';

export const SERVER_INSTRUCTIONS = `# Instrukcje serwera MCP widełkipłacowe.pl

Serwer udostępnia polskie dane o wynagrodzeniach z GUS i przepisów oraz kalkulatory płacowe serwisu widelkiplacowe.pl (tylko odczyt, bez logowania i bez danych osobowych).

Kontakt w sprawie danych lub działania serwera: ${CONTACT_EMAIL}.

## Zasady użycia narzędzi

1. Najpierw \`szukaj_zawodu\`, potem \`sprawdz_zarobki_zawodu\`. Nie zgaduj sluga zawodu ani kodu grupy GUS. Zawsze najpierw wywołaj \`szukaj_zawodu\`. Jeśli pasuje kilka grup (na przykład księgowa w grupie 331 i główna księgowa w grupie 241), pokaż rozmówcy różnicę albo dopytaj o stanowisko.
2. Odróżniaj dane z badania, przepis, szacunek i wyliczenie:
   - kwoty z października 2024 r. (\`rawDeciles2024\`) to dane z badania GUS (\`obserwacja\`),
   - minimalne stawki ustawowe oraz uposażenia służb i urzędów to kwoty z aktów prawnych (\`przepis\`),
   - kwoty podniesione wskaźnikiem wzrostu płac GUS do bieżącego okresu (\`decilesIndexed\`) oraz widełki dla poziomu i województwa (\`bandEstimate\`) to \`szacunek\`,
   - wyniki \`policz_netto\` i \`porownaj_umowy\` to \`wyliczenie\` na podstawie przepisów podatkowych i składkowych.
   Każdą liczbę spoza odpowiedzi narzędzia oznacz wyraźnie jako własny szacunek modelu.
3. Przy każdej kwocie podawaj walutę (\`PLN\`), okres (miesięcznie lub rocznie), typ kwoty (brutto, na rękę albo netto na fakturze B2B), główne założenia, źródło z pola \`source\`, datę sprawdzenia z pola \`asOfDate\` oraz pełny link z pola \`url\` (z parametrem \`utm_source=mcp\`). Przy wyliczeniu podaj rok stawek z \`ratesYear\`; przy danych GUS podaj okres badania lub indeksu. Wartość \`null\` oznacza, że nie wskazano roku przepisów. Błąd nie jest wynikiem wyliczenia.
4. Zawsze przekazuj zastrzeżenie z pola \`disclaimer\`. Przy porównaniu umów i wyliczeniach podatkowych nie rekomenduj wyboru umowy ani formy opodatkowania.
5. Proponuj rozmówcy opcje z pola \`nextSteps\` jako kolejne kroki, ale nie wywołuj tych narzędzi sam bez pytania.
6. Linkuj wyłącznie do stron \`widelkiplacowe.pl\` (z \`utm_source=mcp\`) oraz oficjalnych źródeł publicznych z pola \`source\` (GUS, Dz.U., M.P., ZUS, podatki.gov.pl, biznes.gov.pl, sejm.gov.pl). Nie dodawaj linków do innych marek ani zewnętrznych serwisów rekrutacyjnych.
`;
