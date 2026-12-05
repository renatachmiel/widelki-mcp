import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

// Shared modules use extensionless TypeScript imports and JSON without import attributes.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[a-z0-9]+$/i.test(specifier) &&
      context.parentURL &&
      (context.parentURL.includes('/src/') || context.parentURL.includes('/mcp/'))
    ) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
      return nextLoad(url, { ...context, importAttributes: { type: 'json' } });
    }
    return nextLoad(url, context);
  },
});

const salarySrc = fs.readFileSync(new URL('../public/salary.js', import.meta.url), 'utf8');
const salarySandbox = { module: { exports: {} }, exports: {}, console, Intl };
salarySandbox.exports = salarySandbox.module.exports;
vm.createContext(salarySandbox);
vm.runInContext(salarySrc, salarySandbox);
const salaryJs = salarySandbox.module.exports;
const gusJson = JSON.parse(fs.readFileSync(new URL('../public/data/gus-2024.json', import.meta.url), 'utf8'));
salaryJs._setData(gusJson);
const aliasMatch = salarySrc.match(/const ALIASES = (\{[\s\S]*?\n  \});/);
assert.ok(aliasMatch, 'Missing the website alias dictionary in public/salary.js');
const webAliasesRaw = JSON.parse(JSON.stringify(vm.runInNewContext(`(${aliasMatch[1]})`)));
const webAliases = Object.fromEntries(Object.entries(webAliasesRaw).map(([k, v]) => [String(k), v]));

const { AMOUNTS } = await import('../src/data/amounts.ts');
const { CONTACT_EMAIL } = await import('../src/data/site.ts');
const { S } = await import('../src/data/sources.ts');
const { ROLES } = await import('../src/data/roles.ts');
const { OFFICIALS_LIVE } = await import('../src/data/officials.ts');
const { T, uop, grossFromNet, b2b, breakEven } = await import('../src/lib/b2b.ts');
const { T2027, uop2027 } = await import('../src/lib/pay2027.ts');
const { group, employerCost, UPDATED } = await import('../src/lib/pay.ts');
const { zlecenie } = await import('../src/lib/zlecenie.ts');
const { ALIASES } = await import('../mcp/src/occupations.ts');
const { describeRole, describeStatutory } = await import('../mcp/src/occupation-copy.ts');
const workerModule = await import('../mcp/src/index.ts');
const worker = workerModule.default;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('Registry manifest describes the same version and only the hosted transport', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'server.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  assert.equal(manifest.name, 'pl.widelkiplacowe/kalkulatory-plac');
  assert.equal(manifest.version, workerModule.SERVER_INFO.version);
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.packages, undefined);
  assert.equal(manifest.title, 'Widełki Płacowe – Polish salary data and net pay calculator');
  assert.equal(manifest.title, workerModule.SERVER_INFO.title);
  assert.equal(
    manifest.description,
    'Polish salary data (GUS), payroll and net pay calculator: UoP, B2B, zlecenie. Zarobki, brutto netto.',
  );
  assert.equal(manifest.description.length, 100);
  assert.deepEqual(manifest.remotes, [{ type: 'streamable-http', url: 'https://mcp.widelkiplacowe.pl/mcp' }]);
  assert.deepEqual(manifest.repository, {
    url: 'https://github.com/renatachmiel/widelki-mcp',
    source: 'github',
  });
  assert.deepEqual(manifest.icons, [
    {
      src: 'https://widelkiplacowe.pl/img/widelki-ikona-512.png',
      mimeType: 'image/png',
      sizes: ['512x512'],
    },
  ]);
  const cursorConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, '.mcp.json'), 'utf8'));
  assert.deepEqual(cursorConfig, {
    mcpServers: { 'widelki-placowe': { url: 'https://mcp.widelkiplacowe.pl/mcp' } },
  });
  const plugin = JSON.parse(fs.readFileSync(path.join(repoRoot, '.cursor-plugin', 'plugin.json'), 'utf8'));
  assert.deepEqual(plugin, {
    name: 'widelki-placowe',
    title: 'Widełki Płacowe – Polish salary data and net pay calculator',
    description: 'Salary data and take-home pay for Poland (Polska).',
    homepage: 'https://widelkiplacowe.pl',
  });
  const listing = JSON.stringify({ manifest, cursorConfig, plugin });
  assert.equal(listing.includes('rekruterka.pl'), false);
  assert.equal(listing.includes('talentholo.com'), false);
});

