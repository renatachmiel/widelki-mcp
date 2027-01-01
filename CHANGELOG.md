# Changelog

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Server versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- `npm run catalog` builds the Claude directory text and the ChatGPT plugin archive from `catalog/`, with the rate year, version and test-case figures filled in by the server's own code.
- `npm run registry` publishes `server.json` to the Official MCP Registry.

### Changed

- Tool titles, descriptions, default years and server instructions take the year from `getCurrentRatesYear()`.
- Server instructions describe the scope and how to cite sources. They no longer limit which sites an answer may link to.

## 2.0.1 - 2027-01-01

### Changed

- Tool titles, descriptions and server instructions name 2027 rates only. The `year` parameter still accepts `2026`.

## 2.0.0 - 2027-01-01

Seven new calculators take the server from four tools to eleven. The existing tools keep their names and parameters.

### Added

- `calculate_sick_pay`: sick pay (*L4*) and take-home pay for a month with sick leave.
- `calculate_maternity_pay`: maternity and parental benefit at 100% then 70%, or at 81.5%.
- `calculate_annual_leave`: days of annual leave and the payout for unused leave.
- `calculate_notice_period`: the notice period and the last day of employment.
- `calculate_severance`: redundancy and retirement severance, gross and take-home.
- `calculate_overtime`: overtime pay and the night supplement for a given month.
- `adjust_pay_for_inflation`: what an older salary should be now to keep up with prices and average pay.
- `initialize` returns the server icon. `/favicon.ico` and `/favicon.svg` redirect to the website icon.
- `GET` and `HEAD /.well-known/openai-apps-challenge` return the OpenAI Apps domain-verification token from the `OPENAI_APPS_CHALLENGE` Worker secret as plain text. The path is not rate limited. Other methods return 405, and a missing secret returns 404.
- The README links to the Glama listing and the MCP Inspector.
- Both READMEs link to the Claude directory and ChatGPT plugin listings and suggest installing from there first.
- `server.json` names the GitHub repository and the square site icon. `.mcp.json` and `.cursor-plugin/plugin.json` are at the repository root for a later cursor.directory scan.

### Fixed

- Mandate contracts in `compare_contracts` use the 12% advance all year, as the payer does under Article 41(1) of the PIT Act. Above PLN 120,000 a year the monthly net was too low. The 32% rate is now described as part of the annual return.
- Chief accountants map to GUS group 121 instead of 241.
- Nationwide follow-up calls from `get_occupation_salary` use the estimated midpoint for the requested experience level. Without a level they still use the nationwide median.
- `find_occupation` recognises a GUS group code next to a nationwide qualifier, such as “251 w Polsce”.
- The rate limit counts IPv6 clients per /64 network.
- Errors about unknown parameters name the first five and count the rest.
- When an explicit work location cannot be resolved, `find_occupation` asks for clarification before offering pay. An unmapped Polish locality receives a scope explanation without a substitute estimate.
- Links from occupation lookup use published titles instead of echoing the full query in the URL.
- Regional wage averages link to GUS Local Data Bank figures. Aggregate median queries link to the national median section. Occupation searches flag recognised locations outside Poland and retain both places in domestic comparisons.
- Occupation searches distinguish the whole Mazowieckie voivodeship, Warsaw and surroundings, and the area outside the capital region. Follow-up calls retain the region and experience level. Regional payroll suggestions use the estimated regional gross midpoint.
- `compare_contracts` supports 2026 and 2027 rates and defaults to 2027. Employment calculations for 2027 include the `compare_contracts` suggestion with 2027 rates.

### Changed

- Removed duplicate fields from tool `data` payloads to reduce response wire size while keeping all calculated values intact:
  - `canonicalUrl` → top-level `url` (`calculate_net_pay`, `get_occupation_salary`, statutory salary responses).
  - `method`, `ratesYear`, `disclaimer` → top-level envelope fields (`envelope.method`, `envelope.ratesYear`, `envelope.disclaimer`).
  - `monthlyBreakdown` → `data.months` (`calculate_net_pay`).
  - `rawDeciles2024.values` and `decilesIndexed.values` → `d1`..`d9` (`get_occupation_salary`).
  - `unfloored*` (`decilesIndexed.unflooredValues`, `bandEstimate.unflooredLowGross`, `bandEstimate.unflooredMidGross`, `bandEstimate.unflooredHighGross`) are now emitted only when the minimum-wage floor applies (`minWageFloorApplied: true`).
- The README records live listings in the Official MCP Registry, Glama, mcptry, mcpservers.org, Grok Build Directory (formerly `cursor.directory`), MCPpedia and agentage.
- Both READMEs use the name Grok Build instead of Cursor, which was renamed on 2026-11-30, and add the `grok mcp add` command.

## 0.2.1 - 2026-12-05

### Fixed

- `ping` returns an empty result and skips the rate limit and payroll data. The call succeeds with or without a `Mcp-Session-Id` header.

### Changed

- The registry title and description name the Polish payroll calculator, UoP, B2B, zlecenie, zarobki and brutto netto. Two occupation tools now say Polish in the title.

## 0.2.0

### Breaking

- The MCP tool contract now uses English. `szukaj_zawodu` → `find_occupation`, `sprawdz_zarobki_zawodu` → `get_occupation_salary`, `policz_netto` → `calculate_net_pay`, and `porownaj_umowy` → `compare_contracts`. The old tool names, renamed parameters and replaced enum values are not accepted as aliases.
- `get_occupation_salary`: `level` now uses `typical` instead of `typowy`. `calculate_net_pay`: `mode` now uses `gross` or `net` instead of `brutto` or `netto`. Both `calculate_net_pay` and `compare_contracts` now use `higherDeductibleExpenses` instead of `kupPodwyzszone`.
- `compare_contracts`: `employmentNet` replaces `uopNet`; `b2bFlatRate` replaces `b2bRyczaltRate`; `b2bForm` now accepts `flat_rate`, `flat_tax` or `progressive` instead of `ryczalt`, `liniowy` or `skala`. `b2bSocialInsurance` replaces `b2bZus` and takes `full`, `reduced` or `start_relief` (formerly `full`, `pref` or `start`).
- `compare_contracts`: `mandateGross`, `mandateSick`, `mandatePit2`, `mandateStudent` and `mandateUnder26` replace `zlecenieGross`, `zlecenieSick`, `zleceniePit2`, `zlecenieStudent` and `zlecenieUnder26`, respectively.
- Server metadata, instructions, tool descriptions, validation errors and tool results use English, including renamed response fields and enum values. Recheck any code that reads the results. Occupation queries still accept Polish and English names, and original occupation and source names are preserved.
- Each tool description ends with a short Polish keyword line. The server title is “Widełki Płacowe – Polish salary and take-home pay”. Instructions tell the assistant to answer in the user’s language and route Polish pay questions to these tools.

## [0.1.0] - 2026-12-04

### Added

- Read-only remote MCP server for Polish pay data and payroll calculations. Clients connect over Streamable HTTP without credentials.
- `szukaj_zawodu` and `sprawdz_zarobki_zawodu`: find an occupation, then retrieve observed GUS pay, indexed estimates or statutory rates.
- `policz_netto` and `porownaj_umowy`: calculate monthly take-home pay or compare employment, B2B and mandate contracts.
- Source links, checked dates and the applicable rate year (or `null`) with tool results and errors. A public health endpoint reports the version and available tools.

[0.1.0]: https://github.com/renatachmiel/widelki-mcp/releases/tag/v0.1.0
