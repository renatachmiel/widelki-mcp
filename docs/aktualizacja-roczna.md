# Nowy rok stawek albo nowy opis: co, gdzie i w jakiej kolejności

Rok we wszystkich opisach bierze się z jednego miejsca: `getCurrentRatesYear()` w `mcp/src/envelope.ts`. Z niego powstają opisy narzędzi, instrukcja serwera, tekst do katalogu Claude i paczka do ChatGPT. Ręcznie zostają dwa panele, bo nie mają API.

## Kiedy

| Termin | Co się zmienia |
| --- | --- |
| Druga połowa grudnia | Stawki na nowy rok: minimalna, limit ZUS, podstawy ZUS. Agent przygotowuje PR-y. |
| 1 stycznia | Agent scala PR-y, Marcin zmienia dwa panele. |
| Koniec stycznia | GUS podaje średnią za IV kwartał. Składka zdrowotna na ryczałcie przestaje być szacunkiem, więc zdanie o szacunku znika z `mcp/src/instructions.ts`, `mcp/instructions.md` i obu README. |

## Kolejność

1. **Strona (agent, repo `widelkiplacowe`).** Dodaj stawki nowego roku i przełącz `NOW_YEAR` oraz `TN` w `src/lib/b2b.ts`. Po scaleniu bot sam otwiera tu PR `sync/website-inputs` ze wzorami.
2. **Serwer (agent, to repo).**
   - Scal PR ze wzorami, gdy testy są zielone.
   - Dopisz rok do typu `RatesYear` i do list `enum` w `mcp/src/tools.ts`, a na końcu zmień rok w `getCurrentRatesYear()`. Testy pokażą miejsca, które zostały przy starym roku.
   - Popraw przykłady w `README.md` i `README.pl.md`, dopisz `CHANGELOG.md` i podbij wersję w `mcp/src/index.ts`, `package.json`, `package-lock.json` i `server.json`.
   - Zmień `catalog/release-notes.txt`, czyli jedno zdanie o nowościach dla ChatGPT.
3. **Publikacja (agent).** Scalenie do `main` wdraża serwer. Potem `npm run smoke`, `npm run registry` (rejestr MCP) i `npm run catalog` (teksty i ZIP w `dist/catalog/`).
4. **Strona `/mcp/` (agent, repo `widelkiplacowe`).** Rok w tabeli zmienia się sam. Wersję podbij w `public/.well-known/mcp.json`, a sekcję MCP sprawdź w `public/llms.txt`.
5. **Dwa panele (Marcin).** Dopiero gdy serwer działa na żywo, bo oba panele czytają z niego narzędzia.
   - [Claude](https://claude.ai/directory/manage/widelki-placowe): zakładka Edit, wklej pola z `claude.md`, kliknij „Refresh from server” i wyślij do przeglądu.
   - [ChatGPT](https://platform.openai.com/plugins): „Upload new version”, wgraj ZIP, a po akceptacji kliknij „Publish”.

## Gdzie jest opis

| Miejsce | Skąd bierze tekst | Kto zmienia |
| --- | --- | --- |
| [Serwer MCP](https://mcp.widelkiplacowe.pl/health) | `mcp/src/tools.ts`, `mcp/src/instructions.ts` | samo po scaleniu |
| [Katalog Claude](https://claude.ai/directory/widelki-placowe) | `catalog/claude.md` | Marcin w [panelu](https://claude.ai/directory/manage/widelki-placowe) |
| [Katalog ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6b1412d2a4388191b75acb2408c97eac) | `catalog/chatgpt/` | Marcin w [panelu](https://platform.openai.com/plugins) |
| [Rejestr MCP](https://registry.modelcontextprotocol.io/v0.1/servers?search=pl.widelkiplacowe/kalkulatory-plac) | `server.json` (bez roku) | agent, `npm run registry` |
| [Glama](https://glama.ai/mcp/connectors/pl.widelkiplacowe/kalkulatory-plac), [mcptry](https://mcptry.com/servers/pl.widelkiplacowe/kalkulatory-plac) | rejestr MCP | sprawdzić po publikacji |
| [mcpservers.org](https://mcpservers.org/servers/renatachmiel/widelki-mcp), [Grok Build Directory](https://grok-build.directory/plugins/wideki-pacowe) | README i `.cursor-plugin/plugin.json` (bez roku) | sprawdzić po publikacji |
| [Strona „Dodaj do AI”](https://widelkiplacowe.pl/mcp/), [llms.txt](https://widelkiplacowe.pl/llms.txt) | repo `widelkiplacowe` | agent przez PR |

## Zmiana opisu w środku roku

Popraw tekst w `catalog/` albo `mcp/src/tools.ts`, podbij wersję i przejdź kroki 3–5. Nie poprawiaj tekstu tylko w panelu, bo następna paczka go nadpisze.

`npm run registry` podmienia rekord TXT `v=MCPv1` w DNS `widelkiplacowe.pl` i wymaga `CLOUDFLARE_API_TOKEN`. Innych rekordów nie rusza. Próba bez zmian: `npm run registry -- --dry-run`.

## Czego nie pisać w tekstach dla AI

W instrukcji serwera, opisach narzędzi i skillu nie zakazuj linkowania do innych stron ani marek i nie każ wybierać naszych narzędzi przed innymi, bo automat katalogu Claude odrzucił za to zmianę 1.01.2027 („Text bars or runs down competitors, or ranks you first”). Pisz tylko, co narzędzia obejmują i jak podać źródło.