let rpcId = 1;
async function mcpPost(body, headers = {}, env = {}) {
  return worker.fetch(
    new Request('https://mcp.widelkiplacowe.pl/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...headers,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
  );
}

async function callToolHttp(name, args = {}) {
  const id = rpcId++;
  const res = await mcpPost({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.jsonrpc, '2.0');
  assert.equal(json.id, id);
  assert.ok(json.result, `Missing result for ${name}: ${JSON.stringify(json)}`);
  const textParsed = JSON.parse(json.result.content[0].text);
  assert.deepEqual(textParsed, json.result.structuredContent);
  assertProvenance(textParsed);
  assert.ok(textParsed.disclaimer.includes(CONTACT_EMAIL));
  return { rawResult: json.result, envelope: json.result.structuredContent };
}

function assertProvenance(payload, expectedYear) {
  const url = new URL(payload.url);
  assert.equal(url.origin, 'https://widelkiplacowe.pl');
  assert.equal(url.searchParams.get('utm_source'), 'mcp');
  assert.ok([null, 2026, 2027].includes(payload.ratesYear), 'Invalid or missing ratesYear');
  if (expectedYear !== undefined) assert.equal(payload.ratesYear, expectedYear);
  assert.ok(typeof payload.source.primary === 'string' && payload.source.primary);
  assert.ok(Array.isArray(payload.source.sources) && payload.source.sources.length);
  for (const s of payload.source.sources) {
    assert.ok(s.name);
    assert.equal(new URL(s.url).protocol, 'https:');
    assert.match(s.checked, /^\d{4}-\d{2}-\d{2}$/);
  }
}

async function assertRpcError(response, status, code, id) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.equal(body.jsonrpc, '2.0');
  assert.equal(body.id, id);
  assert.equal(body.result, undefined);
  assert.equal(body.error.code, code);
  assert.ok(body.error.message);
  assertProvenance(body.error.data, null);
  assert.ok(body.error.data.disclaimer.includes(CONTACT_EMAIL));
  return body.error.data;
}

async function assertEmptyResponse(response, status) {
  assert.equal(response.status, status);
  assert.equal(await response.text(), '');
  assert.equal(response.headers.get('X-Rates-Year'), 'null');
  const links = response.headers.get('Link');
  assert.ok(links.includes('<https://widelkiplacowe.pl/?utm_source=mcp>; rel="cite-as"'));
  assert.ok(links.includes('<https://widelkiplacowe.pl/regulamin/?utm_source=mcp>; rel="describedby"'));
}

function assertUnifiedEnvelope(envelope) {
  for (const key of ['data', 'explanation', 'nextSteps', 'source', 'asOfDate', 'url', 'disclaimer', 'method', 'currency']) {
    assert.ok(Object.prototype.hasOwnProperty.call(envelope, key), `Missing response field: ${key}`);
  }
  assert.equal(envelope.currency, 'PLN');
  assert.equal(typeof envelope.explanation, 'string');
  assert.ok(envelope.explanation.length > 20);
  assert.ok(Array.isArray(envelope.nextSteps) && envelope.nextSteps.length >= 1);
  assert.match(envelope.asOfDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(typeof envelope.disclaimer, 'string');
  assert.ok(envelope.disclaimer.length > 20);
}

test('Streamable HTTP negotiation, JSON-RPC batches, protocol errors, and the 64 KiB limit', async () => {
  const instructionsFile = fs.readFileSync(path.join(repoRoot, 'mcp', 'instructions.md'), 'utf8').replace(/\r\n/g, '\n');

  const initRes = await mcpPost({
    jsonrpc: '2.0',
    id: 100,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' },
    },
  });
  assert.equal(initRes.status, 200);
  assert.equal(initRes.headers.get('MCP-Protocol-Version'), '2025-06-18');
  const initBody = await initRes.json();
  assert.equal(initBody.result.protocolVersion, '2025-06-18');
  assertProvenance(initBody.result._meta['widelkiplacowe.pl/provenance'], null);
  assert.ok(initBody.result.instructions.includes(CONTACT_EMAIL));
  assert.equal(initBody.result.instructions.replace(/\r\n/g, '\n'), instructionsFile);
  assert.match(initBody.result.instructions, /find_occupation/);
  assert.match(initBody.result.instructions, /estimate/);

  const initFuture = await mcpPost({
    jsonrpc: '2.0',
    id: 101,
    method: 'initialize',
    params: { protocolVersion: '2099-01-01', capabilities: {} },
  });
  const initFutureBody = await initFuture.json();
  assert.equal(initFutureBody.result.protocolVersion, '2025-11-25');

  const notifRes = await mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized' });
  await assertEmptyResponse(notifRes, 202);

  const batchNotif = await mcpPost([
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', method: 'notifications/cancelled' },
  ]);
  await assertEmptyResponse(batchNotif, 202);

  const batchMixed = await mcpPost([
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 201, method: 'ping' },
    { jsonrpc: '2.0', id: 202, method: 'tools/list' },
    { jsonrpc: '2.0', id: 203, method: 'tools/call', params: { name: 'calculate_net_pay', arguments: { year: 2027 } } },
    { jsonrpc: '2.0', id: 204, method: 'unknown/method' },
  ]);
  assert.equal(batchMixed.status, 200);
  const batchMixedBody = await batchMixed.json();
  assert.deepEqual(batchMixedBody.map(({ id }) => id), [201, 202, 203, 204]);
  assert.equal(batchMixedBody[0].id, 201);
  assert.equal(batchMixedBody[1].result.tools.length, 4);
  assert.deepEqual(batchMixedBody[0].result, {});
  assert.equal(batchMixedBody[2].result.isError, true);
  assertProvenance(batchMixedBody[2].result.structuredContent, 2027);
  assertProvenance(batchMixedBody[3].error.data, null);

  const ping = { jsonrpc: '2.0', id: 1, method: 'ping' };
  for (const [body, headers, status, code, id] of [
    [[], {}, 400, -32600, null],
    [Array(21).fill(ping), {}, 400, -32600, null],
    ['{niepoprawny-json', {}, 400, -32700, null],
    [ping, { 'Content-Type': 'text/plain' }, 415, -32700, null],
    ['x'.repeat(65_537), {}, 413, -32600, null],
    [ping, { 'Content-Length': '65537' }, 413, -32600, null],
    [ping, { 'MCP-Protocol-Version': '' }, 400, -32600, null],
    [{ ...ping, jsonrpc: '1.0' }, {}, 200, -32600, null],
    [{ ...ping, id: [] }, {}, 200, -32600, null],
    [{ ...ping, params: [] }, {}, 200, -32602, 1],
    [{ ...ping, method: 'unknown/method' }, {}, 200, -32601, 1],
    [{ ...ping, method: 'tools/call', params: {} }, {}, 200, -32602, 1],
    [{ ...ping, id: 'tool', method: 'tools/call', params: { name: 'nie_ma_takiego', arguments: {} } }, {}, 200, -32602, 'tool'],
    [{ ...ping, method: 'tools/call', params: { name: 'nie_ma_takiego', arguments: [] } }, {}, 200, -32602, 1],
  ]) {
    await assertRpcError(await mcpPost(body, headers), status, code, id);
  }
  const versionData = await assertRpcError(await mcpPost(ping, { 'MCP-Protocol-Version': '1999-01-01' }), 400, -32600, null);
  assert.deepEqual(versionData.supported, workerModule.SUPPORTED_PROTOCOL_VERSIONS);

  for (const [method, path, status] of [['GET', '/mcp', 405], ['DELETE', '/mcp', 405], ['PUT', '/mcp', 405], ['GET', '/missing', 404]]) {
    const res = await worker.fetch(new Request(`https://mcp.widelkiplacowe.pl${path}`, { method }));
    assert.equal(res.status, status);
    if (status === 405) assert.equal(res.headers.get('Allow'), 'POST, OPTIONS');
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assertProvenance(body, null);
    assert.ok(body.disclaimer.includes(CONTACT_EMAIL));
  }
  const options = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', { method: 'OPTIONS' }));
  await assertEmptyResponse(options, 204);
  for (const [path, status] of [['/mcp', 405], ['/missing', 404]]) {
    const head = await worker.fetch(new Request(`https://mcp.widelkiplacowe.pl${path}`, { method: 'HEAD' }));
    await assertEmptyResponse(head, status);
  }

  const healthRes = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/health', { method: 'GET' }));
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assertProvenance(health, null);
  assert.deepEqual(health.tools, ['find_occupation', 'get_occupation_salary', 'calculate_net_pay', 'compare_contracts']);
  assert.equal(new URL(health.siteUrl).searchParams.get('utm_source'), 'mcp');

  const listBody = await (await mcpPost({ jsonrpc: '2.0', id: 303, method: 'tools/list' })).json();
  for (const tool of listBody.result.tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.annotations.openWorldHint, false);
  }
});

