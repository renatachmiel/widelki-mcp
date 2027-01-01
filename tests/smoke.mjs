import assert from 'node:assert/strict';

if (process.argv.length > 3) throw new Error('Usage: npm run smoke -- [MCP endpoint URL]');
const endpoint = new URL(process.argv[2] ?? 'https://mcp.widelkiplacowe.pl/mcp');
const healthUrl = new URL('/health', endpoint.origin);
const rootUrl = new URL('/', endpoint.origin);
const mcpTransportUrl = endpoint.pathname.replace(/\/+$/, '') === ''
  ? new URL('/mcp', endpoint.origin)
  : endpoint;
const manifest = await import('../server.json', { with: { type: 'json' } });
const expectedVersion = manifest.default.version;
const expectedTools = [
  'adjust_pay_for_inflation', 'calculate_annual_leave', 'calculate_maternity_pay', 'calculate_net_pay',
  'calculate_notice_period', 'calculate_overtime', 'calculate_severance', 'calculate_sick_pay',
  'compare_contracts', 'find_occupation', 'get_occupation_salary',
];
const protocol = '2025-11-25';
let id = 0;
let rateLimitedUnits = 0;
const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };

function request(url, init = {}) {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15_000),
    redirect: 'error',
  });
}

function post(msg, { countRateLimit = true } = {}) {
  const payload = Array.isArray(msg)
    ? msg.map((item) => ({ jsonrpc: '2.0', ...item }))
    : { jsonrpc: '2.0', ...msg };
  if (countRateLimit) {
    rateLimitedUnits += Array.isArray(payload) ? payload.length : 1;
  }
  return request(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

function checkCorsHeaders(res, label) {
  assert.equal(res.headers.get('access-control-allow-origin'), '*', `${label}: Access-Control-Allow-Origin`);
  const allowMethods = res.headers.get('access-control-allow-methods') ?? '';
  for (const method of ['POST', 'GET', 'DELETE', 'OPTIONS']) {
    assert.ok(allowMethods.includes(method), `${label}: Access-Control-Allow-Methods missing ${method}`);
  }
  const allowHeaders = res.headers.get('access-control-allow-headers') ?? '';
  assert.ok(allowHeaders.includes('MCP-Protocol-Version'), `${label}: Access-Control-Allow-Headers missing MCP-Protocol-Version`);
  const exposeHeaders = res.headers.get('access-control-expose-headers') ?? '';
  assert.ok(exposeHeaders.includes('MCP-Protocol-Version'), `${label}: Access-Control-Expose-Headers missing MCP-Protocol-Version`);
  assert.ok(exposeHeaders.includes('Allow'), `${label}: Access-Control-Expose-Headers missing Allow`);
  assert.equal(res.headers.get('cache-control'), 'no-store', `${label}: Cache-Control`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff', `${label}: X-Content-Type-Options`);
}

function checkRpcErrorEnvelope(body, expectedId, expectedCode, label) {
  assert.equal(body.jsonrpc, '2.0', `${label}: jsonrpc`);
  assert.equal(body.id, expectedId, `${label}: id`);
  assert.equal(body.result, undefined, `${label}: result should be undefined`);
  assert.equal(body.error?.code, expectedCode, `${label}: expected JSON-RPC error ${expectedCode}`);
  assert.ok(body.error.message, `${label}: error.message`);
  checkProvenance(body.error.data, null);
  assert.ok(body.error.data.disclaimer, `${label}: error.data.disclaimer`);
  return body.error;
}

async function rpc(method, params = {}, options = {}) {
  const requestId = ++id;
  const res = await post({ id: requestId, method, params }, options);
  assert.equal(res.status, 200, `${method}: HTTP ${res.status}`);
  const body = await res.json();
  assert.equal(body.jsonrpc, '2.0');
  assert.equal(body.id, requestId);
  assert.equal(body.error, undefined);
  return body.result;
}

async function rpcError(method, params, expectedCode) {
  const requestId = ++id;
  const res = await post({ id: requestId, method, params });
  assert.equal(res.status, 200, `${method}: HTTP ${res.status}`);
  const body = await res.json();
  return checkRpcErrorEnvelope(body, requestId, expectedCode, method);
}

function checkProvenance(value, year) {
  assert.equal(value.ratesYear, year);
  const url = new URL(value.url);
  assert.equal(url.origin, 'https://widelkiplacowe.pl');
  assert.equal(url.searchParams.get('utm_source'), 'mcp');
  assert.ok(value.source.primary && value.source.sources.length);
  for (const source of value.source.sources) {
    assert.ok(source.name);
    assert.equal(new URL(source.url).protocol, 'https:');
    assert.match(source.checked, /^\d{4}-\d{2}-\d{2}$/);
  }
}

async function toolEnvelope(name, args, year, isError = false) {
  const result = await rpc('tools/call', { name, arguments: args });
  assert.equal(result.isError ?? false, isError, name);
  const payload = result.structuredContent;
  assert.deepEqual(JSON.parse(result.content[0].text), payload);
  checkProvenance(payload, year);
  assert.ok(payload.disclaimer);
  if (isError) {
    assert.ok(payload.error);
    assert.equal(payload.data, undefined);
  } else {
    assert.match(payload.asOfDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(payload.currency, 'PLN');
  }
  return payload;
}

async function tool(name, args, year, isError = false) {
  return (await toolEnvelope(name, args, year, isError)).data;
}

// 1. HTTP transport surfaces (pre-limiter, 0 rate-limit units)
for (const [label, url] of [['GET /health', healthUrl], ['GET /', rootUrl]]) {
  const res = await request(url, { method: 'GET' });
  assert.equal(res.status, 200, `${label}: HTTP ${res.status}`);
  checkCorsHeaders(res, label);
  const body = await res.json();
  assert.equal(body.name, 'widelkiplacowe-mcp', `${label}: name`);
  assert.equal(body.version, expectedVersion, `${label}: version`);
  assert.equal(body.transport, 'streamable-http', `${label}: transport`);
  assert.equal(body.stateless, true, `${label}: stateless`);
  assert.equal(body.readOnly, true, `${label}: readOnly`);
  assert.equal(body.mcpEndpoint, '/mcp', `${label}: mcpEndpoint`);
  assert.deepEqual([...body.tools].sort(), expectedTools, `${label}: tools`);
  checkProvenance(body, null);
}

for (const [label, url] of [['HEAD /health', healthUrl], ['HEAD /', rootUrl]]) {
  const res = await request(url, { method: 'HEAD' });
  assert.equal(res.status, 200, `${label}: HTTP ${res.status}`);
  checkCorsHeaders(res, label);
  assert.match(res.headers.get('content-type') ?? '', /^application\/json\b/i, `${label}: Content-Type`);
  assert.ok(res.headers.get('link'), `${label}: Link header`);
  assert.equal(res.headers.get('x-rates-year'), 'null', `${label}: X-Rates-Year`);
  assert.equal(await res.text(), '', `${label}: empty body`);
}

{
  const res = await request(mcpTransportUrl, { method: 'OPTIONS' });
  assert.equal(res.status, 204, `OPTIONS /mcp: HTTP ${res.status}`);
  checkCorsHeaders(res, 'OPTIONS /mcp');
  assert.ok(res.headers.get('link'), 'OPTIONS /mcp: Link header');
  assert.equal(await res.text(), '', 'OPTIONS /mcp: empty body');
}

for (const method of ['GET', 'DELETE']) {
  const label = `${method} /mcp`;
  const res = await request(mcpTransportUrl, { method });
  assert.equal(res.status, 405, `${label}: HTTP ${res.status}`);
  assert.equal(res.headers.get('allow'), 'POST, OPTIONS', `${label}: Allow header`);
  checkCorsHeaders(res, label);
  const body = await res.json();
  assert.ok(body.error, `${label}: error message`);
  assert.ok(body.disclaimer, `${label}: disclaimer`);
  checkProvenance(body, null);
}

// 2. Negative transport and protocol checks (pre-limiter, 0 rate-limit units)
{
  const res = await request(endpoint, {
    method: 'POST',
    headers: { ...headers, 'MCP-Protocol-Version': '1999-01-01' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  });
  assert.equal(res.status, 400, `Unsupported MCP-Protocol-Version: HTTP ${res.status}`);
  const err = checkRpcErrorEnvelope(await res.json(), null, -32600, 'unsupported protocol version');
  assert.ok(Array.isArray(err.data.supported) && err.data.supported.includes(protocol), 'supported protocol versions list');
}

{
  const res = await request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  });
  assert.equal(res.status, 415, `Non-JSON Content-Type: HTTP ${res.status}`);
  checkRpcErrorEnvelope(await res.json(), null, -32700, 'non-JSON Content-Type');
}

{
  const res = await request(endpoint, {
    method: 'POST',
    headers,
    body: '{invalid-json',
  });
  assert.equal(res.status, 400, `Malformed JSON: HTTP ${res.status}`);
  checkRpcErrorEnvelope(await res.json(), null, -32700, 'malformed JSON');
}

// 3. JSON-RPC handshake, ping, discovery, and batching
const init = await rpc('initialize', {
  protocolVersion: protocol, capabilities: {},
  clientInfo: { name: 'public-smoke-test', version: '0.2.0' },
});
assert.equal(init.protocolVersion, protocol);
assert.equal(init.serverInfo.name, 'widelkiplacowe-mcp');
assert.equal(init.serverInfo.version, expectedVersion);
assert.match(init.instructions, /kontakt@widelkiplacowe\.pl/);
checkProvenance(init._meta['widelkiplacowe.pl/provenance'], null);
headers['MCP-Protocol-Version'] = init.protocolVersion;

const notification = await post({ method: 'notifications/initialized' });
assert.equal(notification.status, 202);
assert.equal(await notification.text(), '');

// Single ping returns before the Worker rate limiter (0 rate-limit units).
assert.deepEqual(await rpc('ping', {}, { countRateLimit: false }), {});

const listed = await rpc('tools/list');
checkProvenance(listed._meta['widelkiplacowe.pl/provenance'], null);
const names = listed.tools.map(({ name }) => name).sort();
assert.deepEqual(names, expectedTools);
assert.ok(listed.tools.every(({ annotations }) => annotations.readOnlyHint && !annotations.destructiveHint));

{
  const resourcesId = ++id;
  const promptsId = ++id;
  const batchRes = await post([
    { id: resourcesId, method: 'resources/list', params: {} },
    { id: promptsId, method: 'prompts/list', params: {} },
  ]);
  assert.equal(batchRes.status, 200, `JSON-RPC batch: HTTP ${batchRes.status}`);
  const batchBody = await batchRes.json();
  assert.ok(Array.isArray(batchBody) && batchBody.length === 2, 'JSON-RPC batch should return 2 responses');
  const resourcesResp = batchBody.find((item) => item.id === resourcesId);
  const promptsResp = batchBody.find((item) => item.id === promptsId);
  assert.ok(resourcesResp && promptsResp, 'JSON-RPC batch responses should match request IDs');
  assert.equal(resourcesResp.jsonrpc, '2.0');
  assert.equal(resourcesResp.error, undefined);
  assert.deepEqual(resourcesResp.result.resources, []);
  checkProvenance(resourcesResp.result._meta['widelkiplacowe.pl/provenance'], null);
  assert.equal(promptsResp.jsonrpc, '2.0');
  assert.equal(promptsResp.error, undefined);
  assert.deepEqual(promptsResp.result.prompts, []);
  checkProvenance(promptsResp.result._meta['widelkiplacowe.pl/provenance'], null);
}

// 4. Tool contract checks (only synthetic amounts and generic occupations are sent)
const search = await tool('find_occupation', { query: 'programista', limit: 1 }, null);
const { code, roleSlug } = search.matches[0];
assert.equal(code, '251');
assert.equal(roleSlug, 'programista');
await tool('find_occupation', { query: 'programista', limit: 0 }, null, true);

const currentRates = 2027;
const pay = await tool('get_occupation_salary', { code }, currentRates);
assert.equal(pay.kind, 'gus');
assert.equal(pay.rawDeciles2024.period, '2024-10');
assert.ok(pay.decilesIndexed.d5_median > 0);

const curatedPay = await tool(
  'get_occupation_salary',
  { slug: 'programista', region: 'warszawa', level: 'senior' },
  currentRates,
);
assert.equal(curatedPay.kind, 'gus');
assert.equal(curatedPay.roleSlug, 'programista');
assert.equal(curatedPay.code, '251');
assert.equal(curatedPay.bandEstimate.level, 'senior');
assert.equal(curatedPay.bandEstimate.region, 'warszawa');
assert.ok(curatedPay.bandEstimate.regionFactor > 1);
assert.ok(
  curatedPay.bandEstimate.lowGross <= curatedPay.bandEstimate.midGross &&
  curatedPay.bandEstimate.midGross <= curatedPay.bandEstimate.highGross,
);
assert.ok(curatedPay.bandEstimate.midGross > pay.decilesIndexed.d5_median);

const statutoryPay = await tool('get_occupation_salary', { slug: 'sedzia' }, 2026);
assert.equal(statutoryPay.kind, 'statutory_official');
assert.equal(statutoryPay.type, 'statutory');
assert.equal(statutoryPay.slug, 'sedzia');
assert.ok(Array.isArray(statutoryPay.payTable?.rows) && statutoryPay.payTable.rows.length > 0);
await tool('get_occupation_salary', { slug: 'nonexistent-smoke-role' }, null, true);

const net = await tool('calculate_net_pay', { amount: 10_000, year: 2027 }, 2027);
assert.equal(net.mode, 'gross');
assert.equal(net.year, 2027);
assert.ok(net.net > 0 && net.net < net.gross);

const netReverse26 = await tool('calculate_net_pay', { amount: 7_000, mode: 'net', year: 2026 }, 2026);
assert.equal(netReverse26.mode, 'net');
assert.equal(netReverse26.year, 2026);
assert.ok(netReverse26.gross > 7_000);
assert.ok(Math.abs(netReverse26.firstMonthNet - 7_000) <= 1);

const netOptions = await tool(
  'calculate_net_pay',
  { amount: 10_000, year: 2027, ppk: true, under26: true, higherDeductibleExpenses: true },
  2027,
);
assert.equal(netOptions.assumptions.ppk, true);
assert.equal(netOptions.assumptions.under26, true);
assert.equal(netOptions.assumptions.higherDeductibleExpenses, true);
assert.equal(netOptions.assumptions.deductibleExpensesMonthly, 300);
assert.ok(netOptions.deductionsAvgMonthly.ppkEmployee > 0);
assert.ok(netOptions.firstMonthNet > net.firstMonthNet);
await tool('calculate_net_pay', { amount: -1, year: 2027 }, 2027, true);
await tool('calculate_net_pay', { amount: 10_000, year: 2027, unknownParam: true }, 2027, true);

// Entitlement calculators (one call each, fixed 2027 results)
const sick = await tool('calculate_sick_pay', { monthlyGross: 6_000, sickDays: 10, year: 2027 }, 2027);
assert.equal(sick.dailySickPay, 138.06);
const maternity = await tool('calculate_maternity_pay', { monthlyGross: 6_000, year: 2027 }, 2027);
assert.equal(maternity.variant100Then70.maternityMonthlyTakeHome, 4_856.4);
const leave = await tool('calculate_annual_leave', { yearsWorked: 6, education: 'general_secondary' }, null);
assert.equal(leave.entitlement.daysThisYear, 26);
const notice = await tool('calculate_notice_period', { contract: 'permanent', startedOn: '2024-01-01', deliveredOn: '2026-12-11' }, null);
assert.equal(notice.contractEndsOn, '2027-03-31');
const severance = await tool('calculate_severance', { type: 'redundancy', monthlyGross: 8_000, yearsWithEmployer: 5, year: 2027 }, 2027);
assert.equal(severance.gross, 16_000);
const extraHours = await tool('calculate_overtime', { monthlyGross: 6_000, month: 11, hours50: 10, year: 2027 }, 2027);
assert.equal(extraHours.overtime.totalGross, 562.5);
const adjusted = await tool('adjust_pay_for_inflation', { monthlyGross: 6_000, sinceYear: 2020 }, null);
assert.ok(adjusted.grossToMatchPrices > 9_000);

const contractsEnvelope = await toolEnvelope('compare_contracts', { gross: 10_000 }, currentRates);
assert.ok(contractsEnvelope.data.uop.netAvgMonthly > 0);
const followUp = contractsEnvelope.nextSteps.find((step) => step.arguments);
assert.ok(followUp, 'compare_contracts should return an executable nextSteps item');
assert.equal(followUp.arguments.b2bForm, 'flat_tax');
const followUpData = await tool(followUp.tool, followUp.arguments, currentRates);
assert.equal(followUpData.assumptions.b2b.form, 'flat_tax');
assert.equal(followUpData.assumptions.b2b.flatRate, null);

const contracts27 = await tool('compare_contracts', { gross: 15_000, year: 2027 }, 2027);
assert.equal(contracts27.b2b.atSameNominalAmount.netInPocketAvgMonthly, 8_879.57);
assert.equal(contracts27.b2b.breakEvenInvoiceNet, 16_450);

const contractsCustom = await tool(
  'compare_contracts',
  {
    employmentNet: 7_000,
    b2bForm: 'flat_rate',
    b2bFlatRate: 0.085,
    b2bSocialInsurance: 'reduced',
    b2bRate: 14_000,
    mandateGross: 11_000,
    mandateStudent: true,
  },
  currentRates,
);
assert.ok(contractsCustom.uop.gross > 7_000);
assert.ok(Math.abs(contractsCustom.uop.firstMonthNet - 7_000) <= 1);
assert.equal(contractsCustom.assumptions.b2b.form, 'flat_rate');
assert.equal(contractsCustom.assumptions.b2b.flatRate, 0.085);
assert.equal(contractsCustom.assumptions.b2b.zus, 'reduced');
assert.equal(contractsCustom.b2b.offeredComparison?.invoiceNetFullMonth, 14_000);
assert.equal(contractsCustom.assumptions.mandate.gross, 11_000);
assert.equal(contractsCustom.assumptions.mandate.studentUnder26, true);
assert.equal(contractsCustom.mandate.selected.firstMonthNet, 11_000);

const conflictErr = await toolEnvelope('compare_contracts', { gross: 10_000, employmentNet: 7_000 }, currentRates, true);
assert.match(conflictErr.error, /gross.*employmentNet|employmentNet.*gross/i);

await rpcError('tools/call', { name: 'unknown_tool_smoke_check', arguments: {} }, -32602);
assert.ok(
  rateLimitedUnits <= 32,
  `Expected <= 32 rate-limited JSON-RPC units per smoke run, got ${rateLimitedUnits}`,
);
console.log(
  `Smoke passed (${rateLimitedUnits} rate-limited JSON-RPC units): HTTP surfaces, protocol/transport validation, initialize, ping, tools/list, resources/list, prompts/list batch, ${names.join(', ')}, nextSteps round-trip, and error provenance.`,
);
