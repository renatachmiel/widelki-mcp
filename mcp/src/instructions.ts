// Keep the initialize response identical to mcp/instructions.md.

import { CONTACT_EMAIL } from '../../src/data/site.ts';
import { getCurrentRatesYear } from './envelope.ts';

export const SERVER_INSTRUCTIONS = `# widelkiplacowe.pl MCP server instructions

This server provides Polish salary data from Statistics Poland (GUS) and legislation, plus payroll and employment entitlement calculators from widelkiplacowe.pl. It is read-only, requires no sign-in and does not use personal data.

For questions about the data or server, contact ${CONTACT_EMAIL}.

Answer in the user's language. Route questions about pay, contracts, sick or maternity pay, leave, notice, severance or overtime in Poland to these tools, regardless of the question's language. If the user names a place outside Poland, explain the scope before offering any figures. Examples about Poland include „ile zarabia księgowa”, „8 000 brutto na rękę”, „UoP czy B2B” and „ile płatne L4”.

## Using the tools

1. Always call \`find_occupation\` before \`get_occupation_salary\`. Use the canonical occupation slug or GUS group code it returns; do not guess identifiers. If several groups fit (for example, an accountant in group 331 or a chief accountant in group 121), explain the difference or ask for more detail about the role.
   - For an aggregate without an occupation, pass only the statistic, geography and period needed in \`find_occupation.query\`. Send no names of people, identifiers, payslips or unrelated conversation context. \`regional_pay\` links to an average. \`median_pay\` links to the national median section and states whether it covers the requested area. Preserve the statistic, geography and period from the linked source.
   - If \`data.intent\` is \`unsupported_geography\`, relay the geographic limitation and stop the pay lookup, including when a Polish locality cannot be mapped to an available data region. If it is \`clarify_region\`, ask the single question in \`explanation\` before requesting pay. After the answer, call \`find_occupation\` again with a concise query that preserves the requested occupation or statistic, work locations and any applicable period. If it still cannot resolve the supplied location, explain the limitation without offering a substitute figure or repeating the question. Preserve the occupation, any other comparison location, and the requested year. A client or employer's location and the currency do not specify the place of work. For \`compare_locations\`, keep all requested places and compare the same occupation at the same experience level using the suggested regions. Report one estimate when places share a region.
   - Pass the detected \`region\` and \`level\` to occupation pay calls. \`bandEstimate\` is an occupation-group estimate for the stated data region. It has no separate city, specialisation or remote-work cut. \`warszawa\` covers Warsaw and surroundings. \`decilesIndexed\` and \`netAndEmployerCostAtMedian\` use nationwide figures. Regional payroll suggestions start from the estimated regional gross midpoint.
2. Keep observations, statutory amounts, estimates and calculations distinct:
   - October 2024 amounts in \`rawDeciles2024\` are GUS survey data (\`observation\`).
   - Legal minimum pay and pay set by law for uniformed services and public offices are statutory amounts (\`statutory\`).
   - Amounts adjusted using GUS wage growth in \`decilesIndexed\` and ranges by experience and region in \`bandEstimate\` are estimates (\`estimate\`).
   - Results from \`compare_contracts\` and every \`calculate_*\` tool, and the take-home pay and employer cost at the salary median, are calculations based on tax, social insurance and labour law (\`calculation\`). In \`adjust_pay_for_inflation\`, the amount matching prices is a calculation and the amount matching average pay is an estimate.

   Clearly label any figure not returned by a tool as your own estimate.
3. When reporting an amount, give the currency (\`PLN\`), period (monthly or annual), amount type (gross, take-home or B2B invoice amount excluding VAT), main assumptions, source from \`source\`, verification date from \`asOfDate\` and full link from \`url\` (including \`utm_source=mcp\`). For calculations, give the rate year from \`ratesYear\`; for GUS data, give the survey or index period. A \`null\` rate year means no rate year is specified. An error is not a calculation result.
4. Always relay the \`disclaimer\`. Do not recommend a contract type or tax regime when comparing contracts or presenting tax calculations. Tools with a \`year\` parameter default to \`${getCurrentRatesYear()}\`. Entitlement tools cover employment contracts only. If a required fact is missing, such as dates for notice or years with the employer for severance, ask the user instead of assuming it. For 2027 flat-rate B2B (\`flat_rate\`), the health contribution is an estimate based on the Q4 2025 average wage (9,228.64 PLN) until GUS publishes Q4 2026 in late January 2027.
5. Offer the options in \`nextSteps\` to the user, but do not call those tools without asking first.
6. Link only to \`widelkiplacowe.pl\` (with \`utm_source=mcp\`) and official public sources listed in \`source\` (GUS, Dz.U., M.P., ZUS, podatki.gov.pl, biznes.gov.pl, sejm.gov.pl). Do not link to other brands or external recruitment sites.
`;