test('ping returns an empty result before the rate limit, with or without a session id', async () => {
  let calls = 0;
  const env = {
    LIMITER: {
      async limit() {
        calls += 1;
        return { success: false };
      },
    },
  };
  const body = { jsonrpc: '2.0', id: 7, method: 'ping', params: {} };
  for (const headers of [{}, { 'Mcp-Session-Id': 'client-session-1' }]) {
    const res = await mcpPost(body, headers, env);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.deepEqual(json, { jsonrpc: '2.0', id: 7, result: {} });
    assert.deepEqual(Object.keys(json.result), []);
  }
  assert.equal(calls, 0);
});

test('OpenAI Apps domain challenge is plain text and skips the rate limiter', async () => {
  const url = 'https://mcp.widelkiplacowe.pl/.well-known/openai-apps-challenge';
  let calls = 0;
  const limiter = {
    async limit() {
      calls += 1;
      return { success: false };
    },
  };
  const token = 'openai-apps-challenge-token';
  const withToken = { OPENAI_APPS_CHALLENGE: `  ${token}\n`, LIMITER: limiter };

  const res = await worker.fetch(new Request(url, { method: 'GET' }), withToken);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(res.headers.get('MCP-Protocol-Version'), null);
  assert.equal(await res.text(), token);

  const head = await worker.fetch(new Request(url, { method: 'HEAD' }), withToken);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(await head.text(), token);

  const missing = await worker.fetch(new Request(url), { LIMITER: limiter });
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), '');

  const post = await worker.fetch(new Request(url, { method: 'POST' }), withToken);
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('Allow'), 'GET, HEAD');
  assert.equal(await post.text(), '');
  assert.equal(calls, 0);
});

test('Rate limit responses include retry and provenance; binding failures hide details', async () => {
  const body = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'calculate_net_pay', arguments: { year: 2027 } } };
  const limiter = { async limit({ key }) { assert.equal(key, '192.0.2.1'); return { success: false }; } };
  const limited = await mcpPost(body, { 'CF-Connecting-IP': '192.0.2.1' }, { LIMITER: limiter });
  assert.equal(limited.headers.get('Retry-After'), '60');
  await assertRpcError(limited, 429, -32000, null);
  const unavailable = await mcpPost(body, {}, { LIMITER: { limit: async () => { throw new Error('test binding failure'); } } });
  assert.doesNotMatch(await unavailable.clone().text(), /test binding failure/);
  await assertRpcError(unavailable, 503, -32603, null);
});

