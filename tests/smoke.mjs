import assert from 'node:assert/strict';

if (process.argv.length > 3) throw new Error('Usage: npm run smoke -- [MCP endpoint URL]');
const endpoint = new URL(process.argv[2] ?? 'https://mcp.widelkiplacowe.pl/mcp');
const protocol = '2025-11-25';
let id = 0;
const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };

function post(msg) {
  return fetch(endpoint, {
    method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...msg }),
    signal: AbortSignal.timeout(15_000), redirect: 'error',
  });
}

async function rpc(method, params = {}) {
  const requestId = ++id;
  const res = await post({ id: requestId, method, params });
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
  assert.equal(body.jsonrpc, '2.0');
  assert.equal(body.id, requestId);
  assert.equal(body.result, undefined);
  assert.equal(body.error?.code, expectedCode, `${method}: expected JSON-RPC error ${expectedCode}`);
  assert.ok(body.error.message);
  checkProvenance(body.error.data, null);
  assert.ok(body.error.data.disclaimer);
  return body.error;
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

const init = await rpc('initialize', {
  protocolVersion: protocol, capabilities: {},
  clientInfo: { name: 'public-smoke-test', version: '0.2.0' },
});
assert.equal(init.protocolVersion, protocol);
assert.equal(init.serverInfo.name, 'widelkiplacowe-mcp');
const manifest = await import('../server.json', { with: { type: 'json' } });
assert.equal(init.serverInfo.version, manifest.default.version);
assert.match(init.instructions, /kontakt@widelkiplacowe\.pl/);
checkProvenance(init._meta['widelkiplacowe.pl/provenance'], null);
headers['MCP-Protocol-Version'] = init.protocolVersion;
const notification = await post({ method: 'notifications/initialized' });
assert.equal(notification.status, 202);
assert.equal(await notification.text(), '');

assert.deepEqual(await rpc('ping'), {});

const listed = await rpc('tools/list');
checkProvenance(listed._meta['widelkiplacowe.pl/provenance'], null);
const names = listed.tools.map(({ name }) => name).sort();
assert.deepEqual(names, ['calculate_net_pay', 'compare_contracts', 'find_occupation', 'get_occupation_salary']);
assert.ok(listed.tools.every(({ annotations }) => annotations.readOnlyHint && !annotations.destructiveHint));

// Only synthetic amounts and a generic occupation are sent.
const search = await tool('find_occupation', { query: 'programista', limit: 1 }, null);
const { code } = search.matches[0];
assert.equal(code, '251');
const currentRates = 2027;
const pay = await tool('get_occupation_salary', { code }, currentRates);
assert.equal(pay.rawDeciles2024.period, '2024-10');
const net = await tool('calculate_net_pay', { amount: 10_000, year: 2027 }, 2027);
assert.ok(net.net > 0 && net.net < net.gross);
const contractsEnvelope = await toolEnvelope('compare_contracts', { gross: 10_000 }, currentRates);
assert.ok(contractsEnvelope.data.uop.netAvgMonthly > 0);
const followUp = contractsEnvelope.nextSteps.find((step) => step.arguments);
assert.ok(followUp, 'compare_contracts should return an executable nextSteps item');
const followUpData = await tool(followUp.tool, followUp.arguments, currentRates);
assert.ok(followUpData);
const contracts27 = await tool('compare_contracts', { gross: 15_000, year: 2027 }, 2027);
assert.equal(contracts27.b2b.atSameNominalAmount.netInPocketAvgMonthly, 8_879.57);
assert.equal(contracts27.b2b.breakEvenInvoiceNet, 16_450);
await tool('calculate_net_pay', { amount: -1, year: 2027 }, 2027, true);
await tool('calculate_net_pay', { amount: 10_000, year: 2027, unknownParam: true }, 2027, true);
await rpcError('tools/call', { name: 'unknown_tool_smoke_check', arguments: {} }, -32602);
console.log(
  `Smoke passed: initialize, ping, tools/list, ${names.join(', ')}, nextSteps round-trip, unknown tool/parameter rejection, and error provenance.`,
);