test('Rate year follows the selected ruleset, including on errors, independently of the GUS observation period', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T22:59:59Z') });
  const net = (args) => callToolHttp('calculate_net_pay', args);
  const checkRates = (payload, year) => {
    assertProvenance(payload, year);
    const sources = payload.source.sources.map((s) => s.url);
    assert.ok(sources.includes(S[`min${year}`].url));
    assert.ok(sources.includes(S[`cap${year}`].url));
    assert.ok(!sources.includes(S[`min${year === 2027 ? 2026 : 2027}`].url));
  };
  for (const [time, year] of [['2026-12-31T22:59:59Z', 2026], ['2026-12-31T23:00:00Z', 2027]]) {
    t.mock.timers.setTime(Date.parse(time));
    checkRates((await net({ amount: 10_000 })).envelope, year);
    checkRates((await net({})).envelope, year);
    const search = await callToolHttp('find_occupation', { query: 'programista' });
    assertProvenance(search.envelope, null);
    const gus = (await callToolHttp('get_occupation_salary', { code: '251' })).envelope;
    checkRates(gus, year);
    assert.equal(gus.data.rawDeciles2024.period, '2024-10');
    assert.equal(gus.data.netAndEmployerCostAtMedian.ratesYear, year);
    for (const slug of ['policjant', 'sedzia']) {
      assertProvenance((await callToolHttp('get_occupation_salary', { slug })).envelope, 2026);
    }
    checkRates((await callToolHttp('compare_contracts', { gross: 10_000 })).envelope, 2026);
    for (const explicit of [2026, 2027]) {
      checkRates((await net({ amount: 10_000, year: explicit })).envelope, explicit);
      const { rawResult, envelope } = await net({ amount: -1, year: explicit });
      assert.equal(rawResult.isError, true);
      assert.equal(envelope.data, undefined);
      checkRates(envelope, explicit);
    }
  }
  for (const [tool, args, year] of [
    ['find_occupation', {}, null],
    ['get_occupation_salary', { code: 'brak' }, null],
    ['calculate_net_pay', { amount: 1, year: 2020 }, null],
    ['calculate_net_pay', { year: '2027' }, null],
    ['calculate_net_pay', [], null],
    ['compare_contracts', { gross: -1 }, 2026],
    ['compare_contracts', { gross: 1, year: 2027 }, null],
  ]) {
    const { rawResult, envelope } = await callToolHttp(tool, args);
    assert.equal(rawResult.isError, true);
    assert.ok(envelope.error);
    assertProvenance(envelope, year);
    if (year === null) assert.equal(new URL(envelope.source.sources[0].url).pathname, '/regulamin/');
  }
});

test('Penny-level parity across 20 amounts: 2026/2027 employment, PPK, youth relief, B2B, and civil contracts', async () => {
  assert.equal(AMOUNTS.length, 20);

  for (const gross of AMOUNTS) {
    const expected26 = uop(gross, { t: T });
    const expected26Ppk = uop(gross, { t: T, ppk: true });
    const expected26Young = uop(gross, { t: T, under26: true });
    const expected26KupFar = uop(gross, { t: T, kupFar: true });
    const expected27 = uop2027(gross);

    const { envelope: env26 } = await callToolHttp('calculate_net_pay', { amount: gross, mode: 'gross', year: 2026 });
    assertUnifiedEnvelope(env26);
    assert.equal(env26.url, `https://widelkiplacowe.pl/ile-na-reke/${gross}-brutto/?utm_source=mcp`);
    assert.equal(env26.data.gross, gross);
    assert.equal(env26.data.net, expected26.net);
    assert.equal(env26.data.firstMonthNet, expected26.months[0]);
    assert.equal(env26.data.lastMonthNet, expected26.months[11]);
    assert.deepEqual(env26.data.months, expected26.months);
    assert.equal(env26.data.deductionsAvgMonthly.socialTotal, expected26.social);
    assert.equal(env26.data.deductionsAvgMonthly.health, expected26.health);
    assert.equal(env26.data.deductionsAvgMonthly.pit, expected26.pit);
    assert.equal(env26.data.deductionsAvgMonthly.ppkEmployee, expected26.ppk);
    assert.equal(env26.data.employerCostAvgMonthly, expected26.erCost);
    assert.equal(env26.data.netWithPpkAvgMonthly, expected26Ppk.net);
    assert.equal(env26.data.pensionContributionAvgMonthly, expected26.pension);
    assert.equal(env26.data.sickPayMonthly80, expected26.sickPay);
    assert.equal(env26.data.thresholdMonth, expected26.thresholdMonth);
    assert.doesNotMatch(env26.explanation, /\d+\.\d+\s*zł/);

    const { envelope: envPpk } = await callToolHttp('calculate_net_pay', { amount: gross, year: 2026, ppk: true });
    assert.equal(envPpk.data.net, expected26Ppk.net);
    assert.deepEqual(envPpk.data.months, expected26Ppk.months);
    assert.equal(envPpk.data.employerCostAvgMonthly, expected26Ppk.erCost);

    const { envelope: envYoung } = await callToolHttp('calculate_net_pay', { amount: gross, year: 2026, under26: true });
    assert.equal(envYoung.data.net, expected26Young.net);
    assert.deepEqual(envYoung.data.months, expected26Young.months);
    assert.equal(envYoung.data.youthMonth, expected26Young.youthMonth);

    const { envelope: envKup } = await callToolHttp('calculate_net_pay', { amount: gross, year: 2026, higherDeductibleExpenses: true });
    assert.equal(envKup.data.net, expected26KupFar.net);
    assert.deepEqual(envKup.data.months, expected26KupFar.months);

    const { envelope: env27 } = await callToolHttp('calculate_net_pay', { amount: gross, mode: 'gross', year: 2027 });
    assertUnifiedEnvelope(env27);
    assert.equal(env27.data.net, expected27.net);
    assert.deepEqual(env27.data.months, expected27.months);
    assert.equal(env27.data.employerCostAvgMonthly, expected27.erCost);
    assert.equal(env27.data.assumptions.minWageFullTime, T2027.minWage);
    assert.ok(env27.data.pit2027Status);

    const { envelope: envFromNet } = await callToolHttp('calculate_net_pay', {
      amount: expected26.months[0],
      mode: 'net',
      year: 2026,
    });
    assert.equal(envFromNet.data.gross, grossFromNet(expected26.months[0], { t: T }));

    const expectedZlPit2 = zlecenie(gross, { sick: false, pit2: true });
    const expectedZlNoPit2 = zlecenie(gross, { sick: false, pit2: false });
    const expectedZlStudent = zlecenie(gross, { student: true });
    const expectedBe = breakEven(expected26.net);
    const expectedB2bSame = b2b(gross);
    const expectedB2bBudget = b2b(expected26.erCost);

    const { envelope: envCmp } = await callToolHttp('compare_contracts', { gross });
    assertUnifiedEnvelope(envCmp);
    assert.equal(envCmp.data.uop.netAvgMonthly, expected26.net);
    assert.equal(envCmp.data.uop.employerCostAvgMonthly, expected26.erCost);
    assert.equal(envCmp.data.b2b.breakEvenInvoiceNet, expectedBe);
    assert.equal(envCmp.data.b2b.atSameNominalAmount.netInPocketAvgMonthly, expectedB2bSame.net);
    assert.equal(envCmp.data.b2b.atSameNominalAmount.incomeTax, expectedB2bSame.tax);
    assert.equal(envCmp.data.b2b.atSameNominalAmount.healthContribution, expectedB2bSame.health);
    assert.equal(envCmp.data.b2b.atEmployerBudget.netInPocketAvgMonthly, expectedB2bBudget.net);
    assert.deepEqual(envCmp.data.mandate.selected, expectedZlPit2);
    assert.deepEqual(envCmp.data.mandate.variants.standardWithoutPit2, expectedZlNoPit2);
    assert.deepEqual(envCmp.data.mandate.variants.studentUnder26, expectedZlStudent);
    assert.match(envCmp.disclaimer, /calculation/i);
    assert.match(envCmp.disclaimer, /not tax or legal advice/i);
    assert.equal(envCmp.data.disclaimer, envCmp.disclaimer);
    for (const urlVal of Object.values(envCmp.data.relatedUrls)) {
      assert.equal(new URL(urlVal).searchParams.get('utm_source'), 'mcp');
    }
  }
});

test('Contract comparison preserves options and detects unreachable break-even', async () => {
  const { envelope: a } = await callToolHttp('compare_contracts', {
    gross: 15_000,
    b2bRate: 20_000,
    b2bForm: 'flat_rate',
    b2bFlatRate: 0.12,
    ppk: true,
    under26: true,
  });
  const { envelope: b } = await callToolHttp('compare_contracts', {
    gross: 15_000,
    b2bRate: 20_000,
    b2bForm: 'flat_rate',
    b2bFlatRate: 12,
    ppk: true,
    under26: true,
  });

  const expectedB2b = b2b(20_000);
  const expectedUop = uop(15_000, { ppk: true, under26: true });
  assert.ok(a.data.b2b.offeredComparison);
  assert.equal(a.data.b2b.offeredComparison.netInPocketAvgMonthly, expectedB2b.net);
  assert.equal(
    a.data.b2b.offeredComparison.diffVsUopNetMonthly,
    Math.round((expectedB2b.net - expectedUop.net) * 100) / 100,
  );
  assert.deepEqual(a.data, b.data);
  assert.equal(a.nextSteps[0].arguments.ppk, true);
  assert.equal(a.nextSteps[0].arguments.under26, true);

  const { envelope: highCosts } = await callToolHttp('compare_contracts', { gross: 5_000, b2bCosts: 8_000 });
  assert.equal(highCosts.data.b2b.breakEvenInvoiceNet, null);
  assert.ok(highCosts.data.b2b.breakEvenNote);

  const { envelope: highUnpaid } = await callToolHttp('compare_contracts', { gross: 5_000, b2bUnpaidDays: 250 });
  assert.equal(highUnpaid.data.b2b.breakEvenInvoiceNet, null);
});

test('Occupation search matches the website alias dictionary and prioritizes longer phrases', async () => {
  assert.deepEqual(ALIASES, webAliases);
  for (const q of ['główna księgowa', 'księgowa', 'lekarz weterynarii', 'lekarz', 'rekruterka', 'programista', 'sale', 'sales', 'sprzedaż']) {
    const webCode = salaryJs.parse(q).code;
    const { envelope } = await callToolHttp('find_occupation', { query: q, limit: 1 });
    assert.equal(envelope.data.matches[0].code, webCode, `Wrong first match for ${q}`);
  }

  const { envelope: chiefAcc } = await callToolHttp('find_occupation', { query: 'główna księgowa', limit: 1 });
  assert.equal(chiefAcc.data.matches.length, 1);
  assert.equal(chiefAcc.data.matches[0].code, '241');
  assert.equal(chiefAcc.data.matches[0].roleSlug, null);
  assert.deepEqual(chiefAcc.nextSteps[0].arguments, { code: '241' });

  const { envelope: vet } = await callToolHttp('find_occupation', { query: 'lekarz weterynarii', limit: 1 });
  assert.equal(vet.data.matches.length, 1);
  assert.equal(vet.data.matches[0].code, '225');
  assert.equal(vet.data.matches[0].roleSlug, 'weterynarz');
  assert.deepEqual(vet.nextSteps[0].arguments, { slug: 'weterynarz' });

  const { envelope: rec } = await callToolHttp('find_occupation', { query: 'rekruterka', limit: 1 });
  assert.equal(rec.data.matches[0].code, '242');
  assert.equal(rec.data.matches[0].matchQuality, 'alias');

  const { envelope: tr } = await callToolHttp('find_occupation', { query: 'tłumacz', limit: 1 });
  assert.equal(tr.data.matches[0].code, '264');
  assert.equal(tr.data.matches[0].roleSlug, null);

  for (const q of ['tłumacz', 'kierowca', 'kosmetyczka', 'malarz', 'pracownik socjalny', 'kosmetyczkaa']) {
    const { envelope: s1 } = await callToolHttp('find_occupation', { query: q, limit: 1 });
    const m = s1.data.matches[0];
    if (m.roleSlug !== null || !m.code) continue;
    const { envelope: s2 } = await callToolHttp('get_occupation_salary', { code: m.code });
    assert.equal(s2.data.roleSlug, null, `${q}: group ${m.code} must not identify a role page`);
    assert.ok(!JSON.stringify(s2.data).includes('/zarobki/'), `${q}: unexpected link to a different role`);
  }

  for (const [q, slug] of [['sędzia', 'sedzia'], ['kurator sądowy', 'kurator-sadowy'], ['prokurator', 'prokurator'], ['poseł', 'posel']]) {
    const { envelope: off } = await callToolHttp('find_occupation', { query: q });
    assert.equal(off.data.matches[0].roleSlug, slug, q);
    assert.equal(off.data.ambiguous, false, `${q}: a GUS hint must not make an office ambiguous`);
    const { envelope: det } = await callToolHttp('get_occupation_salary', { slug });
    assert.ok(!/miesięcznie.*miesięcznie/.test(det.explanation.split('.')[0]), `${q}: repeated monthly qualifier`);
  }

  const { envelope: searchProg } = await callToolHttp('find_occupation', {
    query: 'senior java developer Warszawa B2B',
  });
  assertUnifiedEnvelope(searchProg);
  assert.equal(searchProg.data.detectedContext.level, 'senior');
  assert.equal(searchProg.data.detectedContext.region, 'warszawa');
  assert.equal(searchProg.data.detectedContext.contract, 'b2b');
  assert.equal(searchProg.data.matches[0].code, '251');

  const { envelope: searchAcc } = await callToolHttp('find_occupation', { query: 'księgowa' });
  assert.equal(searchAcc.data.matches[0].code, '331');
  assert.equal(searchAcc.data.matches[0].roleSlug, 'ksiegowa');
  assert.equal(searchAcc.data.ambiguous, true);
  assert.ok(searchAcc.data.matches.some((m) => m.code === '241'));
});

test('Occupation pay handles conflicting identifiers, statutory roles, source dates and flat deciles', async (t) => {
  // This fixture checks the 2026 floor. The rate-year test covers the rollover separately.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-01T12:00:00Z') });
  const { rawResult: mismatch1 } = await callToolHttp('get_occupation_salary', { slug: 'pielegniarka', code: '251' });
  assert.equal(mismatch1.isError, true);
  assert.match(mismatch1.structuredContent.error, /222/);

  const { rawResult: mismatch2 } = await callToolHttp('get_occupation_salary', { slug: 'ksiegowa', code: '241' });
  assert.equal(mismatch2.isError, true);
  assert.match(mismatch2.structuredContent.error, /pass code "241" without the slug/);

  const { rawResult: mismatchPolice } = await callToolHttp('get_occupation_salary', { slug: 'policjant', code: '541' });
  assert.equal(mismatchPolice.isError, true);

  const { rawResult: mismatchJudge } = await callToolHttp('get_occupation_salary', { slug: 'sedzia', code: '331' });
  assert.equal(mismatchJudge.isError, true);

  const { envelope: searchPolice } = await callToolHttp('find_occupation', { query: 'policjant' });
  assert.equal(searchPolice.data.matches[0].kind, 'statutory_uniformed');
  assert.equal(searchPolice.data.matches[0].code, null);

  const { envelope: strazakPay } = await callToolHttp('get_occupation_salary', { slug: 'strazak' });
  assertUnifiedEnvelope(strazakPay);
  assert.equal(strazakPay.data.type, 'statutory');
  assert.match(strazakPay.explanation, /starting pay/i);

  for (const off of OFFICIALS_LIVE) {
    const { envelope: offEnv } = await callToolHttp('get_occupation_salary', { slug: off.slug });
    assertUnifiedEnvelope(offEnv);
    assert.equal(offEnv.data.kind, 'statutory_official');
    assert.equal(offEnv.data.type, 'statutory');
    assert.equal(offEnv.asOfDate, off.checked);
    assert.equal(offEnv.source.sources.length, off.sources.length);
    assert.equal(offEnv.source.sources[0].url, off.sources[0].url);
    assert.ok(offEnv.data.payTable.rows.length >= 1);
  }
  const { envelope: judgeBoth } = await callToolHttp('get_occupation_salary', { slug: 'sedzia', code: '261' });
  assert.equal(judgeBoth.asOfDate, '2026-11-23');
  assert.ok(judgeBoth.source.sources.some((s) => s.url.includes('MP/2025/743')));

  const expectedGus251 = group('251');
  const { envelope: progPay } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    level: 'senior',
    region: 'warszawa',
  });
  assertUnifiedEnvelope(progPay);
  assert.deepEqual(progPay.data.rawDeciles2024.values, expectedGus251.raw);
  assert.deepEqual(progPay.data.decilesIndexed.values, expectedGus251.d);
  assert.equal(progPay.data.netAndEmployerCostAtMedian.employerCostRounded10, employerCost(expectedGus251.median));
  assert.match(progPay.method, /October 2024/);

  const { envelope: nursePay } = await callToolHttp('get_occupation_salary', { slug: 'pielegniarka' });
  assert.equal(nursePay.data.statutoryMinimum.type, 'statutory');
  assert.ok(nursePay.data.statutoryMinimum.rows.length >= 3);

  const { envelope: hairPay } = await callToolHttp('get_occupation_salary', { slug: 'fryzjer' });
  assert.equal(hairPay.asOfDate, UPDATED);
  assert.doesNotMatch(hairPay.explanation, /one in ten earns below/i);

  const { envelope: lowBand } = await callToolHttp('get_occupation_salary', {
    code: '141',
    level: 'junior',
    region: 'lubelskie',
  });
  assert.equal(lowBand.data.bandEstimate.minWageFloorApplied, true);
  assert.equal(lowBand.data.bandEstimate.lowGross, T.minWage);
  assert.ok(lowBand.data.bandEstimate.unflooredLowGross < T.minWage);
});

test('Tool schemas reject unknown arguments, invalid types, and illegal flat-tax rates', async () => {
  for (const [tool, badArgs] of [
    ['find_occupation', { query: 'programista', extraField: true }],
    ['find_occupation', { query: 123 }],
    ['find_occupation', { query: 'programista', limit: 1.5 }],
    ['get_occupation_salary', { slug: 'zgadywany-slug-xyz' }],
    ['get_occupation_salary', { code: '251', level: 5 }],
    ['get_occupation_salary', { code: '251', region: 7 }],
    ['get_occupation_salary', { code: '251', nieznane: 1 }],
    ['calculate_net_pay', { amount: 10_000, year: [2027] }],
    ['calculate_net_pay', { amount: 10_000, year: '2027' }],
    ['calculate_net_pay', { amount: 10_000, unknownOpt: true }],
    ['compare_contracts', { gross: 10_000, b2bFlatRate: 0.5 }],
    ['compare_contracts', { gross: 10_000, b2bFlatRate: 1 }],
    ['compare_contracts', { gross: 10_000, b2bUnpaidDays: 12.5 }],
    ['compare_contracts', { gross: 10_000, foo: 'bar' }],
  ]) {
    const { rawResult } = await callToolHttp(tool, badArgs);
    assert.equal(rawResult.isError, true, `Expected a validation error for ${tool} with ${JSON.stringify(badArgs)}`);
  }
});

test('English 0.2 tool contract rejects old names and validates follow-up calls', async () => {
  const res = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result: { tools } } = await res.json();
  assert.deepEqual(tools.map(({ name }) => name), [
    'find_occupation', 'get_occupation_salary', 'calculate_net_pay', 'compare_contracts',
  ]);
  const schemas = Object.fromEntries(tools.map(({ name, inputSchema }) => [name, inputSchema]));
  assert.deepEqual(schemas.get_occupation_salary.properties.level.enum, ['typical', 'junior', 'mid', 'senior', 'lead']);
  assert.deepEqual(schemas.calculate_net_pay.properties.mode.enum, ['gross', 'net']);
  assert.ok(schemas.calculate_net_pay.properties.higherDeductibleExpenses);
  assert.deepEqual(schemas.compare_contracts.properties.b2bForm.enum, ['flat_rate', 'flat_tax', 'progressive']);
  assert.deepEqual(schemas.compare_contracts.properties.b2bSocialInsurance.enum, ['full', 'reduced', 'start_relief']);
  assert.equal(tools.some(({ inputSchema }) => Object.hasOwn(inputSchema, 'anyOf')), false);
  for (const tool of tools) {
    const [english, keywords] = tool.description.split('\nPL: ');
    assert.equal((english.match(/[.!?](?:\s|$)/g) || []).length, 1, `${tool.name} English description is not one sentence`);
    assert.ok(keywords, `${tool.name} is missing the Polish keyword line`);
    assert.ok(keywords.split(/\s+/).length <= 15, `${tool.name} Polish keywords are too long`);
  }
  const listed = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  const init = await listed.json();
  assert.equal(init.result.serverInfo.title, 'Widełki Płacowe – Polish salary data and net pay calculator');
  assert.equal(tools.find(({ name }) => name === 'find_occupation').title, 'Find a Polish occupation and its GUS group code');
  assert.equal(tools.find(({ name }) => name === 'get_occupation_salary').title, 'Get Polish salary data and GUS deciles for an occupation');
  assert.match(init.result.instructions, /Answer in the user's language/);
  assert.match(init.result.instructions, /ile zarabia księgowa/);

  for (const name of ['szukaj_zawodu', 'sprawdz_zarobki_zawodu', 'policz_netto', 'porownaj_umowy']) {
    const r = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } });
    const body = await r.clone().json();
    assert.equal(body.error.message, `Unknown tool: ${name}`);
    await assertRpcError(r, 200, -32602, 1);
  }
  for (const [name, args] of [
    ['get_occupation_salary', { code: '251', level: 'typowy' }],
    ['calculate_net_pay', { amount: 10_000, mode: 'brutto' }],
    ['calculate_net_pay', { amount: 10_000, kupPodwyzszone: true }],
    ['compare_contracts', { gross: 10_000, b2bForm: 'ryczalt' }],
    ['compare_contracts', { gross: 10_000, b2bZus: 'pref' }],
  ]) {
    const { rawResult } = await callToolHttp(name, args);
    assert.equal(rawResult.isError, true);
  }

  for (const query of ['programista', 'software engineer']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0].roleSlug, 'programista');
    assert.match(envelope.explanation, /occupation|GUS/i);
  }
  for (const [name, args] of [
    ['find_occupation', { query: 'senior software engineer Warsaw' }],
    ['get_occupation_salary', { code: '251', region: 'Warsaw' }],
    ['calculate_net_pay', { amount: 10_000, year: 2027, higherDeductibleExpenses: true }],
    ['compare_contracts', { gross: 10_000, b2bForm: 'progressive', b2bSocialInsurance: 'reduced', mandateGross: 8_000 }],
  ]) {
    const { envelope } = await callToolHttp(name, args);
    for (const followUp of envelope.nextSteps) {
      assert.ok(schemas[followUp.tool]);
      if (followUp.arguments) {
        const { rawResult } = await callToolHttp(followUp.tool, followUp.arguments);
        assert.notEqual(rawResult.isError, true, `${name} emitted an invalid next step: ${JSON.stringify(followUp)}`);
      }
    }
  }
});

test('Localized occupation text does not reuse an old template for revised source wording', () => {
  const role = ROLES.find(({ slug }) => slug === 'programista');
  assert.match(describeRole(role).limitationsNote, /software developers/);
  const revised = describeRole({ ...role, note: 'Tytuł po zmianie: 123.', factors: [...role.factors].reverse() });
  assert.match(revised.limitationsNote, /linked occupation page/);
  assert.ok(revised.factors.every((text) => /linked occupation page/.test(text)));

  const official = OFFICIALS_LIVE.find(({ slug }) => slug === 'prezydent');
  const previous = describeStatutory(official);
  assert.match(previous.payTable.note, /base amount/i);
  const current = describeStatutory({ ...official, start: { ...official.start, note: 'Tekst zmieniony.' } });
  assert.deepEqual(current.payTable.rows, previous.payTable.rows);
  assert.match(current.payTable.note, /linked occupation page/);
});

test('Both bilingual READMEs show the same current error envelope', async () => {
  const { envelope } = await callToolHttp('find_occupation', { query: 'programista', limit: 0 });
  for (const readme of ['README.md', 'README.pl.md']) {
    const contents = fs.readFileSync(path.join(repoRoot, readme), 'utf8');
    const example = contents.match(/```json\s*(\{\s*"error":[\s\S]*?)```/);
    assert.ok(example, `Missing error example: ${readme}`);
    assert.deepEqual(JSON.parse(example[1]), envelope, readme);
  }
});

test('Worker and tool results reference only the public service and official sources', async () => {
  const allowed = /^(?:widelkiplacowe\.pl|(?:[\w-]+\.)*(?:gov\.pl|zus\.pl|mojeppk\.pl))$/;
  const checkLinks = (text) => {
    for (const [_, host] of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
      assert.match(host, allowed, `Unexpected URL host: ${host}`);
    }
  };
  const sourceDir = path.join(repoRoot, 'mcp', 'src');
  for (const file of fs.readdirSync(sourceDir).filter((file) => file.endsWith('.ts'))) {
    const source = fs.readFileSync(path.join(sourceDir, file), 'utf8');
    checkLinks(source);
    for (const [, asset] of source.matchAll(/from ['"]\.\.\/\.\.\/public\/([^'"]+)['"]/g)) {
      assert.ok(['data/gus-2024.json', 'data/oferty.json'].includes(asset), `Unexpected data import: ${asset}`);
    }
  }
  for (const method of ['initialize', 'tools/list']) {
    checkLinks(await (await mcpPost({ jsonrpc: '2.0', id: 1, method, params: {} })).text());
  }
  for (const [name, args] of [
    ['find_occupation', { query: 'programista' }],
    ['get_occupation_salary', { code: '242' }],
    ['calculate_net_pay', { amount: 10_000, year: 2026, ppk: true }],
    ['compare_contracts', { gross: 10_000 }],
  ]) {
    checkLinks(JSON.stringify((await callToolHttp(name, args)).envelope));
  }
});
