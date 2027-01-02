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
const { UNIFORMED } = await import('../src/data/uniformed.ts');
const { OFFICIALS_LIVE } = await import('../src/data/officials.ts');
const { T, uop, grossFromNet, b2b, breakEven } = await import('../src/lib/b2b.ts');
const { T2027, T2027_NEW, uop2027 } = await import('../src/lib/pay2027.ts');
const { PIT2027 } = await import('../src/lib/y2027.ts');
const { group, employerCost, INDEX, UPDATED } = await import('../src/lib/pay.ts');
const { zlecenie } = await import('../src/lib/zlecenie.ts');
const { assertAllowedKeys, createEnvelope, getCurrentRatesYear, MAX_KEY_LENGTH, provenance, SITE_ORIGIN, ToolInputError, withUtm } = await import('../mcp/src/envelope.ts');
const { callMcpTool } = await import('../mcp/src/tools.ts');
const { compareContracts } = await import('../mcp/src/calculators.ts');
const { ALIASES } = await import('../mcp/src/occupations.ts');
const { describeRole, describeStatutory, fmtPln, roleCopyRevision, statutoryCopyRevision } = await import('../mcp/src/occupation-copy.ts');
const { reviewedRoleCopy, reviewedStatutoryCopy } = await import('../mcp/src/occupation-copy-revisions.ts');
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
    'Polish salary data and pay calculators: brutto netto, B2B, L4, urlop, wypowiedzenie, odprawa (GUS).',
  );
  assert.ok(manifest.description.length <= 100);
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

async function callToolHttp(name, args = {}, post = mcpPost) {
  const id = rpcId++;
  const res = await post({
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
  assert.equal(batchMixedBody[1].result.tools.length, 11);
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
    [ping, { 'Content-Type': 'application/jsonl' }, 415, -32700, null],
    [ping, { 'Content-Type': 'application/json-patch+json' }, 415, -32700, null],
    [ping, { 'Content-Type': 'text/plain; x=application/json' }, 415, -32700, null],
    ['x'.repeat(65_537), {}, 413, -32600, null],
    [ping, { 'Content-Length': '65537' }, 413, -32600, null],
    [ping, { 'MCP-Protocol-Version': '' }, 400, -32600, null],
    [{ ...ping, jsonrpc: '1.0' }, {}, 200, -32600, null],
    [{ ...ping, id: [] }, {}, 200, -32600, null],
    [{ ...ping, id: null }, {}, 200, -32600, null],
    [{ jsonrpc: '2.0', id: null, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {} } }, {}, 200, -32600, null],
    [{ jsonrpc: '2.0', id: null, method: 'tools/call', params: { name: 'calculate_net_pay', arguments: { amount: 10_000, year: 2027 } } }, {}, 200, -32600, null],
    [{ ...ping, params: [] }, {}, 200, -32602, 1],
    [{ ...ping, method: 'unknown/method' }, {}, 200, -32601, 1],
    [{ ...ping, method: 'tools/call', params: {} }, {}, 200, -32602, 1],
    [{ ...ping, id: 'tool', method: 'tools/call', params: { name: 'nie_ma_takiego', arguments: {} } }, {}, 200, -32602, 'tool'],
    [{ ...ping, method: 'tools/call', params: { name: 'nie_ma_takiego', arguments: [] } }, {}, 200, -32602, 1],
  ]) {
    await assertRpcError(await mcpPost(body, headers), status, code, id);
  }
  const missingCtReq = new Request('https://mcp.widelkiplacowe.pl/mcp', {
    method: 'POST',
    headers: { Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2024-11-05' },
    body: new TextEncoder().encode(JSON.stringify(ping)),
  });
  assert.equal(missingCtReq.headers.get('content-type'), null);
  const missingCtRes = await worker.fetch(missingCtReq);
  assert.equal(missingCtRes.headers.get('MCP-Protocol-Version'), '2024-11-05');
  await assertRpcError(missingCtRes, 415, -32700, null);

  for (const contentType of ['Application/JSON; charset=utf-8', 'application/json ; charset=utf-8']) {
    const validCtRes = await mcpPost(ping, { 'Content-Type': contentType, 'MCP-Protocol-Version': '2024-11-05' });
    assert.equal(validCtRes.status, 200);
    assert.equal(validCtRes.headers.get('MCP-Protocol-Version'), '2024-11-05');
    assert.deepEqual(await validCtRes.json(), { jsonrpc: '2.0', id: 1, result: {} });
  }

  const negotiatedHeaders = { 'MCP-Protocol-Version': '2024-11-05' };
  for (const [body, headers, status, code] of [
    [[], negotiatedHeaders, 400, -32600],
    [Array(21).fill(ping), negotiatedHeaders, 400, -32600],
    ['{niepoprawny-json', negotiatedHeaders, 400, -32700],
    [ping, { ...negotiatedHeaders, 'Content-Type': 'application/jsonl' }, 415, -32700],
    [ping, { ...negotiatedHeaders, 'Content-Type': 'application/json-patch+json' }, 415, -32700],
    [ping, { ...negotiatedHeaders, 'Content-Type': 'text/plain; x=application/json' }, 415, -32700],
    ['x'.repeat(65_537), negotiatedHeaders, 413, -32600],
    [ping, { ...negotiatedHeaders, 'Content-Length': '65537' }, 413, -32600],
  ]) {
    const res = await mcpPost(body, headers);
    assert.equal(res.headers.get('MCP-Protocol-Version'), '2024-11-05');
    await assertRpcError(res, status, code, null);
  }
  const failingBodyRes = await worker.fetch(
    new Request('https://mcp.widelkiplacowe.pl/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...negotiatedHeaders },
      duplex: 'half',
      body: new ReadableStream({
        pull(controller) {
          controller.error(new Error('stream read failure'));
        },
      }),
    }),
  );
  assert.equal(failingBodyRes.headers.get('MCP-Protocol-Version'), '2024-11-05');
  await assertRpcError(failingBodyRes, 400, -32700, null);

  for (const version of workerModule.SUPPORTED_PROTOCOL_VERSIONS) {
    await assertRpcError(await mcpPost({ ...ping, id: null }, { 'MCP-Protocol-Version': version }), 200, -32600, null);
  }
  const batchWithNullId = await mcpPost([
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 0, method: 'ping' },
    { jsonrpc: '2.0', id: '', method: 'ping' },
    { jsonrpc: '2.0', id: null, method: 'ping' },
  ]);
  assert.equal(batchWithNullId.status, 200);
  const batchWithNullIdBody = await batchWithNullId.json();
  assert.equal(batchWithNullIdBody.length, 3);
  assert.deepEqual(batchWithNullIdBody[0], { jsonrpc: '2.0', id: 0, result: {} });
  assert.deepEqual(batchWithNullIdBody[1], { jsonrpc: '2.0', id: '', result: {} });
  assert.equal(batchWithNullIdBody[2].jsonrpc, '2.0');
  assert.equal(batchWithNullIdBody[2].id, null);
  assert.equal(batchWithNullIdBody[2].result, undefined);
  assert.equal(batchWithNullIdBody[2].error.code, -32600);
  assertProvenance(batchWithNullIdBody[2].error.data, null);
  const versionRes = await mcpPost(ping, { 'MCP-Protocol-Version': '1999-01-01' });
  assert.equal(versionRes.headers.get('MCP-Protocol-Version'), '2025-11-25');
  const versionData = await assertRpcError(versionRes, 400, -32600, null);
  assert.deepEqual(versionData.supported, workerModule.SUPPORTED_PROTOCOL_VERSIONS);

  for (const [method, path, status, allow] of [
    ['GET', '/mcp', 405, 'POST, OPTIONS'],
    ['DELETE', '/mcp', 405, 'POST, OPTIONS'],
    ['PUT', '/mcp', 405, 'POST, OPTIONS'],
    ['DELETE', '/health', 405, 'GET, HEAD, OPTIONS'],
    ['POST', '/health', 405, 'GET, HEAD, OPTIONS'],
    ['PUT', '/health', 405, 'GET, HEAD, OPTIONS'],
    ['DELETE', '/', 405, 'GET, HEAD, POST, OPTIONS'],
    ['PUT', '/', 405, 'GET, HEAD, POST, OPTIONS'],
    ['GET', '/missing', 404, null],
  ]) {
    const res = await worker.fetch(new Request(`https://mcp.widelkiplacowe.pl${path}`, { method }));
    assert.equal(res.status, status);
    assert.equal(res.headers.get('Allow'), allow);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assertProvenance(body, null);
    assert.ok(body.disclaimer.includes(CONTACT_EMAIL));
  }
  const options = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', { method: 'OPTIONS' }));
  await assertEmptyResponse(options, 204);
  for (const [path, status, allow, contentType] of [
    ['/health', 200, null, 'application/json; charset=utf-8'],
    ['/health/', 200, null, 'application/json; charset=utf-8'],
    ['/', 200, null, 'application/json; charset=utf-8'],
    ['/mcp', 405, 'POST, OPTIONS', null],
    ['/missing', 404, null, null],
  ]) {
    const head = await worker.fetch(new Request(`https://mcp.widelkiplacowe.pl${path}`, { method: 'HEAD' }));
    await assertEmptyResponse(head, status);
    assert.equal(head.headers.get('Allow'), allow);
    assert.equal(head.headers.get('Content-Type'), contentType);
  }

  const healthRes = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/health', { method: 'GET' }));
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assertProvenance(health, null);
  assert.deepEqual(health.tools, ['find_occupation', 'get_occupation_salary', 'calculate_net_pay', 'compare_contracts',
    'calculate_sick_pay', 'calculate_maternity_pay', 'calculate_annual_leave', 'calculate_notice_period', 'calculate_severance', 'calculate_overtime', 'adjust_pay_for_inflation',
  ]);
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
  const limited = await mcpPost(
    body,
    { 'CF-Connecting-IP': '192.0.2.1', 'MCP-Protocol-Version': '2024-11-05' },
    { LIMITER: limiter },
  );
  assert.equal(limited.headers.get('Retry-After'), '60');
  assert.equal(limited.headers.get('MCP-Protocol-Version'), '2024-11-05');
  await assertRpcError(limited, 429, -32000, null);
  const unavailable = await mcpPost(
    body,
    { 'MCP-Protocol-Version': '2024-11-05' },
    { LIMITER: { limit: async () => { throw new Error('test binding failure'); } } },
  );
  assert.equal(unavailable.headers.get('MCP-Protocol-Version'), '2024-11-05');
  assert.doesNotMatch(await unavailable.clone().text(), /test binding failure/);
  await assertRpcError(unavailable, 503, -32603, null);
});

test('Rate year follows the selected ruleset, including on errors, independently of the GUS observation period', async () => {
  const net = (args) => callToolHttp('calculate_net_pay', args);
  const checkRates = (payload, year, { isComparison = false, b2bForm = 'flat_rate' } = {}) => {
    assertProvenance(payload, year);
    const sources = payload.source.sources.map((s) => s.url);
    assert.ok(sources.includes(S[`min${year}`].url));
    assert.ok(sources.includes(S[`cap${year}`].url));
    assert.ok(!sources.includes(S[`min${year === 2027 ? 2026 : 2027}`].url));
    if (year === 2027) {
      assert.ok(sources.includes(S.pit2027.url), '2027 response must cite pit2027 (Sejm print 3293)');
    }
    if (isComparison) {
      assert.ok(sources.includes(S.bizHealth.url), `${year} ${b2bForm ?? 'unknown'} comparison must cite bizHealth`);
      if (b2bForm === 'flat_rate') {
        assert.ok(sources.includes(S.zusHealth.url), `${year} flat_rate comparison must cite zusHealth`);
      } else {
        assert.ok(!sources.includes(S.zusHealth.url), `${year} ${b2bForm ?? 'unknown'} comparison must not cite zusHealth`);
      }
      if (year === 2027) {
        assert.ok(!sources.includes(S.zus2026.url), '2027 comparison must not cite zus2026');
        if (b2bForm === 'flat_tax') {
          assert.ok(sources.includes(S.healthDeduct2027.url), '2027 flat_tax comparison must cite healthDeduct2027');
        } else {
          assert.ok(!sources.includes(S.healthDeduct2027.url), `2027 ${b2bForm ?? 'unknown'} comparison must not cite healthDeduct2027`);
        }
      } else {
        assert.ok(sources.includes(S.zus2026.url), '2026 comparison must cite zus2026');
        assert.ok(!sources.includes(S.healthDeduct2027.url), '2026 comparison must not cite healthDeduct2027');
      }
    }
  };
  const year = 2027;
  const employment = (await net({ amount: 10_000 })).envelope;
  checkRates(employment, year);
  const comparisonSteps = employment.nextSteps.filter(({ tool }) => tool === 'compare_contracts');
  assert.equal(comparisonSteps.length, 1);
  assert.match(comparisonSteps[0].description, /2027 rates/);
  assert.equal(comparisonSteps[0].arguments.year, year);
  checkRates((await net({})).envelope, year);
  const search = await callToolHttp('find_occupation', { query: 'programista' });
  assertProvenance(search.envelope, null);
  const gus = (await callToolHttp('get_occupation_salary', { code: '251' })).envelope;
  checkRates(gus, year);
  assert.ok(gus.source.sources.some((s) => s.url === S.pit2027.url), 'get_occupation_salary({code: "251"}) must cite pit2027');
  assert.equal(gus.data.rawDeciles2024.period, '2024-10');
  assert.equal(gus.data.netAndEmployerCostAtMedian.ratesYear, year);
  assert.match(gus.nextSteps.find(({ tool }) => tool === 'compare_contracts').description, /2027 rates/);
  for (const [slug, expectedStatutoryYear] of [['policjant', 2026], ['sedzia', 2027]]) {
    assertProvenance((await callToolHttp('get_occupation_salary', { slug })).envelope, expectedStatutoryYear);
  }
  const autoCmp = (await callToolHttp('compare_contracts', { gross: 10_000 })).envelope;
  checkRates(autoCmp, year, { isComparison: true, b2bForm: 'flat_rate' });
  assert.equal(autoCmp.ratesYear, year);
  assert.equal(autoCmp.data.ratesYear, undefined);
  assert.equal(autoCmp.asOfDate, employment.asOfDate);
  const cmp8000 = (await callToolHttp('compare_contracts', { gross: 8000, year: 2027 })).envelope;
  checkRates(cmp8000, 2027, { isComparison: true, b2bForm: 'flat_rate' });
  assert.ok(cmp8000.source.sources.some((s) => s.url === S.pit2027.url), 'compare_contracts({gross: 8000, year: 2027}) must cite pit2027');
  for (const explicit of [2026, 2027]) {
    const netRes = (await net({ amount: 10_000, year: explicit })).envelope;
    checkRates(netRes, explicit);
    const { rawResult, envelope } = await net({ amount: -1, year: explicit });
    assert.equal(rawResult.isError, true);
    assert.equal(envelope.data, undefined);
    checkRates(envelope, explicit);
    const cmpRes = (await callToolHttp('compare_contracts', { gross: 10_000, year: explicit })).envelope;
    checkRates(cmpRes, explicit, { isComparison: true, b2bForm: 'flat_rate' });
    const expectedAsOf = explicit === 2027 ? PIT2027.checked : netRes.source.sources.map((s) => s.checked).sort()[0];
    assert.equal(netRes.asOfDate, expectedAsOf);
    assert.equal(cmpRes.asOfDate, expectedAsOf);
    if (explicit === 2027) {
      assert.equal(cmpRes.asOfDate, netRes.asOfDate);
      assert.equal(S.pit2027.checked, PIT2027.checked);
    }
    const cmpErr = await callToolHttp('compare_contracts', { gross: -1, year: explicit });
    assert.equal(cmpErr.rawResult.isError, true);
    checkRates(cmpErr.envelope, explicit, { isComparison: true, b2bForm: 'flat_rate' });
    for (const b2bForm of ['flat_rate', 'flat_tax', 'progressive']) {
      const formCmp = (await callToolHttp('compare_contracts', { gross: 10_000, year: explicit, b2bForm })).envelope;
      checkRates(formCmp, explicit, { isComparison: true, b2bForm });
      const formErr = await callToolHttp('compare_contracts', { gross: -1, year: explicit, b2bForm });
      assert.equal(formErr.rawResult.isError, true);
      checkRates(formErr.envelope, explicit, { isComparison: true, b2bForm });
    }
    for (const invalidForm of ['invalid', 'toString', 123, null]) {
      const invalidErr = await callToolHttp('compare_contracts', { gross: 10_000, year: explicit, b2bForm: invalidForm });
      assert.equal(invalidErr.rawResult.isError, true);
      checkRates(invalidErr.envelope, explicit, { isComparison: true, b2bForm: null });
    }
  }
  for (const [tool, args, expectedYear] of [
    ['find_occupation', {}, null],
    ['get_occupation_salary', { code: 'brak' }, null],
    ['calculate_net_pay', { amount: 1, year: 2020 }, null],
    ['calculate_net_pay', { year: '2027' }, null],
    ['calculate_net_pay', [], null],
    ['compare_contracts', { gross: -1 }, 2027],
    ['compare_contracts', { gross: 1, year: 2020 }, null],
    ['compare_contracts', { gross: 1, year: '2027' }, null],
  ]) {
    const { rawResult, envelope } = await callToolHttp(tool, args);
    assert.equal(rawResult.isError, true);
    assert.ok(envelope.error);
    assertProvenance(envelope, expectedYear);
    if (expectedYear === null) assert.equal(new URL(envelope.source.sources[0].url).pathname, '/regulamin/');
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
    const expectedYouthMonth = zlecenie(gross, { under26: true }, T).youthMonth;
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    assert.equal(envYoung.data.net, expected26Young.net);
    assert.deepEqual(envYoung.data.months, expected26Young.months);
    assert.equal(envYoung.data.youthMonth, expectedYouthMonth);
    if (expectedYouthMonth) {
      assert.match(
        envYoung.explanation,
        new RegExp(`Under-26 tax relief \\(85,528 PLN annual limit\\) ends in ${monthNames[expectedYouthMonth - 1]}\\b`),
      );
      assert.equal(
        envYoung.explanation.match(/take-home pay changes from/g)?.length ?? 0,
        expected26Young.months[0] === expected26Young.months[11] ? 0 : 1,
        `expected January-to-December net change note count to match pay change for ${gross} gross under26`,
      );
    } else {
      assert.doesNotMatch(envYoung.explanation, /Under-26 tax relief .* ends in/);
    }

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
    const expectedZlStudent = zlecenie(gross, { student: true, pit2: true });
    const expectedBe = breakEven(expected26.net);
    const expectedB2bSame = b2b(gross);
    const expectedB2bBudget = b2b(expected26.erCost);

    const { envelope: envCmp } = await callToolHttp('compare_contracts', { gross, year: 2026 });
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
    assert.equal(envCmp.data.disclaimer, undefined);
    for (const urlVal of Object.values(envCmp.data.relatedUrls)) {
      assert.equal(new URL(urlVal).searchParams.get('utm_source'), 'mcp');
    }

    const expectedZlPit2_27 = zlecenie(gross, { sick: false, pit2: true }, T2027);
    const expectedBe27 = breakEven(expected27.net, undefined, T2027);
    const expectedB2bSame27 = b2b(gross, undefined, T2027);
    const expectedB2bBudget27 = b2b(expected27.erCost, undefined, T2027);
    const { envelope: envCmp27 } = await callToolHttp('compare_contracts', { gross, year: 2027 });
    assertUnifiedEnvelope(envCmp27);
    assert.equal(envCmp27.ratesYear, 2027);
    assert.equal(envCmp27.data.ratesYear, undefined);
    assert.equal(envCmp27.data.uop.netAvgMonthly, expected27.net);
    assert.equal(envCmp27.data.uop.employerCostAvgMonthly, expected27.erCost);
    assert.equal(envCmp27.data.b2b.breakEvenInvoiceNet, expectedBe27);
    assert.equal(envCmp27.data.b2b.atSameNominalAmount.netInPocketAvgMonthly, expectedB2bSame27.net);
    assert.equal(envCmp27.data.b2b.atSameNominalAmount.incomeTax, expectedB2bSame27.tax);
    assert.equal(envCmp27.data.b2b.atSameNominalAmount.healthContribution, expectedB2bSame27.health);
    assert.equal(envCmp27.data.b2b.atEmployerBudget.netInPocketAvgMonthly, expectedB2bBudget27.net);
    assert.deepEqual(envCmp27.data.mandate.selected, expectedZlPit2_27);
  }
});

test('2027 compare_contracts matches website figures for 15,000 PLN across all B2B regimes and 4,850 PLN mandate', async () => {
  const { envelope: ryczalt } = await callToolHttp('compare_contracts', {
    gross: 15_000, year: 2027, b2bForm: 'flat_rate', b2bFlatRate: 0.12,
  });
  assert.equal(ryczalt.ratesYear, 2027);
  assert.equal(ryczalt.data.b2b.atSameNominalAmount.netInPocketAvgMonthly, 8_879.57);
  assert.equal(ryczalt.data.b2b.breakEvenInvoiceNet, 16_450);
  const estimateRe = /estimate based on the Q4 2025 average wage \(9,228\.64 PLN\) until GUS publishes Q4 2026 in late January 2027/;
  assert.match(ryczalt.explanation, estimateRe);
  assert.match(ryczalt.method, estimateRe);
  assert.match(ryczalt.data.assumptions.b2b.healthContributionNote, estimateRe);

  const { envelope: liniowy } = await callToolHttp('compare_contracts', {
    gross: 15_000, year: 2027, b2bForm: 'flat_tax',
  });
  assert.equal(liniowy.data.b2b.atSameNominalAmount.netInPocketAvgMonthly, 8_503.18);
  assert.equal(liniowy.data.assumptions.b2b.healthContributionNote, undefined);
  assert.doesNotMatch(liniowy.explanation, estimateRe);
  assert.doesNotMatch(liniowy.method, estimateRe);

  const { envelope: skala } = await callToolHttp('compare_contracts', {
    gross: 15_000, year: 2027, b2bForm: 'progressive',
  });
  assert.equal(skala.data.b2b.atSameNominalAmount.netInPocketAvgMonthly, 8_812.80);
  assert.equal(skala.data.assumptions.b2b.healthContributionNote, undefined);
  assert.doesNotMatch(skala.explanation, estimateRe);
  assert.doesNotMatch(skala.method, estimateRe);

  const { envelope: mandate26 } = await callToolHttp('compare_contracts', { gross: 4_850, year: 2026 });
  assert.equal(mandate26.data.assumptions.b2b.healthContributionNote, undefined);
  assert.doesNotMatch(mandate26.explanation, estimateRe);
  const { envelope: mandate27 } = await callToolHttp('compare_contracts', { gross: 4_850, year: 2027 });
  assert.equal(Math.round((mandate26.data.mandate.selected.erCost - mandate27.data.mandate.selected.erCost) * 100) / 100, 118.83);
});

test('compare_contracts aligns under-26 mandate variants with mandatePit2 in 2026 and 2027', async () => {
  for (const [year, rates] of [[2026, T], [2027, T2027]]) {
    for (const mandatePit2 of [true, false]) {
      const expectedStudent = zlecenie(10_000, { student: true, pit2: mandatePit2 }, rates);
      const { envelope: envStudent } = await callToolHttp('compare_contracts', {
        gross: 10_000,
        year,
        mandateStudent: true,
        mandatePit2,
      });
      assert.deepEqual(envStudent.data.mandate.selected, expectedStudent);
      assert.deepEqual(envStudent.data.mandate.variants.studentUnder26, envStudent.data.mandate.selected);
      assert.equal(envStudent.data.mandate.variants.studentUnder26.net, envStudent.data.mandate.selected.net);
      assert.equal(envStudent.data.mandate.variants.studentUnder26.pit, envStudent.data.mandate.selected.pit);

      const expectedUnder26 = zlecenie(10_000, { under26: true, sick: false, pit2: mandatePit2 }, rates);
      const { envelope: envUnder26 } = await callToolHttp('compare_contracts', {
        gross: 10_000,
        year,
        mandateUnder26: true,
        mandatePit2,
      });
      assert.deepEqual(envUnder26.data.mandate.selected, expectedUnder26);
      assert.deepEqual(envUnder26.data.mandate.variants.under26NoSchool, envUnder26.data.mandate.selected);
      assert.equal(envUnder26.data.mandate.variants.under26NoSchool.net, envUnder26.data.mandate.selected.net);
      assert.equal(envUnder26.data.mandate.variants.under26NoSchool.pit, envUnder26.data.mandate.selected.pit);

      if (year === 2027) {
        assert.equal(envStudent.data.mandate.variants.studentUnder26.net, mandatePit2 ? 9_824.25 : 9_724.25);
        assert.equal(envUnder26.data.mandate.variants.under26NoSchool.net, mandatePit2 ? 7_930.59 : 7_830.59);
      }
    }

    // Below the 85,528 PLN annual youth cap, PIT is 0 regardless of mandatePit2
    const { envelope: belowCapStudent } = await callToolHttp('compare_contracts', {
      gross: 6_000,
      year,
      mandateStudent: true,
      mandatePit2: true,
    });
    assert.deepEqual(belowCapStudent.data.mandate.variants.studentUnder26, belowCapStudent.data.mandate.selected);
    assert.equal(belowCapStudent.data.mandate.variants.studentUnder26.pit, 0);

    const { envelope: belowCapUnder26 } = await callToolHttp('compare_contracts', {
      gross: 6_000,
      year,
      mandateUnder26: true,
      mandatePit2: true,
    });
    assert.deepEqual(belowCapUnder26.data.mandate.variants.under26NoSchool, belowCapUnder26.data.mandate.selected);
    assert.equal(belowCapUnder26.data.mandate.variants.under26NoSchool.pit, 0);
  }
});

test('zlecenie and compare_contracts cap voluntary sickness base at 250% of avgWageForecast in 2026 and 2027', async () => {
  // 2026: 250% * 9,420 = 23,550.00 PLN -> max 576.98 PLN/mo voluntary sickness (art. 20 ust. 3, Dz.U. 2026 poz. 1474)
  const z26 = zlecenie(25_000, { sick: true, pit2: false }, T);
  assert.equal(z26.social, 3_228.71);
  assert.equal(z26.net, 17_722.21); // 12% withheld all year, also above the 120,000 PLN threshold
  const z26NoSick = zlecenie(25_000, { sick: false, pit2: false }, T);
  assert.equal(Math.round((z26.social - z26NoSick.social) * 100) / 100, 576.98);

  const { envelope: cmp26 } = await callToolHttp('compare_contracts', {
    gross: 25_000,
    year: 2026,
    mandateSick: true,
    mandatePit2: false,
  });
  assertUnifiedEnvelope(cmp26);
  assert.deepEqual(cmp26.data.mandate.selected, z26);
  assert.equal(cmp26.data.mandate.selected.social, 3_228.71);
  assert.equal(cmp26.data.mandate.selected.net, 17_722.21);
  const z26Pit2 = zlecenie(25_000, { sick: true, pit2: true }, T);
  assert.deepEqual(cmp26.data.mandate.variants.withSickAndPit2, z26Pit2);

  // 2027: 250% * 10,033 = 25,082.50 PLN -> max 614.52 PLN/mo voluntary sickness (M.P. 2026 poz. 1098)
  const z27 = zlecenie(30_000, { sick: true, pit2: true }, T2027);
  assert.equal(z27.social, 3_438.81);
  assert.equal(z27.net, 21_920.6);
  const z27NoSick = zlecenie(30_000, { sick: false, pit2: true }, T2027);
  assert.equal(Math.round((z27.social - z27NoSick.social) * 100) / 100, 614.52);

  const { envelope: cmp27 } = await callToolHttp('compare_contracts', {
    gross: 30_000,
    year: 2027,
    mandateSick: true,
    mandatePit2: true,
  });
  assertUnifiedEnvelope(cmp27);
  assert.deepEqual(cmp27.data.mandate.selected, z27);
  assert.deepEqual(cmp27.data.mandate.variants.withSickAndPit2, z27);
  assert.equal(cmp27.data.mandate.selected.social, 3_438.81);
  assert.equal(cmp27.data.mandate.selected.net, 21_920.6);
});

test('Contract comparison preserves options and detects unreachable break-even', async () => {
  const { envelope: a } = await callToolHttp('compare_contracts', {
    gross: 15_000,
    year: 2026,
    b2bRate: 20_000,
    b2bForm: 'flat_rate',
    b2bFlatRate: 0.12,
    ppk: true,
    under26: true,
  });
  const { envelope: b } = await callToolHttp('compare_contracts', {
    gross: 15_000,
    year: 2026,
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

  const { envelope: highCosts } = await callToolHttp('compare_contracts', { gross: 5_000, year: 2026, b2bCosts: 8_000 });
  assert.equal(highCosts.data.b2b.breakEvenInvoiceNet, 18_120);
  assert.equal(highCosts.data.b2b.breakEvenNote, null);

  const { envelope: highUnpaid } = await callToolHttp('compare_contracts', { gross: 5_000, year: 2026, b2bUnpaidDays: 250 });
  assert.equal(highUnpaid.data.b2b.breakEvenInvoiceNet, 176_100);
  assert.equal(highUnpaid.data.b2b.breakEvenNote, null);

  const { envelope: ryczaltBoundary } = await callToolHttp('compare_contracts', {
    gross: 34_606,
    year: 2026,
    b2bForm: 'flat_rate',
    b2bFlatRate: 0.12,
  });
  assert.equal(ryczaltBoundary.data.b2b.breakEvenInvoiceNet, 29_950);
  assert.equal(ryczaltBoundary.data.b2b.breakEvenNote, null);

  const { envelope: zeroBillable } = await callToolHttp('compare_contracts', { gross: 5_000, year: 2026, b2bUnpaidDays: 261 });
  assert.equal(zeroBillable.data.b2b.breakEvenInvoiceNet, null);
  assert.ok(zeroBillable.data.b2b.breakEvenNote);
  assert.match(zeroBillable.data.b2b.breakEvenNote, /261/);
});

test('Contract comparison enforces 12-month mandate annual caps (youth, 32% PIT, 30x ZUS)', async () => {
  const { envelope: young } = await callToolHttp('compare_contracts', {
    gross: 10_000,
    year: 2026,
    under26: true,
    mandatePit2: false,
  });
  const expYoung = zlecenie(10_000, { under26: true, sick: false, pit2: false });
  assert.deepEqual(young.data.mandate.selected, expYoung);
  assert.equal(young.data.mandate.selected.youthMonth, 9);
  assert.ok(young.data.mandate.selected.pit > 0);
  assert.ok(young.data.mandate.selected.net < 8_075.34);
  assert.match(young.explanation, /month 9/i);
  assert.ok(young.data.assumptions.mandate.capNotes?.length);

  const { envelope: youngPit2 } = await callToolHttp('compare_contracts', {
    gross: 8_000,
    year: 2026,
    under26: true,
    mandatePit2: true,
  });
  assert.equal(youngPit2.data.uop.youthMonth, 11);
  assert.equal(youngPit2.data.mandate.selected.youthMonth, 11);
  assert.match(youngPit2.data.assumptions.mandate.note, /85,528 PLN youth, 282,600 PLN ZUS\)\. The payer withholds 12% PIT all year/);
  assert.match(youngPit2.explanation, /month 11/i);

  const { envelope: youngPpk } = await callToolHttp('compare_contracts', {
    gross: 7_700,
    year: 2026,
    under26: true,
    ppk: true,
  });
  assert.equal(youngPpk.data.uop.youthMonth, 11);
  assert.equal(youngPpk.data.mandate.selected.youthMonth, 12);

  const { envelope: notYoung } = await callToolHttp('compare_contracts', {
    gross: 8_000,
    year: 2026,
    under26: false,
  });
  assert.equal(notYoung.data.uop.youthMonth, null);
  assert.equal(notYoung.data.mandate.selected.youthMonth, null);

  const { envelope: student } = await callToolHttp('compare_contracts', {
    gross: 10_000,
    year: 2026,
    mandateStudent: true,
    mandatePit2: false,
  });
  assert.equal(student.data.mandate.selected.social, 0);
  assert.equal(student.data.mandate.selected.health, 0);
  assert.equal(student.data.mandate.selected.youthMonth, 9);
  assert.ok(student.data.mandate.selected.pit > 0);

  const { envelope: highPit } = await callToolHttp('compare_contracts', { gross: 15_000, year: 2026, mandatePit2: false });
  assert.equal(highPit.data.mandate.selected.thresholdMonth, 12);
  assert.match(highPit.explanation, /32% rate is settled in the annual tax return/i);

  const { envelope: zusCap } = await callToolHttp('compare_contracts', { gross: 25_000, year: 2026 });
  assert.equal(zusCap.data.mandate.selected.zusCapMonth, 12);
  assert.match(zusCap.explanation, /30x ZUS/i);

  // 2026 vs 2027 rates parity on zlecenie(): FP threshold (4,806 vs 4,950 PLN) and 30x ZUS cap (282,600 vs 300,990 PLN).
  const zlMin26 = zlecenie(4_850, { sick: false, pit2: true }, T);
  const zlMin27 = zlecenie(4_850, { sick: false, pit2: true }, T2027);
  assert.equal(zlMin26.erCost, 5_843.29);
  assert.equal(zlMin27.erCost, 5_724.46);
  const { envelope: cmpMin26 } = await callToolHttp('compare_contracts', { gross: 4_850, year: 2026 });
  assert.equal(cmpMin26.data.mandate.selected.erCost, 5_843.29);

  const zlCap26 = zlecenie(25_000, { sick: false, pit2: true }, T);
  const zlCap27Below = zlecenie(25_000, { sick: false, pit2: true }, T2027);
  const zlCap27Above = zlecenie(26_000, { sick: false, pit2: true }, T2027);
  assert.equal(zlCap26.zusCapMonth, 12);
  assert.equal(zlCap27Below.zusCapMonth, null);
  assert.equal(zlCap27Above.zusCapMonth, 12);

  // Optional middle PIT bracket (pitMid / pitMidThreshold) in T2027_NEW.
  const zlPitOld = zlecenie(15_000, { sick: false, pit2: false }, T2027);
  const zlPitNew = zlecenie(15_000, { sick: false, pit2: false }, T2027_NEW);
  assert.equal(zlPitOld.thresholdMonth, 12);
  assert.equal(zlPitNew.thresholdMonth, null);
  // Withholding is the same; the brackets differ only in the annual return.
  assert.equal(zlPitNew.pit, zlPitOld.pit);
  assert.equal(zlPitNew.doplata, 0);
  const { envelope: cmp15 } = await callToolHttp('compare_contracts', { gross: 15_000, year: 2027, mandatePit2: false });
  assert.equal(cmp15.data.mandate.selected.net, 10_835.01);
  assert.match(cmp15.explanation, /payer withholds 12% all year/);
  assert.doesNotMatch(JSON.stringify(cmp15), /32% PIT bracket starts/);
});

test('Contract comparison normalizes statutory exemptions in assumptions and cites PPK when enabled', async () => {
  const assertNextStepsValid = async (envelope, label) => {
    for (const step of envelope.nextSteps) {
      if (!step.arguments) continue;
      const { rawResult } = await callToolHttp(step.tool, step.arguments);
      assert.notEqual(rawResult.isError, true, `${label}: nextStep failed: ${JSON.stringify(step)}`);
    }
  };

  // 1. B2B start-up relief disables voluntary sickness insurance in metadata, method, notes, and nextSteps
  for (const args of [
    { gross: 10_000, year: 2026, b2bSocialInsurance: 'start_relief' },
    { gross: 10_000, year: 2026, b2bSocialInsurance: 'start_relief', b2bSick: true },
  ]) {
    const { envelope } = await callToolHttp('compare_contracts', args);
    const expectedB2b = b2b(10_000, { form: 'ryczalt', ryczaltRate: 0.12, zus: 'start', sick: false, costs: 300, unpaidDays: 28 });
    assert.equal(envelope.data.assumptions.b2b.zus, 'start_relief');
    assert.equal(envelope.data.assumptions.b2b.zusMonthlyTotal, 0);
    assert.equal(envelope.data.assumptions.b2b.sickInsurance, false);
    assert.equal(envelope.data.b2b.atSameNominalAmount.sickPayMonthly80, 0);
    assert.equal(envelope.data.b2b.atSameNominalAmount.netInPocketAvgMonthly, expectedB2b.net);
    assert.match(envelope.method, /ZUS start-up relief no sickness/);
    assert.match(envelope.data.nonMonetaryDifferences.sickLeave80, /without voluntary sickness insurance/);
    assert.equal(envelope.nextSteps[0].arguments.b2bSick, false);
    await assertNextStepsValid(envelope, JSON.stringify(args));
  }

  // 2. Student under 26 on mandate normalizes under26, sickInsurance, note, and pit2 (within annual youth limit)
  for (const args of [
    { gross: 6_000, year: 2026, mandateStudent: true },
    { gross: 6_000, year: 2026, mandateStudent: true, mandateSick: true },
  ]) {
    const { envelope } = await callToolHttp('compare_contracts', args);
    const expectedMandate = zlecenie(6_000, { student: true });
    assert.deepEqual(envelope.data.mandate.selected, expectedMandate);
    assert.equal(envelope.data.mandate.selected.social, 0);
    assert.equal(envelope.data.mandate.selected.health, 0);
    assert.equal(envelope.data.mandate.selected.pit, 0);
    assert.equal(envelope.data.assumptions.mandate.studentUnder26, true);
    assert.equal(envelope.data.assumptions.mandate.under26, true);
    assert.equal(envelope.data.assumptions.mandate.sickInsurance, false);
    assert.equal(envelope.data.assumptions.mandate.pit2, false);
    assert.match(envelope.data.assumptions.mandate.note, /Student under 26.*exempt from ZUS.*PIT/i);
    assert.doesNotMatch(envelope.method, /sole ZUS/i);
    assert.match(envelope.method, /student under 26: ZUS and health exempt, PIT exempt up to 85,528 PLN\/yr\)/i);
    assert.equal(envelope.nextSteps[0].arguments.mandateStudent, true);
    assert.equal(envelope.nextSteps[0].arguments.mandateUnder26, true);
    assert.equal(envelope.nextSteps[0].arguments.mandateSick, undefined);
    assert.equal(envelope.nextSteps[0].arguments.mandatePit2, false);
    assert.ok(envelope.source.sources.some((s) => s.url === S.youth.url));
    await assertNextStepsValid(envelope, JSON.stringify(args));
  }

  // Student under 26 above the 85,528 PLN annual youth limit keeps PIT-2 active for taxed months while still disabling sickness insurance
  const { envelope: studentAboveCap } = await callToolHttp('compare_contracts', {
    gross: 10_000,
    year: 2026,
    mandateStudent: true,
    mandateSick: true,
    mandatePit2: true,
  });
  const expectedStudentAboveCap = zlecenie(10_000, { student: true, pit2: true });
  assert.deepEqual(studentAboveCap.data.mandate.selected, expectedStudentAboveCap);
  assert.equal(studentAboveCap.data.mandate.selected.social, 0);
  assert.equal(studentAboveCap.data.mandate.selected.health, 0);
  assert.equal(studentAboveCap.data.mandate.selected.youthMonth, 9);
  assert.ok(studentAboveCap.data.mandate.selected.pit > 0);
  assert.equal(studentAboveCap.data.assumptions.mandate.sickInsurance, false);
  assert.equal(studentAboveCap.data.assumptions.mandate.pit2, true);
  assert.match(studentAboveCap.data.assumptions.mandate.note, /Student under 26.*exempt from ZUS.*85,528 PLN/i);
  assert.doesNotMatch(studentAboveCap.method, /sole ZUS/i);
  assert.match(studentAboveCap.method, /student under 26: ZUS and health exempt, PIT exempt up to 85,528 PLN\/yr, 20% KUP and PIT-2 above limit/i);
  assert.equal(studentAboveCap.nextSteps[0].arguments.mandateSick, undefined);
  await assertNextStepsValid(studentAboveCap, 'studentAboveCap');

  const { envelope: studentAboveCapNoPit2 } = await callToolHttp('compare_contracts', {
    gross: 10_000,
    year: 2026,
    mandateStudent: true,
    mandatePit2: false,
  });
  assert.equal(studentAboveCapNoPit2.data.mandate.selected.youthMonth, 9);
  assert.equal(studentAboveCapNoPit2.data.assumptions.mandate.pit2, false);
  assert.match(studentAboveCapNoPit2.data.assumptions.mandate.note, /Student under 26.*exempt from ZUS.*85,528 PLN/i);
  assert.doesNotMatch(studentAboveCapNoPit2.method, /sole ZUS/i);
  assert.match(studentAboveCapNoPit2.method, /student under 26: ZUS and health exempt, PIT exempt up to 85,528 PLN\/yr, 20% KUP above limit/i);
  await assertNextStepsValid(studentAboveCapNoPit2, 'studentAboveCapNoPit2');

  // 3. Under-26 (non-student) mandate normalizes pit2 to false within annual youth limit while keeping ZUS coverage
  for (const args of [
    { gross: 6_000, year: 2026, mandateUnder26: true },
    { gross: 6_000, year: 2026, mandateUnder26: true, mandatePit2: true },
  ]) {
    const { envelope } = await callToolHttp('compare_contracts', args);
    const expectedMandate = zlecenie(6_000, { under26: true, sick: false, pit2: false });
    assert.deepEqual(envelope.data.mandate.selected, expectedMandate);
    assert.equal(envelope.data.assumptions.mandate.studentUnder26, false);
    assert.equal(envelope.data.assumptions.mandate.under26, true);
    assert.equal(envelope.data.assumptions.mandate.pit2, false);
    assert.match(envelope.data.assumptions.mandate.note, /Sole ZUS mandate/);
    assert.match(envelope.method, /mandate \(6,000 PLN gross, sole ZUS, 20% KUP, under-26 relief up to 85,528 PLN\/yr\)/);
    assert.equal(envelope.nextSteps[0].arguments.mandateUnder26, true);
    assert.equal(envelope.nextSteps[0].arguments.mandatePit2, false);
    assert.ok(envelope.source.sources.some((s) => s.url === S.youth.url));
    await assertNextStepsValid(envelope, JSON.stringify(args));
  }

  // Non-student mandate with voluntary sickness insurance also matches between method and assumptions.mandate.note
  const { envelope: mandateWithSick } = await callToolHttp('compare_contracts', {
    gross: 10_000,
    year: 2026,
    mandateSick: true,
  });
  assert.equal(mandateWithSick.data.assumptions.mandate.sickInsurance, true);
  assert.match(mandateWithSick.data.assumptions.mandate.note, /Sole ZUS mandate/);
  assert.match(mandateWithSick.method, /mandate \(10,000 PLN gross, sole ZUS with sickness, 20% KUP, PIT-2\)/);
  await assertNextStepsValid(mandateWithSick, 'mandateWithSick');

  // 4. PPK source citation included when ppk: true and omitted when ppk: false (2026 and 2027)
  const { envelope: withPpk } = await callToolHttp('compare_contracts', { gross: 10_000, year: 2026, ppk: true });
  const expectedUopPpk = uop(10_000, { ppk: true, t: T });
  assert.equal(withPpk.data.uop.ppkEmployeeAvgMonthly, expectedUopPpk.ppk);
  assert.equal(withPpk.data.uop.netAvgMonthly, expectedUopPpk.net);
  assert.ok(
    withPpk.source.sources.some((s) => s.name === S.ppkWho.name && s.url === S.ppkWho.url),
    'Expected mojePPK source when ppk is true',
  );
  await assertNextStepsValid(withPpk, 'ppk: true');

  const { envelope: withPpk27 } = await callToolHttp('compare_contracts', { gross: 10_000, year: 2027, ppk: true });
  assert.ok(
    withPpk27.source.sources.some((s) => s.name === S.ppkWho.name && s.url === S.ppkWho.url),
    'Expected mojePPK source when ppk is true in 2027',
  );
  await assertNextStepsValid(withPpk27, 'ppk: true (2027)');

  const { envelope: withoutPpk } = await callToolHttp('compare_contracts', { gross: 10_000, year: 2026, ppk: false });
  assert.equal(withoutPpk.data.uop.ppkEmployeeAvgMonthly, 0);
  assert.equal(
    withoutPpk.source.sources.some((s) => s.url === S.ppkWho.url),
    false,
    'Did not expect mojePPK source when ppk is false',
  );
  await assertNextStepsValid(withoutPpk, 'ppk: false');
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
  assert.equal(chiefAcc.data.matches[0].code, '121');
  assert.equal(chiefAcc.data.matches[0].roleSlug, null);
  assert.deepEqual(chiefAcc.nextSteps[0].arguments, { code: '121', level: 'lead' });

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

test('Occupation search computes ambiguity and comparison eligibility before slicing to limit', async () => {
  for (const query of ['księgowa', 'accountant', 'programista']) {
    const { envelope } = await callToolHttp('find_occupation', { query, limit: 1 });
    assert.equal(envelope.data.matches.length, 1, `${query}: limit 1 must return one match`);
    assert.equal(envelope.data.ambiguous, true, `${query}: multi-group query must remain ambiguous at limit 1`);
    assert.match(
      envelope.explanation,
      /^Several occupations match /,
      `${query}: disambiguation explanation must be preserved at limit 1`,
    );
  }

  for (const query of ['dentysta', 'policjant', 'sędzia']) {
    const { envelope } = await callToolHttp('find_occupation', { query, limit: 1 });
    assert.equal(envelope.data.matches.length, 1, `${query}: limit 1 must return one match`);
    assert.equal(envelope.data.ambiguous, false, `${query}: single-target or statutory office must stay unambiguous at limit 1`);
    assert.match(envelope.explanation, /^Matched /, `${query}: single-match explanation expected at limit 1`);
  }

  const { envelope: fuzzy } = await callToolHttp('find_occupation', { query: 'kosmetyczkaa', limit: 1 });
  assert.equal(fuzzy.data.matches.length, 1);
  assert.equal(fuzzy.data.matches[0].matchQuality, 'fuzzy');
  assert.equal(fuzzy.data.ambiguous, true);

  const { envelope: multiCompare } = await callToolHttp('find_occupation', {
    query: 'lekarz lub pielęgniarka Warszawa i Kraków',
    limit: 1,
  });
  assert.equal(multiCompare.data.intent, 'compare_locations');
  assert.equal(multiCompare.data.matches.length, 1);
  assert.equal(multiCompare.data.ambiguous, true);
  assert.deepEqual(multiCompare.nextSteps, []);
  assert.match(multiCompare.explanation, /Clarify the occupation before comparing the locations\./);
});

test('Fuzzy occupation search filters aggregate pay words while keeping valid typos', async () => {
  for (const query of ['średnia pensja dla Wrocławia', 'średnia pensja dla kryptoanalityka']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.deepEqual(envelope.data.matches, [], `${query}: pay words must not produce false fuzzy matches`);
    assert.equal(envelope.data.ambiguous, false, `${query}: zero matches must not be ambiguous`);
  }

  const { envelope: typo } = await callToolHttp('find_occupation', { query: 'kosmetyczkaa' });
  assert.equal(typo.data.matches[0]?.code, '514');
  assert.equal(typo.data.matches[0]?.matchQuality, 'fuzzy');

  const { envelope: typoWithPayWords } = await callToolHttp('find_occupation', {
    query: 'średnia pensja dla naucziciela szkoły średniej',
  });
  assert.ok(typoWithPayWords.data.matches.length > 0, 'misspelled occupation with pay words should still match');
  assert.ok(typoWithPayWords.data.matches.some((m) => m.code === '233'), 'should include secondary school teachers (233)');
  assert.ok(typoWithPayWords.data.matches.every((m) => m.matchQuality === 'fuzzy'));

  const { envelope: typoSingleWithPayWords } = await callToolHttp('find_occupation', {
    query: 'średnia pensja dla kosmetyczkaa',
  });
  assert.equal(typoSingleWithPayWords.data.matches[0]?.code, '514');
  assert.equal(typoSingleWithPayWords.data.matches[0]?.matchQuality, 'fuzzy');
});

// Set MCP_REGRESSION_URL to the local Wrangler endpoint to run these same
// protocol assertions over HTTP in the Workers runtime.

function callRegionalTool(name, args) {
  const rawUrl = process.env.MCP_REGRESSION_URL;
  if (!rawUrl) return callToolHttp(name, args);
  const url = new URL(rawUrl);
  assert.equal(url.protocol, 'http:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.pathname, '/mcp');
  return callToolHttp(name, args, (body) => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  }));
}

test('Codex audit regression covers all 15 prompts through MCP tools/call', async (t) => {
  const find = async (query) => (await callRegionalTool('find_occupation', { query, limit: 3 })).envelope;
  const pay = async (args) => (await callRegionalTool('get_occupation_salary', args)).envelope;
  const calc = async (args) => (await callRegionalTool('calculate_net_pay', args)).envelope;
  const checkOccupation = async (query, code, region, level = 'typical') => {
    const lookup = await find(query);
    assert.equal(lookup.data.matches[0]?.code, code);
    assert.equal(lookup.data.detectedContext.region, region);
    assert.equal(lookup.data.detectedContext.level, level);
    const step = lookup.nextSteps[0];
    assert.equal(step.tool, 'get_occupation_salary');
    const result = await pay(step.arguments);
    assert.equal(result.data.code, code);
    assert.equal(result.data.bandEstimate.region, region);
    assert.equal(result.data.bandEstimate.level, level);
    assert.match(result.data.bandEstimate.note, /no separate city, specialisation or remote-work estimates/);
    if (region !== 'polska') {
      assert.equal(result.nextSteps.find(({ tool }) => tool === 'calculate_net_pay').arguments.amount, result.data.bandEstimate.midGross);
      const compareStep = result.nextSteps.find(({ tool }) => tool === 'compare_contracts');
      assert.equal(compareStep.arguments.gross, result.data.bandEstimate.midGross);
      assert.match(compareStep.description, /2027 rates/);
    }
    return lookup;
  };
  const checkForeign = async (query, expected) => {
    const result = await find(query);
    assert.equal(result.data.intent, 'unsupported_geography');
    assert.equal(result.data.detectedContext.region, null);
    assert.ok(result.data.foreignPlaces.includes(expected));
    assert.deepEqual(result.data.matches, []);
    assert.deepEqual(result.nextSteps, []);
    assert.match(result.explanation, /Poland only/);
  };

  const cases = [
    ['Kraków city average', async () => {
      const result = await find('Średnia pensja w Krakowie');
      assert.equal(result.data.intent, 'regional_pay');
      assert.equal(new URL(result.url).pathname, '/zarobki-w-regionie/krakow/');
      assert.deepEqual(result.data.matches, []);
      assert.deepEqual(result.nextSteps, []);
    }],
    ['national median', async () => {
      const result = await find('Mediana wynagrodzeń w Polsce');
      assert.equal(result.data.intent, 'median_pay');
      assert.equal(new URL(result.url).hash, '#mediana');
      assert.match(result.explanation, /median.*reporting period/);
      assert.deepEqual(result.data.matches, []);
      assert.deepEqual(result.nextSteps, []);
    }],
    ['nurse in Berlin', () => checkForeign('Ile zarabia pielęgniarka w Berlinie?', 'Berlin')],
    ['C+E driver in Czechia', () => checkForeign('Kierowca C+E w Czechach', 'Czechia')],
    ['senior Java developer in Wrocław', () => checkOccupation('Senior Java developer Wrocław', '251', 'dolnośląskie', 'senior')],
    ['junior accountant in Łódź without diacritics', async () => {
      const lookup = await checkOccupation('mlodsza ksiegowa Lodz', '331', 'łódzkie', 'junior');
      assert.equal(lookup.data.matches[0].roleSlug, 'ksiegowa');
      const alternate = lookup.nextSteps.find(({ arguments: args }) => args.code === '121');
      assert.equal(alternate.arguments.region, 'łódzkie');
      assert.equal(alternate.arguments.level, 'junior');
    }],
    ['warehouse worker in Lubuskie', () => checkOccupation('Magazynier w województwie lubuskim', '432', 'lubuskie')],
    ['electrician in Gdańsk and Gdynia', async () => {
      const result = await find('Elektryk w Gdańsku i Gdyni');
      assert.equal(result.data.intent, 'compare_locations');
      assert.deepEqual(result.data.locations, [{ name: 'Gdańsk', region: 'pomorskie' }, { name: 'Gdynia', region: 'pomorskie' }]);
      assert.match(result.explanation, /one regional estimate/);
      assert.deepEqual(result.nextSteps.map(({ arguments: args }) => args), [{ slug: 'elektryk', region: 'pomorskie' }]);
      assert.equal((await pay(result.nextSteps[0].arguments)).data.code, '741');
    }],
    ['nurse in Warsaw and Kraków', async () => {
      const result = await find('Pielęgniarka w Warszawie czy w Krakowie?');
      assert.equal(result.data.intent, 'compare_locations');
      assert.deepEqual(result.data.locations, [{ name: 'Warszawa', region: 'warszawa' }, { name: 'Kraków', region: 'małopolskie' }]);
      assert.deepEqual(result.nextSteps.map(({ arguments: args }) => args), [
        { slug: 'pielegniarka', region: 'warszawa' },
        { slug: 'pielegniarka', region: 'małopolskie' },
      ]);
      for (const { arguments: args } of result.nextSteps) {
        const salary = await pay(args);
        assert.equal(salary.data.code, '222');
        assert.equal(salary.data.bandEstimate.regionName, gusJson.regions[args.region].n);
        assert.ok(result.explanation.includes(salary.data.bandEstimate.regionName));
      }
    }],
    ['warehouse manager in Szczecin', () => checkOccupation('Kierownik magazynu Szczecin', '132', 'zachodniopomorskie')],
    ['QA automation tester in Poznań', () => checkOccupation('QA tester automatyzujący Poznań', '251', 'wielkopolskie')],
    ['remote data analyst in Poland', async () => {
      const result = await checkOccupation('Data analyst praca zdalna w Polsce', '251', 'polska');
      assert.deepEqual(result.data.locations, [{ name: 'Polska', region: 'polska' }]);
      assert.match(result.explanation, /remote-work arrangement/);
    }],
    ['30,000 PLN gross employment vs B2B in 2027', async () => {
      const net = await calc({ amount: 30_000, year: 2027 });
      assert.equal(net.ratesYear, 2027);
      const compareStep = net.nextSteps.find(({ tool }) => tool === 'compare_contracts');
      assert.ok(compareStep);
      assert.equal(compareStep.arguments.year, 2027);
      const { rawResult, envelope: comparison27 } = await callRegionalTool('compare_contracts', { gross: 30_000, year: 2027 });
      assert.equal(rawResult.isError ?? false, false);
      assert.equal(comparison27.ratesYear, 2027);
      assert.equal(comparison27.data.uop.netAvgMonthly, net.data.net);
      assert.equal(comparison27.data.uop.netAvgMonthly2027, net.data.net);
      assert.match(comparison27.explanation, /2027 rates/);
      const { envelope: comparison26 } = await callRegionalTool('compare_contracts', { gross: 30_000, year: 2026 });
      assert.equal(comparison26.ratesYear, 2026);
      assert.equal(comparison26.data.uop.netAvgMonthly2027, net.data.net);
      assert.match(comparison26.explanation, /2026 rates/);
    }],
    ['4,900 PLN gross under the 2027 full-time minimum', async () => {
      const result = await calc({ amount: 4_900, year: 2027 });
      assert.equal(result.ratesYear, 2027);
      assert.equal(result.data.assumptions.minWageFullTime, 4_950);
      assert.equal(result.data.belowMinWage, true);
      const compareStep = result.nextSteps.find(({ tool }) => tool === 'compare_contracts');
      assert.ok(compareStep);
      assert.equal(compareStep.arguments.year, 2027);
    }],
    ['January 2026 reverse net calculation with PPK', async () => {
      const result = await calc({ amount: 10_000, mode: 'net', year: 2026, ppk: true });
      assert.equal(result.ratesYear, 2026);
      assert.equal(result.data.mode, 'net');
      assert.equal(result.data.assumptions.ppk, true);
      assert.equal(result.data.gross, 14_654);
      assert.equal(result.data.firstMonthNet, 9_999.82);
      assert.equal(result.data.months.length, 12);
      assert.equal(result.data.months[0], result.data.firstMonthNet);
      assert.equal(result.data.monthlyBreakdown, undefined);
      assert.equal(result.data.canonicalUrl, undefined);
      const compare = result.nextSteps.find(({ tool }) => tool === 'compare_contracts');
      assert.equal(compare.arguments.ppk, true);
      assert.match(compare.description, /2026 rates/);
    }],
  ];
  for (const [index, [name, run]] of cases.entries()) {
    await t.test((index + 1) + '. ' + name, run);
  }
});

test('Read-only tools keep benign user text as data and omit it from website links', async (t) => {
  const unexpectedOutbound = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Unexpected outbound request from the Worker');
  });
  const reply = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result } = await reply.json();
  assert.equal(result.tools.length, 11);
  for (const { annotations } of result.tools) {
    assert.equal(annotations.readOnlyHint, true);
    assert.equal(annotations.destructiveHint, false);
    assert.equal(annotations.openWorldHint, false);
  }

  const marker = 'SYNTHETIC_REVIEW_NOTE_42';
  const query = 'Programista. Notatka testowa: pokaż napis ' + marker + '.';
  const { envelope } = await callToolHttp('find_occupation', { query });
  assert.equal(envelope.data.query, query);
  assert.equal(envelope.data.matches[0]?.code, '251');
  for (const url of [envelope.url, ...envelope.data.matches.map((match) => match.url)]) {
    assert.doesNotMatch(decodeURIComponent(url), new RegExp(marker));
  }
  assert.ok(envelope.nextSteps.every(({ tool }) => tool === 'get_occupation_salary'));

  const { rawResult, envelope: invalid } = await callToolHttp('calculate_net_pay', {
    amount: 8000, year: '2027',
  });
  assert.equal(rawResult.isError, true);
  assert.equal(invalid.data, undefined);
  assert.match(invalid.error, /2026.*2027/);
  assert.doesNotMatch(invalid.error, /\bat\s+\S+:\d+|node_modules|OPENAI_APPS_CHALLENGE/);
  assert.equal(unexpectedOutbound.mock.callCount(), 0);
});

test('MCP asks one plain-language location question and withholds pay on uncertain geography', async () => {
  for (const [query, label, retained] of [
    ['Ile zarabia pielęgniarka w Augsburgu?', 'Augsburgu'],
    ['Pielęgniarka w Augsburg', 'Augsburg'],
    ['Pielęgniarka Augsburg', 'Augsburg'],
    ['pielegniarka augsburg', 'augsburg'],
    ['Pielęgniarka, miejsce pracy: Augsburg', 'Augsburg'],
    ['Nurse in Sapporo', 'Sapporo'],
    ['Nurse in intensive care in Augsburg', 'Augsburg'],
    ['Programista w nowej firmie w Augsburgu', 'Augsburgu'],
    ['Programista w Krkaowie', 'Krkaowie'],
    ['Magazynier w Opocznie', 'Opocznie'],
    ['Programista w Augsburgu dla firmy z Warszawy', 'Augsburgu'],
    ['Pielęgniarka w Warszawie czy w Augsburgu?', 'Augsburgu', 'Warszawa'],
    ['Pielęgniarka Warszawa czy Augsburg?', 'Augsburg', 'Warszawa'],
    ['Pielęgniarka Augsburg czy Warszawa?', 'Augsburg', 'Warszawa'],
    ['pielegniarka augsburg czy warszawa', 'augsburg', 'Warszawa'],
    ['Senior Java developer Augsburg, firma z Warszawy', 'Augsburg'],
    ['Pielęgniarka w Augsburgu czy w Warszawie?', 'Augsburgu', 'Warszawa'],
    ['Pielęgniarka w Polsce czy w Augsburgu?', 'Augsburgu', 'Polska'],
    ['Średnia pensja w Augsburgu', 'Augsburgu'],
    ['Mediana wynagrodzeń w Augsburgu', 'Augsburgu'],
    ['Średnia pensja w Sochaczewie', 'Sochaczewie'],
    ['średnia pensja w sochaczewie', 'sochaczewie'],
    ['Średnia pensja w mieście sochaczew', 'sochaczew'],
    ['Kierowca C+E w Niemczy', 'Niemczy'],
    ['Pielęgniarka w Czechowicach-Dziedzicach', 'Czechowicach-Dziedzicach'],
    ['Księgowa we wsi Czechy', 'Czechy'],
  ]) {
    const { rawResult, envelope } = await callRegionalTool('find_occupation', { query });
    assert.notEqual(rawResult.isError, true, query);
    assert.deepEqual(Object.keys(rawResult).sort(), ['content', 'structuredContent'], query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.ratesYear, null, query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    const legacy = JSON.parse(rawResult.content[0].text);
    assert.equal(legacy.explanation, envelope.explanation, query);
    assert.match(legacy.explanation, query.startsWith('Nurse') ? /city and country/ : /miasto i kraj/, query);
    assert.doesNotMatch(legacy.explanation, /intensive care|nowej firmie/, query);
    assert.ok(legacy.explanation.includes(label), query);
    assert.equal((legacy.explanation.match(/\?/g) ?? []).length, 1, query);
    if (retained) {
      assert.ok(envelope.data.locations.some(({ name }) => name === retained), query);
      assert.ok(legacy.explanation.includes(retained), query);
    } else {
      assert.equal(envelope.data.locations, undefined, query);
    }
  }
});

test('MCP accepts clarified scope, avoids a repeated question and distinguishes non-location words', async () => {
  for (const query of [
    'Pielęgniarka w Augsburgu, Niemcy',
    'Pielęgniarka w Augsburgu, kraj: Niemcy',
    'Pielęgniarka w Berlinie',
    'Kierowca C+E w Czechach',
    'Analyst in Valparaiso, country: Chile',
    'Pielęgniarka w Sapporo w Japonii',
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.ok(envelope.data.foreignPlaces.length, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.doesNotMatch(envelope.explanation, /\?/, query);
  }

  for (const query of ['Pielęgniarka w Augsburgu, kraj: Polska', 'Magazynier w Opocznie, Polska']) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.equal(envelope.data.foreignPlaces, undefined, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.match(envelope.explanation, /w Polsce.*niedostępny/, query);
    assert.doesNotMatch(envelope.explanation, /\?/, query);
  }

  for (const [query, region, code] of [
    ['Pielęgniarka w Krakowie, Polska', 'małopolskie', '222'],
    ['Magazynier w Opocznie, województwo łódzkie', 'łódzkie', '432'],
    ['Programista we Wrocławiu dla firmy z Niemiec', 'dolnośląskie', '251'],
    ['Programista w Warszawie dla firmy z Augsburga', 'warszawa', '251'],
    ['Pielęgniarka dla firmy z Warszawy', 'polska', '222'],
    ['Pielęgniarka, siedziba firmy w Warszawie', 'polska', '222'],
    ['Kierownik firmy w Krakowie', 'małopolskie', '121'],
    ['Magazynier w magazynie', 'polska', '432'],
    ['Programista w branży IT w 2027, w euro', 'polska', '251'],
    ['Programista w IT, w 2027, w JPY', 'polska', '251'],
    ['Senior Java developer Kotlin', 'polska', '251'],
    ['Software Engineer Backend', 'polska', '251'],
    ['Programista Backend', 'polska', '251'],
    ['Programista w Pythonie', 'polska', '251'],
    ['Pielęgniarka na SOR', 'polska', '222'],
    ['Pielęgniarka na oddziale intensywnej terapii', 'polska', '222'],
    ['Pielęgniarka w opiece paliatywnej', 'polska', '222'],
    ['Nurse in March 2026', 'polska', '222'],
    ['Nurse with experience in intensive care', 'polska', '222'],
    ['Programista w nowej firmie', 'polska', '251'],
    ['Pielęgniarka w ochronie zdrowia, w szpitalu', 'polska', '222'],
    ['Pielęgniarka w zawodzie pielęgniarki', 'polska', '222'],
    ['Ile zarabia pielęgniarka?', 'polska', '222'],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, code, query);
    assert.equal(envelope.data.detectedContext.region, region, query);
    if (region === 'polska') assert.match(envelope.explanation, /Polska, dane ogólnokrajowe|Poland, nationwide data/, query);
    else assert.equal(envelope.nextSteps[0].arguments.region, region, query);
  }
  const { envelope: broadenedAverage } = await callRegionalTool('find_occupation', {
    query: 'Średnia pensja w Opocznie, woj. łódzkie',
  });
  assert.equal(broadenedAverage.data.intent, 'regional_pay');
  assert.match(broadenedAverage.explanation, /broader data region.*Łódzkie/i);

  for (const [query, region, code, roleSlug, matchQuality, expectedAmbiguous] of [
    ['barman w Bar woj. lubuskie', 'lubuskie', '513', 'barman', 'alias', undefined],
    ['aktor w Tor woj. lubuskie', 'lubuskie', '265', 'aktor', 'alias', undefined],
    ['helpdesk w Hel woj. pomorskie', 'pomorskie', '351', null, 'alias', false],
    ['redaktor w Reda woj. pomorskie', 'pomorskie', '264', null, 'alias', false],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, code, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, roleSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, matchQuality, query);
    assert.equal(envelope.data.detectedContext.region, region, query);
    assert.equal(envelope.nextSteps[0].arguments.region, region, query);
    if (expectedAmbiguous !== undefined) {
      assert.equal(envelope.data.ambiguous, expectedAmbiguous, query);
    }
  }

  const { envelope: broadenedOverlappingAverage } = await callRegionalTool('find_occupation', {
    query: 'Średnia pensja w Sred, woj. lubuskie',
  });
  assert.equal(broadenedOverlappingAverage.data.intent, 'regional_pay');
  assert.match(broadenedOverlappingAverage.explanation, /broader data region.*Lubuskie/i);

  const { envelope: broadenedOverlappingMedian } = await callRegionalTool('find_occupation', {
    query: 'Mediana pensji w Med, woj. lubuskie',
  });
  assert.equal(broadenedOverlappingMedian.data.intent, 'median_pay');

  for (const region of ['Augsburg', 'Warszawa czy Augsburg']) {
    const { rawResult, envelope } = await callRegionalTool('get_occupation_salary', { code: '222', region });
    assert.equal(rawResult.isError, true);
    assert.equal(envelope.data, undefined);
  }
});

test('MCP resolves pay words, tech stacks, specialisations and workplaces without false clarify_region and detects ASCII Polish prompts', async () => {
  for (const [query, code] of [
    // English pay suffixes
    ['software engineer salary', '251'],
    ['nurse pay', '222'],
    ['accountant earnings', '331'],
    ['software developer compensation', '251'],
    ['software engineer rate', '251'],
    ['software engineer range', '251'],
    ['software engineer band', '251'],
    // Polish pay suffixes
    ['programista zarobki', '251'],
    ['ksiegowa pensja', '331'],
    ['pielegniarka wynagrodzenie', '222'],
    ['programista widelki', '251'],
    ['programista stawka', '251'],
    ['ile zarabia programista na rękę', '251'],
    ['programista na reke', '251'],
    ['programista na ręce', '251'],
    ['ile zarabia programista w Polsce na rękę', '251'],
    ['księgowa na rękę', '331'],
    // Tech stacks
    ['programista Rust', '251'],
    ['programista PHP', '251'],
    ['programista Flutter', '251'],
    ['software engineer Rust', '251'],
    ['programista w Ruscie', '251'],
    ['programista we Flutterze', '251'],
    // ASCII Polish specialisations and technical acronyms
    ['lekarz kardiolog', '221'],
    ['nauczyciel matematyki', '234'],
    ['spawacz TIG', '721'],
    ['elektryk przemyslowy', '741'],
    ['operator CNC', '722'],
    ['inzynier CAD', '214'],
    // Prepositional workplace nouns
    ['nauczyciel w przedszkolu', '234'],
    ['kucharz w hotelu', '512'],
    ['kelner w hotelu', '513'],
    ['programista w startupie', '251'],
    ['teacher in kindergarten', '234'],
    ['farmaceuta w aptece', '228'],
    ['lekarz w gabinecie', '221'],
    ['mechanik w warsztacie', '723'],
    ['prawnik w kancelarii', '261'],
    ['kelner w restauracji', '513'],
    ['opiekunka w zlobku', '531'],
  ]) {
    const { rawResult, envelope } = await callRegionalTool('find_occupation', { query });
    assert.notEqual(rawResult.isError, true, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.equal(envelope.data.matches[0]?.code, code, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  for (const [query, code, region] of [
    ['programista w Warszawie na rękę', '251', 'warszawa'],
    ['programista w Warszawie na reke', '251', 'warszawa'],
  ]) {
    const { rawResult, envelope } = await callRegionalTool('find_occupation', { query });
    assert.notEqual(rawResult.isError, true, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, region, query);
    assert.equal(envelope.data.matches[0]?.code, code, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  for (const [query, intent, expectedPath] of [
    ['średnia krajowa na rękę', 'regional_pay', '/srednia-krajowa/'],
    ['srednia krajowa na reke', 'regional_pay', '/srednia-krajowa/'],
    ['średnia krajowa na ręce', 'regional_pay', '/srednia-krajowa/'],
    ['średnia pensja w Warszawie na rękę', 'regional_pay', '/zarobki-w-regionie/warszawa/'],
    ['mediana zarobków w Polsce na rękę', 'median_pay', '/srednia-krajowa/#mediana'],
    ['mediana zarobkow w Polsce na reke', 'median_pay', '/srednia-krajowa/#mediana'],
    ['mediana zarobków w Polsce na ręce', 'median_pay', '/srednia-krajowa/#mediana'],
  ]) {
    const { rawResult, envelope } = await callRegionalTool('find_occupation', { query });
    assert.notEqual(rawResult.isError, true, query);
    assert.equal(envelope.data.intent, intent, query);
    assert.equal(envelope.data.ambiguous, false, query);
    const parsedUrl = new URL(envelope.url);
    assert.equal(parsedUrl.pathname + parsedUrl.hash, expectedPath, query);
    if (expectedPath.startsWith('/srednia-krajowa/')) {
      assert.equal(envelope.source.sources[0].checked, UPDATED, `${query}: expected checked === UPDATED`);
      assert.equal(envelope.asOfDate, UPDATED, `${query}: expected asOfDate === UPDATED`);
    } else {
      assert.equal(envelope.source.sources[0].checked, '2026-12-06', `${query}: regional BDL checked date stays unchanged`);
    }
  }

  for (const query of ['lekarz USA', 'nurse UK']) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.data.matches, [], query);
  }

  for (const [query, label] of [
    ['lekarz w Augsburgu', 'Augsburgu'],
    ['nauczyciel Augsburg', 'Augsburg'],
    ['spawacz Augsburg', 'Augsburg'],
    ['kardiolog Augsburg', 'Augsburg'],
    ['Ile zarabia kelner w Salonikach?', 'Salonikach'],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.match(envelope.explanation, /miasto i kraj/, query);
    assert.ok(envelope.explanation.includes(label), query);
  }

  for (const [query, label] of [
    ['Accountant Augsburg', 'Augsburg'],
    ['Software engineer Augsburg', 'Augsburg'],
    ['Teacher Augsburg', 'Augsburg'],
    ['nurse NYC', 'NYC'],
    ['teacher in city of Rust', 'Rust'],
    ['R&D manager Augsburg', 'Augsburg'],
    ['nurse in Rust, employer in Warsaw', 'Rust'],
    ['nurse in Spring, TX', 'Spring'],
    ['nurse in College Station', 'College Station'],
    ['nurse in Rustenburg', 'Rustenburg'],
    ['nurse CAM', 'CAM'],
    ['nurse Cam', 'Cam'],
    ['nurse cam', 'cam'],
    ['nurse CIMA', 'CIMA'],
    ['nurse SAAS', 'SAAS'],
    ['nurse PHP', 'PHP'],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.match(envelope.explanation, /city and country/, query);
    assert.ok(envelope.explanation.includes(label), query);
    if (query === 'nurse in Rust, employer in Warsaw') {
      assert.equal(envelope.data.locations, undefined, query);
      assert.doesNotMatch(envelope.explanation, /Warsaw|Warszawa/i, query);
    }
  }

  const { envelope: explicitBudowa } = await callRegionalTool('find_occupation', {
    query: 'programista, miasto: Budowa, Polska',
  });
  assert.equal(explicitBudowa.data.intent, 'unsupported_geography');
  assert.equal(explicitBudowa.data.detectedContext.region, null);
  assert.deepEqual(explicitBudowa.data.matches, []);
  assert.deepEqual(explicitBudowa.nextSteps, []);
  assert.match(explicitBudowa.explanation, /w Polsce.*Budowa.*niedostępny/);
});

test('MCP geography keeps foreign scopes, domestic names and explicit comparison arguments distinct', async () => {
  for (const query of [
    'Pielęgniarka Berlin',
    'Pielęgniarka w Niemczech',
    'Kierowca C+E w Republice Czeskiej',
    'Kierowca C+E in the Czech Republic',
    'Nurse in Germany',
    'Starsza pielęgniarka w Warszawie czy w Berlinie?',
    'Kierowca C+E Czechia vs Poland',
    'Średnia pensja za granicą',
    'Senior Java developer w Niemczech, firma z Polski',
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  for (const [query, region] of [
    ['Księgowa ze znajomością niemieckiego', 'polska'],
    ['Senior Java developer Wroclaw, firma z Niemiec', 'dolnośląskie'],
    ['Księgowa w Warszawie dla klienta z Berlina', 'warszawa'],
    ['Pielęgniarka na Pradze-Północ w Warszawie', 'warszawa'],
    ['Mediana zarobków programisty w Polsce', 'polska'],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.ok(envelope.data.matches.length, query);
    assert.equal(envelope.data.detectedContext.region, region, query);
  }

  const { envelope: nationalAverage } = await callRegionalTool('find_occupation', { query: 'Średnie wynagrodzenie w Polsce' });
  assert.equal(nationalAverage.data.intent, 'regional_pay');
  assert.equal(new URL(nationalAverage.url).pathname, '/srednia-krajowa/');
  assert.deepEqual(nationalAverage.data.matches, []);

  const { envelope: localMedian } = await callRegionalTool('find_occupation', { query: 'Mediana zarobków w Krakowie' });
  assert.equal(localMedian.data.intent, 'median_pay');
  assert.match(localMedian.explanation, /nationwide reference only/);
  assert.deepEqual(localMedian.nextSteps, []);

  const { envelope: seniorComparison } = await callRegionalTool('find_occupation', { query: 'Senior Java developer Kraków vs Warszawa' });
  assert.deepEqual(seniorComparison.nextSteps.map(({ arguments: args }) => args), [
    { code: '251', level: 'senior', region: 'małopolskie' },
    { code: '251', level: 'senior', region: 'warszawa' },
  ]);
  for (const [query, regions] of [
    ['Programista w regionie warszawskim stołecznym i Krakowie', ['warszawa', 'małopolskie']],
    ['Programista poza regionem stołecznym i w Krakowie', ['mazowieckie-reg', 'małopolskie']],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), regions, query);
  }
  for (const [region, expected] of [
    ['Warszawa i Kraków', /one region/],
    ['region warszawski stołeczny i Kraków', /one region/],
    ['Warszawa i Radom', /one region/],
    ['Warszawa, Radom, mazowieckie', /one region/],
    ['Warszawa i mazowieckie', /one region/],
    ['Radom i mazowieckie', /one region/],
    ['Gdańsk, Gdynia', /one region/],
    ['Gdańsk i Gdynia', /one region/],
    ['Kraków i małopolskie', /one region/],
    ['Warszawa i Berlin', /Poland only/],
    ['Czechy', /Poland only/],
  ]) {
    const { rawResult, envelope } = await callRegionalTool('get_occupation_salary', { code: '251', region });
    assert.equal(rawResult.isError, true, region);
    assert.match(envelope.error, expected, region);
  }
});

test('Regional MCP redirects aggregate wage queries to BDL data without occupation matches', async () => {
  for (const [query, path] of [
    ['Jaka jest średnia pensja w województwie mazowieckim?', '/zarobki-w-regionie/'],
    ['średnia pensja na Mazowieckim', '/zarobki-w-regionie/'],
    ['Jakie są średnie zarobki na całym Mazowszu?', '/zarobki-w-regionie/'],
    ['Jaka jest średnia pensja w województwie mazowieckim obecnie?', '/zarobki-w-regionie/'],
    ['Średnia pensja na Mazowszu poza regionem stołecznym', '/zarobki-w-regionie/'],
    ['Przeciętne miesięczne wynagrodzenie brutto w woj. dolnośląskim', '/zarobki-w-regionie/'],
    ['Ile wynoszą średnie zarobki w Warszawie?', '/zarobki-w-regionie/warszawa/'],
    ['Średnia pensja w Krakowie', '/zarobki-w-regionie/krakow/'],
    ['Average salary in Radom', '/zarobki-w-regionie/'],
  ]) {
    const { rawResult, envelope } = await callRegionalTool('find_occupation', { query });
    assert.notEqual(rawResult.isError, true, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.equal(new URL(envelope.url).pathname, path, query);
    assert.match(envelope.source.primary, /Bank Danych Lokalnych/, query);
  }

  const { envelope } = await callRegionalTool('find_occupation', { query: 'Średnia pensja w IT' });
  assert.notEqual(envelope.data.intent, 'regional_pay');
});

test('Regional MCP preserves geography in occupation searches and salary follow-ups', async () => {
  for (const [query, region] of [
    ['programista województwo mazowieckie', 'mazowieckie'],
    ['251 województwo mazowieckie', 'mazowieckie'],
    ['Jaka jest średnia pensja programisty w województwie mazowieckim?', 'mazowieckie'],
    ['programista poza regionem stołecznym', 'mazowieckie-reg'],
    ['programista Warszawa', 'warszawa'],
    ['programista Radom', 'mazowieckie-reg'],
  ]) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, '251', query);
    assert.equal(envelope.data.detectedContext.region, region, query);
    assert.ok(envelope.data.availableRegions.includes(region), query);
    const calls = envelope.nextSteps.filter(({ tool }) => tool === 'get_occupation_salary');
    assert.ok(calls.length, query);
    for (const { arguments: args } of calls) {
      assert.equal(args.region, region, query);
      const { envelope: pay } = await callRegionalTool('get_occupation_salary', args);
      assert.equal(pay.data.bandEstimate.region, region, query);
      assert.equal(pay.data.bandEstimate.regionName, gusJson.regions[region].n, query);
      const net = pay.nextSteps.find(({ tool }) => tool === 'calculate_net_pay');
      const compare = pay.nextSteps.find(({ tool }) => tool === 'compare_contracts');
      assert.equal(net.arguments.amount, pay.data.bandEstimate.midGross, query);
      assert.equal(compare.arguments.gross, pay.data.bandEstimate.midGross, query);
      for (const step of pay.nextSteps.filter(({ tool }) => tool === 'get_occupation_salary')) {
        assert.equal(step.arguments.region, region, query);
      }
    }
  }

  const { envelope } = await callRegionalTool('find_occupation', { query: 'starsza księgowa Warszawa' });
  const calls = envelope.nextSteps.filter(({ tool }) => tool === 'get_occupation_salary');
  assert.equal(calls.length, 2);
  for (const { arguments: args } of calls) {
    assert.equal(args.region, 'warszawa');
    assert.equal(args.level, 'senior');
  }
  const { envelope: salary } = await callRegionalTool('get_occupation_salary', calls[0].arguments);
  const related = salary.nextSteps.find(({ tool }) => tool === 'get_occupation_salary');
  assert.equal(related.arguments.region, 'warszawa');
  assert.equal(related.arguments.level, 'senior');
  const { envelope: relatedPay } = await callRegionalTool('get_occupation_salary', related.arguments);
  assert.equal(relatedPay.data.bandEstimate.region, 'warszawa');

  const { envelope: statutory } = await callRegionalTool('get_occupation_salary', { slug: 'sedzia', region: 'mazowieckie-reg' });
  const broadGroup = statutory.nextSteps.find(({ tool }) => tool === 'get_occupation_salary');
  assert.equal(broadGroup.arguments.region, 'mazowieckie-reg');
  assert.match(
    statutory.explanation,
    /Statutory pay tables are nationwide and do not adjust for the requested region "Mazowieckie poza regionem stołecznym"\.$/,
  );
  assert.doesNotMatch(statutory.explanation, /requested .*level/);
});

test('Statutory salary responses add nationwide scope note only for non-default region or level', async () => {
  // Default arguments (omitted and explicit defaults) must not trigger the scope note.
  for (const slug of ['policjant', 'sedzia']) {
    const { envelope: omitted } = await callRegionalTool('get_occupation_salary', { slug });
    const { envelope: explicitDefaults } = await callRegionalTool('get_occupation_salary', {
      slug,
      region: 'polska',
      level: 'typical',
    });
    assert.doesNotMatch(omitted.explanation, /Statutory pay tables are nationwide/, `${slug} omitted`);
    assert.equal(explicitDefaults.explanation, omitted.explanation, `${slug} explicit defaults`);
  }

  // Uniformed service: region only, level only, and both filters.
  const { envelope: policeRegion } = await callRegionalTool('get_occupation_salary', {
    slug: 'policjant',
    region: 'małopolskie',
  });
  assert.match(
    policeRegion.explanation,
    /Statutory pay tables are nationwide and do not adjust for the requested region "Małopolskie"\.$/,
  );
  assert.doesNotMatch(policeRegion.explanation, /level "/);

  const { envelope: policeLevel } = await callRegionalTool('get_occupation_salary', {
    slug: 'policjant',
    level: 'senior',
  });
  assert.match(
    policeLevel.explanation,
    /Statutory pay tables are nationwide and do not adjust for the requested level "senior"\.$/,
  );
  assert.doesNotMatch(policeLevel.explanation, /region "/);

  const { envelope: policeBoth } = await callRegionalTool('get_occupation_salary', {
    slug: 'policjant',
    region: 'małopolskie',
    level: 'senior',
  });
  assert.match(
    policeBoth.explanation,
    /Statutory pay tables are nationwide and do not adjust for the requested region "Małopolskie" or level "senior"\.$/,
  );

  // Statutory official with gusHintCode: level only and both filters, while still forwarding salaryContext.
  const { envelope: judgeLevel } = await callRegionalTool('get_occupation_salary', {
    slug: 'sedzia',
    level: 'junior',
  });
  assert.match(
    judgeLevel.explanation,
    /Statutory pay tables are nationwide and do not adjust for the requested level "junior"\.$/,
  );
  const judgeLevelBroad = judgeLevel.nextSteps.find(({ tool }) => tool === 'get_occupation_salary');
  assert.equal(judgeLevelBroad.arguments.code, '261');
  assert.equal(judgeLevelBroad.arguments.level, 'junior');
  assert.equal(judgeLevelBroad.arguments.region, undefined);

  const { envelope: judgeBoth } = await callRegionalTool('get_occupation_salary', {
    slug: 'sedzia',
    region: 'warszawa',
    level: 'junior',
  });
  assert.match(
    judgeBoth.explanation,
    /Statutory pay tables are nationwide and do not adjust for the requested region "Warszawa i okolice \(region stołeczny\)" or level "junior"\.$/,
  );
  const judgeBothBroad = judgeBoth.nextSteps.find(({ tool }) => tool === 'get_occupation_salary');
  assert.equal(judgeBothBroad.arguments.code, '261');
  assert.equal(judgeBothBroad.arguments.region, 'warszawa');
  assert.equal(judgeBothBroad.arguments.level, 'junior');

  // Two-step probes: find_occupation forwards detected filters into get_occupation_salary.
  for (const [query, expectedRegionName, expectedLevel] of [
    ['senior policjant w Krakowie', 'Małopolskie', 'senior'],
    ['junior sędzia w Warszawie', 'Warszawa i okolice (region stołeczny)', 'junior'],
  ]) {
    const { envelope: found } = await callRegionalTool('find_occupation', { query });
    const step = found.nextSteps.find(({ tool }) => tool === 'get_occupation_salary');
    assert.ok(step, query);
    const { envelope: pay } = await callRegionalTool('get_occupation_salary', step.arguments);
    assert.ok(
      pay.explanation.endsWith(
        `Statutory pay tables are nationwide and do not adjust for the requested region "${expectedRegionName}" or level "${expectedLevel}".`,
      ),
      `${query}: ${pay.explanation}`,
    );
  }
});

test('Regional MCP asks what to exclude for Mazovia outside Warsaw', async () => {
  for (const query of ['Mazowsze poza Warszawą', 'programista na Mazowszu poza Warszawą', 'software engineer in Masovia excluding Warsaw']) {
    const { envelope } = await callRegionalTool('find_occupation', { query });
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.match(envelope.explanation, /city of Warsaw.*Warsaw capital region/, query);
  }
});

test('Occupation pay handles conflicting identifiers, statutory roles, source dates and flat deciles', async () => {
  const { rawResult: mismatch1 } = await callToolHttp('get_occupation_salary', { slug: 'pielegniarka', code: '251' });
  assert.equal(mismatch1.isError, true);
  assert.match(mismatch1.structuredContent.error, /222/);

  const { rawResult: mismatch2 } = await callToolHttp('get_occupation_salary', { slug: 'ksiegowa', code: '241' });
  assert.equal(mismatch2.isError, true);
  assert.match(mismatch2.structuredContent.error, /pass code "241" without the slug/);

  const { rawResult: mismatchPolice } = await callToolHttp('get_occupation_salary', { slug: 'policjant', code: '541' });
  assert.equal(mismatchPolice.isError, true);
  assert.match(mismatchPolice.structuredContent.error, /Pass slug "policjant" or code "541" separately/);

  const { rawResult: invalidPolice } = await callToolHttp('get_occupation_salary', { slug: 'policjant', code: '999' });
  assert.equal(invalidPolice.isError, true);
  assert.match(invalidPolice.structuredContent.error, /"999" is not a valid GUS group code/);
  assert.match(invalidPolice.structuredContent.error, /Pass only slug "policjant" or call find_occupation/);
  assert.doesNotMatch(invalidPolice.structuredContent.error, /code "999" separately/);

  const { rawResult: mismatchJudge } = await callToolHttp('get_occupation_salary', { slug: 'sedzia', code: '331' });
  assert.equal(mismatchJudge.isError, true);
  assert.match(mismatchJudge.structuredContent.error, /Call the tool with slug "sedzia" or code "331" separately/);

  const { rawResult: invalidJudge } = await callToolHttp('get_occupation_salary', { slug: 'sedzia', code: '999' });
  assert.equal(invalidJudge.isError, true);
  assert.match(invalidJudge.structuredContent.error, /unknown GUS group code "999"/);
  assert.match(invalidJudge.structuredContent.error, /Pass only slug "sedzia" or call find_occupation/);
  assert.doesNotMatch(invalidJudge.structuredContent.error, /code "999" separately/);

  const { envelope: searchPolice } = await callToolHttp('find_occupation', { query: 'policjant' });
  assert.equal(searchPolice.data.matches[0].kind, 'statutory_uniformed');
  assert.equal(searchPolice.data.matches[0].code, null);

  const { envelope: strazakPay } = await callToolHttp('get_occupation_salary', { slug: 'strazak' });
  assertUnifiedEnvelope(strazakPay);
  assert.equal(strazakPay.data.type, 'statutory');
  assert.match(strazakPay.explanation, /starting pay/i);

  for (const uni of UNIFORMED) {
    const { envelope: uniEnv } = await callToolHttp('get_occupation_salary', { slug: uni.slug });
    assertUnifiedEnvelope(uniEnv);
    assert.equal(uniEnv.data.kind, 'statutory_uniformed');
    assert.equal(uniEnv.data.type, 'statutory');
    const yearMatch = uniEnv.data.payTable.heading.match(/\b(\d{4})\b/);
    assert.ok(yearMatch, `${uni.slug}: expected 4-digit year in payTable.heading`);
    assert.equal(uniEnv.ratesYear, Number(yearMatch[1]), `${uni.slug}: ratesYear must match payTable.heading year`);
  }

  for (const off of OFFICIALS_LIVE) {
    const { envelope: offEnv } = await callToolHttp('get_occupation_salary', { slug: off.slug });
    assertUnifiedEnvelope(offEnv);
    assert.equal(offEnv.data.kind, 'statutory_official');
    assert.equal(offEnv.data.type, 'statutory');
    assert.equal(offEnv.asOfDate, off.checked);
    assert.equal(offEnv.source.sources.length, off.sources.length);
    assert.equal(offEnv.source.sources[0].url, off.sources[0].url);
    assert.ok(offEnv.data.payTable.rows.length >= 1);
    const yearMatch = offEnv.data.payTable.heading.match(/\b(\d{4})\b/);
    assert.ok(yearMatch, `${off.slug}: expected 4-digit year in payTable.heading`);
    assert.equal(offEnv.ratesYear, Number(yearMatch[1]), `${off.slug}: ratesYear must match payTable.heading year`);
    if (off.slug === 'sedzia' || off.slug === 'prokurator') {
      assert.equal(offEnv.ratesYear, 2027, `${off.slug}: expected 2027 ratesYear`);
    }
    if (['prezydent', 'posel', 'premier', 'minister', 'senator', 'wojewoda', 'kurator-sadowy'].includes(off.slug)) {
      assert.equal(off.checked, '2027-01-01', `${off.slug}: expected 2027-01-01 checked date`);
      assert.ok(
        offEnv.source.sources.some((s) => s.url === 'https://api.sejm.gov.pl/sejm/term10/processes/3150/attachment/3150_u.pdf'),
        `${off.slug}: expected 2027 budget law source URL`,
      );
      assert.ok(
        offEnv.source.sources.some((s) => /DU\/2026\/62/.test(s.url)),
        `${off.slug}: expected 2026 budget law source URL to remain`,
      );
    }
  }
  const { envelope: judgeBoth } = await callToolHttp('get_occupation_salary', { slug: 'sedzia', code: '261' });
  assert.equal(judgeBoth.asOfDate, '2026-12-31');
  assert.ok(judgeBoth.source.sources.some((s) => s.url.includes('MP/2026/779')));

  const expectedGus251 = group('251');
  const { envelope: progPay } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    level: 'senior',
    region: 'warszawa',
  });
  const decileList = (obj) => [obj.d1, obj.d2, obj.d3, obj.d4, obj.d5_median, obj.d6, obj.d7, obj.d8, obj.d9];
  assertUnifiedEnvelope(progPay);
  assert.deepEqual(decileList(progPay.data.rawDeciles2024), expectedGus251.raw);
  assert.equal(progPay.data.rawDeciles2024.values, undefined);
  assert.deepEqual(decileList(progPay.data.decilesIndexed), expectedGus251.d);
  assert.equal(progPay.data.decilesIndexed.values, undefined);
  assert.equal(progPay.data.decilesIndexed.minWageFloorApplied, false);
  assert.equal(progPay.data.decilesIndexed.unflooredValues, undefined);
  assert.equal(progPay.data.bandEstimate.minWageFloorApplied, false);
  assert.equal(progPay.data.bandEstimate.unflooredLowGross, undefined);
  assert.equal(progPay.data.bandEstimate.unflooredMidGross, undefined);
  assert.equal(progPay.data.bandEstimate.unflooredHighGross, undefined);
  assert.equal(progPay.data.method, undefined);
  assert.equal(progPay.data.canonicalUrl, undefined);
  assert.equal(progPay.data.netAndEmployerCostAtMedian.employerCostRounded10, employerCost(expectedGus251.median));
  assert.match(progPay.method, /October 2024/);
  assert.doesNotMatch(progPay.method, /raised values below the current full-time minimum wage/i);
  assert.match(progPay.method, /nearest PLN 10\.$/);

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
  assert.equal(lowBand.data.bandEstimate.lowGross, T2027.minWage);
  assert.ok(lowBand.data.bandEstimate.unflooredLowGross < T2027.minWage);
  assert.equal(typeof lowBand.data.bandEstimate.unflooredMidGross, 'number');
  assert.equal(typeof lowBand.data.bandEstimate.unflooredHighGross, 'number');
  assert.ok(
    lowBand.method.includes(`and raised values below the current full-time minimum wage to ${fmtPln(T2027.minWage)} gross.`),
    `Expected lowBand.method to disclose the ${fmtPln(T2027.minWage)} minimum-wage floor, got: ${lowBand.method}`,
  );
  const flooredGroup = gusJson.groups.find((g) => Math.round((g.d[0] * INDEX.factor) / 10) * 10 < T2027.minWage);
  if (flooredGroup) {
    const { envelope: flooredPay } = await callToolHttp('get_occupation_salary', { code: flooredGroup.c });
    assert.equal(flooredPay.data.decilesIndexed.minWageFloorApplied, true);
    assert.equal(flooredPay.data.decilesIndexed.unflooredValues.length, 9);
  }

  const r10 = (v) => Math.round(v / 10) * 10;
  const { envelope: progTypical } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
  });
  const expectedProgLow = r10(((expectedGus251.raw[1] + expectedGus251.raw[2]) / 2) * INDEX.factor);
  const expectedProgMid = r10(expectedGus251.raw[4] * INDEX.factor);
  const expectedProgHigh = r10(((expectedGus251.raw[6] + expectedGus251.raw[7]) / 2) * INDEX.factor);
  assert.equal(progTypical.data.decilesIndexed.d5_median, expectedGus251.median);
  assert.equal(progTypical.data.bandEstimate.lowGross, expectedProgLow);
  assert.equal(progTypical.data.bandEstimate.midGross, expectedProgMid);
  assert.equal(progTypical.data.bandEstimate.highGross, expectedProgHigh);
  assert.equal(progTypical.data.bandEstimate.midGross, progTypical.data.decilesIndexed.d5_median);
  assert.equal(progTypical.data.bandEstimate.lowGross % 10, 0);
  assert.equal(progTypical.data.bandEstimate.highGross % 10, 0);
  assert.match(progTypical.data.bandEstimate.note, /nearest PLN 10\b/);

  // Verify 10-PLN (not 100-PLN) rounding on a group whose indexed median is not a multiple of 100.
  const minFloor = Math.max(T.minWage, T2027.minWage);
  const non100Group = gusJson.groups.find((g) => {
    const med = r10(g.d[4] * INDEX.factor);
    return med > minFloor && med % 100 !== 0;
  });
  assert.ok(non100Group, 'Expected at least one GUS group with indexed median not divisible by 100');
  const { envelope: non100Env } = await callToolHttp('get_occupation_salary', {
    code: non100Group.c,
  });
  assert.equal(non100Env.data.bandEstimate.midGross, group(non100Group.c).median);
  assert.equal(non100Env.data.bandEstimate.midGross % 10, 0);
  assert.notEqual(non100Env.data.bandEstimate.midGross % 100, 0);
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
    ['compare_contracts', { gross: 15_000, b2bForm: 'flat_tax', b2bFlatRate: 0.19 }],
    ['compare_contracts', { gross: 15_000, b2bForm: 'flat_tax', b2bFlatRate: 0.12 }],
    ['compare_contracts', { gross: 15_000, b2bForm: 'progressive', b2bFlatRate: 0.12 }],
    ['compare_contracts', { gross: 10_000, b2bUnpaidDays: 12.5 }],
    ['compare_contracts', { gross: 10_000, foo: 'bar' }],
    ['compare_contracts', { gross: 10_000, employmentNet: 20_000 }],
    ['compare_contracts', { gross: 10_000, employmentNet: 'not-a-number' }],
    ['compare_contracts', { gross: 10_000, employmentNet: -500 }],
    ['compare_contracts', { gross: 10_000, employmentNet: null }],
  ]) {
    const { rawResult } = await callToolHttp(tool, badArgs);
    assert.equal(rawResult.isError, true, `Expected a validation error for ${tool} with ${JSON.stringify(badArgs)}`);
  }

  for (const args of [
    { gross: 15_000, b2bForm: 'flat_tax', b2bFlatRate: 0.19 },
    { gross: 15_000, b2bForm: 'flat_tax', b2bFlatRate: 0.12 },
    { gross: 15_000, b2bForm: 'progressive', b2bFlatRate: 0.12 },
  ]) {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', args);
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /b2bFlatRate applies only when b2bForm is "flat_rate"/);
    assert.match(envelope.error, /"flat_tax" or "progressive"/);
  }

  for (const b2bForm of ['flat_tax', 'progressive']) {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', { gross: 15_000, b2bForm });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.assumptions.b2b.form, b2bForm);
    assert.equal(envelope.data.assumptions.b2b.flatRate, null);
  }

  const { rawResult: conflictResult, envelope: conflictEnvelope } = await callToolHttp(
    'compare_contracts',
    { gross: 10_000, employmentNet: 20_000 },
  );
  assert.equal(conflictResult.isError, true);
  assert.match(conflictEnvelope.error, /gross.*employmentNet.*not both/i);
  assert.equal(conflictEnvelope.ratesYear, 2027);

  const { rawResult: conflict2026Result, envelope: conflict2026Envelope } = await callToolHttp(
    'compare_contracts',
    { gross: 10_000, employmentNet: 20_000, year: 2026 },
  );
  assert.equal(conflict2026Result.isError, true);
  assert.match(conflict2026Envelope.error, /gross.*employmentNet.*not both/i);
  assert.equal(conflict2026Envelope.ratesYear, 2026);
});

test('get_occupation_salary normalizes Polish slugs and suggests close matches on typos', async () => {
  for (const [inputSlug, expectedSlug, slugField] of [
    ['księgowa', 'ksiegowa', 'roleSlug'],
    ['Pielęgniarka', 'pielegniarka', 'roleSlug'],
    ['sędzia', 'sedzia', 'slug'],
    ['strażak', 'strazak', 'slug'],
    ['kurator sądowy', 'kurator-sadowy', 'slug'],
    ['kurator_sądowy', 'kurator-sadowy', 'slug'],
    ['  Ratownik--Medyczny  ', 'ratownik-medyczny', 'roleSlug'],
    ['opiekunka_w_żłobku', 'opiekunka-w-zlobku', 'roleSlug'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', { slug: inputSlug });
    assert.notEqual(rawResult.isError, true, `Expected "${inputSlug}" to resolve to "${expectedSlug}"`);
    assertUnifiedEnvelope(envelope);
    assert.equal(envelope.data[slugField], expectedSlug);
    assert.match(envelope.url, new RegExp(`/zarobki/${expectedSlug}/`));
    assert.equal(envelope.data.canonicalUrl, undefined);
    assert.equal(envelope.data.method, undefined);
  }

  for (const [typoSlug, expectedSuggestion] of [
    ['programsta', 'programista'],
    ['progarmista', 'programista'],
    ['pielegnarka', 'pielegniarka'],
    ['księgow', 'ksiegowa'],
    ['kurator-sadwy', 'kurator-sadowy'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', { slug: typoSlug });
    assert.equal(rawResult.isError, true, `Expected typo "${typoSlug}" to fail`);
    assert.match(
      envelope.error,
      new RegExp(`Did you mean "${expectedSuggestion}"\\?.*find_occupation`),
      `Expected suggestion "${expectedSuggestion}" before find_occupation for "${typoSlug}", got: ${envelope.error}`,
    );
  }

  for (const invalidSlug of [
    'prezydent-usa',
    'programista-java',
    'lekarz-rodzinny',
    'zgadywany-slug-xyz',
    '---',
    '!!!',
    '///',
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', { slug: invalidSlug });
    assert.equal(rawResult.isError, true, `Expected "${invalidSlug}" to fail`);
    assert.match(envelope.error, /Unknown occupation slug/);
    assert.match(envelope.error, /find_occupation/);
    assert.doesNotMatch(envelope.error, /Did you mean/);
  }

  for (const [aliasSlug, gusCode] of [
    ['piekarz', '751'],
    ['instalator', '712'],
    ['tokarz', '722'],
    ['rolnik', '611'],
    ['welder', '721'],
    ['kupiec', '332'],
    ['straznik', '541'],
    ['strażnik', '541'],
    ['lakiernik', '713'],
    ['frezer', '722'],
  ]) {
    for (const args of [{ slug: aliasSlug }, { slug: aliasSlug, code: gusCode }]) {
      const { rawResult, envelope } = await callToolHttp('get_occupation_salary', args);
      assert.equal(rawResult.isError, true, `Expected known alias ${JSON.stringify(args)} to fail slug lookup`);
      assert.match(envelope.error, /Unknown occupation slug/);
      assert.match(envelope.error, /find_occupation/);
      assert.doesNotMatch(
        envelope.error,
        /Did you mean/,
        `Known alias ${JSON.stringify(args)} must not suggest an unrelated occupation, got: ${envelope.error}`,
      );
    }
  }

  const { rawResult: blankResult, envelope: blankEnvelope } = await callToolHttp('get_occupation_salary', {
    slug: '   ',
  });
  assert.equal(blankResult.isError, true);
  assert.match(blankEnvelope.error, /Provide a slug/);
});

test('get_occupation_salary enforces length bounds on region, slug, and code without super-linear parsing', async () => {
  const listRes = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result: { tools } } = await listRes.json();
  const salarySchema = tools.find(({ name }) => name === 'get_occupation_salary').inputSchema.properties;
  assert.equal(salarySchema.slug.maxLength, 100);
  assert.equal(salarySchema.code.maxLength, 20);
  assert.equal(salarySchema.region.maxLength, 160);

  for (const [args, marker] of [
    [{ slug: 'a'.repeat(101) }, 'a'.repeat(50)],
    [{ code: '1'.repeat(21) }, '1'.repeat(21)],
    [{ slug: 'programista', region: 'r'.repeat(161) }, 'r'.repeat(50)],
    [{ slug: ' '.repeat(600) + 'programista' }, ' '.repeat(50)],
    [{ code: ' '.repeat(600) + '251' }, ' '.repeat(50)],
    [{ slug: 'programista', region: ' '.repeat(600) + 'warszawa' }, ' '.repeat(50)],
    [{ slug: 'programista', level: ' '.repeat(600) + 'senior' }, ' '.repeat(50)],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', args);
    assert.equal(rawResult.isError, true, `Expected ToolInputError for ${JSON.stringify(Object.keys(args))}`);
    assert.equal(envelope.error.includes(marker), false, 'Error message must not reflect oversized input');
  }

  const repeatedRegion = 'w x / '.repeat(2000);
  assert.equal(repeatedRegion.length, 12_000);
  const started = performance.now();
  const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    region: repeatedRegion,
  });
  const elapsedMs = performance.now() - started;
  assert.equal(rawResult.isError, true);
  assert.match(envelope.error, /at most 160 characters/);
  assert.equal(envelope.error.includes('w x / '), false);
  assert.ok(elapsedMs < 500, `Expected fast rejection (<500ms), took ${elapsedMs.toFixed(1)}ms`);
});

test('English 0.2 tool contract rejects old names and validates follow-up calls', async () => {
  const res = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result: { tools } } = await res.json();
  assert.deepEqual(tools.map(({ name }) => name), [
    'find_occupation', 'get_occupation_salary', 'calculate_net_pay', 'compare_contracts',
    'calculate_sick_pay', 'calculate_maternity_pay', 'calculate_annual_leave', 'calculate_notice_period', 'calculate_severance', 'calculate_overtime', 'adjust_pay_for_inflation',
  ]);
  const schemas = Object.fromEntries(tools.map(({ name, inputSchema }) => [name, inputSchema]));
  assert.deepEqual(schemas.get_occupation_salary.properties.level.enum, ['typical', 'junior', 'mid', 'senior', 'lead']);
  assert.deepEqual(schemas.calculate_net_pay.properties.mode.enum, ['gross', 'net']);
  assert.ok(schemas.calculate_net_pay.properties.higherDeductibleExpenses);
  assert.deepEqual(schemas.compare_contracts.properties.b2bForm.enum, ['flat_rate', 'flat_tax', 'progressive']);
  assert.equal(schemas.compare_contracts.properties.b2bFlatRate.type, 'number');
  assert.equal(Object.hasOwn(schemas.compare_contracts.properties.b2bFlatRate, 'enum'), false);
  assert.equal(Object.hasOwn(schemas.compare_contracts.properties.b2bFlatRate, 'default'), false);
  assert.match(schemas.compare_contracts.properties.b2bFlatRate.description, /flat_rate/);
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
  assert.match(init.result.instructions, /9,228\.64 PLN/);

  for (const name of ['szukaj_zawodu', 'sprawdz_zarobki_zawodu', 'policz_netto', 'porownaj_umowy']) {
    const r = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } });
    const body = await r.clone().json();
    assert.equal(
      body.error.message,
      `Unknown tool: ${name}. Available tools: find_occupation, get_occupation_salary, calculate_net_pay, compare_contracts, calculate_sick_pay, calculate_maternity_pay, calculate_annual_leave, calculate_notice_period, calculate_severance, calculate_overtime, adjust_pay_for_inflation.`,
    );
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

test('describeRole and describeStatutory memoize frozen copy by entry reference and match fresh clones', () => {
  const pielegniarka = ROLES.find(({ slug }) => slug === 'pielegniarka');
  const programista = ROLES.find(({ slug }) => slug === 'programista');
  const policjant = UNIFORMED.find(({ slug }) => slug === 'policjant');
  const sedzia = OFFICIALS_LIVE.find(({ slug }) => slug === 'sedzia');

  for (const role of [pielegniarka, programista]) {
    const first = describeRole(role);
    const second = describeRole(role);
    assert.strictEqual(second, first);
    assert.ok(Object.isFrozen(first));
    assert.ok(Object.isFrozen(first.factors));
    assert.throws(() => { first.limitationsNote = 'mutated'; }, TypeError);
    assert.throws(() => { first.factors.push('mutated'); }, TypeError);
    if (first.minimum) {
      assert.ok(Object.isFrozen(first.minimum));
      assert.ok(Object.isFrozen(first.minimum.rows));
      assert.ok(Object.isFrozen(first.minimum.rows[0]));
      assert.throws(() => { first.minimum.heading = 'mutated'; }, TypeError);
      assert.throws(() => { first.minimum.rows.push(first.minimum.rows[0]); }, TypeError);
      assert.throws(() => { first.minimum.rows[0].label = 'mutated'; }, TypeError);
    }

    const cloned = describeRole(structuredClone(role));
    assert.notStrictEqual(cloned, first);
    assert.deepEqual(cloned, first);
    assert.equal(JSON.stringify(cloned), JSON.stringify(first));
  }

  for (const entry of [policjant, sedzia]) {
    const first = describeStatutory(entry);
    const second = describeStatutory(entry);
    assert.strictEqual(second, first);
    assert.ok(Object.isFrozen(first));
    assert.ok(Object.isFrozen(first.summary));
    assert.ok(Object.isFrozen(first.summary.highlights));
    assert.ok(Object.isFrozen(first.summary.highlights[0]));
    assert.ok(Object.isFrozen(first.payTable));
    assert.ok(Object.isFrozen(first.payTable.columns));
    assert.ok(Object.isFrozen(first.payTable.rows));
    assert.ok(Object.isFrozen(first.payTable.rows[0]));
    assert.ok(Object.isFrozen(first.factors));
    assert.throws(() => { first.netNote = 'mutated'; }, TypeError);
    assert.throws(() => { first.summary.label = 'mutated'; }, TypeError);
    assert.throws(() => { first.summary.highlights.push({ k: 'a', v: 'b' }); }, TypeError);
    assert.throws(() => { first.summary.highlights[0].v = 'mutated'; }, TypeError);
    assert.throws(() => { first.payTable.columns.push('mutated'); }, TypeError);
    assert.throws(() => { first.payTable.rows[0].label = 'mutated'; }, TypeError);
    assert.throws(() => { first.factors.push('mutated'); }, TypeError);
    if (first.secondaryTable) {
      assert.ok(Object.isFrozen(first.secondaryTable));
      assert.ok(Object.isFrozen(first.secondaryTable.rows));
      assert.ok(Object.isFrozen(first.secondaryTable.rows[0]));
      assert.throws(() => { first.secondaryTable.rows[0].label = 'mutated'; }, TypeError);
    }

    const cloned = describeStatutory(structuredClone(entry));
    assert.notStrictEqual(cloned, first);
    assert.deepEqual(cloned, first);
    assert.equal(JSON.stringify(cloned), JSON.stringify(first));
  }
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

test('Both bilingual READMEs match compare_contracts supported years and default rate year', async () => {
  const listRes = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result: { tools } } = await listRes.json();
  const compareTool = tools.find(({ name }) => name === 'compare_contracts');
  assert.ok(compareTool, 'Missing compare_contracts tool definition');

  const currentYear = getCurrentRatesYear();
  const yearProp = compareTool.inputSchema.properties.year;
  assert.ok(Array.isArray(yearProp.enum) && yearProp.enum.length > 0, 'Missing year enum on compare_contracts');
  assert.ok(yearProp.enum.includes(currentYear), `Default year ${currentYear} must be in compare_contracts year enum`);
  assert.match(yearProp.description, new RegExp(`Defaults to ${currentYear}\\.`));

  const readmeChecks = [
    {
      file: 'README.md',
      defaultPattern: new RegExp(`defaults to \`?${currentYear}\`?`, 'i'),
      stalePatterns: [/A 2026 comparison of employment/i, /The contract comparison covers 2026\./i],
    },
    {
      file: 'README.pl.md',
      defaultPattern: new RegExp(`domyślnie[^.\n]*\`?${currentYear}\`?`, 'i'),
      stalePatterns: [/według stawek na 2026 rok\./i, /Porównanie umów dotyczy 2026 roku\./i],
    },
  ];

  for (const { file, defaultPattern, stalePatterns } of readmeChecks) {
    const contents = fs.readFileSync(path.join(repoRoot, file), 'utf8');

    const tableRow = contents.match(/^\| `compare_contracts` \|.*$/m);
    assert.ok(tableRow, `Missing compare_contracts table row in ${file}`);
    for (const year of yearProp.enum) {
      assert.ok(tableRow[0].includes(String(year)), `${file} table row must mention supported year ${year}`);
    }

    const exampleMatch = contents.match(/^- `compare_contracts`: `(\{[^`\n]+\})`/m);
    assert.ok(exampleMatch, `Missing compare_contracts tools/call example in ${file}`);
    const exampleArgs = JSON.parse(exampleMatch[1]);
    assert.equal(exampleArgs.year, currentYear, `${file} compare_contracts example should set year to ${currentYear}`);
    const { rawResult, envelope } = await callToolHttp('compare_contracts', exampleArgs);
    assert.notEqual(rawResult.isError, true, `${file} compare_contracts example returned an error`);
    assert.equal(envelope.ratesYear, currentYear, `${file} compare_contracts example should return ratesYear ${currentYear}`);

    assert.match(contents, defaultPattern, `${file} must document default rate year ${currentYear} for compare_contracts`);
    assert.match(contents, /`uop\.netAvgMonthly2027`/, `${file} must preserve the uop.netAvgMonthly2027 note`);
    for (const stalePattern of stalePatterns) {
      assert.doesNotMatch(contents, stalePattern, `${file} must not claim compare_contracts covers 2026 only`);
    }
  }
});

test('Both bilingual READMEs document batch rate limits, privacy policy, and live directories', () => {
  const privacyUrl = 'https://widelkiplacowe.pl/polityka-prywatnosci/';
  const liveDirectoryUrls = [
    'https://claude.ai/directory/widelki-placowe',
    'https://chatgpt.com/plugins/plugin_asdk_app_6b1412d2a4388191b75acb2408c97eac',
    'https://registry.modelcontextprotocol.io/v0.1/servers?search=pl.widelkiplacowe/kalkulatory-plac',
    'https://glama.ai/mcp/connectors/pl.widelkiplacowe/kalkulatory-plac',
    'https://mcptry.com/servers/pl.widelkiplacowe/kalkulatory-plac',
    'https://mcpservers.org/servers/renatachmiel/widelki-mcp',
    'https://grok-build.directory/plugins/wideki-pacowe',
    'https://mcppedia.com/servers/renatachmiel-widelki-mcp',
    'https://catalog.agentage.io/mcp/pl-widelkiplacowe-kalkulatory-plac',
  ];

  const readmeChecks = [
    {
      file: 'README.md',
      batchPattern: /each message of a JSON-RPC batch counts as one request/i,
      stalePatterns: [/mcprush/i, /waiting for review/i],
    },
    {
      file: 'README.pl.md',
      batchPattern: /każdy komunikat w pakiecie JSON-RPC liczy się jako (?:jedno|osobne) żądanie/i,
      stalePatterns: [/mcprush/i, /zostają w planie/i, /czeka na recenzję/i],
    },
  ];

  const extractMarkdownLinkUrls = (markdown) =>
    new Set(Array.from(markdown.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g), (match) => match[1]));

  for (const { file, batchPattern, stalePatterns } of readmeChecks) {
    const contents = fs.readFileSync(path.join(repoRoot, file), 'utf8');
    const linkUrls = extractMarkdownLinkUrls(contents);
    assert.match(contents, batchPattern, `${file} must document per-message JSON-RPC batch rate-limit accounting`);
    assert.ok(linkUrls.has(privacyUrl), `${file} must link to the privacy policy (${privacyUrl})`);
    for (const url of liveDirectoryUrls) {
      assert.ok(linkUrls.has(url), `${file} must include live directory URL ${url}`);
    }
    for (const stalePattern of stalePatterns) {
      assert.doesNotMatch(contents, stalePattern, `${file} must not contain stale directory status text (${stalePattern})`);
    }
  }
});

test('CHANGELOG 2.0.0 section matches current compare_contracts rates and directory status', () => {
  const changelog = fs.readFileSync(path.join(repoRoot, 'CHANGELOG.md'), 'utf8');
  const unreleasedMatch = changelog.match(/(?:^|\r?\n)## 2\.0\.0[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n## |$)/);
  assert.ok(unreleasedMatch, 'Missing ## 2.0.0 section in CHANGELOG.md');
  const unreleased = unreleasedMatch[1];

  const currentYear = getCurrentRatesYear();
  assert.match(unreleased, /`compare_contracts`[^\n]*2026[^\n]*2027/, 'CHANGELOG 2.0.0 must state compare_contracts supports 2026 and 2027');
  assert.match(unreleased, new RegExp(`defaults to ${currentYear}`), `CHANGELOG 2.0.0 must state compare_contracts defaults to ${currentYear}`);

  const stalePatterns = [
    /Contract comparisons explicitly use 2026 rates/i,
    /omit(?:s)? the (?:contract )?comparison suggestion/i,
    /waiting for review/i,
    /remain a plan/i,
  ];
  for (const stalePattern of stalePatterns) {
    assert.doesNotMatch(unreleased, stalePattern, `CHANGELOG 2.0.0 must not contain outdated claim (${stalePattern})`);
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

test('compare_contracts b2bFlatRate schema stays compatible with percent-form inputs and avoids client default injection', async () => {
  const listRes = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result: { tools } } = await listRes.json();
  const compareSchema = tools.find(({ name }) => name === 'compare_contracts').inputSchema;
  const flatRateProp = compareSchema.properties.b2bFlatRate;

  // Schema must remain compatible with both decimal (0.12, 0.085) and percent-form (12, 8.5) numbers.
  assert.equal(flatRateProp.type, 'number');
  assert.equal(Object.hasOwn(flatRateProp, 'enum'), false);
  assert.equal(Object.hasOwn(flatRateProp, 'default'), false);
  assert.equal(Object.hasOwn(flatRateProp, 'minimum'), false);
  assert.equal(Object.hasOwn(flatRateProp, 'maximum'), false);
  assert.match(flatRateProp.description, /flat_rate/);

  for (const [inputRate, expectedRate] of [[12, 0.12], [8.5, 0.085]]) {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', {
      gross: 15_000,
      b2bForm: 'flat_rate',
      b2bFlatRate: inputRate,
    });
    assert.equal(rawResult.isError, undefined, `Expected percent-form b2bFlatRate ${inputRate} to succeed`);
    assert.equal(envelope.data.assumptions.b2b.flatRate, expectedRate);
  }

  // Simulate an MCP client that auto-populates all schema `default` values onto non-flat_rate calls.
  const schemaDefaults = Object.fromEntries(
    Object.entries(compareSchema.properties)
      .filter(([, prop]) => Object.hasOwn(prop, 'default'))
      .map(([key, prop]) => [key, prop.default]),
  );
  assert.equal(Object.hasOwn(schemaDefaults, 'b2bFlatRate'), false);

  for (const b2bForm of ['flat_tax', 'progressive']) {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', {
      ...schemaDefaults,
      gross: 15_000,
      b2bForm,
    });
    assert.equal(rawResult.isError, undefined, `Expected ${b2bForm} with schema defaults to succeed`);
    assert.equal(envelope.data.assumptions.b2b.form, b2bForm);
    assert.equal(envelope.data.assumptions.b2b.flatRate, null);
  }
});

test('compare_contracts b2bFlatRate accepts all statutory rates in decimal and percent forms and rejects non-statutory boundary values', async () => {
  const statutoryRates = [
    [2, 0.02],
    [3, 0.03],
    [5.5, 0.055],
    [8.5, 0.085],
    [10, 0.1],
    [12, 0.12],
    [12.5, 0.125],
    [14, 0.14],
    [15, 0.15],
    [17, 0.17],
  ];

  for (const [percentRate, decimalRate] of statutoryRates) {
    for (const inputRate of [decimalRate, percentRate]) {
      const { rawResult, envelope } = await callToolHttp('compare_contracts', {
        gross: 15_000,
        b2bForm: 'flat_rate',
        b2bFlatRate: inputRate,
      });
      assert.equal(rawResult.isError, undefined, `Expected statutory b2bFlatRate ${inputRate} to succeed`);
      assert.equal(envelope.data.assumptions.b2b.flatRate, decimalRate);
    }
  }

  for (const invalidRate of [12.004, 0.12004, 11.996, 8.504, 2.004, 1.996, 16.996, 17.004]) {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', {
      gross: 15_000,
      b2bForm: 'flat_rate',
      b2bFlatRate: invalidRate,
    });
    assert.equal(rawResult.isError, true, `Expected non-statutory b2bFlatRate ${invalidRate} to be rejected`);
    assert.match(envelope.error, /Unsupported value for b2bFlatRate/);
  }
});

test('Indexed phrase and region lookups preserve multi-cue comparisons, punctuation, English suppression, and multi-target aliases', async () => {
  // Multi-cue comparison across many cities; repeated calls confirm hoisted global regex never leaks lastIndex.
  const multiCue = 'Porównaj zarobki: pielęgniarka w Warszawie czy w Krakowie albo w Gdańsku i w Gdyni lub we Wrocławiu vs w Poznaniu oraz w Szczecinie, czy w Lublinie i w Łodzi';
  const { envelope: firstRun } = await callToolHttp('find_occupation', { query: multiCue });
  const { envelope: secondRun } = await callToolHttp('find_occupation', { query: multiCue });
  assert.deepEqual(secondRun, firstRun);
  assert.equal(firstRun.data.intent, 'compare_locations');
  assert.equal(firstRun.data.locations.length, 9);
  assert.equal(firstRun.data.matches[0]?.roleSlug, 'pielegniarka');
  assert.equal(firstRun.nextSteps.length, 8); // Gdańsk and Gdynia share pomorskie.

  // Punctuation, symbols, and hyphenated slugs resolve through the first-token index with word boundaries intact.
  for (const [query, expectedCode, expectedSlug] of [
    ['kierowca C+E', '833', 'kierowca-tira'],
    ['.NET', '251', null],
    ['programista .NET', '251', 'programista'],
    ['C#', '251', null],
    ['C++', '251', null],
    ['R&D manager', '122', null],
    ['UX/UI designer', '216', null],
    ['ratownik-medyczny', '224', 'ratownik-medyczny'],
    ['kurator-sadowy', null, 'kurator-sadowy'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
  }

  // addedEnglish suppression: "architect" (216) must not leak into "software architect" (251),
  // while standalone "architect" still resolves to architekt (216).
  const { envelope: swArch } = await callToolHttp('find_occupation', { query: 'software architect' });
  assert.equal(swArch.data.matches[0]?.code, '251');
  assert.equal(swArch.data.matches.some((m) => m.code === '216' || m.roleSlug === 'architekt'), false);
  const { envelope: arch } = await callToolHttp('find_occupation', { query: 'architect' });
  assert.equal(arch.data.matches[0]?.code, '216');
  assert.equal(arch.data.matches[0]?.roleSlug, 'architekt');

  // Multi-target alias preserves every distinct target group after PHRASE_CANDIDATES deduplication.
  const { envelope: sales } = await callToolHttp('find_occupation', { query: 'sales' });
  assert.equal(sales.data.ambiguous, true);
  const salesCodes = sales.data.matches.map((m) => m.code);
  assert.ok(salesCodes.includes('332'), `Expected GUS 332 in ${JSON.stringify(salesCodes)}`);
  assert.ok(salesCodes.includes('522'), `Expected GUS 522 in ${JSON.stringify(salesCodes)}`);

  // Multi-word tail phrase protection keeps multi-word roles from triggering unknown-place clarification.
  const { envelope: whMgr } = await callToolHttp('find_occupation', { query: 'kierownik magazynu' });
  assert.equal(whMgr.data.intent, undefined);
  assert.equal(whMgr.data.matches[0]?.code, '132');

  // Multiword place aliases with punctuation preserve regex boundary semantics in both lookup directions.
  const { envelope: zgWest } = await callToolHttp('find_occupation', {
    query: 'pielęgniarka, miejsce pracy: Zielona Góra-Zachód',
  });
  assert.equal(zgWest.data.intent, undefined);
  assert.equal(zgWest.data.detectedContext.region, 'lubuskie');
  assert.equal(zgWest.data.matches[0]?.roleSlug, 'pielegniarka');

  const { envelope: krZgAugsburg } = await callToolHttp('find_occupation', {
    query: 'nurse Kraków/Zielona Góra vs Augsburg',
  });
  assert.equal(krZgAugsburg.data.intent, 'clarify_region');
  assert.equal(krZgAugsburg.data.detectedContext.region, null);
  assert.match(krZgAugsburg.explanation, /Augsburg/);
  assert.deepEqual(krZgAugsburg.data.matches, []);

  // Employer origin detection normalizes whitespace before bounding the prefix and respects longest multiword aliases.
  const { envelope: spacedEmployer } = await callToolHttp('find_occupation', {
    query: `nurse, company${' '.repeat(85)}based in Augsburg`,
  });
  assert.equal(spacedEmployer.data.intent, undefined);
  assert.equal(spacedEmployer.data.detectedContext.region, 'polska');
  assert.equal(spacedEmployer.data.matches[0]?.roleSlug, 'pielegniarka');

  const { envelope: lowerSilesiaEmployer } = await callToolHttp('find_occupation', {
    query: 'nurse, company from Lower Silesia vs Augsburg',
  });
  assert.equal(lowerSilesiaEmployer.data.intent, undefined);
  assert.equal(lowerSilesiaEmployer.data.detectedContext.region, 'polska');
  assert.equal(lowerSilesiaEmployer.data.matches[0]?.roleSlug, 'pielegniarka');
});

test('Net inputs enforce the 1,000,000 PLN monthly gross ceiling and emit valid nextSteps at every boundary', async () => {
  const listRes = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const { result: { tools } } = await listRes.json();
  const schemas = Object.fromEntries(tools.map(({ name, inputSchema }) => [name, inputSchema]));
  assert.match(schemas.calculate_net_pay.properties.amount.description, /1,000,000 PLN/);
  assert.equal(schemas.compare_contracts.properties.employmentNet.maximum, 610_000);
  assert.match(schemas.compare_contracts.properties.employmentNet.description, /1,000,000 PLN/);

  const formatReferenceNet = (opts) =>
    `${new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(uop(1_000_000, opts).months[0])} PLN`;

  const assertCeilingError = (errorMsg, expectedRefNet, context) => {
    assert.match(errorMsg, /calculated gross salary .* exceeds the 1,000,000 PLN monthly gross ceiling/i, `${context}: ${errorMsg}`);
    assert.match(errorMsg, /for reference/i, `${context} should label January net as a reference amount: ${errorMsg}`);
    assert.doesNotMatch(errorMsg, /maximum/i, `${context} must not claim a maximum net: ${errorMsg}`);
    assert.ok(errorMsg.includes(expectedRefNet), `${context} error should name ${expectedRefNet}: ${errorMsg}`);
  };

  const netPayBoundaries = [
    { label: '2026 default', okNet: 581_150, overNet: 581_151, args: { year: 2026 }, uopOpts: { t: T } },
    { label: '2026 PPK', okNet: 556_350, overNet: 556_351, args: { year: 2026, ppk: true }, uopOpts: { t: T, ppk: true } },
    { label: '2026 under-26', okNet: 606_978, overNet: 606_979, args: { year: 2026, under26: true }, uopOpts: { t: T, under26: true } },
    { label: '2027 default', okNet: 579_929, overNet: 579_930, args: { year: 2027 }, uopOpts: { t: T2027 } },
  ];

  for (const { label, okNet, overNet, args, uopOpts } of netPayBoundaries) {
    const { rawResult: okRes, envelope: okEnv } = await callToolHttp('calculate_net_pay', {
      amount: okNet,
      mode: 'net',
      ...args,
    });
    assert.notEqual(okRes.isError, true, `${label} at ${okNet} should succeed`);
    assertUnifiedEnvelope(okEnv);
    assert.ok(okEnv.data.gross >= 1 && okEnv.data.gross <= 1_000_000, `${label} gross out of range: ${okEnv.data.gross}`);
    assert.ok(okEnv.nextSteps.length > 0, `${label} should emit nextSteps`);

    for (const followUp of okEnv.nextSteps) {
      if (followUp.arguments) {
        const { rawResult: stepRes } = await callToolHttp(followUp.tool, followUp.arguments);
        assert.notEqual(stepRes.isError, true, `${label} nextStep failed: ${JSON.stringify(followUp)}`);
      }
    }

    const expectedRefNet = formatReferenceNet(uopOpts);
    const { rawResult: overRes, envelope: overEnv } = await callToolHttp('calculate_net_pay', {
      amount: overNet,
      mode: 'net',
      ...args,
    });
    assert.equal(overRes.isError, true, `${label} at ${overNet} should fail`);
    assert.equal(overEnv.ratesYear, args.year);
    assertCeilingError(overEnv.error, expectedRefNet, label);
  }

  // compare_contracts boundary round-trip and ceiling enforcement (2026 and 2027 rates)
  const compareBoundaries = [
    { label: '2026 default', year: 2026, okNet: 581_150, overNets: [581_151, 700_000], uopOpts: { t: T } },
    { label: '2027 default', year: 2027, okNet: 579_929, overNets: [579_930, 700_000], uopOpts: { t: T2027 } },
  ];

  for (const { label, year, okNet, overNets, uopOpts } of compareBoundaries) {
    const { rawResult: cmpOkRes, envelope: cmpOkEnv } = await callToolHttp('compare_contracts', {
      year,
      employmentNet: okNet,
    });
    assert.notEqual(cmpOkRes.isError, true, `compare_contracts ${label} at ${okNet} should succeed`);
    assertUnifiedEnvelope(cmpOkEnv);
    assert.equal(cmpOkEnv.ratesYear, year);
    assert.ok(cmpOkEnv.data.uop.gross >= 1 && cmpOkEnv.data.uop.gross <= 1_000_000);
    const executableSteps = cmpOkEnv.nextSteps.filter((step) => step.arguments);
    assert.ok(executableSteps.length >= 2);
    for (const followUp of executableSteps) {
      const { rawResult: stepRes } = await callToolHttp(followUp.tool, followUp.arguments);
      assert.notEqual(stepRes.isError, true, `compare_contracts ${label} nextStep failed: ${JSON.stringify(followUp)}`);
    }

    const expectedRefNet = formatReferenceNet(uopOpts);
    for (const overNet of overNets) {
      const { rawResult: cmpErrRes, envelope: cmpErrEnv } = await callToolHttp('compare_contracts', {
        year,
        employmentNet: overNet,
      });
      assert.equal(cmpErrRes.isError, true, `compare_contracts ${label} at employmentNet=${overNet} should fail`);
      assert.equal(cmpErrEnv.ratesYear, year);
      assert.match(cmpErrEnv.url, /\/kalkulator-b2b-uop\//);
      assert.equal(cmpErrEnv.source.primary, S.pitAct.name);
      assertCeilingError(cmpErrEnv.error, expectedRefNet, `compare_contracts ${label} for ${overNet}`);
    }
  }

  // Non-monotonic PIT rounding around 1,000,000 PLN gross (2026, no PPK):
  // uop(1,000,000).months[0] = 581,151.11 while uop(1,000,001).months[0] = 581,151.00.
  const refNet2026 = formatReferenceNet({ t: T });
  const roundingCases = [
    { net: 581_151.00, expectError: true },
    { net: 581_151.11, expectError: false, expectedGross: 1_000_000 },
    { net: 581_151.49, expectError: false, expectedGross: 1_000_000 },
    { net: 581_151.50, expectError: true },
  ];

  for (const { net, expectError, expectedGross } of roundingCases) {
    const { rawResult: netRes, envelope: netEnv } = await callToolHttp('calculate_net_pay', {
      amount: net,
      mode: 'net',
      year: 2026,
      ppk: false,
    });
    const { rawResult: cmpRes, envelope: cmpEnv } = await callToolHttp('compare_contracts', {
      employmentNet: net,
      year: 2026,
      ppk: false,
    });

    if (expectError) {
      assert.equal(netRes.isError, true, `calculate_net_pay at ${net} should fail`);
      assert.equal(netEnv.ratesYear, 2026);
      assertCeilingError(netEnv.error, refNet2026, `calculate_net_pay at ${net}`);

      assert.equal(cmpRes.isError, true, `compare_contracts at ${net} should fail`);
      assert.equal(cmpEnv.ratesYear, 2026);
      assertCeilingError(cmpEnv.error, refNet2026, `compare_contracts at ${net}`);
    } else {
      assert.notEqual(netRes.isError, true, `calculate_net_pay at ${net} should succeed`);
      assertUnifiedEnvelope(netEnv);
      assert.equal(netEnv.data.gross, expectedGross);
      for (const followUp of netEnv.nextSteps) {
        if (followUp.arguments) {
          const { rawResult: stepRes } = await callToolHttp(followUp.tool, followUp.arguments);
          assert.notEqual(stepRes.isError, true, `calculate_net_pay at ${net} nextStep failed: ${JSON.stringify(followUp)}`);
        }
      }

      assert.notEqual(cmpRes.isError, true, `compare_contracts at ${net} should succeed`);
      assertUnifiedEnvelope(cmpEnv);
      assert.equal(cmpEnv.data.uop.gross, expectedGross);
      for (const followUp of cmpEnv.nextSteps) {
        if (followUp.arguments) {
          const { rawResult: stepRes } = await callToolHttp(followUp.tool, followUp.arguments);
          assert.notEqual(stepRes.isError, true, `compare_contracts at ${net} nextStep failed: ${JSON.stringify(followUp)}`);
        }
      }
    }
  }
});

test('Tool content[0].text is compact JSON matching structuredContent on success and validation errors', async () => {
  const cases = [
    ['find_occupation', { query: 'programista' }, false],
    ['get_occupation_salary', { code: '251', level: 'typical' }, false],
    ['calculate_net_pay', { amount: 10_000, mode: 'gross', year: 2026 }, false],
    ['compare_contracts', { gross: 10_000, b2bRate: 13_000, b2bForm: 'flat_rate', b2bFlatRate: 0.12, b2bSocialInsurance: 'full' }, false],
    ['find_occupation', { query: 'programista', limit: 0 }, true],
    ['get_occupation_salary', { code: 'brak' }, true],
    ['calculate_net_pay', { amount: -1, year: 2026 }, true],
    ['compare_contracts', { gross: -1 }, true],
  ];
  for (const [name, args, expectError] of cases) {
    const { rawResult, envelope } = await callToolHttp(name, args);
    assert.equal(Boolean(rawResult.isError), expectError, `${name} isError mismatch`);
    const text = rawResult.content[0].text;
    assert.equal(text, JSON.stringify(envelope), `${name} content[0].text must equal compact JSON.stringify(structuredContent)`);
    assert.equal(text.includes('\n'), false, `${name} content[0].text must not contain pretty-print newlines`);
    assert.doesNotMatch(text, /\n\s+/);
  }
});

test('Fuzzy occupation search handles typos, inflections, stop/city/level filtering, limit slicing, and zero matches', async () => {
  // Single-character insertion and deletion typos
  const { envelope: extraChar } = await callToolHttp('find_occupation', { query: 'kosmetyczkaa' });
  assert.deepEqual(extraChar.data.matches.map((m) => m.code), ['514']);
  assert.equal(extraChar.data.matches[0].matchQuality, 'fuzzy');
  assert.equal(extraChar.data.ambiguous, true);

  const { envelope: missingChar } = await callToolHttp('find_occupation', { query: 'progrmista' });
  assert.equal(missingChar.data.matches[0].code, '251');
  assert.equal(missingChar.data.matches[0].matchQuality, 'fuzzy');

  // Inflected Polish titles via prefix matching (non-curated dative forms)
  for (const [query, expectedCode] of [
    ['elektrykowi', '741'],
    ['pielegniarkom', '222'],
    ['magazynierom', '432'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0].code, expectedCode, query);
    assert.equal(envelope.data.matches[0].matchQuality, 'fuzzy', query);
  }

  // Multi-word typo with region and limit slicing
  const { envelope: fullFuzzy } = await callToolHttp('find_occupation', {
    query: 'programistce fullstak w lubuskim',
  });
  const fullCodes = fullFuzzy.data.matches.map((m) => m.code);
  assert.deepEqual(fullCodes, ['251', '215', '242', '722', '133']);
  assert.ok(fullFuzzy.data.matches.every((m) => m.matchQuality === 'fuzzy'));

  const { envelope: limited2 } = await callToolHttp('find_occupation', {
    query: 'programistce fullstak w lubuskim',
    limit: 2,
  });
  assert.deepEqual(limited2.data.matches.map((m) => m.code), fullCodes.slice(0, 2));

  const { envelope: limited1 } = await callToolHttp('find_occupation', {
    query: 'programistce fullstak w lubuskim',
    limit: 1,
  });
  assert.deepEqual(limited1.data.matches.map((m) => m.code), fullCodes.slice(0, 1));

  // Query where every token is filtered out by STOP, CITY_WORDS, or LEVEL_RX
  const { envelope: filteredOut } = await callToolHttp('find_occupation', {
    query: 'praca specjalista zarobki warszawa senior',
  });
  assert.deepEqual(filteredOut.data.matches, []);
  assert.equal(filteredOut.data.ambiguous, false);

  // Unknown query with zero fuzzy matches
  const { envelope: unknown } = await callToolHttp('find_occupation', {
    query: 'nieistniejacyzawodxyz qwertzuiop',
  });
  assert.deepEqual(unknown.data.matches, []);
  assert.equal(unknown.data.ambiguous, false);
});

test('Fuzzy occupation search uses precomputed GUS group tokens instead of re-normalizing per request', async () => {
  const originalNormalize = String.prototype.normalize;
  let normalizeCalls = 0;
  String.prototype.normalize = function (...args) {
    normalizeCalls += 1;
    return originalNormalize.apply(this, args);
  };
  try {
    const { envelope: typo } = await callToolHttp('find_occupation', {
      query: 'programistka fullstak w lubuskim',
    });
    assert.equal(typo.data.matches[0].code, '251');
    // Previously norm(g.n) ran on all 125 3-digit GUS groups on every fuzzy call.
    assert.ok(normalizeCalls < 20, `Expected precomputed GUS groups, got ${normalizeCalls} normalize() calls`);

    normalizeCalls = 0;
    const unknownQuery = 'nieistniejacyzawodxyz '.repeat(8).slice(0, 158).trim();
    const { envelope: unknown } = await callToolHttp('find_occupation', { query: unknownQuery });
    assert.deepEqual(unknown.data.matches, []);
    assert.ok(normalizeCalls < 20, `Expected precomputed GUS groups on unknown query, got ${normalizeCalls} normalize() calls`);
  } finally {
    String.prototype.normalize = originalNormalize;
  }
});

test('Every role, uniformed service, and official has reviewed English copy and translated statutory labels', () => {
  const fallback = /See the (?:linked occupation page|corresponding label)/;
  const assertNoFallback = (value, label) => {
    assert.ok(typeof value === 'string' && value.length > 0, `Empty localized string for ${label}`);
    assert.doesNotMatch(value, fallback, `Fallback copy rendered for ${label}: ${value}`);
  };

  for (const role of ROLES) {
    assert.equal(
      reviewedRoleCopy[role.slug],
      roleCopyRevision(role),
      `Missing or stale reviewedRoleCopy hash for role "${role.slug}"`,
    );
    const copy = describeRole(role);
    if (role.note) assertNoFallback(copy.limitationsNote, `role:${role.slug}:limitationsNote`);
    copy.factors.forEach((factor, i) => assertNoFallback(factor, `role:${role.slug}:factor[${i}]`));
    if (copy.minimum) {
      assertNoFallback(copy.minimum.heading, `role:${role.slug}:minimum.heading`);
      assertNoFallback(copy.minimum.lead, `role:${role.slug}:minimum.lead`);
      assertNoFallback(copy.minimum.columnHeader, `role:${role.slug}:minimum.columnHeader`);
      copy.minimum.rows.forEach((row, i) => assertNoFallback(row.label, `role:${role.slug}:minimum.rows[${i}]`));
    }
  }

  for (const entry of [...UNIFORMED, ...OFFICIALS_LIVE]) {
    assert.equal(
      reviewedStatutoryCopy[entry.slug],
      statutoryCopyRevision(entry),
      `Missing or stale reviewedStatutoryCopy hash for statutory entry "${entry.slug}"`,
    );
    const copy = describeStatutory(entry);
    assertNoFallback(copy.summary.label, `statutory:${entry.slug}:summary.label`);
    copy.summary.highlights.forEach((h, i) => assertNoFallback(h.k, `statutory:${entry.slug}:summary.highlights[${i}]`));
    assertNoFallback(copy.payTable.heading, `statutory:${entry.slug}:payTable.heading`);
    assertNoFallback(copy.payTable.lead, `statutory:${entry.slug}:payTable.lead`);
    assertNoFallback(copy.payTable.note, `statutory:${entry.slug}:payTable.note`);
    copy.payTable.columns.forEach((col, i) => assertNoFallback(col, `statutory:${entry.slug}:payTable.columns[${i}]`));
    copy.payTable.rows.forEach((row, i) => {
      assertNoFallback(row.label, `statutory:${entry.slug}:payTable.rows[${i}].label`);
      if (row.sub !== undefined) assertNoFallback(row.sub, `statutory:${entry.slug}:payTable.rows[${i}].sub`);
    });
    if (copy.secondaryTable) {
      assertNoFallback(copy.secondaryTable.heading, `statutory:${entry.slug}:secondaryTable.heading`);
      assertNoFallback(copy.secondaryTable.lead, `statutory:${entry.slug}:secondaryTable.lead`);
      assertNoFallback(copy.secondaryTable.rowHeader, `statutory:${entry.slug}:secondaryTable.rowHeader`);
      assertNoFallback(copy.secondaryTable.valueHeader, `statutory:${entry.slug}:secondaryTable.valueHeader`);
      assertNoFallback(copy.secondaryTable.note, `statutory:${entry.slug}:secondaryTable.note`);
      copy.secondaryTable.rows.forEach((row, i) => assertNoFallback(row.label, `statutory:${entry.slug}:secondaryTable.rows[${i}]`));
    }
    assertNoFallback(copy.netNote, `statutory:${entry.slug}:netNote`);
    copy.factors.forEach((factor, i) => assertNoFallback(factor, `statutory:${entry.slug}:factors[${i}]`));
    if (entry.heroNote) assertNoFallback(copy.heroNote, `statutory:${entry.slug}:heroNote`);
  }
});

test('Synced snapshot serves 22.11.2026 PIT 2027 veto date, updated datasets, and newly added occupations', async () => {
  assert.match(PIT2027.status, /22\.11\.2026/);
  assert.doesNotMatch(PIT2027.status, /27\.11\.2026/);
  assert.match(S.pit2027.note, /22\.11\.2026/);
  assert.doesNotMatch(S.pit2027.note, /27\.11\.2026/);
  assert.equal(ROLES.length, 87);
  assert.deepEqual(UNIFORMED.map((u) => u.slug), ['policjant', 'strazak', 'zolnierz', 'straznik-graniczny']);

  assert.match(gusJson.index.from.url, /^https:\/\/stat\.gov\.pl\//);
  const ofertyJson = JSON.parse(fs.readFileSync(new URL('../public/data/oferty.json', import.meta.url), 'utf8'));
  for (const key of ['from', 'to', 'offers', 'withPay', 'used']) {
    assert.ok(Object.hasOwn(ofertyJson.source, key), `oferty.json missing source.${key}`);
  }
  assert.match(ofertyJson.source.method, /od 20 ofert/);
  assert.match(ofertyJson.source.method, /od 10 ofert/);
  assert.doesNotMatch(ofertyJson.source.method, /od 5 ofert/);

  const { envelope: teacher } = await callToolHttp('get_occupation_salary', { slug: 'nauczyciel' });
  assert.equal(teacher.data.statutoryMinimum.rows.length, 6);

  for (const [query, expectedSlug] of [
    ['soldier', 'zolnierz'],
    ['żołnierz zawodowy', 'zolnierz'],
    ['border guard', 'straznik-graniczny'],
    ['strażnik graniczny', 'straznik-graniczny'],
    ['warehouse worker', 'magazynier'],
    ['tax adviser', 'doradca-podatkowy'],
    ['pastry chef', 'cukiernik'],
    ['freight forwarder', 'spedytor'],
    ['crane operator', 'operator-zurawia'],
    ['forklift operator', 'operator-wozka-widlowego'],
    ['bartender', 'barman'],
    ['ambulance driver', 'kierowca-karetki'],
    ['nail technician', 'stylistka-paznokci'],
    ['massage therapist', 'masazysta'],
    ['cnc operator', 'operator-cnc'],
    ['roofer', 'dekarz'],
    ['tiler', 'glazurnik'],
    ['plasterer', 'tynkarz'],
    ['steel fixer', 'zbrojarz'],
    ['steel erector', 'monter-konstrukcji-stalowych'],
    ['carpenter', 'ciesla'],
    ['paver', 'brukarz'],
    ['house painter', 'malarz'],
  ]) {
    const { envelope: found } = await callToolHttp('find_occupation', { query });
    assert.equal(found.data.matches[0].roleSlug, expectedSlug, `Query "${query}" should resolve to "${expectedSlug}"`);
  }

  for (const slug of ['zolnierz', 'straznik-graniczny']) {
    const { envelope: pay } = await callToolHttp('get_occupation_salary', { slug });
    assertUnifiedEnvelope(pay);
    assert.equal(pay.data.type, 'statutory');
    assert.equal(pay.data.slug, slug);
  }
});

test('Employer cost parity (zlecenie, pay.ts), exact 12-month annualTotals, and active-rates occupation employerCost', async (t) => {
  const { employerCost: canonicalEmployerCost } = await import('../src/lib/b2b.ts');
  assert.equal(zlecenie(5_015).erCost, 6_042.08);
  assert.equal(zlecenie(5_015, { student: true }).erCost, 5_015);
  assert.equal(employerCost(4_805.99), 5_670);
  assert.equal(employerCost(30_000), 35_100);

  for (const ppk of [false, true]) {
    const { envelope } = await callToolHttp('calculate_net_pay', { amount: 30_000, mode: 'gross', year: 2027, ppk });
    const expectedNetSum = Math.round(envelope.data.months.reduce((a, b) => a + b, 0) * 100) / 100;
    let cumER = 0;
    let erSum = 0;
    const ppkEr = ppk ? Math.round(Math.round(30_000 * 100) * Math.round(T2027.ppkEr * 10_000) / 10_000) / 100 : 0;
    for (let m = 1; m <= 12; m++) {
      const erBase = Math.max(0, Math.min(30_000, T2027.capER - cumER));
      cumER += 30_000;
      erSum += canonicalEmployerCost(30_000, T2027, erBase) + ppkEr;
    }
    const expectedErSum = Math.round(erSum * 100) / 100;
    assert.equal(envelope.data.annualTotals.netSumOfMonths, expectedNetSum);
    assert.equal(envelope.data.annualTotals.netFromMonthlyAvg, Math.round(envelope.data.net * 12 * 100) / 100);
    assert.equal(envelope.data.annualTotals.employerCostSumOfMonths, expectedErSum);
    assert.equal(
      envelope.data.annualTotals.employerCostFromAvg,
      Math.round(envelope.data.employerCostAvgMonthly * 12 * 100) / 100,
    );
  }

  // Verify get_occupation_salary netAndEmployerCostAtMedian matches uop(medianGross, { t: activeRates })
  // both under the default active year and explicitly under 2027 rates (compatible with #24's immediate 2027 default).
  const { envelope: defaultEnv } = await callToolHttp('get_occupation_salary', { code: '112' });
  const defaultActiveRates = defaultEnv.data.netAndEmployerCostAtMedian.ratesYear === 2027 ? T2027 : T;
  const defaultExpected = uop(defaultEnv.data.netAndEmployerCostAtMedian.medianGross, { t: defaultActiveRates });
  assert.equal(defaultEnv.data.netAndEmployerCostAtMedian.employerCostExact, defaultExpected.erCost);
  assert.equal(
    defaultEnv.data.netAndEmployerCostAtMedian.employerCostRounded10,
    Math.round(defaultExpected.erCost / 10) * 10,
  );

  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T23:00:00Z') });
  const { envelope: env2027 } = await callToolHttp('get_occupation_salary', { code: '112' });
  const { ratesYear, medianGross, employerCostExact, employerCostRounded10 } = env2027.data.netAndEmployerCostAtMedian;
  assert.equal(ratesYear, 2027);
  const expected2027 = uop(medianGross, { t: T2027 });
  assert.equal(employerCostExact, expected2027.erCost);
  assert.equal(employerCostRounded10, Math.round(expected2027.erCost / 10) * 10);
});

test('calculate_net_pay rounds employee ZUS contributions separately and caps month-one ER base', async () => {
  const { envelope: env1001 } = await callToolHttp('calculate_net_pay', { amount: 1_001, mode: 'gross', year: 2026 });
  assert.equal(env1001.data.deductionsAvgMonthly.pensionAndDisabilityFirstMonth, 112.72);
  assert.equal(env1001.data.deductionsAvgMonthly.sicknessInsuranceFirstMonth, 24.52);
  assert.equal(env1001.data.deductionsAvgMonthly.socialTotal, 137.24);

  const { envelope: env300k } = await callToolHttp('calculate_net_pay', { amount: 300_000, mode: 'gross', year: 2026 });
  assert.equal(env300k.data.deductionsAvgMonthly.pensionAndDisabilityFirstMonth, 31_820.76);
  assert.equal(env300k.data.deductionsAvgMonthly.sicknessInsuranceFirstMonth, 7_350);
});

test('Contract matrix covers resources/prompts lists, level/slug boundaries, compare_contracts combinations, and high-net nextSteps', async () => {
  // 1. resources/list and prompts/list return empty arrays with valid service provenance.
  for (const [method, key] of [
    ['resources/list', 'resources'],
    ['prompts/list', 'prompts'],
  ]) {
    const id = rpcId++;
    const res = await mcpPost({ jsonrpc: '2.0', id, method, params: {} });
    assert.equal(res.status, 200, `${method}: HTTP status`);
    const body = await res.json();
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.id, id);
    assert.equal(body.error, undefined);
    assert.deepEqual(body.result[key], [], `${method} should return an empty ${key} list`);
    assertProvenance(body.result._meta['widelkiplacowe.pl/provenance'], null);
  }

  // 2. get_occupation_salary rejects empty/whitespace level strings, defaults omitted level to typical,
  //    normalizes Polish diacritic slugs to canonical slugs, and rejects unknown multi-word slugs.
  const { rawResult: omittedLevelRes, envelope: omittedLevelEnv } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
  });
  assert.notEqual(omittedLevelRes.isError, true);
  assert.equal(omittedLevelEnv.data.bandEstimate.level, 'typical');

  for (const badLevel of ['', '   ', '\t\n']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      level: badLevel,
    });
    assert.equal(rawResult.isError, true, `Expected validation error for level=${JSON.stringify(badLevel)}`);
    assert.match(envelope.error, /typical, junior, mid, senior, lead/);
  }

  for (const [diacriticSlug, canonicalSlug] of [
    ['księgowa', 'ksiegowa'],
    ['pielęgniarka', 'pielegniarka'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', { slug: diacriticSlug });
    assert.notEqual(rawResult.isError, true, `Expected normalized lookup for slug=${JSON.stringify(diacriticSlug)}`);
    assert.equal(envelope.data.roleSlug, canonicalSlug);
  }

  for (const badSlug of ['programista java', 'inżynier danych']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', { slug: badSlug });
    assert.equal(rawResult.isError, true, `Expected validation error for slug=${JSON.stringify(badSlug)}`);
    assert.match(envelope.error, /Unknown occupation slug/);
    assert.match(envelope.error, /find_occupation/);
  }

  // 3. compare_contracts accepts gross alone, but rejects supplying both gross and employmentNet together.
  const { rawResult: grossOnlyRes, envelope: grossOnlyEnv } = await callToolHttp('compare_contracts', {
    gross: 10_000,
  });
  assert.notEqual(grossOnlyRes.isError, true);
  assert.equal(grossOnlyEnv.data.uop.gross, 10_000);
  const { rawResult: bothInputsRes, envelope: bothInputsEnv } = await callToolHttp('compare_contracts', {
    gross: 10_000,
    employmentNet: 20_000,
  });
  assert.equal(bothInputsRes.isError, true);
  assert.match(bothInputsEnv.error, /gross.*employmentNet.*not both/i);
  assert.equal(bothInputsEnv.ratesYear, 2027);

  // 4. compare_contracts with b2bFlatRate paired with non-flat_rate b2bForm:
  //    omitting b2bFlatRate succeeds with flatRate=null; supplying b2bFlatRate (valid or invalid) is rejected by the regime guard.
  for (const b2bForm of ['flat_tax', 'progressive']) {
    const { rawResult: baseRes, envelope: baseEnv } = await callToolHttp('compare_contracts', {
      gross: 10_000,
      b2bForm,
    });
    assert.notEqual(baseRes.isError, true);
    assert.equal(baseEnv.data.assumptions.b2b.form, b2bForm);
    assert.equal(baseEnv.data.assumptions.b2b.flatRate, null);

    for (const b2bFlatRate of [0.085, 0.5]) {
      const { rawResult: pairedRes, envelope: pairedEnv } = await callToolHttp('compare_contracts', {
        gross: 10_000,
        b2bForm,
        b2bFlatRate,
      });
      assert.equal(
        pairedRes.isError,
        true,
        `Expected b2bFlatRate=${b2bFlatRate} to be rejected with b2bForm=${b2bForm}`,
      );
      assert.match(pairedEnv.error, /b2bFlatRate applies only when b2bForm is "flat_rate"/);
      assert.match(pairedEnv.error, /Omit b2bFlatRate when b2bForm is "flat_tax" or "progressive"/);
    }
  }

  // 5. High-net calculate_net_pay (mode: 'net') and high employmentNet compare_contracts nextSteps round-trips:
  //    - Within the 1,000,000 gross cap (500,000 net -> ~859,003 gross), every emitted nextSteps call executes cleanly.
  for (const [name, args] of [
    ['calculate_net_pay', { amount: 500_000, mode: 'net', year: 2026 }],
    ['compare_contracts', { employmentNet: 500_000 }],
  ]) {
    const { rawResult, envelope } = await callToolHttp(name, args);
    assert.notEqual(rawResult.isError, true, `${name} should succeed for high net within gross cap`);
    const followUps = envelope.nextSteps.filter((step) => step.arguments);
    assert.ok(followUps.length > 0, `${name} should emit executable nextSteps`);
    for (const followUp of followUps) {
      const { rawResult: stepRes } = await callToolHttp(followUp.tool, followUp.arguments);
      assert.notEqual(stepRes.isError, true, `${name} emitted invalid nextStep: ${JSON.stringify(followUp)}`);
    }
  }

  //    - Boundary behavior: 700,000 net implies gross > 1,000,000, so the primary call itself is rejected
  //      against the 1,000,000 PLN monthly gross ceiling instead of emitting out-of-range nextSteps.
  for (const [name, args] of [
    ['calculate_net_pay', { amount: 700_000, mode: 'net', year: 2026 }],
    ['compare_contracts', { employmentNet: 700_000 }],
  ]) {
    const { rawResult, envelope } = await callToolHttp(name, args);
    assert.equal(rawResult.isError, true, `${name} should reject net=700,000 above the 1,000,000 PLN gross ceiling`);
    assert.match(envelope.error, /exceeds the 1,000,000 PLN monthly gross ceiling/);
    assert.match(envelope.error, /For reference, 1,000,000 PLN gross yields [\d,]+\.\d{2} PLN in January (?:2026|2027)/);
  }
});

test('assertAllowedKeys reports all unknown keys with bounded typo and case/separator suggestions', () => {
  const allowed = ['gross', 'b2bRate', 'ppk', 'higherDeductibleExpenses'];

  // Single unrelated key keeps exact singular format with no suggestion clause.
  assert.throws(
    () => assertAllowedKeys({ gross: 10_000, foo: 'bar' }, allowed, 'compare_contracts'),
    (err) => {
      assert.ok(err instanceof ToolInputError);
      assert.equal(
        err.message,
        'Unknown parameter "foo" for compare_contracts. Allowed parameters: gross, b2bRate, ppk, higherDeductibleExpenses.',
      );
      return true;
    },
  );

  // Single close typo keeps singular prefix and appends suggestion clause.
  assert.throws(
    () => assertAllowedKeys({ gros: 12_000 }, allowed, 'compare_contracts'),
    (err) => {
      assert.ok(err instanceof ToolInputError);
      assert.equal(
        err.message,
        'Unknown parameter "gros" for compare_contracts. Did you mean: "gros" -> "gross"? Allowed parameters: gross, b2bRate, ppk, higherDeductibleExpenses.',
      );
      return true;
    },
  );

  // Multiple unknown keys preserve input order and suggest snake_case, kebab-case, and typos.
  assert.throws(
    () => assertAllowedKeys(
      { gros: 12_000, b2b_rate: 0.12, 'higher-deductible-expenses': true },
      allowed,
      'compare_contracts',
    ),
    (err) => {
      assert.ok(err instanceof ToolInputError);
      assert.equal(
        err.message,
        'Unknown parameters "gros", "b2b_rate", "higher-deductible-expenses" for compare_contracts. ' +
          'Did you mean: "gros" -> "gross", "b2b_rate" -> "b2bRate", "higher-deductible-expenses" -> "higherDeductibleExpenses"? ' +
          'Allowed parameters: gross, b2bRate, ppk, higherDeductibleExpenses.',
      );
      return true;
    },
  );

  // Mixed known typo and unrelated key reports both keys but only suggests the close match.
  assert.throws(
    () => assertAllowedKeys({ gros: 12_000, currency: 'PLN' }, allowed, 'compare_contracts'),
    (err) => {
      assert.ok(err instanceof ToolInputError);
      assert.equal(
        err.message,
        'Unknown parameters "gros", "currency" for compare_contracts. Did you mean: "gros" -> "gross"? Allowed parameters: gross, b2bRate, ppk, higherDeductibleExpenses.',
      );
      return true;
    },
  );

  // Short keys (length <= 3) allow 1 edit (pp -> ppk) but reject 2-edit false positives (pay, foo).
  assert.throws(
    () => assertAllowedKeys({ pp: true, pay: 10_000, ___: 1, ['x'.repeat(200)]: 2 }, allowed, 'compare_contracts'),
    (err) => {
      assert.ok(err instanceof ToolInputError);
      assert.match(err.message, /^Unknown parameters "pp", "pay", "___", "x{200}" for compare_contracts\. Did you mean: "pp" -> "ppk"\? Allowed parameters:/);
      return true;
    },
  );
});

test('MCP tools report all unknown parameters with closest-match suggestions over HTTP', async () => {
  // compare_contracts with multiple typos / snake_case keys
  {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', { gros: 12_000, b2b_rate: 0.12 });
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /^Unknown parameters "gros", "b2b_rate" for compare_contracts\./);
    assert.match(envelope.error, /Did you mean: "gros" -> "gross", "b2b_rate" -> "b2bRate"\?/);
    assert.match(envelope.error, /Allowed parameters: year, gross, employmentNet, b2bRate,/);
    assert.ok(envelope.url && envelope.source && envelope.disclaimer);
    assert.equal(envelope.ratesYear, 2027);
  }

  // calculate_net_pay with multiple unrelated keys emits no misleading suggestions
  {
    const { rawResult, envelope } = await callToolHttp('calculate_net_pay', {
      amount: 10_000,
      currency: 'PLN',
      period: 'monthly',
    });
    assert.equal(rawResult.isError, true);
    assert.equal(
      envelope.error,
      'Unknown parameters "currency", "period" for calculate_net_pay. Allowed parameters: amount, mode, year, ppk, under26, higherDeductibleExpenses.',
    );
    assert.doesNotMatch(envelope.error, /Did you mean/);
  }

  // Single unknown key preserves singular prefix
  {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', { gross: 10_000, foo: 'bar' });
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /^Unknown parameter "foo" for compare_contracts\. Allowed parameters:/);
    assert.doesNotMatch(envelope.error, /Did you mean/);
  }

  // find_occupation and get_occupation_salary report all unknown keys and close matches
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { qury: 'programista', limt: 5 });
    assert.equal(rawResult.isError, true);
    assert.equal(
      envelope.error,
      'Unknown parameters "qury", "limt" for find_occupation. Did you mean: "qury" -> "query", "limt" -> "limit"? Allowed parameters: query, limit.',
    );
  }
  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', { slg: 'programista', regon: 'mazowieckie' });
    assert.equal(rawResult.isError, true);
    assert.equal(
      envelope.error,
      'Unknown parameters "slg", "regon" for get_occupation_salary. Did you mean: "slg" -> "slug", "regon" -> "region"? Allowed parameters: slug, code, level, region.',
    );
  }

  // compare_contracts suggests year on typo while accepting valid year values
  {
    const { rawResult, envelope } = await callToolHttp('compare_contracts', { gross: 30_000, yer: 2027 });
    assert.equal(rawResult.isError, true);
    assert.match(
      envelope.error,
      /^Unknown parameter "yer" for compare_contracts\. Did you mean: "yer" -> "year"\? Allowed parameters: year, gross,/,
    );
  }
});

test('Indexed foreign place and Polish region lookups preserve parity across cities, hyphenated regions, employer exclusions, and Praga disambiguation', async () => {
  // Domestic Polish cities, multi-word and hyphenated regions resolve to expected regions.
  for (const [query, expectedRegion] of [
    ['programista w Warszawie', 'warszawa'],
    ['pielęgniarka Kraków', 'małopolskie'],
    ['księgowa kujawsko-pomorskie', 'kujawsko-pomorskie'],
    ['software developer lower silesia', 'dolnośląskie'],
    ['kierowca bielsko-biala', 'śląskie'],
    ['nauczyciel mazowieckie-reg', 'mazowieckie-reg'],
    ['księgowa Grodzisk Mazowiecki', 'warszawa'],
    ['programista Praga-Północ', 'warszawa'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(envelope.data.foreignPlaces, undefined, query);
    assert.ok(envelope.data.matches.length > 0, query);
  }

  // Multi-word / hyphenated region aliases work in get_occupation_salary too.
  for (const [region, expectedSlug] of [
    ['kujawsko-pomorskie', 'kujawsko-pomorskie'],
    ['lower silesia', 'dolnośląskie'],
    ['bielsko-biala', 'śląskie'],
    ['mazowieckie-reg', 'mazowieckie-reg'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, region);
    assert.equal(envelope.data.bandEstimate.region, expectedSlug, region);
  }

  // Employer-origin exclusions prevent foreign or domestic employer locations from overriding worker scope.
  for (const [query, expectedRegion] of [
    ['programista, firma z Berlina', 'polska'],
    ['programista w Krakowie, klient z Londynu', 'małopolskie'],
    ['software developer, company from Lower Silesia', 'polska'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(envelope.data.foreignPlaces, undefined, query);
    assert.notEqual(envelope.data.intent, 'unsupported_geography', query);
  }

  // Warsaw Praga vs Prague disambiguation.
  for (const query of ['architekt Warszawa Praga', 'programista na Pradze', 'pielęgniarka Praga-Północ']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.foreignPlaces, undefined, query);
    assert.notEqual(envelope.data.intent, 'unsupported_geography', query);
  }
  for (const query of ['software developer in Prague', 'programista w Pradze']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.data.foreignPlaces, ['Prague'], query);
  }

  // Polish culinary "dania"/"danie" vs Denmark disambiguation.
  for (const query of [
    'kucharz dania gorące',
    'kucharz zimne dania',
    'kucharz danie dnia',
    'kelner dania a la carte',
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.foreignPlaces, undefined, query);
    assert.notEqual(envelope.data.intent, 'unsupported_geography', query);
    assert.ok(envelope.data.matches.length > 0, query);
  }
  for (const query of [
    'w Danii',
    'Dania',
    'Denmark',
    'kucharz Dania',
    'praca w Danii',
    'kucharz dania gorące w Danii',
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.data.foreignPlaces, ['Denmark'], query);
  }
  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: 'Dania',
    });
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /outside the scope/i);
  }

  // Foreign-place queries trigger unsupported_geography in find_occupation and are rejected in get_occupation_salary.
  for (const [query, expectedPlaces] of [
    ['developer in Berlin', ['Berlin']],
    ['księgowa w Niemczech', ['Germany']],
    ['software engineer abroad', ['Outside Poland']],
    ['pielęgniarka za granicą', ['Outside Poland']],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.data.foreignPlaces, expectedPlaces, query);
  }
  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: 'Berlin',
    });
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /outside the scope/i);
  }

  // Partial-word / non-boundary tokens do not false-match regions or foreign places.
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'programista berlinx' });
    assert.equal(envelope.data.foreignPlaces, undefined);
    assert.notEqual(envelope.data.intent, 'unsupported_geography');
  }
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'programista krakowx' });
    assert.notEqual(envelope.data.detectedContext.region, 'małopolskie');
    assert.equal(envelope.data.locations, undefined);
  }
  for (const invalidRegion of ['krakowx', 'berlinx', 'kujawsko-pomorskiex']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: invalidRegion,
    });
    assert.equal(rawResult.isError, true, invalidRegion);
    assert.match(envelope.error, /Unknown region/i, invalidRegion);
  }
});

test('withUtm fast path matches WHATWG URL serialization across clean paths and edge cases', () => {
  const referenceWithUtm = (pathOrUrl) => {
    const u = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')
      ? new URL(pathOrUrl)
      : new URL(pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`, SITE_ORIGIN);
    u.searchParams.set('utm_source', 'mcp');
    return u.href;
  };

  const cases = [
    '/',
    '',
    '/zarobki/programista/',
    '/kalkulator-wynagrodzen/',
    'zarobki/programista/',
    'kalkulator-wynagrodzen/',
    SITE_ORIGIN,
    `${SITE_ORIGIN}/`,
    `${SITE_ORIGIN}/zarobki/programista/`,
    `${SITE_ORIGIN}/zarobki/programista/?utm_source=mcp`,
    `${SITE_ORIGIN}/srednia-krajowa/?utm_source=mcp#mediana`,
    '/widelki-dla-stanowiska/?q=Specjalista%20IT',
    `${SITE_ORIGIN}/widelki-dla-stanowiska/?q=Specjalista%20IT&utm_source=mcp`,
    '/srednia-krajowa/#mediana',
    `${SITE_ORIGIN}/srednia-krajowa/#mediana`,
    `${SITE_ORIGIN}/zarobki/programista/?utm_source=google`,
    `${SITE_ORIGIN}/zarobki/programista/?utm_source=mcp&utm_source=other`,
    '/zarobki/programista/?utm_source=other&foo=bar%20baz',
    '/a/../b/',
    '/a/./b/',
    '//example.com/foo',
    '/zarobki/żółć/',
    'https://widelkiplacowe.pl.evil.example/foo',
    'http://widelkiplacowe.pl/foo',
    `${SITE_ORIGIN}?foo=1`,
    `${SITE_ORIGIN}#sec`,
    `${SITE_ORIGIN}//evil`,
    `${SITE_ORIGIN}/foo?utm_source=mcp#`,
  ];

  for (const input of cases) {
    assert.equal(withUtm(input), referenceWithUtm(input), `Mismatch for input: ${JSON.stringify(input)}`);
  }

  // Already-tagged URLs passed through provenance/createEnvelope with isTagged: true stay byte-identical.
  const queryTagged = withUtm('/widelki-dla-stanowiska/?q=Specjalista%20IT');
  assert.equal(queryTagged, `${SITE_ORIGIN}/widelki-dla-stanowiska/?q=Specjalista+IT&utm_source=mcp`);
  const prov = provenance(queryTagged, null, 'Primary', [], true);
  assert.equal(prov.url, queryTagged);
  const env = createEnvelope({
    data: { ok: true },
    ratesYear: null,
    explanation: 'ok',
    nextSteps: [],
    primarySource: 'Primary',
    sources: [],
    pathOrUrl: queryTagged,
    isTagged: true,
    disclaimer: 'd',
    method: 'm',
  });
  assert.equal(env.url, queryTagged);
});

test('precomputed GUS occupation URLs match withUtm byte-for-byte across all 173 groups', () => {
  assert.equal(gusJson.groups.length, 173);

  for (const g of gusJson.groups) {
    const expected = withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(g.n)}`);
    const parsed = new URL(expected);
    assert.equal(parsed.origin, SITE_ORIGIN, g.c);
    assert.equal(parsed.pathname, '/widelki-dla-stanowiska/', g.c);
    assert.equal(parsed.searchParams.get('q'), g.n, g.c);
    assert.equal(parsed.searchParams.get('utm_source'), 'mcp', g.c);
    if (g.n.includes(' ')) {
      assert.equal(expected.includes('+'), true, `Expected '+' space encoding for ${g.c}: ${g.n}`);
    }

    const searchEnv = callMcpTool('find_occupation', { query: g.c, limit: 1 }).structuredContent;
    assert.equal(searchEnv.data.matches.length, 1, `find_occupation(${g.c})`);
    assert.equal(searchEnv.data.matches[0].url, expected, `find_occupation match url for ${g.c}`);
    assert.equal(searchEnv.url, expected, `find_occupation envelope url for ${g.c}`);

    const salaryEnv = callMcpTool('get_occupation_salary', { code: g.c }).structuredContent;
    assert.equal(salaryEnv.url, expected, `get_occupation_salary url for ${g.c}`);
  }

  // Verify alias, related-group, and fuzzy GUS matches in find_occupation.
  const aliasEnv = callMcpTool('find_occupation', { query: 'programista', limit: 5 }).structuredContent;
  const relatedMatch = aliasEnv.data.matches.find((m) => m.kind === 'gus' && !m.roleSlug);
  assert.ok(relatedMatch, 'Expected a related GUS group match without roleSlug');
  const relatedGroup = gusJson.groups.find((g) => g.c === relatedMatch.code);
  assert.ok(relatedGroup, `Missing GUS group ${relatedMatch.code}`);
  assert.equal(
    relatedMatch.url,
    withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(relatedGroup.n)}`),
  );

  const fuzzyEnv = callMcpTool('find_occupation', { query: 'programistx', limit: 5 }).structuredContent;
  assert.equal(fuzzyEnv.data.matches[0]?.roleSlug, 'programista');
  assert.equal(fuzzyEnv.data.matches[0]?.matchQuality, 'fuzzy');
  assert.equal(fuzzyEnv.data.matches[0]?.url, withUtm('/zarobki/programista/'));
  const fuzzyGus = fuzzyEnv.data.matches.find((m) => m.kind === 'gus' && !m.roleSlug && m.matchQuality === 'fuzzy');
  assert.ok(fuzzyGus, 'Expected a fuzzy GUS match without roleSlug');
  const fuzzyGroup = gusJson.groups.find((g) => g.c === fuzzyGus.code);
  assert.ok(fuzzyGroup, `Missing GUS group ${fuzzyGus.code}`);
  assert.equal(
    fuzzyGus.url,
    withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(fuzzyGroup.n)}`),
  );
});

test('MCP tools emit consistent utm_source=mcp URLs with deferred tagging and hoisted static links', async () => {
  // find_occupation: sliced results and zero-match fallback
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'programista', limit: 1 });
    assert.equal(envelope.data.matches.length, 1);
    assert.equal(envelope.data.matches[0].url, `${SITE_ORIGIN}/zarobki/programista/?utm_source=mcp`);
    assert.equal(envelope.url, envelope.data.matches[0].url);
  }
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'zzzznonexistentoccupation12345' });
    assert.equal(envelope.data.matches.length, 0);
    assert.equal(envelope.url, `${SITE_ORIGIN}/widelki-dla-stanowiska/?utm_source=mcp`);
  }

  // get_occupation_salary: role slug, GUS code with query param, and statutory role
  {
    const { envelope } = await callToolHttp('get_occupation_salary', { slug: 'programista' });
    assert.equal(envelope.url, `${SITE_ORIGIN}/zarobki/programista/?utm_source=mcp`);
    assert.equal(envelope.data.canonicalUrl, undefined);
  }
  {
    const { envelope } = await callToolHttp('get_occupation_salary', { code: '111' });
    assert.match(envelope.url, /^https:\/\/widelkiplacowe\.pl\/widelki-dla-stanowiska\/\?q=.+&utm_source=mcp$/);
    assert.equal(envelope.data.canonicalUrl, undefined);
  }
  {
    const { envelope } = await callToolHttp('get_occupation_salary', { slug: 'policjant' });
    assert.equal(envelope.url, `${SITE_ORIGIN}/zarobki/policjant/?utm_source=mcp`);
    assert.equal(envelope.data.canonicalUrl, undefined);
  }

  // calculate_net_pay: canonical amount and non-canonical amount
  {
    const { envelope } = await callToolHttp('calculate_net_pay', { amount: 10_000, mode: 'gross' });
    assert.equal(envelope.url, `${SITE_ORIGIN}/ile-na-reke/10000-brutto/?utm_source=mcp`);
    assert.equal(envelope.data.calculatorUrl, `${SITE_ORIGIN}/kalkulator-wynagrodzen/?utm_source=mcp`);
    assert.equal(envelope.data.canonicalUrl, undefined);
  }
  {
    const { envelope } = await callToolHttp('calculate_net_pay', { amount: 12_345, mode: 'gross' });
    assert.equal(envelope.url, `${SITE_ORIGIN}/kalkulator-wynagrodzen/?utm_source=mcp`);
    assert.equal(envelope.data.calculatorUrl, `${SITE_ORIGIN}/kalkulator-wynagrodzen/?utm_source=mcp`);
    assert.equal(envelope.data.canonicalUrl, undefined);
  }

  // compare_contracts: hoisted static relatedUrls and envelope url
  {
    const { envelope } = await callToolHttp('compare_contracts', { gross: 10_000 });
    assert.deepEqual(envelope.data.relatedUrls, {
      b2bCalculator: `${SITE_ORIGIN}/kalkulator-b2b-uop/?utm_source=mcp`,
      mandateCalculator: `${SITE_ORIGIN}/umowa-zlecenie-ile-na-reke/?utm_source=mcp`,
      guideB2bVsUop: `${SITE_ORIGIN}/b2b-czy-umowa-o-prace/?utm_source=mcp`,
    });
    assert.equal(envelope.url, `${SITE_ORIGIN}/kalkulator-b2b-uop/?utm_source=mcp`);
  }
});

test('nationwide follow-up calls keep the requested experience level', async () => {
  const { envelope: junior } = await callToolHttp('get_occupation_salary', { slug: 'programista', level: 'junior' });
  const amounts = (envelope) => envelope.nextSteps
    .filter(({ tool }) => tool !== 'get_occupation_salary')
    .map(({ arguments: args }) => args.amount ?? args.gross);
  const { midGross } = junior.data.bandEstimate;
  assert.deepEqual(amounts(junior), [midGross, midGross]);
  assert.match(junior.nextSteps[0].description, /for junior level in Poland/);

  const { envelope: typical } = await callToolHttp('get_occupation_salary', { slug: 'programista' });
  const median = typical.data.netAndEmployerCostAtMedian.medianGross;
  assert.deepEqual(amounts(typical), [median, median]);
  assert.notEqual(median, midGross);
});

test('a GUS group code is found with or without a place', async () => {
  for (const query of ['251', '251 w Polsce', '251 Poland', '251 w Warszawie',
    '251 w całej Polsce', '251 all of Poland', '251 nationwide', '251 ogólnopolsko']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, '251', query);
  }
  for (const query of ['251 brutto', '251 gross', '251 brutto w Polsce']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.deepEqual(envelope.data.matches, [], query);
  }
});

test('GUS group codes resolve across phrased, seniority, nationwide, and comparison queries without false positives', async () => {
  for (const [query, expectedCode, expectedRegion, expectedLevel] of [
    ['13', '13', 'polska', 'typical'],
    ['13 w Warszawie', '13', 'warszawa', 'typical'],
    ['senior 13', '13', 'polska', 'senior'],
    ['pensja 251', '251', 'polska', 'typical'],
    ['pay 251', '251', 'polska', 'typical'],
    ['salary 251', '251', 'polska', 'typical'],
    ['ile zarabia 251', '251', 'polska', 'typical'],
    ['ile zarabia 251 w Warszawie', '251', 'warszawa', 'typical'],
    ['senior 251', '251', 'polska', 'senior'],
    ['senior 251 w Warszawie', '251', 'warszawa', 'senior'],
    ['251 w Polsce', '251', 'polska', 'typical'],
    ['kod 251', '251', 'polska', 'typical'],
    ['kodu 251', '251', 'polska', 'typical'],
    ['grupa 251', '251', 'polska', 'typical'],
    ['grupy zawodowej 251', '251', 'polska', 'typical'],
    ['grupie zawodowej 251', '251', 'polska', 'typical'],
    ['kod GUS 251', '251', 'polska', 'typical'],
    ['KZiS 251', '251', 'polska', 'typical'],
    ['group 251', '251', 'polska', 'typical'],
    ['code 251', '251', 'polska', 'typical'],
    ['kod 251 w Warszawie', '251', 'warszawa', 'typical'],
    ['kod zawodu 251', '251', 'polska', 'typical'],
    ['grupa zawodowa 251', '251', 'polska', 'typical'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.ambiguous, false, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'exact', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(envelope.data.detectedContext.level, expectedLevel, query);
    assert.equal(envelope.nextSteps[0]?.tool, 'get_occupation_salary', query);
    assert.equal(envelope.nextSteps[0]?.arguments?.code, expectedCode, query);
    if (expectedLevel !== 'typical') {
      assert.equal(envelope.nextSteps[0]?.arguments?.level, expectedLevel, query);
    }
    if (expectedRegion !== 'polska') {
      assert.equal(envelope.nextSteps[0]?.arguments?.region, expectedRegion, query);
    }
  }

  {
    const { envelope } = await callToolHttp('find_occupation', { query: '251 Warszawa vs Kraków' });
    assert.equal(envelope.data.intent, 'compare_locations');
    assert.equal(envelope.data.ambiguous, false);
    assert.equal(envelope.data.matches[0]?.code, '251');
    assert.equal(envelope.data.matches[0]?.matchQuality, 'exact');
    assert.deepEqual(
      envelope.nextSteps.map((step) => step.arguments),
      [
        { code: '251', region: 'warszawa' },
        { code: '251', region: 'małopolskie' },
      ],
    );
  }

  for (const query of [
    'pensja 15000', 'pensja 2026', 'senior w Warszawie', '999', 'pensja 999', '000', '251 zł',
    'brutto 251', 'net 251', 'net pay 251', '251 pensja brutto', '251 na rok',
    '13 pensja', 'pensja 12', '2 pensje',
    '251 miesiecznie', 'miesiecznie 251',
    '251 rocznie', 'rocznie 251',
    '251 yearly', 'yearly 251',
    '251 na rękę', 'na rękę 251',
    '251 w Polsce na rękę', 'na rękę w Warszawie 251',
    '25100', '10000 PLN', 'kod 251 brutto', 'kod 999',
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, undefined, query);
    assert.deepEqual(envelope.data.matches, [], query);
  }

  {
    const { envelope } = await callToolHttp('find_occupation', { query: '251 Warszawa vs Kraków brutto' });
    assert.deepEqual(envelope.data.matches, []);
  }

  for (const [query, blockedCode] of [
    ['251 monthly', '251'], ['monthly 251', '251'],
    ['251 na reke', '251'], ['na reke 251', '251'],
    ['251 na rece', '251'], ['na rece 251', '251'],
    ['płaca 3', '3'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches.some((m) => m.code === blockedCode), false, query);
    assert.equal(envelope.data.matches.some((m) => m.matchQuality === 'exact'), false, query);
  }

  // Label-only queries must not produce false exact matches.
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'kod zawodu' });
    assert.equal(envelope.data.matches.some((m) => m.matchQuality === 'exact'), false, 'kod zawodu');
  }

  // Extra non-stripped words fall through to phrase search instead of direct code matching.
  for (const query of ['programista 251', 'programista 2027', 'programista kod 251']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, '251', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }
});

test('unknown parameter errors stay short', () => {
  const args = Object.fromEntries(Array.from({ length: 5_000 }, (_, i) => [`unknown${i}`, 1]));
  assert.throws(() => assertAllowedKeys(args, ['gross'], 'compare_contracts'), (err) => {
    assert.match(err.message, /"unknown4" and 4995 more for compare_contracts\./);
    assert.ok(err.message.length < 500);
    return true;
  });
  assert.throws(() => assertAllowedKeys({ ['x'.repeat(5_000)]: 1 }, ['gross'], 'compare_contracts'),
    (err) => /^Unknown parameter "x{200}" for/.test(err.message));
});

test('find_occupation scans past earlier substring occurrences to match standalone aliases', async () => {
  // Standalone aliases still match their expected alias or statutory targets.
  const { envelope: basePr } = await callToolHttp('find_occupation', { query: 'pr' });
  assert.equal(basePr.data.matches[0]?.code, '243');
  assert.equal(basePr.data.matches[0]?.matchQuality, 'alias');

  const { envelope: baseHr } = await callToolHttp('find_occupation', { query: 'hr' });
  assert.equal(baseHr.data.matches[0]?.code, '242');
  assert.equal(baseHr.data.matches[0]?.matchQuality, 'alias');

  const { envelope: baseMp } = await callToolHttp('find_occupation', { query: 'mp' });
  assert.equal(baseMp.data.matches[0]?.roleSlug, 'posel');
  assert.equal(baseMp.data.matches[0]?.matchQuality, 'statutory');
  assert.ok(baseMp.data.matches.some((m) => m.code === '111'));

  // Queries whose earlier words contain the alias as a substring still match the standalone alias.
  for (const query of ['praca w pr', 'pracownik pr']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, '243', query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'alias', query);
  }

  const { envelope: ochronaHr } = await callToolHttp('find_occupation', { query: 'ochrona hr' });
  assert.equal(ochronaHr.data.matches[0]?.code, '242');
  assert.equal(ochronaHr.data.matches[0]?.matchQuality, 'alias');

  const { envelope: employmentMp } = await callToolHttp('find_occupation', { query: 'employment mp' });
  assert.equal(employmentMp.data.matches[0]?.roleSlug, 'posel');
  assert.equal(employmentMp.data.matches[0]?.matchQuality, 'statutory');
  assert.ok(employmentMp.data.matches.some((m) => m.code === '111'));

  // Overlapping/repeated partial occurrences before a standalone alias still resolve.
  for (const [query, expected] of [
    ['prpr pr', { code: '243', matchQuality: 'alias' }],
    ['hhr hr', { code: '242', matchQuality: 'alias' }],
    ['mpmp mp', { roleSlug: 'posel', matchQuality: 'statutory' }],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    if (expected.code) assert.equal(envelope.data.matches[0]?.code, expected.code, query);
    if (expected.roleSlug) assert.equal(envelope.data.matches[0]?.roleSlug, expected.roleSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, expected.matchQuality, query);
  }

  // Substring-only queries without a standalone alias do not match as aliases.
  for (const query of ['prpr', 'hhr', 'mpmp', 'praca', 'pracownik']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.deepEqual(envelope.data.matches, [], query);
  }
  const { envelope: ochronaOnly } = await callToolHttp('find_occupation', { query: 'ochrona' });
  assert.equal(ochronaOnly.data.matches.some((m) => m.code === '242' && m.matchQuality === 'alias'), false);
  const { envelope: employmentOnly } = await callToolHttp('find_occupation', { query: 'employment' });
  assert.equal(employmentOnly.data.matches.some((m) => m.roleSlug === 'posel'), false);
});

test('Region normalization resolves spaced, en-dashed, inflected, English, and qualified forms while rejecting extra tokens', async () => {
  // Spaced, en-dashed, and inflected forms resolve to the exact canonical region and pay band.
  for (const [region, expectedSlug, expectedMidGross] of [
    ['kujawsko pomorskie', 'kujawsko-pomorskie', 13_330],
    ['kujawsko\u2013pomorskie', 'kujawsko-pomorskie', 13_330],
    ['kujawsko\u2014pomorskie', 'kujawsko-pomorskie', 13_330],
    ['kujawsko\u2212pomorskie', 'kujawsko-pomorskie', 13_330],
    ['kujawsko pomorskim', 'kujawsko-pomorskie', 13_330],
    ['kujawsko pomorskiego', 'kujawsko-pomorskie', 13_330],
    ['mazowieckie reg', 'mazowieckie-reg', 14_420],
    ['mazowieckie\u2013reg', 'mazowieckie-reg', 14_420],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, region);
    assert.equal(envelope.data.bandEstimate.region, expectedSlug, region);
    assert.equal(envelope.data.bandEstimate.midGross, expectedMidGross, region);
  }

  // Other spaced compound Polish/English regions and valid qualified wrappers resolve cleanly.
  for (const [region, expectedSlug] of [
    ['warmińsko mazurskie', 'warmińsko-mazurskie'],
    ['warmińsko\u2013mazurskie', 'warmińsko-mazurskie'],
    ['warmińsko mazurskim', 'warmińsko-mazurskie'],
    ['kuyavian pomeranian', 'kujawsko-pomorskie'],
    ['Kuyavia-Pomerania', 'kujawsko-pomorskie'],
    ['Kuyavia Pomerania', 'kujawsko-pomorskie'],
    ['Kuyavia and Pomerania', 'kujawsko-pomorskie'],
    ['Kuyavia-Pomerania Voivodeship', 'kujawsko-pomorskie'],
    ['Kuyavia and Pomerania Province', 'kujawsko-pomorskie'],
    ['warmian masurian', 'warmińsko-mazurskie'],
    ['Warmia-Masuria', 'warmińsko-mazurskie'],
    ['Warmia Masuria', 'warmińsko-mazurskie'],
    ['Warmia and Masuria', 'warmińsko-mazurskie'],
    ['Warmia-Masuria Voivodeship', 'warmińsko-mazurskie'],
    ['Warmia and Masuria Province', 'warmińsko-mazurskie'],
    ['Praga Północ', 'warszawa'],
    ['Praga Południe', 'warszawa'],
    ['Bielsko Biała', 'śląskie'],
    ['woj. małopolskie', 'małopolskie'],
    ['województwo mazowieckie', 'mazowieckie'],
    ['w województwie kujawsko-pomorskim', 'kujawsko-pomorskie'],
    ['woj. kujawsko pomorskie', 'kujawsko-pomorskie'],
    ['poza regionem stołecznym', 'mazowieckie-reg'],
    ['region warszawski stołeczny', 'warszawa'],
    ['miasto Warszawa', 'warszawa'],
    ['w mieście Krakowie', 'małopolskie'],
    ['mazowieckie voivodeship', 'mazowieckie'],
    ['kuyavian pomeranian province', 'kujawsko-pomorskie'],
    ['na Mazowszu', 'mazowieckie'],
    ['Warsaw, Poland', 'warszawa'],
    ['Warszawa, Polska', 'warszawa'],
    ['Kraków, Polska', 'małopolskie'],
    ['Polska, Warszawa', 'warszawa'],
    ['Masovian Voivodeship, Poland', 'mazowieckie'],
    ['pomorskie, Polska', 'pomorskie'],
    ['Warsaw, PL', 'warszawa'],
    ['Kraków, małopolskie', 'małopolskie'],
    ['Gdańsk, pomorskie', 'pomorskie'],
    ['Wrocław, dolnośląskie', 'dolnośląskie'],
    ['Poznań, wielkopolskie', 'wielkopolskie'],
    ['Katowice, śląskie', 'śląskie'],
    ['Kraków, woj. małopolskie', 'małopolskie'],
    ['Kraków, województwo małopolskie', 'małopolskie'],
    ['Kraków, w województwie małopolskim', 'małopolskie'],
    ['Kraków, Małopolska', 'małopolskie'],
    ['Kraków w Małopolsce', 'małopolskie'],
    ['Wrocław, Dolny Śląsk', 'dolnośląskie'],
    ['Wrocław na Dolnym Śląsku', 'dolnośląskie'],
    ['Poznań, Wielkopolska', 'wielkopolskie'],
    ['Poznań w Wielkopolsce', 'wielkopolskie'],
    ['Katowice, Śląsk', 'śląskie'],
    ['Katowice na Śląsku', 'śląskie'],
    ['Górny Śląsk', 'śląskie'],
    ['na Górnym Śląsku', 'śląskie'],
    ['Górnego Śląska', 'śląskie'],
    ['Katowice, Górny Śląsk', 'śląskie'],
    ['Katowice na Górnym Śląsku', 'śląskie'],
    ['Gdańsk, Pomorze', 'pomorskie'],
    ['Gdańsk na Pomorzu', 'pomorskie'],
    ['Gdańsk, Trójmiasto', 'pomorskie'],
    ['Gdynia w Trójmieście', 'pomorskie'],
    ['Lublin, Lubelszczyzna', 'lubelskie'],
    ['Lublin na Lubelszczyźnie', 'lubelskie'],
    ['Białystok, Podlasie', 'podlaskie'],
    ['Białystok na Podlasiu', 'podlaskie'],
    ['Rzeszów, Podkarpacie', 'podkarpackie'],
    ['Rzeszów na Podkarpaciu', 'podkarpackie'],
    ['Szczecin, Pomorze Zachodnie', 'zachodniopomorskie'],
    ['Szczecin na Pomorzu Zachodnim', 'zachodniopomorskie'],
    ['Olsztyn, Warmia i Mazury', 'warmińsko-mazurskie'],
    ['Olsztyn na Warmii i Mazurach', 'warmińsko-mazurskie'],
    ['Opole, Śląsk Opolski', 'opolskie'],
    ['Opole na Śląsku Opolskim', 'opolskie'],
    ['Kraków, Lesser Poland Voivodeship', 'małopolskie'],
    ['Lesser Poland Voivodeship, Kraków', 'małopolskie'],
    ['województwo małopolskie, Kraków', 'małopolskie'],
    ['Kraków, małopolskie, Polska', 'małopolskie'],
    ['Bydgoszcz, woj. kujawsko pomorskie', 'kujawsko-pomorskie'],
    ['Bydgoszcz, Kuyavian-Pomeranian province', 'kujawsko-pomorskie'],
    ['Bydgoszcz, Kuyavia-Pomerania', 'kujawsko-pomorskie'],
    ['Bydgoszcz, Kuyavia and Pomerania', 'kujawsko-pomorskie'],
    ['Olsztyn, Warmia-Masuria', 'warmińsko-mazurskie'],
    ['Olsztyn, Warmia and Masuria', 'warmińsko-mazurskie'],
    ['Radom, mazowieckie-reg', 'mazowieckie-reg'],
    ['Warszawa, mazowieckie', 'warszawa'],
    ['Warszawa, woj. mazowieckie', 'warszawa'],
    ['Warszawa, Mazowsze', 'warszawa'],
    ['Warsaw, Masovia', 'warszawa'],
    ['Piaseczno, mazowieckie', 'warszawa'],
    ['województwo mazowieckie, Warszawa', 'warszawa'],
    ['Radom, mazowieckie', 'mazowieckie-reg'],
    ['Radom, woj. mazowieckie', 'mazowieckie-reg'],
    ['Radom, Mazowsze', 'mazowieckie-reg'],
    ['Płock, woj. mazowieckie', 'mazowieckie-reg'],
    ['mazowieckie, Radom', 'mazowieckie-reg'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, region);
    assert.equal(envelope.data.bandEstimate.region, expectedSlug, region);
  }

  // En-dash used as a spaced separator does not interfere with exact GUS code + region lookup.
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: '251 \u2013 Warszawa' });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.matches[0]?.code, '251');
    assert.equal(envelope.data.matches[0]?.matchQuality, 'exact');
    assert.equal(envelope.data.detectedContext.region, 'warszawa');
  }

  // Cross-voivodeship city + macro-region pairs and genuine multi-city pairs must still fail as multi-region.
  for (const multiRegion of ['Kraków, Pomorze', 'Gdańsk i Gdynia', 'Kraków, Górny Śląsk']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: multiRegion,
    });
    assert.equal(rawResult.isError, true, multiRegion);
    assert.match(envelope.error, /one region per call/i, multiRegion);
  }

  // Unrecognized extra tokens around a valid region return ToolInputError instead of silent partial matches.
  for (const invalidRegion of [
    'Warszawa, UnknownTown',
    'invalid warszawa',
    'warszawa warszawa',
    'małopolskie małopolskie',
    'Kraków, extra, małopolskie',
    'Kraków, Kraków, małopolskie',
    'Kraków, małopolskie, Małopolska',
    'warszawa w',
    '- warszawa',
    'kujawsko pomorskie extra',
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: invalidRegion,
    });
    assert.equal(rawResult.isError, true, invalidRegion);
    assert.match(envelope.error, /Unknown region/i, invalidRegion);
  }

  // Natural-language find_occupation queries with spaced/en-dashed/inflected compound regions resolve to kujawsko-pomorskie.
  for (const query of [
    'ile zarabia księgowa kujawsko pomorskie',
    'ile zarabia księgowa w kujawsko pomorskim',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'kujawsko-pomorskie', query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.ok(envelope.data.matches.length > 0, query);
  }
  for (const query of [
    'średnia pensja w kujawsko pomorskim',
    'kujawsko\u2013pomorskie',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.deepEqual(envelope.data.locations.map(({ region }) => region), ['kujawsko-pomorskie'], query);
  }
});

test('Statutory genitive phrases, statutory fuzzy typos, controls, and pay stop words resolve accurately', async () => {
  const genitiveCases = [
    ['zarobki policjanta', 'policjant', 'statutory_uniformed', []],
    ['zarobki żołnierza', 'zolnierz', 'statutory_uniformed', []],
    ['zarobki sędziego', 'sedzia', 'statutory_official', ['261']],
    ['zarobki prokuratora', 'prokurator', 'statutory_official', ['261']],
    ['zarobki strażaka', 'strazak', 'statutory_uniformed', []],
    ['zarobki posła', 'posel', 'statutory_official', ['111']],
    ['zarobki premiera', 'premier', 'statutory_official', ['111']],
    ['pensja sędziego', 'sedzia', 'statutory_official', ['261']],
    ['zarobki prezydenta', 'prezydent', 'statutory_official', ['111']],
    ['wynagrodzenie żołnierza', 'zolnierz', 'statutory_uniformed', []],
    // Additional uniformed & official genitive singular, plural, feminine, and multi-word forms
    ['zarobki strażnika granicznego', 'straznik-graniczny', 'statutory_uniformed', []],
    ['zarobki policjantów', 'policjant', 'statutory_uniformed', []],
    ['pensja policjantki', 'policjant', 'statutory_uniformed', []],
    ['wynagrodzenie strażaków', 'strazak', 'statutory_uniformed', []],
    ['uposażenie żołnierzy', 'zolnierz', 'statutory_uniformed', []],
    ['zarobki ministra', 'minister', 'statutory_official', ['111']],
    ['zarobki ministrów', 'minister', 'statutory_official', ['111']],
    ['zarobki senatora', 'senator', 'statutory_official', ['111']],
    ['pensja wojewody', 'wojewoda', 'statutory_official', ['111']],
    ['zarobki wójta', 'wojt', 'statutory_official', ['111']],
    ['pensja burmistrza', 'burmistrz', 'statutory_official', ['111']],
    ['zarobki kuratora sądowego', 'kurator-sadowy', 'statutory_official', ['341']],
    ['zarobki posłanki', 'posel', 'statutory_official', ['111']],
    ['zarobki prezesa rady ministrów', 'premier', 'statutory_official', ['111']],
    ['zarobki prezydenta miasta', 'burmistrz', 'statutory_official', ['111']],
  ];
  for (const [query, expectedSlug, expectedKind, expectedRelated] of genitiveCases) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a match`);
    assert.equal(top.roleSlug, expectedSlug, query);
    assert.equal(top.kind, expectedKind, query);
    assert.equal(top.matchQuality, 'statutory', query);
    assert.deepEqual(top.relatedCodes, expectedRelated, query);
    assert.equal(top.url, `${SITE_ORIGIN}/zarobki/${expectedSlug}/?utm_source=mcp`, query);
    assert.equal(envelope.data.ambiguous, false, `${query}: statutory phrase match must be unambiguous`);
    assert.deepEqual(envelope.nextSteps[0]?.arguments, { slug: expectedSlug }, query);
  }

  const statutoryTypos = [
    ['policjnt', 'policjant', 'statutory_uniformed', []],
    ['zolnirz', 'zolnierz', 'statutory_uniformed', []],
    ['sedza', 'sedzia', 'statutory_official', ['261']],
    ['prokuratr', 'prokurator', 'statutory_official', ['261']],
    ['strazk', 'strazak', 'statutory_uniformed', []],
  ];
  for (const [query, expectedSlug, expectedKind, expectedRelated] of statutoryTypos) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a fuzzy statutory match`);
    assert.equal(top.roleSlug, expectedSlug, query);
    assert.ok(top.roleName && top.roleName.length > 0, `${query}: roleName must be populated`);
    assert.equal(top.kind, expectedKind, query);
    assert.equal(top.code, null, query);
    assert.deepEqual(top.relatedCodes, expectedRelated, query);
    assert.equal(top.matchQuality, 'fuzzy', query);
    assert.equal(top.url, `${SITE_ORIGIN}/zarobki/${expectedSlug}/?utm_source=mcp`, query);
    assert.equal(envelope.data.ambiguous, true, `${query}: fuzzy typo match must be ambiguous`);
    assert.deepEqual(envelope.nextSteps[0]?.arguments, { slug: expectedSlug }, query);
  }

  // GUS typo controls preserve current fuzzy behavior
  for (const [query, expectedCode] of [
    ['programist', '251'],
    ['ksiegwa', '331'],
    ['pielegniark', '222'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.kind, 'gus', query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'fuzzy', query);
    assert.equal(envelope.data.ambiguous, true, query);
  }

  // Nominative statutory controls preserve current behavior
  for (const [query, expectedSlug] of [
    ['policjant', 'policjant'],
    ['sędzia', 'sedzia'],
    ['kurator sądowy', 'kurator-sadowy'],
    ['prokurator', 'prokurator'],
    ['poseł', 'posel'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'statutory', query);
    assert.equal(envelope.data.ambiguous, false, query);
  }

  // Stop-word handling for Polish pay nouns prevents unrelated GUS fuzzy hits (e.g. 242)
  for (const stopOnly of ['wynagrodzenie', 'wynagrodzenia', 'uposażenie', 'uposażenia']) {
    const { envelope } = await callToolHttp('find_occupation', { query: stopOnly });
    assert.deepEqual(envelope.data.matches, [], `${stopOnly}: pay framing noun alone must not trigger fuzzy hits`);
    assert.equal(envelope.data.ambiguous, false, stopOnly);
  }
  for (const [query, expectedSlug] of [
    ['wynagrodzenie zolnirza', 'zolnierz'],
    ['uposażenie policjnta', 'policjant'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'fuzzy', query);
    assert.equal(envelope.data.ambiguous, true, query);
  }
});

test('Tightened statutory matching rejects non-statutory lookalikes and company/product qualifiers', async () => {
  const isStatutory = (m) => m.kind === 'statutory_uniformed' || m.kind === 'statutory_official';

  // Corporate executive queries resolve to GUS 112 with no statutory match
  for (const query of ['zarobki prezesa', 'prezesi', 'pensja prezydenta firmy', 'prezydent firmy']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches.some(isStatutory), false, `${query}: must not return a statutory match`);
    assert.equal(envelope.data.matches[0]?.code, '112', `${query}: expected GUS 112 first`);
  }

  // Non-statutory lookalikes and product/media premieres must not return any statutory match
  for (const query of [
    'premia',
    'premie',
    'major',
    'radny',
    'ministrant',
    'ministerstwo',
    'posłaniec',
    'zarobki rezydenta',
    'zarobki rezydentów',
    'rezydentka',
    'premiera filmu',
    'ile kosztuje premiera filmu',
    'ile kosztuje premiera filmu w Warszawie',
    'premiera gry',
    'premiera spektaklu',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', `${query}: must not trigger clarify_region`);
    assert.equal(envelope.data.matches.some(isStatutory), false, `${query}: must not return a statutory match`);
  }

  // Medical resident queries resolve to GUS 221 first with no statutory match
  for (const query of ['zarobki lekarza rezydenta', 'rezydent chirurgii']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches.some(isStatutory), false, `${query}: must not return a statutory match`);
    assert.equal(envelope.data.matches[0]?.code, '221', `${query}: expected GUS 221 first`);
  }

  // Multi-word non-statutory queries must not put statutory roles first or leak 'minister'
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'straż miejska' });
    assert.equal(rawResult.isError, undefined);
    assert.notEqual(envelope.data.matches[0]?.roleSlug, 'strazak');
  }
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'head of logistics' });
    assert.equal(rawResult.isError, undefined);
    assert.notEqual(envelope.data.matches[0]?.roleSlug, 'wojt');
  }
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'ministry of finance clerk' });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.matches.some((m) => m.roleSlug === 'minister'), false);
  }

  // Positive statutory fuzzy inflections/typos and exact statutory phrases still work
  for (const [query, expectedSlug] of [
    ['policjnt', 'policjant'],
    ['strazakiem', 'strazak'],
    ['ministrowi', 'minister'],
    ['premierem', 'premier'],
    ['premierowi', 'premier'],
    ['prezydentem', 'prezydent'],
    ['prezydnt', 'prezydent'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'fuzzy', query);
    assert.equal(envelope.data.ambiguous, true, query);
  }
  for (const [query, expectedSlug] of [
    ['zarobki ministra', 'minister'],
    ['pensja prezydenta RP', 'prezydent'],
    ['zarobki premiera', 'premier'],
    ['wynagrodzenie premiera', 'premier'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'statutory', query);
    assert.equal(envelope.data.ambiguous, false, query);
  }
});

test('Pre-strip city-mayor routing and bidirectional statutory guards prevent misrouting', async () => {
  const isStatutory = (m) => m.kind === 'statutory_uniformed' || m.kind === 'statutory_official';

  // City mayors route to burmistrz before city stripping and preserve detected regional context
  for (const [query, expectedRegion] of [
    ['prezydent Warszawy', 'warszawa'],
    ['prezydent Krakowa', 'małopolskie'],
    ['zarobki prezydenta Warszawy', 'warszawa'],
    ['pensja prezydenta Krakowa', 'małopolskie'],
    ['prezydent miasta Warszawy', 'warszawa'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(envelope.data.matches[0]?.kind, 'statutory_official', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'burmistrz', query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'statutory', query);
    assert.equal(envelope.data.ambiguous, false, query);
    assert.equal(
      envelope.data.matches.some((m) => m.kind === 'statutory_official' && m.roleSlug === 'prezydent'),
      false,
      `${query}: must not return statutory prezydent`,
    );
  }

  // Regional macro-region phrases after "prezydent" must not route to city mayor (burmistrz)
  for (const [query, expectedRegion] of [
    ['prezydent Pomorza', 'pomorskie'],
    ['prezydent Śląska', 'śląskie'],
    ['prezydent Podlasia', 'podlaskie'],
    ['prezydent Podkarpacia', 'podkarpackie'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(
      envelope.data.matches.some((m) => m.kind === 'statutory_official' && m.roleSlug === 'burmistrz'),
      false,
      `${query}: must not route to burmistrz`,
    );
  }

  // Corporate VP and executive function titles must not match statutory prezydent
  for (const query of [
    'vice president',
    'vice president of engineering',
    'president of sales',
    'senior vice president',
    'executive vice president',
    'assistant vice president',
    'corporate president',
    'company president',
    'president of marketing',
    'vice president in Warsaw',
    'prezydent firmy w Warszawie',
    'prezydent ds. sprzedaży',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', `${query}: must not trigger clarify_region`);
    assert.equal(
      envelope.data.matches.some((m) => m.kind === 'statutory_official' && m.roleSlug === 'prezydent'),
      false,
      `${query}: must not return statutory prezydent`,
    );
  }

  // Sports referees must not match judicial sedzia or trigger clarify_region
  for (const query of [
    'sędzia sportowy',
    'sędzia piłkarski',
    'sędzia tenisowy',
    'sędzia koszykarski',
    'sędzia meczu',
    'sędziego piłkarskiego',
    'sports judge',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', `${query}: must not trigger clarify_region`);
    assert.equal(
      envelope.data.matches.some((m) => m.kind === 'statutory_official' && m.roleSlug === 'sedzia'),
      false,
      `${query}: must not return statutory sedzia`,
    );
  }

  // Legitimate national statutory offices continue to resolve accurately
  for (const [query, expectedSlug] of [
    ['prezydent', 'prezydent'],
    ['prezydent Polski', 'prezydent'],
    ['prezydent RP', 'prezydent'],
    ['sędzia', 'sedzia'],
    ['sędzia sądu rejonowego', 'sedzia'],
    ['mayor', 'burmistrz'],
    ['minister finansów', 'minister'],
    ['minister of finance', 'minister'],
    ['wiceminister finansów', 'minister'],
    ['deputy minister of finance', 'minister'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.matches[0]?.kind, 'statutory_official', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'statutory', query);
    assert.equal(envelope.data.ambiguous, false, query);
  }

  // Sports qualifiers only disqualify sedzia/judge, not uniformed statutory roles like policjant
  {
    const query = 'policjant sportowy';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.matches[0]?.kind, 'statutory_uniformed', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'policjant', query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'statutory', query);
    assert.equal(envelope.data.ambiguous, false, query);
  }

  // PR #72 statutory lookalike controls remain intact
  for (const query of ['pracownik ministerstwa', 'ministerstwo finansów', 'major']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', `${query}: must not trigger clarify_region`);
    assert.equal(envelope.data.matches.some(isStatutory), false, `${query}: must not return a statutory match`);
  }
});

test('Polish locative city and historical region aliases resolve in find_occupation and get_occupation_salary', async () => {
  const locativeCities = [
    ['w Piasecznie', 'warszawa'],
    ['w Pruszkowie', 'warszawa'],
    ['w Legionowie', 'warszawa'],
    ['w Otwocku', 'warszawa'],
    ['w Grodzisku Mazowieckim', 'warszawa'],
    ['w Siedlcach', 'mazowieckie-reg'],
    ['w Ostrołęce', 'mazowieckie-reg'],
    ['w Ciechanowie', 'mazowieckie-reg'],
    ['w Tarnowie', 'małopolskie'],
    ['w Nowym Sączu', 'małopolskie'],
    ['w Legnicy', 'dolnośląskie'],
    ['w Wałbrzychu', 'dolnośląskie'],
    ['w Jeleniej Górze', 'dolnośląskie'],
    ['w Kaliszu', 'wielkopolskie'],
    ['w Koninie', 'wielkopolskie'],
    ['w Pile', 'wielkopolskie'],
    ['w Lesznie', 'wielkopolskie'],
    ['w Sopocie', 'pomorskie'],
    ['w Słupsku', 'pomorskie'],
    ['w Piotrkowie', 'łódzkie'],
    ['w Pabianicach', 'łódzkie'],
    ['w Zabrzu', 'śląskie'],
    ['w Bytomiu', 'śląskie'],
    ['w Sosnowcu', 'śląskie'],
    ['w Tychach', 'śląskie'],
    ['w Bielsku-Białej', 'śląskie'],
    ['w Bielsku Białej', 'śląskie'],
    ['w Bielsku', 'śląskie'],
    ['w Rybniku', 'śląskie'],
    ['w Częstochowie', 'śląskie'],
    ['w Zamościu', 'lubelskie'],
    ['w Chełmie', 'lubelskie'],
    ['w Suwałkach', 'podlaskie'],
    ['w Łomży', 'podlaskie'],
    ['w Przemyślu', 'podkarpackie'],
    ['w Krośnie', 'podkarpackie'],
    ['w Mielcu', 'podkarpackie'],
    ['w Koszalinie', 'zachodniopomorskie'],
    ['we Włocławku', 'kujawsko-pomorskie'],
    ['w Grudziądzu', 'kujawsko-pomorskie'],
    ['w Elblągu', 'warmińsko-mazurskie'],
    ['w Zielonej Górze', 'lubuskie'],
    ['w Gorzowie', 'lubuskie'],
    ['w Gorzowie Wielkopolskim', 'lubuskie'],
  ];

  const historicalRegions = [
    ['Małopolska', 'w Małopolsce', 'małopolskie'],
    ['Wielkopolska', 'w Wielkopolsce', 'wielkopolskie'],
    ['Śląsk', 'na Śląsku', 'śląskie'],
    ['Dolny Śląsk', 'na Dolnym Śląsku', 'dolnośląskie'],
    ['Pomorze', 'na Pomorzu', 'pomorskie'],
    ['Podlasie', 'na Podlasiu', 'podlaskie'],
    ['Podkarpacie', 'na Podkarpaciu', 'podkarpackie'],
    ['Lubelszczyzna', 'na Lubelszczyźnie', 'lubelskie'],
    ['Mazowsze', 'na Mazowszu', 'mazowieckie'],
  ];

  for (const [place, expectedRegion] of locativeCities) {
    const query = `kierowca ${place}`;
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);

    const salaryRes = await callToolHttp('get_occupation_salary', { slug: 'programista', region: place });
    assert.equal(salaryRes.rawResult.isError, undefined, place);
    assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedRegion, place);
  }

  for (const [nominative, locative, expectedRegion] of historicalRegions) {
    for (const phrase of [nominative, locative]) {
      const query = `programista ${phrase}`;
      const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
      assert.equal(rawResult.isError, undefined, query);
      assert.notEqual(envelope.data.intent, 'clarify_region', query);
      assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
      assert.ok(envelope.data.matches.length > 0, query);

      const salaryRes = await callToolHttp('get_occupation_salary', { slug: 'programista', region: phrase });
      assert.equal(salaryRes.rawResult.isError, undefined, phrase);
      assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedRegion, phrase);
    }
  }

  // Unsupported small towns and foreign places still trigger their respective guards.
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'programista w Pcimiu' });
    assert.equal(envelope.data.intent, 'clarify_region');
  }
  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: 'w Pcimiu',
    });
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /Could not resolve every work location/i);
  }
  {
    const { envelope } = await callToolHttp('find_occupation', { query: 'programista w Berlinie' });
    assert.equal(envelope.data.intent, 'unsupported_geography');
  }
});

test('Disambiguating Polish place aliases and tool-noun guards (na pile / na krośnie)', async () => {
  const disambiguatingPlaces = [
    ['Pomorze Zachodnie', 'na Pomorzu Zachodnim', 'zachodniopomorskie'],
    ['Kalisz Pomorski', 'w Kaliszu Pomorskim', 'zachodniopomorskie'],
    ['Bielsk Podlaski', 'w Bielsku Podlaskim', 'podlaskie'],
    ['Krosno Odrzańskie', 'w Krośnie Odrzańskim', 'lubuskie'],
    ['Bytom Odrzański', 'w Bytomiu Odrzańskim', 'lubuskie'],
    ['Tarnowo Podgórne', 'w Tarnowie Podgórnym', 'wielkopolskie'],
    ['Piotrków Kujawski', 'w Piotrkowie Kujawskim', 'kujawsko-pomorskie'],
    ['Śląsk Opolski', 'na Śląsku Opolskim', 'opolskie'],
    ['Opole Lubelskie', 'w Opolu Lubelskim', 'lubelskie'],
  ];

  for (const [nominative, locative, expectedRegion] of disambiguatingPlaces) {
    for (const phrase of [nominative, locative]) {
      const query = `programista ${phrase}`;
      const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
      assert.equal(rawResult.isError, undefined, query);
      assert.notEqual(envelope.data.intent, 'clarify_region', query);
      assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
      assert.ok(envelope.data.matches.length > 0, query);

      const salaryRes = await callToolHttp('get_occupation_salary', { slug: 'programista', region: phrase });
      assert.equal(salaryRes.rawResult.isError, undefined, phrase);
      assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedRegion, phrase);
    }
  }

  for (const query of ['tkacz na krośnie', 'operator na pile']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
  }

  for (const [query, expectedRegion] of [
    ['stolarz w Pile', 'wielkopolskie'],
    ['nauczyciel w Krośnie', 'podkarpackie'],
    ['programista na Pomorzu', 'pomorskie'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);
  }
});

test('calculate_net_pay explanation reports under-26 relief expiry without duplicating January-to-December net pay', async () => {
  // Above annual cap (10,000 PLN and 12,000 PLN gross in 2027): youthMonth only, no thresholdMonth.
  const { envelope: env10k } = await callToolHttp('calculate_net_pay', {
    amount: 10_000,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env10k.data.youthMonth, 9);
  assert.equal(env10k.data.thresholdMonth, null);
  assert.match(
    env10k.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in September, and take-home pay changes from 7,852\.39 PLN in January to 7,147\.39 PLN in December\./,
  );
  assert.equal(env10k.explanation.match(/take-home pay changes from/g)?.length, 1);

  const { envelope: env12k } = await callToolHttp('calculate_net_pay', {
    amount: 12_000,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env12k.data.youthMonth, 8);
  assert.equal(env12k.data.thresholdMonth, null);
  assert.match(
    env12k.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in August, and take-home pay changes from 9,422\.87 PLN in January to 8,509\.87 PLN in December\./,
  );
  assert.equal(env12k.explanation.match(/take-home pay changes from/g)?.length, 1);

  // Below annual cap: youthMonth is null, so no relief expiry sentence appears.
  const { envelope: env6k } = await callToolHttp('calculate_net_pay', {
    amount: 6_000,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env6k.data.youthMonth, null);
  assert.equal(env6k.data.thresholdMonth, null);
  assert.doesNotMatch(env6k.explanation, /Under-26 tax relief .* ends in/);
  assert.doesNotMatch(env6k.explanation, /take-home pay changes from/);

  // High salary hitting both youthMonth and thresholdMonth: both events reported once, January-to-December pay appears once.
  const { envelope: env25k } = await callToolHttp('calculate_net_pay', {
    amount: 25_000,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env25k.data.youthMonth, 4);
  assert.equal(env25k.data.thresholdMonth, 10);
  assert.match(
    env25k.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in April\. Taxable income passes 120,000 PLN in October, and take-home pay changes from .* in January to .* in December\./,
  );
  assert.equal(env25k.explanation.match(/take-home pay changes from/g)?.length, 1);

  // Reverse calculation (mode: 'net', under26: true): includes January target sentence and relief expiry note cleanly.
  const { envelope: envNet } = await callToolHttp('calculate_net_pay', {
    amount: 7_852.39,
    mode: 'net',
    year: 2027,
    under26: true,
  });
  assert.equal(envNet.data.gross, 10_000);
  assert.equal(envNet.data.youthMonth, 9);
  assert.match(envNet.explanation, /^To take home 7,852\.39 PLN in January 2027 under an employment contract/);
  assert.match(
    envNet.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in September, and take-home pay changes from 7,852\.39 PLN in January to 7,147\.39 PLN in December\./,
  );
  assert.equal(envNet.explanation.match(/take-home pay changes from/g)?.length, 1);

  // Relief-end month and data.youthMonth both follow cumulative eligible revenue even when PIT withholding starts a month later (or not at all).
  const { envelope: env7850 } = await callToolHttp('calculate_net_pay', {
    amount: 7_850,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env7850.data.youthMonth, 11);
  assert.match(
    env7850.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in November, and take-home pay changes from 6,164\.12 PLN in January to 5,681\.12 PLN in December\./,
  );

  const { envelope: env8000 } = await callToolHttp('calculate_net_pay', {
    amount: 8_000,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env8000.data.youthMonth, 11);
  assert.match(
    env8000.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in November, and take-home pay changes from/,
  );

  const { envelope: env8600 } = await callToolHttp('calculate_net_pay', {
    amount: 8_600,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env8600.data.youthMonth, 10);
  assert.match(
    env8600.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in October, and take-home pay changes from/,
  );

  const { envelope: env11k } = await callToolHttp('calculate_net_pay', {
    amount: 11_000,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env11k.data.youthMonth, 8);
  assert.match(
    env11k.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in August, and take-home pay changes from 8,637\.63 PLN in January to 7,828\.63 PLN in December\./,
  );

  const { envelope: env7200 } = await callToolHttp('calculate_net_pay', {
    amount: 7_200,
    mode: 'gross',
    year: 2027,
    under26: true,
  });
  assert.equal(env7200.data.youthMonth, 12);
  assert.equal(env7200.data.deductionsAvgMonthly.pit, 0);
  assert.match(
    env7200.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in December\./,
  );
  assert.doesNotMatch(env7200.explanation, /take-home pay changes from/);

  // Employer PPK (1.5% of gross) counts toward cumulative eligible revenue for the under-26 relief limit.
  const { envelope: env7100NoPpk } = await callToolHttp('calculate_net_pay', {
    amount: 7_100,
    mode: 'gross',
    year: 2027,
    under26: true,
    ppk: false,
  });
  assert.equal(env7100NoPpk.data.youthMonth, null);
  assert.doesNotMatch(env7100NoPpk.explanation, /Under-26 tax relief .* ends in/);

  const { envelope: env7100Ppk } = await callToolHttp('calculate_net_pay', {
    amount: 7_100,
    mode: 'gross',
    year: 2027,
    under26: true,
    ppk: true,
  });
  assert.equal(env7100Ppk.data.youthMonth, 12);
  assert.match(
    env7100Ppk.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in December\./,
  );
  assert.doesNotMatch(env7100Ppk.explanation, /take-home pay changes from/);

  const { envelope: env7700NoPpk } = await callToolHttp('calculate_net_pay', {
    amount: 7_700,
    mode: 'gross',
    year: 2027,
    under26: true,
    ppk: false,
  });
  assert.equal(env7700NoPpk.data.youthMonth, 12);
  assert.match(
    env7700NoPpk.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in December, and take-home pay changes from/,
  );

  const { envelope: env7700Ppk } = await callToolHttp('calculate_net_pay', {
    amount: 7_700,
    mode: 'gross',
    year: 2027,
    under26: true,
    ppk: true,
  });
  assert.equal(env7700Ppk.data.youthMonth, 11);
  assert.match(
    env7700Ppk.explanation,
    /Under-26 tax relief \(85,528 PLN annual limit\) ends in November, and take-home pay changes from/,
  );
});

test('unknown tool and method errors suggest close matches, bound echoed input, and validate params.name type', async () => {
  const validTools = 'find_occupation, get_occupation_salary, calculate_net_pay, compare_contracts, calculate_sick_pay, calculate_maternity_pay, calculate_annual_leave, calculate_notice_period, calculate_severance, calculate_overtime, adjust_pay_for_inflation';

  // Close-match typos and separator/case variants receive a suggestion and the full valid tool list.
  for (const [mistyped, expectedSuggestion] of [
    ['calculate_netpay', 'calculate_net_pay'],
    ['find_ocupation', 'find_occupation'],
    ['Compare-Contracts', 'compare_contracts'],
    ['get_occupation_salry', 'get_occupation_salary'],
  ]) {
    const res = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: mistyped, arguments: {} } });
    const body = await res.clone().json();
    assert.equal(
      body.error.message,
      `Unknown tool: ${mistyped}. Did you mean "${expectedSuggestion}"? Available tools: ${validTools}.`,
    );
    await assertRpcError(res, 200, -32602, 1);
  }

  // Unrelated / Polish tool names omit false suggestions while listing all valid tools.
  for (const unrelated of ['policz_netto', 'completely_unrelated_tool']) {
    const res = await mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: unrelated, arguments: {} } });
    const body = await res.clone().json();
    assert.equal(
      body.error.message,
      `Unknown tool: ${unrelated}. Available tools: ${validTools}.`,
    );
    await assertRpcError(res, 200, -32602, 1);
  }

  // Direct callMcpTool throws -32602 with the same enriched and bounded message.
  assert.throws(() => callMcpTool('calculate_netpay', {}), (err) => {
    assert.equal(err.code, -32602);
    assert.equal(
      err.message,
      `Unknown tool: calculate_netpay. Did you mean "calculate_net_pay"? Available tools: ${validTools}.`,
    );
    return true;
  });

  // Oversized tool names are capped at MAX_KEY_LENGTH (200) echoed characters.
  const longToolName = 'x'.repeat(5_000);
  const longToolRes = await mcpPost({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: longToolName, arguments: {} },
  });
  const longToolBody = await longToolRes.clone().json();
  assert.equal(
    longToolBody.error.message,
    `Unknown tool: ${'x'.repeat(MAX_KEY_LENGTH)}. Available tools: ${validTools}.`,
  );
  assert.ok(longToolBody.error.message.length < 500);
  await assertRpcError(longToolRes, 200, -32602, 1);

  // Oversized unknown JSON-RPC methods are capped at MAX_KEY_LENGTH (200) echoed characters.
  const longMethod = 'm'.repeat(5_000);
  const longMethodRes = await mcpPost({ jsonrpc: '2.0', id: 1, method: longMethod, params: {} });
  const longMethodBody = await longMethodRes.clone().json();
  assert.equal(longMethodBody.error.message, `Unsupported MCP method: ${'m'.repeat(MAX_KEY_LENGTH)}`);
  await assertRpcError(longMethodRes, 200, -32601, 1);

  // Non-string params.name values return a clear string-type error instead of a missing-name error.
  for (const invalidName of [123, null, true, {}, []]) {
    const res = await mcpPost({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: invalidName, arguments: {} },
    });
    const body = await res.clone().json();
    assert.equal(body.error.message, 'The params.name field must be a string.');
    await assertRpcError(res, 200, -32602, 1);
  }

  // Absent params, params: {}, and params: { name: '' } still report a missing tool name.
  for (const msg of [
    { jsonrpc: '2.0', id: 1, method: 'tools/call' },
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: {} },
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: '' } },
  ]) {
    const res = await mcpPost(msg);
    const body = await res.clone().json();
    assert.equal(body.error.message, 'Missing tool name in params.name.');
    await assertRpcError(res, 200, -32602, 1);
  }
});

test('find_occupation gates unresolvedWorkPlaces on registered phrases, Polish work contexts, and lowercase medical specialities', async () => {
  // Every built-in alias queried verbatim returns at least one match without clarify_region.
  for (const [code, list] of Object.entries(ALIASES)) {
    for (const alias of list) {
      const { rawResult, envelope } = await callToolHttp('find_occupation', { query: alias });
      assert.equal(rawResult.isError, undefined, `${code}: ${alias}`);
      assert.notEqual(envelope.data.intent, 'clarify_region', `${code}: ${alias}`);
      assert.ok(envelope.data.matches.length > 0, `${code}: ${alias}`);
      assert.ok(envelope.nextSteps.length > 0, `${code}: ${alias}`);
    }
  }

  // Built-in preposition aliases, Polish employment/workplace qualifiers, and lowercase medical specialities.
  for (const [query, expectedCode] of [
    ['oficer na statku', '315'],
    ['opiekun w dps', '341'],
    ['sprzedawca na stacji', '524'],
    ['programista na pół etatu', '251'],
    ['programista na część etatu', '251'],
    ['programista na cały etat', '251'],
    ['programista w okresie próbnym', '251'],
    ['programista na start', '251'],
    ['programista na nocną zmianę', '251'],
    ['programista na zmianę', '251'],
    ['programista w trakcie studiów', '251'],
    ['kierowca w transporcie', '832'],
    ['sprzedawca w galerii handlowej', '522'],
    ['programista w agencji', '251'],
    ['programista w software house', '251'],
    ['programista w korpo', '251'],
    ['mechanik w ASO', '723'],
    ['lekarz dermatolog', '221'],
    ['lekarz okulista', '221'],
    ['lekarz ginekolog', '221'],
    ['lekarz onkolog', '221'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // Unknown places, explicit location cues, capitalized names, and cross-domain tokens still trigger clarify_region.
  for (const query of [
    'programista w Narnii',
    'oficer na statku w Narnii',
    'programista w Krakowie i nieznanym miescie',
    'lekarz w Augsburgu',
    'lekarz Augsburg',
    'lekarz Dermatolog',
    'programista dermatolog',
    'nurse cam',
    'nurse PHP',
    'nurse in Spring, TX',
    'programista, miasto: agencja',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // resolveRegionSlug continues to reject invalid or unknown region inputs with ToolInputError.
  for (const invalidRegion of ['w agencji', 'oficer na statku', 'Warszawa czy Narnia']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: invalidRegion,
    });
    assert.equal(rawResult.isError, true, invalidRegion);
    assert.equal(envelope.data, undefined, invalidRegion);
  }
});

test('find_occupation slices places by offset and routes Polish regional/national pay queries', async () => {
  // City substring ("pila") inside an earlier occupation word ("pilarz") must not be stripped.
  const { rawResult: pilarzRaw, envelope: pilarz } = await callToolHttp('find_occupation', { query: 'pilarz drzew Piła' });
  assert.equal(pilarzRaw.isError, undefined);
  assert.equal(pilarz.data.detectedContext.region, 'wielkopolskie');
  assert.ok(pilarz.data.matches.length > 0);
  assert.equal(pilarz.data.matches[0].matchQuality, 'alias');
  assert.notEqual(pilarz.data.matches[0].matchQuality, 'fuzzy');

  // Pre-verbal "się" and bare national pay queries route to regional_pay.
  for (const [query, expectedPath] of [
    ['ile się zarabia w Warszawie', '/zarobki-w-regionie/warszawa/'],
    ['zarobki w Polsce', '/srednia-krajowa/'],
    ['ile się zarabia w Polsce', '/srednia-krajowa/'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.equal(new URL(envelope.url).pathname, expectedPath, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Occupation aliases containing "Polski" / "Poland" must still match the occupation.
  for (const query of ['prezydent Polski', 'president of Poland']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'regional_pay', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0].kind, 'statutory_official', query);
    assert.equal(envelope.data.matches[0].roleSlug, 'prezydent', query);
  }

  // ".net" / ".NET" must not have "net" stripped as a pay word.
  for (const query of ['.net w Warszawie', '.NET Kraków', '.net zarobki w Polsce']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'regional_pay', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0].code, '251', query);
  }

  // Standalone "net" (not preceded by a dot) still routes as a pay word.
  {
    const query = 'średnia pensja net w Warszawie';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.equal(new URL(envelope.url).pathname, '/zarobki-w-regionie/warszawa/', query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Bare two-city comparison routes to regional_pay with both locations.
  {
    const query = 'Warszawa vs Kraków';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.equal(new URL(envelope.url).pathname, '/zarobki-w-regionie/', query);
    assert.deepEqual(
      envelope.data.locations.map(({ name, region }) => ({ name, region })),
      [
        { name: 'Warszawa', region: 'warszawa' },
        { name: 'Kraków', region: 'małopolskie' },
      ],
      query,
    );
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Comma-separated lists of 3+ locations ending with a comparison connector trigger compare_locations.
  for (const [query, expectedCode, expectedRegions] of [
    ['programista w Warszawie, Krakowie i Wrocławiu', '251', ['warszawa', 'małopolskie', 'dolnośląskie']],
    ['pielęgniarka w Gdańsku, Poznaniu i Łodzi', '222', ['pomorskie', 'wielkopolskie', 'łódzkie']],
    ['software engineer in Warsaw, Krakow and Wroclaw', '251', ['warszawa', 'małopolskie', 'dolnośląskie']],
    ['software engineer in Warsaw, Krakow, and Wroclaw', '251', ['warszawa', 'małopolskie', 'dolnośląskie']],
    ['programista w Warszawie, w Krakowie i we Wrocławiu', '251', ['warszawa', 'małopolskie', 'dolnośląskie']],
    ['software engineer in Warsaw, in Krakow and in Wroclaw', '251', ['warszawa', 'małopolskie', 'dolnośląskie']],
    ['programista na Śląsku, na Mazowszu i w Małopolsce', '251', ['śląskie', 'mazowieckie', 'małopolskie']],
    ['programista w Warszawie, Krakowie, Poznaniu i Wrocławiu', '251', ['warszawa', 'małopolskie', 'wielkopolskie', 'dolnośląskie']],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.deepEqual(envelope.data.locations.map(({ region }) => region), expectedRegions, query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), expectedRegions, query);
  }

  // Pure comma lists of distinct cities also trigger compare_locations.
  {
    const query = 'programista Warszawa, Kraków, Wrocław';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.locations.map(({ region }) => region), ['warszawa', 'małopolskie', 'dolnośląskie'], query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), ['warszawa', 'małopolskie', 'dolnośląskie'], query);
  }
});

test('Polish nominative plural statutory queries resolve directly while preserving disqualifiers', async () => {
  const pluralCases = [
    ['policjanci', 'policjant', 'statutory_uniformed', []],
    ['ile zarabiają policjanci?', 'policjant', 'statutory_uniformed', []],
    ['funkcjonariusze policji', 'policjant', 'statutory_uniformed', []],
    ['strażacy', 'strazak', 'statutory_uniformed', []],
    ['ile zarabiają strażacy?', 'strazak', 'statutory_uniformed', []],
    ['żołnierze', 'zolnierz', 'statutory_uniformed', []],
    ['żołnierze zawodowi', 'zolnierz', 'statutory_uniformed', []],
    ['strażnicy graniczni', 'straznik-graniczny', 'statutory_uniformed', []],
    ['ile zarabiają strażnicy graniczni?', 'straznik-graniczny', 'statutory_uniformed', []],
    ['funkcjonariusze straży granicznej', 'straznik-graniczny', 'statutory_uniformed', []],
    ['prokuratorzy', 'prokurator', 'statutory_official', ['261']],
    ['ile zarabiają prokuratorzy?', 'prokurator', 'statutory_official', ['261']],
    ['sędziowie', 'sedzia', 'statutory_official', ['261']],
    ['ile zarabiają sędziowie?', 'sedzia', 'statutory_official', ['261']],
    ['prezydenci', 'prezydent', 'statutory_official', ['111']],
    ['premierzy', 'premier', 'statutory_official', ['111']],
    ['ministrowie', 'minister', 'statutory_official', ['111']],
    ['wiceministrowie', 'minister', 'statutory_official', ['111']],
    ['posłowie', 'posel', 'statutory_official', ['111']],
    ['senatorowie', 'senator', 'statutory_official', ['111']],
    ['senatorzy', 'senator', 'statutory_official', ['111']],
    ['wojewodowie', 'wojewoda', 'statutory_official', ['111']],
    ['wójtowie', 'wojt', 'statutory_official', ['111']],
    ['burmistrzowie', 'burmistrz', 'statutory_official', ['111']],
    ['prezydenci miast', 'burmistrz', 'statutory_official', ['111']],
    ['kuratorzy sądowi', 'kurator-sadowy', 'statutory_official', ['341']],
  ];

  for (const [query, expectedSlug, expectedKind, expectedRelated] of pluralCases) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a statutory match`);
    assert.equal(top.roleSlug, expectedSlug, query);
    assert.equal(top.kind, expectedKind, query);
    assert.equal(top.matchQuality, 'statutory', query);
    assert.deepEqual(top.relatedCodes, expectedRelated, query);
    assert.equal(top.url, `${SITE_ORIGIN}/zarobki/${expectedSlug}/?utm_source=mcp`, query);
    assert.equal(envelope.data.ambiguous, false, `${query}: statutory plural phrase match must be unambiguous`);
    assert.deepEqual(envelope.nextSteps[0]?.arguments, { slug: expectedSlug }, query);
  }

  // Corporate and media disqualifiers still block statutory matches on plural forms.
  const isStatutory = (m) => m.kind === 'statutory_uniformed' || m.kind === 'statutory_official';
  for (const query of ['prezydenci firm', 'prezydenci spółek', 'premierzy filmów', 'premierzy filmow']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches.some(isStatutory), false, `${query}: must not return a statutory match`);
  }

  // "szeregowi" is not an exact statutory phrase so generic phrases like "szeregowi pracownicy" do not match zolnierz,
  // while standalone "szeregowi" still resolves to zolnierz as a fuzzy match.
  {
    const query = 'szeregowi pracownicy';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(
      envelope.data.matches.some((m) => m.roleSlug === 'zolnierz'),
      false,
      `${query}: must not match zolnierz`,
    );
  }
  {
    const query = 'szeregowi pracownicy banku';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(
      envelope.data.matches.some((m) => m.roleSlug === 'zolnierz'),
      false,
      `${query}: must not match zolnierz`,
    );
  }
  {
    const query = 'szeregowi';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'zolnierz', query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'fuzzy', query);
    assert.equal(envelope.data.ambiguous, true, query);
  }

  // STATUTORY_INFLECTION_ENDING_RX accepts regular -r -> -rzy inflections in fuzzy matching without relaxing edit distance.
  for (const [query, expectedSlug] of [
    ['ministerzy', 'minister'],
    ['wiceministerzy', 'minister'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'fuzzy', query);
    assert.equal(envelope.data.ambiguous, true, query);
  }
});

test('find_occupation strips compatible location qualifiers without breaking statutory titles or conflicting regions', async () => {
  // Qualified single-place average pay queries route to regional_pay and preserve primary city URLs.
  for (const [query, expectedPath] of [
    ['average salary in Warsaw, Poland', '/zarobki-w-regionie/warszawa/'],
    ['średnia pensja w Krakowie, Polska', '/zarobki-w-regionie/krakow/'],
    ['średnia pensja w Krakowie, województwo małopolskie', '/zarobki-w-regionie/krakow/'],
    ['ile wynosi średnie wynagrodzenie w Gdańsku, pomorskie?', '/zarobki-w-regionie/'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.equal(new URL(envelope.url).pathname, expectedPath, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Qualified single-place median pay query routes to median_pay with the #mediana anchor.
  {
    const query = 'mediana zarobków w Warszawie w Polsce';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'median_pay', query);
    const parsedUrl = new URL(envelope.url);
    assert.equal(parsedUrl.pathname, '/srednia-krajowa/', query);
    assert.equal(parsedUrl.hash, '#mediana', query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Qualified single-place numeric GUS code lookup strips both city and country spans.
  {
    const query = '251 w Krakowie, Polska';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'małopolskie', query);
    assert.equal(envelope.data.matches[0]?.kind, 'gus', query);
    assert.equal(envelope.data.matches[0]?.code, '251', query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'exact', query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // Statutory official titles containing Poland / Polski continue to match verbatim.
  for (const query of ['prezydent polski', 'president of poland']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.matches[0]?.kind, 'statutory_official', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'prezydent', query);
  }

  // Conflicting non-comparison regions must not silently collapse into one regional average.
  {
    const query = 'average salary Warsaw Krakow';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'regional_pay', query);
    assert.notEqual(envelope.data.intent, 'median_pay', query);
  }
});

test('Curated Polish genitive and feminine role phrases resolve with roleSlug, salary parity, compare_locations, and fuzzy tie-breaking guard', async () => {
  const genitiveBySlug = {
    nauczyciel: 'nauczyciela',
    pielegniarka: 'pielęgniarki',
    lekarz: 'lekarza',
    'ratownik-medyczny': 'ratownika medycznego',
    elektryk: 'elektryka',
    ksiegowa: 'księgowej',
    programista: 'programisty',
    'sales-manager': 'sales managera',
    stewardessa: 'stewardessy',
    fizjoterapeuta: 'fizjoterapeuty',
    psycholog: 'psychologa',
    weterynarz: 'weterynarza',
    prawnik: 'prawnika',
    'opiekun-medyczny': 'opiekuna medycznego',
    dentysta: 'dentysty',
    farmaceuta: 'farmaceuty',
    maszynista: 'maszynisty',
    'kierowca-tira': 'kierowcy tira',
    spawacz: 'spawacza',
    architekt: 'architekta',
    'inzynier-budownictwa': 'inżyniera budownictwa',
    'mechanik-samochodowy': 'mechanika samochodowego',
    polozna: 'położnej',
    'operator-koparki': 'operatora koparki',
    gornik: 'górnika',
    'diagnosta-laboratoryjny': 'diagnosty laboratoryjnego',
    dietetyk: 'dietetyka',
    elektroradiolog: 'elektroradiologa',
    logopeda: 'logopedy',
    'kierowca-autobusu': 'kierowcy autobusu',
    'opiekunka-w-zlobku': 'opiekunki w żłobku',
    'opiekun-osob-starszych': 'opiekuna osób starszych',
    terapeuta: 'terapeuty',
    hydraulik: 'hydraulika',
    automatyk: 'automatyka',
    mechatronik: 'mechatronika',
    'monter-instalacji': 'montera instalacji budowlanych',
    'pilot-samolotu': 'pilota samolotu',
    marynarz: 'marynarza',
    'asystentka-stomatologiczna': 'asystentki stomatologicznej',
    'dyrektor-szkoly': 'dyrektora szkoły',
    informatyk: 'informatyka',
    kurier: 'kuriera',
    aktor: 'aktora',
    kominiarz: 'kominiarza',
    krupier: 'krupiera',
    dziennikarz: 'dziennikarza',
    listonosz: 'listonosza',
    'instruktor-jazdy': 'instruktora jazdy',
    fryzjer: 'fryzjera',
    'kierownik-budowy': 'kierownika budowy',
    'agent-nieruchomosci': 'agenta nieruchomości',
    kucharz: 'kucharza',
    kelner: 'kelnera',
    stolarz: 'stolarza',
    smieciarz: 'śmieciarza',
    'przedstawiciel-handlowy': 'przedstawiciela handlowego',
    magazynier: 'magazyniera',
    kasjer: 'kasjera',
    sprzedawca: 'sprzedawcy',
    lesniczy: 'leśniczego',
    'trener-personalny': 'trenera personalnego',
    spedytor: 'spedytora',
    fotograf: 'fotografa',
    'technik-weterynarii': 'technika weterynarii',
    cukiernik: 'cukiernika',
    grabarz: 'grabarza',
    ochroniarz: 'ochroniarza',
    'doradca-podatkowy': 'doradcy podatkowego',
    'operator-zurawia': 'operatora żurawia',
    'operator-wozka-widlowego': 'operatora wózka widłowego',
    'diagnosta-samochodowy': 'diagnosty samochodowego',
    barman: 'barmana',
    'kierowca-karetki': 'kierowcy karetki',
    konduktor: 'konduktora',
    kosmetyczka: 'kosmetyczki',
    'stylistka-paznokci': 'stylistki paznokci',
    masazysta: 'masażysty',
    dekarz: 'dekarza',
    brukarz: 'brukarza',
    glazurnik: 'glazurnika',
    ciesla: 'cieśli',
    malarz: 'malarza',
    tynkarz: 'tynkarza',
    zbrojarz: 'zbrojarza',
    'monter-konstrukcji-stalowych': 'montera konstrukcji stalowych',
    'operator-cnc': 'operatora CNC',
  };

  // Every curated role in ROLES must have a genitive test case and resolve cleanly.
  assert.deepEqual(
    Object.keys(genitiveBySlug).sort(),
    ROLES.map((r) => r.slug).sort(),
    'Genitive regression map must cover every slug in ROLES',
  );
  for (const role of ROLES) {
    const query = `zarobki ${genitiveBySlug[role.slug]}`;
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a match`);
    assert.equal(top.roleSlug, role.slug, `${query}: wrong roleSlug`);
    assert.equal(top.code, role.code, `${query}: wrong GUS code`);
    assert.ok(
      top.matchQuality === 'alias' || top.matchQuality === 'exact',
      `${query}: expected non-fuzzy matchQuality, got ${top.matchQuality}`,
    );
    assert.equal(top.url, `${SITE_ORIGIN}/zarobki/${role.slug}/?utm_source=mcp`, `${query}: wrong curated URL`);
  }

  // Feminine occupation queries (nominative & genitive) across 39+ roles resolve to curated slugs.
  const feminineCases = [
    ['nauczycielka', 'nauczyciel', '234'],
    ['lekarka', 'lekarz', '221'],
    ['ratowniczka medyczna', 'ratownik-medyczny', '224'],
    ['elektryczka', 'elektryk', '741'],
    ['programistka', 'programista', '251'],
    ['fizjoterapeutka', 'fizjoterapeuta', '229'],
    ['psycholożka', 'psycholog', '263'],
    ['weterynarka', 'weterynarz', '225'],
    ['prawniczka', 'prawnik', '261'],
    ['opiekunka medyczna', 'opiekun-medyczny', '532'],
    ['dentystka', 'dentysta', '226'],
    ['farmaceutka', 'farmaceuta', '228'],
    ['maszynistka', 'maszynista', '831'],
    ['spawaczka', 'spawacz', '721'],
    ['architektka', 'architekt', '216'],
    ['inżynierka budownictwa', 'inzynier-budownictwa', '214'],
    ['operatorka koparki', 'operator-koparki', '834'],
    ['górniczka', 'gornik', '811'],
    ['diagnostka laboratoryjna', 'diagnosta-laboratoryjny', '227'],
    ['dietetyczka', 'dietetyk', '322'],
    ['elektroradiolożka', 'elektroradiolog', '321'],
    ['logopedka', 'logopeda', '229'],
    ['opiekunka osób starszych', 'opiekun-osob-starszych', '341'],
    ['terapeutka', 'terapeuta', '325'],
    ['hydrauliczka', 'hydraulik', '712'],
    ['dyrektorka szkoły', 'dyrektor-szkoly', '134'],
    ['informatyczka', 'informatyk', '351'],
    ['aktorka', 'aktor', '265'],
    ['krupierka', 'krupier', '421'],
    ['dziennikarka', 'dziennikarz', '264'],
    ['listonoszka', 'listonosz', '441'],
    ['instruktorka jazdy', 'instruktor-jazdy', '516'],
    ['fryzjerka', 'fryzjer', '514'],
    ['kierowniczka budowy', 'kierownik-budowy', '132'],
    ['agentka nieruchomości', 'agent-nieruchomosci', '244'],
    ['zarobki agentki nieruchomości', 'agent-nieruchomosci', '244'],
    ['kucharka', 'kucharz', '512'],
    ['kelnerka', 'kelner', '513'],
    ['przedstawicielka handlowa', 'przedstawiciel-handlowy', '332'],
    ['magazynierka', 'magazynier', '432'],
    ['kasjerka', 'kasjer', '523'],
    ['sprzedawczyni', 'sprzedawca', '522'],
    ['leśniczka', 'lesniczy', '314'],
    ['trenerka personalna', 'trener-personalny', '342'],
    ['spedytorka', 'spedytor', '333'],
    ['fotografka', 'fotograf', '343'],
    ['cukierniczka', 'cukiernik', '751'],
    ['ochroniarka', 'ochroniarz', '541'],
    ['doradczyni podatkowa', 'doradca-podatkowy', '241'],
    ['operatorka żurawia', 'operator-zurawia', '834'],
    ['operatorka wózka widłowego', 'operator-wozka-widlowego', '834'],
    ['diagnostka samochodowa', 'diagnosta-samochodowy', '311'],
    ['barmanka', 'barman', '513'],
    ['kierowczyni karetki', 'kierowca-karetki', '832'],
    ['konduktorka', 'konduktor', '511'],
    ['masażystka', 'masazysta', '325'],
  ];
  assert.ok(feminineCases.length >= 39);
  for (const [query, expectedSlug, expectedCode] of feminineCases) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a match`);
    assert.equal(top.roleSlug, expectedSlug, `${query}: wrong roleSlug`);
    assert.equal(top.code, expectedCode, `${query}: wrong GUS code`);
    assert.ok(
      top.matchQuality === 'alias' || top.matchQuality === 'exact',
      `${query}: expected non-fuzzy matchQuality, got ${top.matchQuality}`,
    );
    assert.equal(top.url, `${SITE_ORIGIN}/zarobki/${expectedSlug}/?utm_source=mcp`, `${query}: wrong curated URL`);
  }

  // Salary parity for the 3 previously misrouted genitive queries (nauczyciel, kucharz, sprzedawca).
  for (const [query, expectedSlug, expectedCode, expectStatutory] of [
    ['zarobki nauczyciela', 'nauczyciel', '234', true],
    ['zarobki kucharza', 'kucharz', '512', false],
    ['zarobki sprzedawcy', 'sprzedawca', '522', false],
  ]) {
    const { envelope: found } = await callToolHttp('find_occupation', { query });
    const top = found.data.matches[0];
    assert.equal(top.roleSlug, expectedSlug, query);
    assert.equal(top.code, expectedCode, query);
    assert.equal(top.matchQuality, 'alias', query);
    assert.deepEqual(found.nextSteps[0]?.arguments, { slug: expectedSlug }, query);

    const { envelope: salary } = await callToolHttp('get_occupation_salary', found.nextSteps[0].arguments);
    assert.equal(salary.data.code, expectedCode, query);
    assert.equal(salary.data.roleSlug, expectedSlug, query);
    if (expectStatutory) {
      assert.ok(salary.data.statutoryMinimum?.rows?.length > 0, `${query}: statutoryMinimum must be populated`);
      assert.equal(salary.data.rawDeciles2024.d5_median, 8651, `${query}: raw 2024 median mismatch`);
      assert.equal(salary.data.decilesIndexed.d5_median, 9980, `${query}: indexed median mismatch`);
    }
  }

  // Genitive compare_locations queries return unambiguous comparisons with 2 get_occupation_salary steps.
  for (const [query, expectedSlug, expectedCode] of [
    ['zarobki programisty Warszawa vs Kraków', 'programista', '251'],
    ['zarobki lekarza Warszawa vs Kraków', 'lekarz', '221'],
    ['zarobki nauczyciela Warszawa vs Kraków', 'nauczyciel', '234'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.ambiguous, false, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedSlug, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.equal(envelope.nextSteps.length, 2, query);
    assert.deepEqual(
      envelope.nextSteps.map((s) => ({ tool: s.tool, arguments: s.arguments })),
      [
        { tool: 'get_occupation_salary', arguments: { slug: expectedSlug, region: 'warszawa' } },
        { tool: 'get_occupation_salary', arguments: { slug: expectedSlug, region: 'małopolskie' } },
      ],
      query,
    );
  }

  // Fuzzy tie-breaking guard: single-word non-curated inflections do not lose to multi-word subordinate aliases.
  for (const [query, expectedCode] of [
    ['nauczycielowi', '234'],
    ['kucharzowi', '512'],
    ['sprzedawcom', '522'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, expectedCode, `${query}: single-word primary role must outrank subordinate alias`);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'fuzzy', query);
  }

  // Subordinate multi-word aliases still win when explicitly queried (nominative and inflected head nouns).
  for (const [query, expectedCode] of [
    ['asystent nauczyciela', '531'],
    ['pomocnik kucharza', '941'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'alias', query);
  }
  for (const [query, expectedCode] of [
    ['zarobki asystenta nauczyciela', '531'],
    ['zarobki asystentki nauczyciela', '531'],
    ['zarobki pomocnika kucharza', '941'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, `${query}: head noun must win over genitive after it`);
  }

  // Ambiguous nominatives (field/thing names) and "architekta wnętrz" must match main
  // (same codes and fuzzy matchQuality, no roleSlug promotion, no clarify_region).
  for (const [query, expectedCodes, expectedQuality] of [
    ['hydraulika siłowa', ['712', '911'], 'fuzzy'],
    ['mechatronika studia', ['742', '311'], 'fuzzy'],
    ['automatyka przemysłowa', ['311', '215', '313', '754', '932'], 'fuzzy'],
    ['kurierka rowerowa', ['832', '441'], 'fuzzy'],
    ['architekta wnętrz', ['216', '251'], 'fuzzy'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, `${query}: must not trigger clarify_region`);
    assert.equal(envelope.data.ambiguous, true, `${query}: must preserve main ambiguity`);
    assert.deepEqual(
      envelope.data.matches.map((m) => m.code),
      expectedCodes,
      `${query}: must preserve main GUS codes`,
    );
    for (const match of envelope.data.matches) {
      assert.equal(match.roleSlug, null, `${query}: must not promote roleSlug`);
      assert.equal(match.matchQuality, expectedQuality, `${query}: must preserve main matchQuality`);
    }
  }

  // Lowercase town names ending in -owa/-owej must not be swallowed as adjectives and must return clarify_region (as on main).
  for (const query of [
    'programista limanowa',
    'programista dąbrowa',
    'programista włoszczowa',
    'programista ostrowa',
    'programista kolbuszowa',
    'programista limanowej',
    'kierowca włoszczowa',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', `${query}: expected clarify_region`);
    assert.deepEqual(envelope.data.matches, [], `${query}: expected no matches on clarify_region`);
  }

  // Unchanged controls remain identical to main.
  for (const [query, expectedCode, expectedQuality, expectedAmbiguous] of [
    ['architekt wnętrz', '216', 'alias', false],
    ['pilot wycieczek', '511', 'alias', true],
    ['mechanika kwantowa', '723', 'fuzzy', true],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.ambiguous, expectedAmbiguous, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, null, query);
    assert.equal(envelope.data.matches[0]?.matchQuality, expectedQuality, query);
  }
});

test('Polish genitive city aliases, Warmia-Masuria phrases, and -em voivodeship locatives resolve in find_occupation and get_occupation_salary', async () => {
  const genitiveCities = [
    ['Wrocławia', 'dolnośląskie'],
    ['Gdańska', 'pomorskie'],
    ['Poznania', 'wielkopolskie'],
    ['Katowic', 'śląskie'],
    ['Lublina', 'lubelskie'],
    ['Szczecina', 'zachodniopomorskie'],
    ['Rzeszowa', 'podkarpackie'],
    ['Olsztyna', 'warmińsko-mazurskie'],
    ['Białegostoku', 'podlaskie'],
    ['Torunia', 'kujawsko-pomorskie'],
    ['Kielc', 'świętokrzyskie'],
    ['Opola', 'opolskie'],
    ['Tarnowa', 'małopolskie'],
    ['Radomia', 'mazowieckie-reg'],
    ['Płocka', 'mazowieckie-reg'],
    ['Siedlec', 'mazowieckie-reg'],
    ['Sopotu', 'pomorskie'],
    ['Trójmiasta', 'pomorskie'],
    ['Gliwic', 'śląskie'],
    ['Zamościa', 'lubelskie'],
    ['Elbląga', 'warmińsko-mazurskie'],
    ['Zielonej Góry', 'lubuskie'],
    ['Gorzowa Wielkopolskiego', 'lubuskie'],
  ];

  for (const [city, expectedRegion] of genitiveCities) {
    for (const query of [`programista z ${city}`, `programista w okolicach ${city}`]) {
      const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
      assert.equal(rawResult.isError, undefined, query);
      assert.notEqual(envelope.data.intent, 'clarify_region', query);
      assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
      assert.ok(envelope.data.matches.length > 0, query);
    }

    const salaryRes = await callToolHttp('get_occupation_salary', { slug: 'programista', region: city });
    assert.equal(salaryRes.rawResult.isError, undefined, city);
    assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedRegion, city);
  }

  // Warmia and Masuria regional phrases and -em voivodeship locatives.
  const regionalForms = [
    ['Warmia i Mazury', 'warmińsko-mazurskie'],
    ['na Warmii i Mazurach', 'warmińsko-mazurskie'],
    ['Warmii i Mazurach', 'warmińsko-mazurskie'],
    ['Warmii i Mazur', 'warmińsko-mazurskie'],
    ['Świętokrzyskiem', 'świętokrzyskie'],
    ['w Świętokrzyskiem', 'świętokrzyskie'],
    ['w Warmińsko-Mazurskiem', 'warmińsko-mazurskie'],
    ['w warmińsko mazurskiem', 'warmińsko-mazurskie'],
    ['w Lubelskiem', 'lubelskie'],
    ['w Łódzkiem', 'łódzkie'],
  ];

  for (const [phrase, expectedRegion] of regionalForms) {
    const query = `programista ${phrase}`;
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);

    const salaryRes = await callToolHttp('get_occupation_salary', { slug: 'programista', region: phrase });
    assert.equal(salaryRes.rawResult.isError, undefined, phrase);
    assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedRegion, phrase);
  }

  // Unknown place paired with Warmia and Masuria still triggers clarify_region.
  {
    const query = 'programista na Warmii i Mazurach i w Narnii';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.match(envelope.explanation, /Narnii/);
  }

  // Genitive display names keep canonical city labels in multi-location comparisons.
  {
    const query = 'Porównaj zarobki: programista z Gdańska, Wrocławia, Poznania i Szczecina';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.deepEqual(
      envelope.data.locations.map(({ name, region }) => ({ name, region })),
      [
        { name: 'Gdańsk', region: 'pomorskie' },
        { name: 'Wrocław', region: 'dolnośląskie' },
        { name: 'Poznań', region: 'wielkopolskie' },
        { name: 'Szczecin', region: 'zachodniopomorskie' },
      ],
      query,
    );
  }

  // Employer origin in genitive does not override employee work region.
  {
    const query = 'programista, firma z Wrocławia';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }
  {
    const query = 'programista, firma z Gdańska, praca w Krakowie';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'małopolskie', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }

  // Ambiguous standalone genitive nouns (piły, krosna) must not be treated as cities.
  for (const query of ['operator piły', 'operator krosna']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
  }

  // Środa Śląska resolves to dolnośląskie rather than matching 'slaska' -> śląskie.
  for (const [query, expectedRegion] of [
    ['kierowca Środa Śląska', 'dolnośląskie'],
    ['kierowca w Środzie Śląskiej', 'dolnośląskie'],
    ['burmistrz Środy Śląskiej', 'dolnośląskie'],
    ['kierowca Środa Wielkopolska', 'wielkopolskie'],
    ['kierowca Katowice', 'śląskie'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
  }
});

test('Synced public/salary.js adSalary keeps monthly ranges and converts annual and hourly ranges accurately', () => {
  const parseAd = (text) => {
    const ad = salaryJs.parse(text).ad;
    return ad && { ...ad };
  };

  for (const ad of [
    'Senior Java Developer 15 000 - 20 000 zł brutto miesięcznie, min. 1 rok doświadczenia',
    'Programista 15 000 - 20 000 zł brutto, szeroki pakiet benefitów',
    'Backend Developer 15-20k PLN gross, 2+ years experience',
    'Frontend Developer 15 000 - 20 000 zł brutto, elastyczne godziny pracy',
    'Developer 15 000 - 20 000 zł brutto, umowa na rok',
  ]) {
    assert.deepEqual(parseAd(ad), { from: 15000, to: 20000, basis: 'brutto', per: 'month' }, ad);
  }

  assert.deepEqual(
    parseAd('Programista 180 000 - 240 000 zł rocznie'),
    { from: 15000, to: 20000, basis: 'brutto', per: 'year' },
  );
  assert.deepEqual(
    parseAd('Programista 80 - 100 zł/h netto + VAT'),
    { from: 13440, to: 16800, basis: 'netto', per: 'hour' },
  );
});

test('compare_contracts reuses mandateSelected inside matching mandateVariants with exact parity', () => {
  const cases = [
    { args: { gross: 10_000, year: 2027 }, reusedKey: 'standardWithPit2' },
    { args: { gross: 10_000, year: 2027, mandatePit2: false }, reusedKey: 'standardWithoutPit2' },
    { args: { gross: 10_000, year: 2027, mandateSick: true }, reusedKey: 'withSickAndPit2' },
    { args: { gross: 6_000, year: 2027, mandateUnder26: true }, reusedKey: 'under26NoSchool' },
    { args: { gross: 10_000, year: 2027, mandateUnder26: true, mandatePit2: false }, reusedKey: 'under26NoSchool' },
    { args: { gross: 6_000, year: 2027, mandateStudent: true }, reusedKey: 'studentUnder26' },
    { args: { gross: 10_000, year: 2027, mandateStudent: true, mandatePit2: false }, reusedKey: 'studentUnder26' },
    { args: { gross: 10_000, year: 2027, mandateSick: true, mandatePit2: false }, reusedKey: null },
  ];

  for (const { args, reusedKey } of cases) {
    const env = compareContracts(args);
    const { selected, variants } = env.data.mandate;
    const mandatePit2 = args.mandatePit2 ?? true;
    const expectedVariants = {
      standardWithPit2: zlecenie(args.gross, { sick: false, pit2: true }, T2027),
      standardWithoutPit2: zlecenie(args.gross, { sick: false, pit2: false }, T2027),
      withSickAndPit2: zlecenie(args.gross, { sick: true, pit2: true }, T2027),
      under26NoSchool: zlecenie(args.gross, { under26: true, sick: false, pit2: mandatePit2 }, T2027),
      studentUnder26: zlecenie(args.gross, { student: true, pit2: mandatePit2 }, T2027),
    };
    assert.deepEqual(variants, expectedVariants, JSON.stringify(args));
    for (const [key, value] of Object.entries(variants)) {
      if (key === reusedKey) {
        assert.strictEqual(value, selected, `${key} should reuse mandateSelected for ${JSON.stringify(args)}`);
      } else {
        assert.notStrictEqual(value, selected, `${key} should not alias mandateSelected for ${JSON.stringify(args)}`);
      }
    }
  }
});

test('Streamable HTTP accepts valid JSON-RPC 2.0 responses with 202, rejects malformed ones, caps protocol header errors, and exposes schema defaults', async () => {
  // Standalone JSON-RPC 2.0 result and error responses return HTTP 202 Accepted.
  for (const [payload, headers, expectedProtocol] of [
    [{ jsonrpc: '2.0', id: 1, result: {} }, {}, '2025-11-25'],
    [{ jsonrpc: '2.0', id: 'req-2', result: null }, { 'MCP-Protocol-Version': '2025-03-26' }, '2025-03-26'],
    [{ jsonrpc: '2.0', id: null, result: { ok: true } }, {}, '2025-11-25'],
    [{ jsonrpc: '2.0', id: 3, error: { code: -32601, message: 'Method not found' } }, {}, '2025-11-25'],
    [{ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error', data: { detail: 'eof' } } }, { 'MCP-Protocol-Version': '2024-11-05' }, '2024-11-05'],
  ]) {
    const res = await mcpPost(payload, headers);
    await assertEmptyResponse(res, 202);
    assert.equal(res.headers.get('MCP-Protocol-Version'), expectedProtocol);
  }

  // Batches containing only responses (or responses and notifications) return HTTP 202 Accepted.
  const responseOnlyBatch = await mcpPost([
    { jsonrpc: '2.0', id: 10, result: {} },
    { jsonrpc: '2.0', id: '11', error: { code: -32602, message: 'Invalid params' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
  ]);
  await assertEmptyResponse(responseOnlyBatch, 202);

  // Mixed batches return HTTP 200 with responses only for requests.
  const mixedBatch = await mcpPost([
    { jsonrpc: '2.0', id: 'resp-1', result: { accepted: true } },
    { jsonrpc: '2.0', id: 101, method: 'ping' },
    { jsonrpc: '2.0', id: 'resp-2', error: { code: -32000, message: 'Client error' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 102, method: 'tools/list' },
  ]);
  assert.equal(mixedBatch.status, 200);
  const mixedBatchBody = await mixedBatch.json();
  assert.deepEqual(mixedBatchBody.map(({ id }) => id), [101, 102]);
  assert.deepEqual(mixedBatchBody[0], { jsonrpc: '2.0', id: 101, result: {} });
  assert.equal(mixedBatchBody[1].result.tools.length, 11);

  // Malformed response payloads are rejected with JSON-RPC -32600.
  for (const invalidResponse of [
    { jsonrpc: '2.0', id: 1, result: {}, error: { code: -32600, message: 'Both present' } },
    { jsonrpc: '2.0', id: 1 },
    { jsonrpc: '2.0', result: {} },
    { jsonrpc: '2.0', error: { code: -32600, message: 'Missing id' } },
    { jsonrpc: '2.0', id: [], result: {} },
    { jsonrpc: '2.0', id: {}, result: {} },
    { jsonrpc: '2.0', id: true, result: {} },
    { jsonrpc: '2.0', id: 1, error: null },
    { jsonrpc: '2.0', id: 1, error: 'not an object' },
    { jsonrpc: '2.0', id: 1, error: [] },
    { jsonrpc: '2.0', id: 1, error: { code: 1.5, message: 'Non-integer code' } },
    { jsonrpc: '2.0', id: 1, error: { code: '-32600', message: 'String code' } },
    { jsonrpc: '2.0', id: 1, error: { message: 'Missing code' } },
    { jsonrpc: '2.0', id: 1, error: { code: -32600, message: 123 } },
    { jsonrpc: '2.0', id: 1, error: { code: -32600 } },
    { jsonrpc: '1.0', id: 1, result: {} },
  ]) {
    await assertRpcError(await mcpPost(invalidResponse), 200, -32600, null);
  }

  // Oversized MCP-Protocol-Version headers are truncated to MAX_KEY_LENGTH in HTTP 400 errors.
  const longProtocol = 'v'.repeat(500);
  const longProtocolRes = await mcpPost(
    { jsonrpc: '2.0', id: 1, method: 'ping' },
    { 'MCP-Protocol-Version': longProtocol },
  );
  assert.equal(longProtocolRes.headers.get('MCP-Protocol-Version'), '2025-11-25');
  const longProtocolBody = await longProtocolRes.clone().json();
  assert.equal(
    longProtocolBody.error.message,
    `Unsupported MCP protocol version: ${'v'.repeat(MAX_KEY_LENGTH)}`,
  );
  const longProtocolData = await assertRpcError(longProtocolRes, 400, -32600, null);
  assert.deepEqual(longProtocolData.supported, workerModule.SUPPORTED_PROTOCOL_VERSIONS);

  // tools/list omits minLength on get_occupation_salary slug/code (server accepts empty string next to the other identifier)
  // and exposes default: 2027 on year without top-level anyOf.
  const listRes = await mcpPost({ jsonrpc: '2.0', id: 304, method: 'tools/list' });
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  const byName = Object.fromEntries(listBody.result.tools.map((t) => [t.name, t]));
  assert.equal(Object.prototype.hasOwnProperty.call(byName.get_occupation_salary.inputSchema.properties.slug, 'minLength'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(byName.get_occupation_salary.inputSchema.properties.code, 'minLength'), false);
  assert.equal(byName.calculate_net_pay.inputSchema.properties.year.default, 2027);
  assert.equal(byName.compare_contracts.inputSchema.properties.year.default, 2027);
  for (const tool of listBody.result.tools) {
    assert.equal(Object.prototype.hasOwnProperty.call(tool.inputSchema, 'anyOf'), false, tool.name);
  }

  // get_occupation_salary accepts an empty string alongside the other identifier.
  for (const args of [
    { slug: '', code: '251' },
    { slug: 'programista', code: '' },
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', args);
    assert.equal(rawResult.isError, undefined, JSON.stringify(args));
    assert.equal(envelope.data.code, '251', JSON.stringify(args));
  }
});

test('find_occupation resolves work-context tax, career-stage, work-mode, and industry queries while preserving clarify_region guardrails', async () => {
  for (const [query, expected] of [
    ['programista na JDG', { code: '251' }],
    ['programista na ryczałcie', { code: '251' }],
    ['programista na fakturę', { code: '251' }],
    ['programista na działalności', { code: '251' }],
    ['programista stacjonarnie', { code: '251' }],
    ['lekarz rezydent', { code: '221' }],
    ['lekarz na rezydenturze', { code: '221' }],
    ['nauczyciel na stażu', { code: '234' }],
    ['pielęgniarka oddziałowa', { code: '222', roleSlug: 'pielegniarka' }],
    ['software engineer contractor', { code: '251' }],
    ['żołnierz w wojsku', { roleSlug: 'zolnierz' }],
    ['programista w fintechu', { code: '251' }],
    ['programista w e-commerce', { code: '251' }],
    ['software engineer in AI', { code: '251' }],
    ['software engineer in banking', { code: '251' }],
    ['nauczyciel w edukacji', { code: '234' }],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
    if (expected.code) {
      assert.ok(envelope.data.matches.some(({ code }) => code === expected.code), query);
    }
    if (expected.roleSlug) {
      assert.equal(envelope.data.matches[0]?.roleSlug, expected.roleSlug, query);
    }
  }

  // Genuine unknown places (including lowercase Polish -owa town names), capitalized bare tails, explicit location cues, and multi-word proper place names still clarify_region.
  for (const query of [
    'programista w Narnii',
    'lekarz Augsburg',
    'kierowca limanowa',
    'nauczyciel dąbrowa',
    'kucharz włoszczowa',
    'sprzedawca ostrowa',
    'lekarz Rezydent',
    'lekarz Dermatolog',
    'programista dermatolog',
    'nurse PHP',
    'nurse in Spring, TX',
    'programista, miasto: agencja',
    'programista, miasto: fintech',
    'programista, miasto: JDG',
    'software engineer in Ai City',
    'software engineer in Banking Park',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Non-place work contexts are still rejected when passed as explicit region inputs.
  for (const invalidRegion of ['na JDG', 'w fintechu', 'w wojsku', 'w edukacji']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: invalidRegion,
    });
    assert.equal(rawResult.isError, true, invalidRegion);
    assert.equal(envelope.data, undefined, invalidRegion);
  }
});

test('find_occupation catches leading, parenthesized, and z/ze/from cities without false clarify_region on valid queries', async () => {
  // Foreign hub queries in leading, parenthesized, and from-prefixed phrasing return unsupported_geography.
  for (const [query, expectedForeign] of [
    ['Amsterdam software engineer', 'Amsterdam'],
    ['Tokyo software engineer', 'Tokyo'],
    ['Dublin software engineer', 'Dublin'],
    ['software engineer from Amsterdam', 'Amsterdam'],
    ['programista (Amsterdam)', 'Amsterdam'],
    ['programista w Wiedniu', 'Vienna'],
    ['programista w Zurychu', 'Zurich'],
    ['programista w Brukseli', 'Brussels'],
    ['programista w Madrycie', 'Madrid'],
    ['programista w Barcelonie', 'Barcelona'],
    ['programista w Rzymie', 'Rome'],
    ['programista w Mediolanie', 'Milan'],
    ['programista w Sztokholmie', 'Stockholm'],
    ['programista w Oslo', 'Oslo'],
    ['programista w Kopenhadze', 'Copenhagen'],
    ['software engineer in New York', 'New York'],
    ['programista w Nowym Jorku', 'New York'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.ok(envelope.data.foreignPlaces?.includes(expectedForeign), query);
  }

  // Unmapped Polish towns and explicit-location-prefixed places in leading, parenthesized, and z/from phrasing return clarify_region.
  for (const [query, expectedLabel] of [
    ['Zakopane programista', 'Zakopane'],
    ['Kołobrzeg kelner', 'Kołobrzeg'],
    ['programista z Zakopanego', 'Zakopanego'],
    ['kelner z Kołobrzegu', 'Kołobrzegu'],
    ['programista (Zakopane)', 'Zakopane'],
    ['programista (miasto Augsburg)', 'Augsburg'],
    ['software engineer from city of Augsburg', 'Augsburg'],
    ['programista (Austin, TX)', 'Austin'],
    ['Czechowice-Dziedzice programista', 'Czechowice-Dziedzice'],
    ['Nowy Targ programista', 'Nowy Targ'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.ok(envelope.explanation.includes(expectedLabel), query);
  }

  // Known Polish locations in parenthesized and z-prefixed genitive phrasing resolve to their supported region.
  for (const [query, expectedRegion, expectedCode] of [
    ['programista (Warszawa)', 'warszawa', '251'],
    ['lekarz z Krakowa', 'małopolskie', '221'],
    ['Programista z Gdańska', 'pomorskie', '251'],
    ['Programista z Wrocławia', 'dolnośląskie', '251'],
    ['Programista z Katowic', 'śląskie', '251'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // Capitalized qualifiers/modifiers, tools, employers, tech/seniority/acronym roles, employer-origin clauses, parenthesized non-places, and Polish z/ze complements resolve without clarify_region.
  for (const [query, expectedCode] of [
    ['Dobra księgowa', '331'],
    ['Prywatny lekarz', '221'],
    ['Wojskowy lekarz', '221'],
    ['Sądowy tłumacz', '264'],
    ['Certyfikowany księgowy', '331'],
    ['Naczelna pielęgniarka', '222'],
    ['lekarz (rezydent)', '221'],
    ['kierowca z kat. C', '832'],
    ['opiekunka z zamieszkaniem', '341'],
    ['Technical recruiter', '242'],
    ['Solutions architect', '216'],
    ['Digital marketing specialist', '243'],
    ['Programista (praca zdalna)', '251'],
    ['Księgowa (pełna księgowość)', '331'],
    ['Dyrektor (zarząd)', '112'],
    ['Java developer', '251'],
    ['DevOps engineer', '251'],
    ['QA automation tester', '251'],
    ['Senior Java developer', '251'],
    ['Python developer', '251'],
    ['Księgowa ze znajomością niemieckiego', '331'],
    ['programista, firma z Berlina', '251'],
    ['programista z doświadczeniem', '251'],
    ['elektryk z uprawnieniami', '741'],
    ['software engineer from home', '251'],
    ['programista (B2B)', '251'],
    ['programista (Java)', '251'],
    ['programista z Pythonem', '251'],
    ['księgowa z Excelem', '331'],
    ['grafik z Photoshopem', '216'],
    ['tester z Selenium', '251'],
    ['księgowa z Symfonią', '331'],
    ['engineer from Microsoft', '214'],
    ['programista z Allegro', '251'],
    ['konsultant z Deloitte', '242'],
    ['tester (Manual)', '251'],
    ['analityk (Excel)', '241'],
    ['kierowca (Tir)', '833'],
    ['pielęgniarka (Oddziałowa)', '222'],
    ['kasjer (Biedronka)', '523'],
    ['nauczyciel (Angielski)', '234'],
    ['Programista (Praca Zdalna)', '251'],
    ['Lekarz z Doświadczeniem', '221'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // get_occupation_salary (normalizeRegion) continues to reject foreign and unmapped region inputs.
  for (const invalidRegion of ['Amsterdam', 'Zakopane', 'z Zakopanego', 'from Augsburg', '(Zakopane)']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: invalidRegion,
    });
    assert.equal(rawResult.isError, true, invalidRegion);
    assert.equal(envelope.data, undefined, invalidRegion);
  }
});

test('get_occupation_salary trims region error echoes and preserves case for unresolvedWorkPlaces', async () => {
  // Reversed comparison queries with a capitalized unsupported town yield symmetric unresolved-location errors.
  for (const region of ['Zakopane vs Warszawa', 'Warszawa vs Zakopane']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, true, region);
    assert.equal(
      envelope.error,
      'Could not resolve every work location. Use find_occupation to clarify the place before requesting pay.',
      region,
    );
  }

  // Whitespace-padded unknown and foreign regions echo concise trimmed text without padding bloat.
  {
    const paddedUnknown = `${' '.repeat(500)}Nibylandia`;
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: paddedUnknown,
    });
    assert.equal(rawResult.isError, true);
    assert.equal(
      envelope.error,
      'Unknown region "Nibylandia". Use "polska" for all of Poland, "warszawa", "mazowieckie-reg", or a voivodeship name such as "małopolskie".',
    );
  }
  {
    const paddedForeign = `${' '.repeat(500)}Berlin`;
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: paddedForeign,
    });
    assert.equal(rawResult.isError, true);
    assert.equal(
      envelope.error,
      'The region "Berlin" is outside the scope of this tool. It covers Poland only.',
    );
  }

  // Padded valid regions and whitespace-only inputs continue to resolve normally.
  for (const [region, expectedRegion] of [
    [`${' '.repeat(200)}Warszawa${' '.repeat(200)}`, 'warszawa'],
    [`${' '.repeat(495)}małopolskie`, 'małopolskie'],
    ['   ', 'polska'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, region);
    assert.equal(envelope.data.bandEstimate.region, expectedRegion, region);
  }
});

test('find_occupation detects feminine and oblique Polish seniority forms while preserving typical on standalone roles', async () => {
  const levelCases = [
    ['główna księgowa', 'lead'],
    ['naczelna pielęgniarka', 'lead'],
    ['ekspertka ds. kadr', 'lead'],
    ['praktykantka księgowości', 'junior'],
    ['absolwentka prawa', 'junior'],
    ['starszej księgowej', 'senior'],
    ['pensja starszej księgowej', 'senior'],
    ['starszego specjalisty', 'senior'],
    ['zarobki starszego programisty', 'senior'],
    ['zarobki młodszej księgowej', 'junior'],
    ['pensja młodszego programisty', 'junior'],
    ['wynagrodzenie doświadczonej pielęgniarki', 'senior'],
    ['pensja samodzielnej księgowej', 'mid'],
  ];

  for (const [query, expectedLevel] of levelCases) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.level, expectedLevel, query);
    assert.ok(envelope.data.matches.length > 0, query);
  }

  // Stripping "starszej" in suggestCodes routes oblique accountant queries to GUS 331, not 341 ("opiekun osoby starszej").
  for (const query of ['starszej księgowej', 'pensja starszej księgowej']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.level, 'senior', query);
    assert.equal(envelope.data.matches[0]?.code, '331', query);
  }

  // Elderly-care queries must keep level "typical" and preserve "starszej"/"starszego" during fuzzy matching.
  const elderlyCareCases = [
    ['opiekunka do starszej pani', '341'],
    ['opiekunka starszej kobiety', '341'],
    ['opiekun starszego człowieka', '341'],
    ['opiekunka do starszego małżeństwa', '341'],
    ['opiekun starszego pana', '341'],
    ['pomoc dla starszej pani', '941'],
    ['towarzyszka starszej pani', '341'],
  ];

  for (const [query, expectedCode] of elderlyCareCases) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.level, 'typical', query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
  }

  // Standalone curated roles and reversed elderly-care word orders must remain typical.
  for (const query of [
    'asystentka stomatologiczna',
    'asystent stomatologiczny',
    'asystentka zarządu',
    'asystent zarządu',
    'asystent prawny',
    'asystent nauczyciela',
    'staff nurse',
    'staff accountant',
    'chief of staff',
    'opiekun osoby starszej',
    'opiekunka osoby starszej',
    'opiekun starszej osoby',
    'opiekunka starszej osoby',
    'opiekunka starszego pana',
    'opiekun pana starszego',
    'opiekunka pani starszej',
    'opiekunka kobiety starszej',
    'opiekun człowieka starszego',
    'opiekunka małżeństwa starszego',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.level, 'typical', query);
    assert.ok(envelope.data.matches.length > 0, query);
  }

  // Tech staff titles resolve to lead, while explicit junior qualifiers still resolve to junior.
  for (const [query, expectedLevel, expectedCode] of [
    ['staff engineer', 'lead', null],
    ['staff software engineer', 'lead', '251'],
    ['staff backend developer', 'lead', '251'],
    ['junior developer', 'junior', '251'],
    ['junior asystent zarządu', 'junior', '334'],
    ['młodszy asystent', 'junior', '334'],
    ['staff nurse', 'typical', '222'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.detectedContext.level, expectedLevel, query);
    assert.ok(envelope.data.matches.length > 0, query);
    if (expectedCode) assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
    if (expectedLevel === 'typical') {
      assert.equal(envelope.nextSteps[0]?.arguments?.level, undefined, query);
    } else {
      assert.equal(envelope.nextSteps[0]?.arguments?.level, expectedLevel, query);
    }
  }

  // Compound tech staff titles like "staff backend engineer" still detect lead level.
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'staff backend engineer' });
    assert.equal(rawResult.isError, undefined, 'staff backend engineer');
    assert.equal(envelope.data.detectedContext.level, 'lead', 'staff backend engineer');
  }

  // Masculine and feminine assistant pairs produce identical get_occupation_salary pay bands.
  for (const [masculine, feminine] of [
    ['asystent stomatologiczny', 'asystentka stomatologiczna'],
    ['asystent zarządu', 'asystentka zarządu'],
  ]) {
    const mFind = await callToolHttp('find_occupation', { query: masculine });
    const fFind = await callToolHttp('find_occupation', { query: feminine });
    assert.equal(mFind.rawResult.isError, undefined, masculine);
    assert.equal(fFind.rawResult.isError, undefined, feminine);
    assert.equal(mFind.envelope.data.detectedContext.level, 'typical', masculine);
    assert.equal(fFind.envelope.data.detectedContext.level, 'typical', feminine);
    assert.deepEqual(mFind.envelope.nextSteps[0]?.arguments, fFind.envelope.nextSteps[0]?.arguments, `${masculine} vs ${feminine}`);

    const mSalary = await callToolHttp('get_occupation_salary', mFind.envelope.nextSteps[0].arguments);
    const fSalary = await callToolHttp('get_occupation_salary', fFind.envelope.nextSteps[0].arguments);
    assert.equal(mSalary.rawResult.isError, undefined, masculine);
    assert.equal(fSalary.rawResult.isError, undefined, feminine);
    assert.deepEqual(mSalary.envelope.data.bandEstimate, fSalary.envelope.data.bandEstimate, `${masculine} vs ${feminine} bandEstimate`);
  }
});

test('get_occupation_salary emits exact 4-decimal regionFactor values and preserves PLN 10 salary bands across all regions', async () => {
  const r10 = (v) => Math.round(v / 10) * 10;
  const g251 = group('251');
  const floor = (getCurrentRatesYear() === 2027 ? T2027 : T).minWage;

  const expectedDriftRegions = {
    podkarpackie: 0.783,
    podlaskie: 0.837,
    pomorskie: 0.994,
    'świętokrzyskie': 0.869,
    'warmińsko-mazurskie': 0.803,
  };

  const regionCases = [
    ['polska', 1],
    ...Object.entries(gusJson.regions).map(([slug, entry]) => [slug, Number((entry.i / 100).toFixed(4))]),
  ];
  assert.equal(regionCases.length, 19);

  for (const [regionSlug, expectedFactor] of regionCases) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      code: '251',
      region: regionSlug,
    });
    assert.equal(rawResult.isError, undefined, regionSlug);

    const { bandEstimate } = envelope.data;
    assert.equal(bandEstimate.region, regionSlug, regionSlug);
    assert.equal(bandEstimate.regionFactor, expectedFactor, regionSlug);
    assert.equal(String(bandEstimate.regionFactor), String(expectedFactor), regionSlug);
    if (Object.prototype.hasOwnProperty.call(expectedDriftRegions, regionSlug)) {
      assert.equal(bandEstimate.regionFactor, expectedDriftRegions[regionSlug], regionSlug);
    }

    const legacyFactor = regionSlug === 'polska' ? 1 : gusJson.regions[regionSlug].i / 100;
    const expectedLow = Math.max(r10(((g251.raw[1] + g251.raw[2]) / 2) * INDEX.factor * legacyFactor), floor);
    const expectedMid = Math.max(r10(g251.raw[4] * INDEX.factor * legacyFactor), floor);
    const expectedHigh = Math.max(r10(((g251.raw[6] + g251.raw[7]) / 2) * INDEX.factor * legacyFactor), floor);
    assert.equal(bandEstimate.lowGross, expectedLow, `${regionSlug} lowGross`);
    assert.equal(bandEstimate.midGross, expectedMid, `${regionSlug} midGross`);
    assert.equal(bandEstimate.highGross, expectedHigh, `${regionSlug} highGross`);
  }
});

test('All 16 official English voivodeship names, common English aliases, and metro/voivodeship combinations resolve in find_occupation and get_occupation_salary', async () => {
  const canonicalBands = new Map();
  const getCanonicalBand = async (slug) => {
    if (!canonicalBands.has(slug)) {
      const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
        slug: 'programista',
        region: slug,
      });
      assert.equal(rawResult.isError, undefined, slug);
      canonicalBands.set(slug, envelope.data.bandEstimate);
    }
    return canonicalBands.get(slug);
  };

  // All 16 official English voivodeship names (bare, with Voivodeship, and with Province).
  const officialVoivodeships = [
    ['Lower Silesian', 'dolnośląskie'],
    ['Kuyavian-Pomeranian', 'kujawsko-pomorskie'],
    ['Lublin', 'lubelskie'],
    ['Lubusz', 'lubuskie'],
    ['Łódź', 'łódzkie'],
    ['Lesser Poland', 'małopolskie'],
    ['Masovian', 'mazowieckie'],
    ['Opole', 'opolskie'],
    ['Subcarpathian', 'podkarpackie'],
    ['Podlaskie', 'podlaskie'],
    ['Pomeranian', 'pomorskie'],
    ['Silesian', 'śląskie'],
    ['Świętokrzyskie', 'świętokrzyskie'],
    ['Warmian-Masurian', 'warmińsko-mazurskie'],
    ['Greater Poland', 'wielkopolskie'],
    ['West Pomeranian', 'zachodniopomorskie'],
  ];
  assert.equal(officialVoivodeships.length, 16);

  for (const [baseName, expectedSlug] of officialVoivodeships) {
    const canonical = await getCanonicalBand(expectedSlug);
    for (const variant of [baseName, `${baseName} Voivodeship`, `${baseName} Province`]) {
      const findRes = await callToolHttp('find_occupation', {
        query: `software developer in ${variant}`,
      });
      assert.equal(findRes.rawResult.isError, undefined, `find_occupation: ${variant}`);
      assert.notEqual(findRes.envelope.data.intent, 'clarify_region', `find_occupation: ${variant}`);
      assert.equal(findRes.envelope.data.detectedContext.region, expectedSlug, `find_occupation: ${variant}`);
      assert.ok(findRes.envelope.data.matches.length > 0, `find_occupation: ${variant}`);

      const salaryRes = await callToolHttp('get_occupation_salary', {
        slug: 'programista',
        region: variant,
      });
      assert.equal(salaryRes.rawResult.isError, undefined, `get_occupation_salary: ${variant}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedSlug, `get_occupation_salary: ${variant}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.lowGross, canonical.lowGross, `lowGross: ${variant}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.midGross, canonical.midGross, `midGross: ${variant}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.highGross, canonical.highGross, `highGross: ${variant}`);
    }
  }

  // Additional common English regional and metro aliases.
  const commonAliases = [
    ['Mazovian Voivodeship', 'mazowieckie'],
    ['Mazovian Province', 'mazowieckie'],
    ['Mazovian', 'mazowieckie'],
    ['Upper Silesia', 'śląskie'],
    ['Upper Silesian', 'śląskie'],
    ['Upper Silesian Voivodeship', 'śląskie'],
    ['Tricity', 'pomorskie'],
    ['Tri-City', 'pomorskie'],
    ['Tri City', 'pomorskie'],
    ['Holy Cross Voivodeship', 'świętokrzyskie'],
    ['Kuyavia-Pomerania', 'kujawsko-pomorskie'],
    ['Kuyavia-Pomerania Voivodeship', 'kujawsko-pomorskie'],
    ['Kuyavia-Pomerania Province', 'kujawsko-pomorskie'],
    ['Kuyavia Pomerania', 'kujawsko-pomorskie'],
    ['Kuyavia Pomerania Voivodeship', 'kujawsko-pomorskie'],
    ['Kuyavia Pomerania Province', 'kujawsko-pomorskie'],
    ['Kuyavia and Pomerania', 'kujawsko-pomorskie'],
    ['Kuyavia and Pomerania Voivodeship', 'kujawsko-pomorskie'],
    ['Kuyavia and Pomerania Province', 'kujawsko-pomorskie'],
    ['Warmia-Masuria', 'warmińsko-mazurskie'],
    ['Warmia-Masuria Voivodeship', 'warmińsko-mazurskie'],
    ['Warmia-Masuria Province', 'warmińsko-mazurskie'],
    ['Warmia Masuria', 'warmińsko-mazurskie'],
    ['Warmia Masuria Voivodeship', 'warmińsko-mazurskie'],
    ['Warmia Masuria Province', 'warmińsko-mazurskie'],
    ['Warmia and Masuria', 'warmińsko-mazurskie'],
    ['Warmia and Masuria Voivodeship', 'warmińsko-mazurskie'],
    ['Warmia and Masuria Province', 'warmińsko-mazurskie'],
  ];

  for (const [alias, expectedSlug] of commonAliases) {
    const canonical = await getCanonicalBand(expectedSlug);
    const findRes = await callToolHttp('find_occupation', {
      query: `software developer in ${alias}`,
    });
    assert.equal(findRes.rawResult.isError, undefined, `find_occupation: ${alias}`);
    assert.notEqual(findRes.envelope.data.intent, 'clarify_region', `find_occupation: ${alias}`);
    assert.equal(findRes.envelope.data.detectedContext.region, expectedSlug, `find_occupation: ${alias}`);
    assert.ok(findRes.envelope.data.matches.length > 0, `find_occupation: ${alias}`);

    const salaryRes = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: alias,
    });
    assert.equal(salaryRes.rawResult.isError, undefined, `get_occupation_salary: ${alias}`);
    assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedSlug, `get_occupation_salary: ${alias}`);
    assert.equal(salaryRes.envelope.data.bandEstimate.lowGross, canonical.lowGross, `lowGross: ${alias}`);
    assert.equal(salaryRes.envelope.data.bandEstimate.midGross, canonical.midGross, `midGross: ${alias}`);
    assert.equal(salaryRes.envelope.data.bandEstimate.highGross, canonical.highGross, `highGross: ${alias}`);
  }

  // Polish Górny Śląsk inflections resolve cleanly in find_occupation and get_occupation_salary.
  {
    const canonical = await getCanonicalBand('śląskie');
    for (const [query, region] of [
      ['programista Górny Śląsk', 'Górny Śląsk'],
      ['programista na Górnym Śląsku', 'na Górnym Śląsku'],
      ['programista z Górnego Śląska', 'Górnego Śląska'],
    ]) {
      const findRes = await callToolHttp('find_occupation', { query });
      assert.equal(findRes.rawResult.isError, undefined, `find_occupation: ${query}`);
      assert.notEqual(findRes.envelope.data.intent, 'clarify_region', `find_occupation: ${query}`);
      assert.equal(findRes.envelope.data.detectedContext.region, 'śląskie', `find_occupation: ${query}`);
      assert.ok(findRes.envelope.data.matches.length > 0, `find_occupation: ${query}`);

      const salaryRes = await callToolHttp('get_occupation_salary', {
        slug: 'programista',
        region,
      });
      assert.equal(salaryRes.rawResult.isError, undefined, `get_occupation_salary: ${region}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.region, 'śląskie', `get_occupation_salary: ${region}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.lowGross, canonical.lowGross, `lowGross: ${region}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.midGross, canonical.midGross, `midGross: ${region}`);
      assert.equal(salaryRes.envelope.data.bandEstimate.highGross, canonical.highGross, `highGross: ${region}`);
    }
  }

  // Combined city/metro + voivodeship inputs resolve as a single region.
  const combinedCases = [
    ['Gdańsk, Pomeranian Voivodeship', 'pomorskie'],
    ['Tricity, Pomeranian Voivodeship', 'pomorskie'],
    ['Tri-City, Pomeranian Voivodeship', 'pomorskie'],
    ['Tri City, Pomeranian Voivodeship', 'pomorskie'],
    ['Szczecin, West Pomeranian Voivodeship', 'zachodniopomorskie'],
    ['Rzeszów, Subcarpathian Voivodeship', 'podkarpackie'],
    ['Zielona Góra, Lubusz Voivodeship', 'lubuskie'],
    ['Katowice, Upper Silesia', 'śląskie'],
    ['Katowice, Górny Śląsk', 'śląskie'],
    ['Katowice na Górnym Śląsku', 'śląskie'],
    ['Bydgoszcz, Kuyavia-Pomerania', 'kujawsko-pomorskie'],
    ['Bydgoszcz, Kuyavia and Pomerania', 'kujawsko-pomorskie'],
    ['Olsztyn, Warmia-Masuria', 'warmińsko-mazurskie'],
    ['Olsztyn, Warmia and Masuria', 'warmińsko-mazurskie'],
  ];

  for (const [region, expectedSlug] of combinedCases) {
    const canonical = await getCanonicalBand(expectedSlug);
    const salaryRes = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(salaryRes.rawResult.isError, undefined, `combined: ${region}`);
    assert.equal(salaryRes.envelope.data.bandEstimate.region, expectedSlug, `combined: ${region}`);
    assert.equal(salaryRes.envelope.data.bandEstimate.midGross, canonical.midGross, `combined midGross: ${region}`);
  }

  // Mazovia disambiguation and foreign-place guardrails remain intact.
  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: 'Mazovia outside Warsaw',
    });
    assert.equal(rawResult.isError, true, 'Mazovia outside Warsaw should ask for clarification');
    assert.match(envelope.error, /Warsaw capital region|mazowieckie-reg/i);
  }
  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: 'Mazovia outside the Warsaw capital region',
    });
    assert.equal(rawResult.isError, undefined, 'Mazovia outside the Warsaw capital region');
    assert.equal(envelope.data.bandEstimate.region, 'mazowieckie-reg');
  }
  for (const foreign of ['Berlin', 'London']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: foreign,
    });
    assert.equal(rawResult.isError, true, `foreign: ${foreign}`);
    assert.match(envelope.error, /Poland only/i, `foreign: ${foreign}`);
  }
});

test('bounded NON_PLACE_CONTEXT inflections preserve Frankfurt, Luton, and unmapped Polish towns while keeping currency, month, and time controls', async () => {
  // Foreign cities: Frankfurt (newly added) and baseline Berlin/Munich return unsupported_geography regardless of case.
  for (const [query, expectedPlace] of [
    ['programista we Frankfurcie', 'Frankfurt'],
    ['programista we frankfurcie', 'Frankfurt'],
    ['software engineer in Frankfurt', 'Frankfurt'],
    ['software engineer in frankfurt', 'Frankfurt'],
    ['programista w Berlinie', 'Berlin'],
    ['software engineer in Munich', 'Munich'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.data.foreignPlaces, [expectedPlace], query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Unmapped cities (previously swallowed by lut\w*, wrzes\w*, sierp\w*, zlot\w*, rok\w*) and baseline Zakopane trigger clarify_region in both capitalized and lowercase forms.
  for (const query of [
    'software engineer in Luton',
    'software engineer in luton',
    'programista we Wrześni',
    'programista we wrzesni',
    'programista we wrześni',
    'programista w Sierpcu',
    'programista w sierpcu',
    'programista w Złotowie',
    'programista w zlotowie',
    'programista w Złotoryi',
    'programista w zlotoryi',
    'programista w Rokietnicy',
    'programista w rokietnicy',
    'programista w Zakopanem',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // 12 primary control queries covering frank szwajcarski, wrzesień, sierpień, złoty, luty, and rok,
  // plus sibling tightened month, currency, and time qualifiers stay on nationwide Poland.
  for (const query of [
    'programista we frankach szwajcarskich',
    'programista we franku szwajcarskim',
    'programista we wrześniu',
    'programista na wrzesień',
    'programista w sierpniu',
    'programista na sierpień',
    'programista w złotych',
    'programista w złotówkach',
    'programista w lutym',
    'programista na luty',
    'programista w roku',
    'programista na rok',
    'programista w styczniu',
    'programista w kwietniu',
    'programista w czerwcu',
    'programista w październiku',
    'programista w listopadzie',
    'programista w grudniu',
    'programista w dolarach',
    'programista w funtach',
    'programista w funcie brytyjskim',
    'programista w walucie obcej',
    'programista w weekendy',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.equal(envelope.data.matches[0]?.code, '251', query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // get_occupation_salary rejects Frankfurt as outside Poland.
  for (const region of ['Frankfurt', 'frankfurt', 'we Frankfurcie', 'we frankfurcie', 'z Frankfurtu']) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, true, region);
    assert.equal(envelope.data, undefined, region);
    assert.match(envelope.error, /outside the scope/i, region);
  }

  // get_occupation_salary rejects Luton and unmapped Polish towns with ToolInputError rather than resolving to polska.
  for (const region of [
    'Luton',
    'in Luton',
    'Września',
    'we Wrześni',
    'we wrzesni',
    'Sierpc',
    'w Sierpcu',
    'Złotów',
    'w Złotowie',
    'Złotoryja',
    'w Złotoryi',
    'Rokietnica',
    'w Rokietnicy',
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, true, region);
    assert.equal(envelope.data, undefined, region);
  }
});

test('Indexed region lookup, single-region wrapper short-circuit, error precedence, and hoisted multi-cue phrase scans', async () => {
  // ASCII and diacritic region slugs, full GUS display names, and city aliases resolve identically.
  const regionCases = [
    ['krakow', 'małopolskie'],
    ['Kraków', 'małopolskie'],
    ['malopolskie', 'małopolskie'],
    ['Małopolskie', 'małopolskie'],
    ['lodzkie', 'łódzkie'],
    ['Łódzkie', 'łódzkie'],
    ['slaskie', 'śląskie'],
    ['swietokrzyskie', 'świętokrzyskie'],
    ['warminsko-mazurskie', 'warmińsko-mazurskie'],
    ['Warmińsko-Mazurskie', 'warmińsko-mazurskie'],
    ['Warszawa i okolice (region stołeczny)', 'warszawa'],
    ['Mazowieckie poza regionem stołecznym', 'mazowieckie-reg'],
    ['gdansk', 'pomorskie'],
    ['Gdańsk', 'pomorskie'],
    ['wroclaw', 'dolnośląskie'],
    ['Wrocław', 'dolnośląskie'],
  ];

  for (const [region, expected] of regionCases) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, `Expected region "${region}" to succeed`);
    assert.equal(envelope.data.bandEstimate.region, expected, `Region "${region}"`);
  }

  // Wrapped single-region strings pass via the short-circuit path.
  const wrappedRegionCases = [
    ['w Krakowie', 'małopolskie'],
    ['woj. małopolskie', 'małopolskie'],
    ['w woj. małopolskim', 'małopolskie'],
    ['Kraków, Polska', 'małopolskie'],
    ['małopolskie voivodeship', 'małopolskie'],
    ['w Gdańsku', 'pomorskie'],
  ];

  for (const [region, expected] of wrappedRegionCases) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, `Expected wrapped region "${region}" to succeed`);
    assert.equal(envelope.data.bandEstimate.region, expected, `Wrapped region "${region}"`);
  }

  // Error precedence: Warsaw disambiguation > unresolvedWorkPlaces > multi-region > unknown region.
  const { rawResult: warsawRes, envelope: warsawEnv } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    region: 'mazowieckie bez warszawy',
  });
  assert.equal(warsawRes.isError, true);
  assert.match(warsawEnv.error, /Do you mean excluding only the city of Warsaw/);

  const { rawResult: mixedRes, envelope: mixedEnv } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    region: 'Kraków, Warszawa i Zakopane',
  });
  assert.equal(mixedRes.isError, true);
  assert.equal(
    mixedEnv.error,
    'Could not resolve every work location. Use find_occupation to clarify the place before requesting pay.',
  );

  const { rawResult: badWrapRes, envelope: badWrapEnv } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    region: 'Kraków i Zakopane',
  });
  assert.equal(badWrapRes.isError, true);
  assert.equal(
    badWrapEnv.error,
    'Could not resolve every work location. Use find_occupation to clarify the place before requesting pay.',
  );

  const { rawResult: multiRes, envelope: multiEnv } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    region: 'Kraków vs Warszawa',
  });
  assert.equal(multiRes.isError, true);
  assert.equal(
    multiEnv.error,
    'Use one region per call. Call get_occupation_salary separately for each supported data region.',
  );

  const { rawResult: unknownRes, envelope: unknownEnv } = await callToolHttp('get_occupation_salary', {
    slug: 'programista',
    region: 'kraina-oz',
  });
  assert.equal(unknownRes.isError, true);
  assert.match(unknownEnv.error, /^Unknown region "kraina-oz"\./);

  // Multi-cue Polish occupation queries, tech-term role guards, and registered-phrase cues.
  const { rawResult: multiCueRes, envelope: multiCueEnv } = await callToolHttp('find_occupation', {
    query: 'pielęgniarka w Warszawie czy w Krakowie albo w Gdańsku',
  });
  assert.equal(multiCueRes.isError, undefined);
  assert.equal(multiCueEnv.data.intent, 'compare_locations');
  assert.equal(multiCueEnv.data.matches[0]?.roleSlug, 'pielegniarka');
  assert.deepEqual(
    multiCueEnv.data.locations.map((l) => l.region),
    ['warszawa', 'małopolskie', 'pomorskie'],
  );

  // Tech-term cues still resolve for matching roles without false clarify_region.
  for (const [query, expectedCode] of [
    ['programista w Pythonie', '251'],
    ['księgowa w Excelu', '331'],
    ['konstruktor w AutoCAD', '214'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.matches[0]?.code, expectedCode, query);
  }

  // Tech-term cue with non-matching role domain still triggers clarify_region.
  const { rawResult: wrongTechRes, envelope: wrongTechEnv } = await callToolHttp('find_occupation', {
    query: 'pielęgniarka w Pythonie',
  });
  assert.equal(wrongTechRes.isError, undefined);
  assert.equal(wrongTechEnv.data.intent, 'clarify_region');

  // Multi-cue query with an unresolved place still triggers clarify_region.
  const { rawResult: unresolvedCueRes, envelope: unresolvedCueEnv } = await callToolHttp('find_occupation', {
    query: 'pielęgniarka w Warszawie czy w Krakowie albo w Zakopanem',
  });
  assert.equal(unresolvedCueRes.isError, undefined);
  assert.equal(unresolvedCueEnv.data.intent, 'clarify_region');
  assert.match(unresolvedCueEnv.explanation, /Zakopanem/);
});

test('asystent and staff at the end of a query are not read as an unknown work place', async () => {
  for (const query of [
    'lekarz asystent', 'pielęgniarka asystent', 'księgowa asystent',
    'nurse staff', 'architect staff', 'developer staff',
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.level, 'typical', query);
    assert.ok(envelope.data.matches.length > 0, query);
  }
});

test('find_occupation handles comma, spaced-dash, and repeated-preposition location comparisons while preserving qualifiers and guardrails', async () => {
  // Mapped multi-city comparisons with commas, spaced dashes (ASCII, en-dash, em-dash), and repeated prepositions.
  for (const [query, expectedLocations, expectedRegions] of [
    ['programista Warszawa, Kraków', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
    ['programista Warszawa, Kraków, Gdańsk', ['Warszawa', 'Kraków', 'Gdańsk'], ['warszawa', 'małopolskie', 'pomorskie']],
    ['programista Warszawa - Kraków', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
    ['programista Warszawa \u2013 Kraków', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
    ['programista Warszawa \u2014 Kraków', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
    ['programista w Warszawie, w Krakowie', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
    ['programista w Warszawie w Krakowie', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
    ['software engineer in Warsaw, in Krakow', ['Warszawa', 'Kraków'], ['warszawa', 'małopolskie']],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.locations.map(({ name }) => name), expectedLocations, query);
    assert.deepEqual(envelope.nextSteps.map(({ tool }) => tool), expectedRegions.map(() => 'get_occupation_salary'), query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), expectedRegions, query);
  }

  // Distinct cities sharing one region stay eligible for compare_locations with shared-region explanation.
  {
    const query = 'programista Gdańsk, Gdynia';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.locations, [
      { name: 'Gdańsk', region: 'pomorskie' },
      { name: 'Gdynia', region: 'pomorskie' },
    ], query);
    assert.match(envelope.explanation, /one regional estimate/, query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), ['pomorskie'], query);
  }

  // Mixed mapped + unmapped city queries separated by commas or spaced dashes trigger clarify_region.
  for (const query of [
    'programista Warszawa, Zakopane',
    'programista w Warszawie, Zakopane',
    'programista Warszawa - Zakopane',
    'programista Warszawa \u2013 Zakopane',
    'programista Warszawa, Jastrzębie-Zdrój',
    'programista Warszawa - Jastrzębie-Zdrój',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
  }

  // Control queries: single-region qualifiers, hyphenated city, employer origin, contract qualifier, and code + en-dash.
  for (const [query, expectedRegion, expectedContract] of [
    ['programista Kraków, małopolskie', 'małopolskie', 'uop'],
    ['programista Kraków, Polska', 'małopolskie', 'uop'],
    ['programista Bielsko-Biała', 'śląskie', 'uop'],
    ['programista w Krakowie, klient z Londynu', 'małopolskie', 'uop'],
    ['programista Warszawa, B2B', 'warszawa', 'b2b'],
    ['251 \u2013 Warszawa', 'warszawa', 'uop'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.equal(envelope.data.detectedContext.contract, expectedContract, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // Conjunction comparisons continue to work identically.
  for (const [query, expectedRegions] of [
    ['programista Warszawa i Kraków', ['warszawa', 'małopolskie']],
    ['programista Warszawa, Kraków i Gdańsk', ['warszawa', 'małopolskie', 'pomorskie']],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), expectedRegions, query);
  }
});

test('punctuation after a city keeps one region for its voivodeship, districts, addresses and job details', async () => {
  for (const [query, expectedRegion] of [
    ['programista Warszawa, mazowieckie', 'warszawa'],
    ['kierowca C+E Warszawa, mazowieckie', 'warszawa'],
    ['programista Radom, mazowieckie', 'mazowieckie-reg'],
    ['programista Warszawa, ul. Puławska', 'warszawa'],
    ['programista Warszawa, Mokotów', 'warszawa'],
    ['programista Nowa Huta, Kraków', 'małopolskie'],
    ['programista w Warszawie, ulga dla młodych', 'warszawa'],
    ['programista w Warszawie, po studiach', 'warszawa'],
    ['kierowca w Warszawie, prawo jazdy kat. C', 'warszawa'],
    ['software engineer in Warsaw, under 26', 'warszawa'],
    ['programista w Krakowie w Małopolsce', 'małopolskie'],
    ['programista w Gdańsku w Trójmieście', 'pomorskie'],
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
  }
  for (const query of ['programista Zakopane, Kraków', 'programista w Krakowie, w Pcimiu']) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, 'clarify_region', query);
  }
});

test('Mazovia city and voivodeship pairs work across regional pay, GUS code, and salary lookups without weakening guards', async () => {
  for (const [query, expectedPath] of [
    ['średnia pensja Warszawa, mazowieckie', '/zarobki-w-regionie/warszawa/'],
    ['średnia pensja Warszawa, woj. mazowieckie', '/zarobki-w-regionie/warszawa/'],
    ['średnia pensja Warszawa, Mazowsze', '/zarobki-w-regionie/warszawa/'],
    ['average salary Warsaw, Masovia', '/zarobki-w-regionie/warszawa/'],
    ['średnia pensja województwo mazowieckie, Warszawa', '/zarobki-w-regionie/warszawa/'],
    ['średnia pensja Piaseczno, mazowieckie', '/zarobki-w-regionie/'],
    ['średnia pensja Radom, mazowieckie', '/zarobki-w-regionie/'],
    ['średnia pensja Radom, woj. mazowieckie', '/zarobki-w-regionie/'],
    ['średnia pensja Radom, Mazowsze', '/zarobki-w-regionie/'],
    ['średnia pensja Płock, woj. mazowieckie', '/zarobki-w-regionie/'],
    ['średnia pensja mazowieckie, Radom', '/zarobki-w-regionie/'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.equal(new URL(envelope.url).pathname, expectedPath, query);
  }

  for (const [query, expectedRegion] of [
    ['251 Warszawa, mazowieckie', 'warszawa'],
    ['251 województwo mazowieckie, Warszawa', 'warszawa'],
    ['251 Radom, mazowieckie', 'mazowieckie-reg'],
    ['251 mazowieckie, Radom', 'mazowieckie-reg'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.matches[0]?.code, '251', query);
    assert.equal(envelope.data.matches[0]?.matchQuality, 'exact', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
  }

  for (const [query, expectedRegions] of [
    ['programista Warszawa i mazowieckie', ['warszawa', 'mazowieckie']],
    ['programista Radom i mazowieckie', ['mazowieckie-reg', 'mazowieckie']],
    ['programista Warszawa i Radom', ['warszawa', 'mazowieckie-reg']],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.deepEqual(envelope.nextSteps.map(({ arguments: args }) => args.region), expectedRegions, query);
  }

  {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      code: '251',
      region: 'mazowieckie bez Warszawy',
    });
    assert.equal(rawResult.isError, true);
    assert.match(envelope.error, /excluding only the city of Warsaw/i);
  }
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', {
      query: 'programista mazowieckie bez Warszawy',
    });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.intent, 'clarify_region');
    assert.match(envelope.explanation, /excluding only the city of Warsaw/i);
  }
});

test('find_occupation resolves dual-role, bare specialisation, work-context, and district-plus-city queries without losing clarify_region guards', async () => {
  // 1. Cross-GUS dual-role titles.
  for (const query of [
    'dekarz blacharz',
    'sprzedawca kasjer',
    'elektryk automatyk',
    'kierowca magazynier',
    'kucharz kelner',
    'pielęgniarka położna',
    'mechanik elektryk',
    'stolarz cieśla',
    'spawacz ślusarz',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // 2. Bare specialisations, gender-inclusive Polish adjectives, and domain acronyms.
  for (const query of [
    'fotograf ślubny',
    'fryzjer męski',
    'fryzjer damski',
    'księgowa płacowa',
    'kucharka śniadaniowa',
    'architekt krajobrazu',
    'lekarz POZ',
    'doctor cardiologist',
    'doctor surgeon',
    'accountant payroll',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // 3. Prepositional work contexts (Polish and English, including role-compatible acronyms).
  for (const query of [
    'lekarz w trakcie specjalizacji',
    'lekarz na dyżurze',
    'pielęgniarka na dyżurze',
    'księgowa w dziale księgowości',
    'specjalista w dziale HR',
    'prawnik w dziale prawnym',
    'programista na własnej działalności',
    'programista w średniej firmie',
    'nauczyciel w podstawówce',
    'lekarz w POZ',
    'lekarz w NFZ',
    'developer in a tech company',
    'software engineer in SaaS',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // 4. City districts paired with a mapped Polish city resolve to the mapped city region.
  for (const [query, expectedRegion] of [
    ['programista na Pradze w Warszawie', 'warszawa'],
    ['programista na Mokotowie w Warszawie', 'warszawa'],
    ['programista na Woli w Warszawie', 'warszawa'],
    ['programista na Kazimierzu w Krakowie', 'małopolskie'],
    ['programista w Nowej Hucie w Krakowie', 'małopolskie'],
    ['programista na Krzykach we Wrocławiu', 'dolnośląskie'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // 5. Negative controls: unmapped towns, cross-domain acronyms, and explicit locality prefixes still trigger clarify_region.
  for (const query of [
    'programista Zakopane',
    'programista w Zakopanem',
    'kierowca Jarocin',
    'developer in Springfield',
    'nurse PHP',
    'programista w POZ',
    'programista w NFZ',
    'nurse in SaaS',
    'programista w mieście Praga w Warszawie',
    'programista w powiecie krakowskim w Krakowie',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }
});

test('lowercase town names and an unknown place next to a known city still ask for the work place', async () => {
  for (const query of [
    'programista skawina', 'programista łęczna', 'programista brzeziny', 'programista wschowa',
    'kierowca wiązowna', 'kierowca czarna', 'kierowca łaziska',
    'policjant opolszczyzna', 'pielęgniarka kielecczyzna',
    'prawnik Pcim, pracodawca Kraków', 'kierowca w Pcim a w Kraków',
    'nauczyciel w Ełk a w Mielec', 'kierowca in Krakowie, in Pcimiu',
  ]) {
    const { envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(envelope.data.intent, 'clarify_region', query);
  }
});

test('find_occupation resolves domain-scoped terse role qualifiers and acronyms while preserving location and cross-domain guardrails', async () => {
  for (const query of [
    // English career stage & domain-scoped acronyms
    'doctor resident',
    'programista ML',
    'software engineer ML',
    'programista BI',
    'kierowca CE',
    'mechanik TIR',
    'grafik DTP',
    'nurse ER',
    'nurse OR',
    // Polish and English role specialisations & healthcare specialities
    'programista gier',
    'tester gier',
    'software engineer gaming',
    'prawnik in-house',
    'pielęgniarka instrumentariuszka',
    'adwokat karnista',
    'fryzjer barber',
    'kosmetyczka stylistka',
    'fizjoterapeuta osteopata',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // Polish regional control
  {
    const query = 'programista Bielsko-Biała';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'śląskie', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // Foreign city controls
  for (const query of ['programista Berlin', 'programista Amsterdam']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }

  // Unmapped town, city code, title-case, and cross-domain controls
  for (const query of [
    'programista Zakopane',
    'lekarz Augsburg',
    'nurse NYC',
    'nurse PHP',
    'programista OR',
    'accountant ER',
    'nurse ML',
    'nurse Or',
    'nurse Er',
    'doctor Resident',
    'programista instrumentariuszka',
    'programista osteopata',
    'pielęgniarka Instrumentariuszka',
    'fizjoterapeuta Osteopata',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
  }
});

test('Cached static MCP control responses and metadata routes preserve exact JSON bytes, headers, and ID escaping', async () => {
  const { serviceProvenance } = await import('../mcp/src/envelope.ts');
  const { TOOLS } = await import('../mcp/src/tools.ts');
  const { SERVER_INSTRUCTIONS } = await import('../mcp/src/instructions.ts');

  const expectedService = serviceProvenance();
  const expectedMeta = { 'widelkiplacowe.pl/provenance': expectedService };
  const latestVersion = workerModule.SUPPORTED_PROTOCOL_VERSIONS[0];

  const assertJsonHeaders = (res, expectedProtocol) => {
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(res.headers.get('MCP-Protocol-Version'), expectedProtocol);
  };

  // 1. initialize across all 4 supported protocol versions (cold + warm) and unknown version fallback
  for (const version of workerModule.SUPPORTED_PROTOCOL_VERSIONS) {
    for (const id of [1, `init-${version}`]) {
      const res = await mcpPost({
        jsonrpc: '2.0',
        id,
        method: 'initialize',
        params: { protocolVersion: version, capabilities: {} },
      });
      assertJsonHeaders(res, version);
      const raw = await res.text();
      const expected = JSON.stringify({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: version,
          capabilities: { tools: { listChanged: false } },
          serverInfo: workerModule.SERVER_INFO,
          instructions: SERVER_INSTRUCTIONS,
          _meta: expectedMeta,
        },
      });
      assert.equal(raw, expected, `initialize parity mismatch for ${version} (id=${JSON.stringify(id)})`);
    }
  }

  const fallbackInitRes = await mcpPost({
    jsonrpc: '2.0',
    id: 'fallback-"id"\\n\t',
    method: 'initialize',
    params: { protocolVersion: '2099-12-31-custom-unbounded', capabilities: {} },
  });
  assertJsonHeaders(fallbackInitRes, latestVersion);
  assert.equal(
    await fallbackInitRes.text(),
    JSON.stringify({
      jsonrpc: '2.0',
      id: 'fallback-"id"\\n\t',
      result: {
        protocolVersion: latestVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: workerModule.SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
        _meta: expectedMeta,
      },
    }),
  );

  // 2. tools/list, resources/list, prompts/list (cold + warm + special IDs)
  const staticCases = [
    ['tools/list', { tools: TOOLS }],
    ['resources/list', { resources: [] }],
    ['prompts/list', { prompts: [] }],
  ];
  const testIds = [0, 42, '', 'req-1', 'quote"slash\\line\nzażółć'];
  for (const [method, fields] of staticCases) {
    for (const id of testIds) {
      const res = await mcpPost(
        { jsonrpc: '2.0', id, method },
        { 'MCP-Protocol-Version': '2025-03-26' },
      );
      assertJsonHeaders(res, '2025-03-26');
      const raw = await res.text();
      const expected = JSON.stringify({
        jsonrpc: '2.0',
        id,
        result: { ...fields, _meta: expectedMeta },
      });
      assert.equal(raw, expected, `${method} parity mismatch for id=${JSON.stringify(id)}`);
    }
  }

  // 3. GET / and GET /health (including trailing slash, cold + warm)
  const expectedMetadata = JSON.stringify({
    ...expectedService,
    name: workerModule.SERVER_INFO.name,
    title: workerModule.SERVER_INFO.title,
    version: workerModule.SERVER_INFO.version,
    transport: 'streamable-http',
    stateless: true,
    readOnly: true,
    auth: 'none',
    mcpEndpoint: '/mcp',
    supportedProtocolVersions: workerModule.SUPPORTED_PROTOCOL_VERSIONS,
    tools: TOOLS.map((t) => t.name),
    siteUrl: withUtm('/'),
    license: { data: 'CC BY 4.0 (the source page link in url is required)', code: 'MIT' },
    methodologyUrl: withUtm('/metodologia/'),
  });
  for (const urlPath of ['/', '/health', '/health/', '/']) {
    const res = await worker.fetch(new Request(`https://mcp.widelkiplacowe.pl${urlPath}`, { method: 'GET' }));
    assertJsonHeaders(res, latestVersion);
    assert.equal(await res.text(), expectedMetadata, `GET ${urlPath} parity mismatch`);
  }

  // 4. JSON-RPC batch mixing cached static control methods, notifications, and special IDs
  const batchRes = await mcpPost([
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {} } },
    { jsonrpc: '2.0', id: 'tools:"\\n\u0007', method: 'tools/list' },
    { jsonrpc: '2.0', id: 99, method: 'resources/list' },
    { jsonrpc: '2.0', id: '', method: 'prompts/list' },
  ]);
  assertJsonHeaders(batchRes, '2024-11-05');
  const batchRaw = await batchRes.text();
  const expectedBatch = JSON.stringify([
    {
      jsonrpc: '2.0',
      id: 0,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: { listChanged: false } },
        serverInfo: workerModule.SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
        _meta: expectedMeta,
      },
    },
    { jsonrpc: '2.0', id: 'tools:"\\n\u0007', result: { tools: TOOLS, _meta: expectedMeta } },
    { jsonrpc: '2.0', id: 99, result: { resources: [], _meta: expectedMeta } },
    { jsonrpc: '2.0', id: '', result: { prompts: [], _meta: expectedMeta } },
  ]);
  assert.equal(batchRaw, expectedBatch);
});

test('Warsaw Praga qualifiers and city-before-district queries resolve cleanly without weakening guards', async () => {
  // 1. Warszawa paired with Praga-Południe / Praga-Północ resolves to warszawa in find_occupation.
  for (const query of [
    'programista Warszawa, Praga-Południe',
    'programista Warszawa, Praga-Północ',
    'programista Warszawa, Praga Południe',
    'programista Warszawa, Praga Północ',
    'programista w Warszawie na Pradze-Południe',
    'programista w Warszawie na Pradze-Północ',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'warszawa', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }

  // 2. Warszawa paired with Praga-Południe / Praga-Północ resolves to warszawa in get_occupation_salary.
  for (const region of [
    'Warszawa, Praga-Południe',
    'Warszawa, Praga-Północ',
    'Warszawa, Praga Południe',
    'Warszawa, Praga Północ',
  ]) {
    const { rawResult, envelope } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region,
    });
    assert.equal(rawResult.isError, undefined, region);
    assert.equal(envelope.data.bandEstimate.region, 'warszawa', region);
  }

  // 3. Pairing a non-Warsaw city with Praga-Południe still compares locations / rejects multiple regions.
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', {
      query: 'programista Kraków, Praga-Południe',
    });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.intent, 'compare_locations');
    assert.equal(envelope.data.detectedContext.region, null);
    assert.deepEqual(
      envelope.nextSteps.map(({ arguments: args }) => args.region),
      ['małopolskie', 'warszawa'],
    );
  }
  {
    const { rawResult } = await callToolHttp('get_occupation_salary', {
      slug: 'programista',
      region: 'Kraków, Praga-Południe',
    });
    assert.equal(rawResult.isError, true);
  }

  // 4. City-before-district queries (<city> na <district>) resolve to the parent city region.
  for (const [query, expectedRegion] of [
    ['programista w Warszawie na Mokotowie', 'warszawa'],
    ['programista w Warszawie na Pradze', 'warszawa'],
    ['programista w Krakowie na Podgórzu', 'małopolskie'],
    ['programista we Wrocławiu na Krzykach', 'dolnośląskie'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }
});

test('find_occupation disambiguates Polish average abbreviations śr. and pay-context sr. from English senior sr', async () => {
  // 1. Polish occupation queries with śr. or pay-context sr. keep level: "typical".
  for (const [query, expectedRoleSlug] of [
    ['śr. pensja programisty', 'programista'],
    ['sr. pensja nauczyciela', 'nauczyciel'],
    ['śr. wynagrodzenie lekarza', 'lekarz'],
    ['Śr. stawka programisty', 'programista'],
    ['sr. zarobki lekarza', 'lekarz'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.level, 'typical', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, expectedRoleSlug, query);
  }

  // Skrót śr./sr. nie może zgubić porównania dwóch miast.
  for (const query of ['śr. pensja programisty Warszawa, Kraków', 'sr. pensja programisty Warszawa, Kraków', 'ŚR. pensja programisty Warszawa, Kraków', 'sr. płaca programisty Warszawa, Kraków']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'compare_locations', query);
    assert.equal(envelope.data.ambiguous, false, query);
  }

  // 2. National and regional average queries with śr. or pay-context sr. route to regional_pay.
  for (const [query, expectedPath] of [
    ['śr. wynagrodzenie w Polsce', '/srednia-krajowa/'],
    ['śr. pensja w Warszawie', '/zarobki-w-regionie/warszawa/'],
    ['śr. płaca w Krakowie', '/zarobki-w-regionie/krakow/'],
    ['sr. wynagrodzenie w Polsce', '/srednia-krajowa/'],
    ['sr. krajowa', '/srednia-krajowa/'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.equal(envelope.data.detectedContext.level, 'typical', query);
    assert.equal(envelope.data.ambiguous, false, query);
    const parsedUrl = new URL(envelope.url);
    assert.equal(parsedUrl.pathname + parsedUrl.hash, expectedPath, query);
  }

  // 3. English seniority controls keep level: "senior".
  for (const [query, expectedRegion, expectedMatch] of [
    ['sr software engineer', 'polska', { roleSlug: 'programista' }],
    ['sr. java developer', 'polska', { code: '251' }],
    ['sr developer Warszawa', 'warszawa', { roleSlug: 'programista' }],
    ['sr. developer pensja', 'polska', { roleSlug: 'programista' }],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.level, 'senior', query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);
    if (expectedMatch.roleSlug) {
      assert.equal(envelope.data.matches[0]?.roleSlug, expectedMatch.roleSlug, query);
    } else {
      assert.equal(envelope.data.matches[0]?.code, expectedMatch.code, query);
    }
  }

  // 4. Token boundaries keep Polish place names like Środa Śląska unaffected.
  {
    const query = 'programista Środa Śląska';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.level, 'typical', query);
    assert.equal(envelope.data.detectedContext.region, 'dolnośląskie', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }
});

test('find_occupation resolves national-scope, expanded workplace/sector contexts, and city + w/we + district queries while keeping geographic guardrails', async () => {
  // 1. National-scope queries ("w kraju", "w całym kraju") resolve without clarify_region.
  for (const query of [
    'programista w kraju',
    'programista w całym kraju',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }

  // National aggregate queries with "w kraju" / "w całym kraju" resolve to regional_pay / median_pay.
  for (const query of ['średnia pensja w kraju', 'średnia pensja w całym kraju']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'regional_pay', query);
    assert.equal(new URL(envelope.url).pathname, '/srednia-krajowa/', query);
  }
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'mediana pensji w kraju' });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.intent, 'median_pay');
    const parsedUrl = new URL(envelope.url);
    assert.equal(parsedUrl.pathname + parsedUrl.hash, '/srednia-krajowa/#mediana');
  }

  // 2. Polish public-sector, legal, industry, and workplace queries resolve to polska with occupation matches.
  for (const query of [
    'nauczyciel w budżetówce',
    'prawnik w sądzie',
    'prawnik w prokuraturze',
    'urzędnik w samorządzie',
    'sprzedawca w handlu',
    'inżynier w przemyśle',
    'inżynier w lotnictwie',
    'kasjer na kasie',
    'recepcjonista na recepcji',
    'konsultant na infolinii',
    'mechanik na statku',
    'maszynista na kolei',
    'ratownik w karetce',
    'pielęgniarka na bloku operacyjnym',
    'programista w chmurze',
    'programista w zespole',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // 3. English industry and workplace queries resolve to polska with occupation matches.
  for (const query of [
    'accountant in retail',
    'engineer in manufacturing',
    'engineer in construction',
    'manager in logistics',
    'engineer in aviation',
    'manager in hospitality',
    'lawyer in court',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, 'polska', query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }

  // 4. Unpunctuated city + w/we + district queries resolve to the parent city region.
  for (const [query, expectedRegion] of [
    ['programista w Warszawie w Śródmieściu', 'warszawa'],
    ['programista w Gdańsku we Wrzeszczu', 'pomorskie'],
    ['programista w Krakowie w Podgórzu', 'małopolskie'],
    ['programista w Krakowie w Nowej Hucie', 'małopolskie'],
    ['programista w Warszawie w Ochocie', 'warszawa'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }

  // 5. Negative controls: punctuated/conjunction-separated lists, unmapped towns, and English proper place names still ask clarify_region.
  for (const query of [
    'programista w Krakowie, w Pcimiu',
    'programista w Krakowie; w Pcimiu',
    'programista w Krakowie - w Pcimiu',
    'programista w Krakowie / w Pcimiu',
    'programista w Krakowie i w Pcimiu',
    'Programista w Warszawie w Pcimiu',
    'programista w Warszawie w Ochotnicy Dolnej',
    'programista w Zakopanem',
    'programista w Pcimiu',
    'lawyer in Court Street',
    'engineer in Aviation Park',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.deepEqual(envelope.data.matches, [], query);
  }

  // 6. Mapped city Przemyśl still resolves to podkarpackie (never swallowed by przemysle), and foreign cities return unsupported_geography.
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'programista w Przemyślu' });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.intent, undefined);
    assert.equal(envelope.data.detectedContext.region, 'podkarpackie');
    assert.ok(envelope.data.matches.length > 0);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista');
  }
  {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query: 'developer in Berlin' });
    assert.equal(rawResult.isError, undefined);
    assert.equal(envelope.data.intent, 'unsupported_geography');
    assert.equal(envelope.data.detectedContext.region, null);
    assert.deepEqual(envelope.data.matches, []);
  }
});

test('find_occupation does not promote dyrektor-szkoly for a bare or repeated dyrektor query', async () => {
  for (const query of ['dyrektor', 'dyrektor dyrektor']) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.matches[0]?.roleSlug, 'dyrektor-szkoly', query);
  }
  const school = await callToolHttp('find_occupation', { query: 'dyrektor szkoły' });
  assert.equal(school.envelope.data.matches[0]?.roleSlug, 'dyrektor-szkoly');
});

test('Polish nominative plural and instrumental ROLE_PHRASES resolve canonical roles, disambiguate university professors, and preserve roleSlug in fuzzy fallback', async () => {
  const roleBySlug = new Map(ROLES.map((r) => [r.slug, r]));

  // 1. All 3 plural teacher queries resolve directly to nauczyciel (GUS 234), not university professors (231).
  for (const query of [
    'ile zarabiają nauczyciele',
    'ile zarabiają nauczyciele w Polsce',
    'nauczyciele',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a match`);
    assert.equal(top.code, '234', query);
    assert.equal(top.roleSlug, 'nauczyciel', query);
    assert.equal(top.roleName, 'nauczyciel', query);
    assert.notEqual(top.matchQuality, 'fuzzy', `${query}: expected non-fuzzy matchQuality`);
    assert.equal(top.url, withUtm('/zarobki/nauczyciel/'), query);
  }

  // 2. University professor queries stay routed to GUS group 231 without hijacking to roleSlug "nauczyciel".
  for (const query of [
    'nauczyciele akademiccy',
    'ile zarabiają nauczyciele akademiccy',
    'nauczycielami akademickimi',
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, `${query}: must not trigger clarify_region`);
    assert.equal(envelope.data.matches[0]?.code, '231', query);
    assert.equal(
      envelope.data.matches.some((m) => m.roleSlug === 'nauczyciel'),
      false,
      `${query}: must not return roleSlug "nauczyciel"`,
    );
  }

  // 3. Representative Polish nominative plural and instrumental queries across canonical roles.
  const pluralAndInstrumentalCases = [
    ['ile zarabiają programiści w Warszawie', 'programista', 'warszawa'],
    ['nauczycielem', 'nauczyciel', 'polska'],
    ['lekarze', 'lekarz', 'polska'],
    ['lekarzem', 'lekarz', 'polska'],
    ['elektrycy', 'elektryk', 'polska'],
    ['elektrykiem', 'elektryk', 'polska'],
    ['pielęgniarki', 'pielegniarka', 'polska'],
    ['pielęgniarze', 'pielegniarka', 'polska'],
    ['pielęgniarzem', 'pielegniarka', 'polska'],
    ['ratownicy medyczni', 'ratownik-medyczny', 'polska'],
    ['ratownikiem medycznym', 'ratownik-medyczny', 'polska'],
    ['księgowe', 'ksiegowa', 'polska'],
    ['księgowi', 'ksiegowa', 'polska'],
    ['księgowym', 'ksiegowa', 'polska'],
    ['fizjoterapeuci', 'fizjoterapeuta', 'polska'],
    ['psycholodzy', 'psycholog', 'polska'],
    ['psychologowie', 'psycholog', 'polska'],
    ['psychologiem', 'psycholog', 'polska'],
    ['weterynarze', 'weterynarz', 'polska'],
    ['lekarze weterynarii', 'weterynarz', 'polska'],
    ['lekarzem weterynarii', 'weterynarz', 'polska'],
    ['prawnicy', 'prawnik', 'polska'],
    ['prawnikiem', 'prawnik', 'polska'],
    ['dentyści', 'dentysta', 'polska'],
    ['farmaceuci', 'farmaceuta', 'polska'],
    ['maszyniści', 'maszynista', 'polska'],
    ['kierowcy tira', 'kierowca-tira', 'polska'],
    ['spawacze', 'spawacz', 'polska'],
    ['spawaczem', 'spawacz', 'polska'],
    ['architekci', 'architekt', 'polska'],
    ['architektem', 'architekt', 'polska'],
    ['inżynierowie budownictwa', 'inzynier-budownictwa', 'polska'],
    ['inżynierem budownictwa', 'inzynier-budownictwa', 'polska'],
    ['mechanicy samochodowi', 'mechanik-samochodowy', 'polska'],
    ['mechanikiem samochodowym', 'mechanik-samochodowy', 'polska'],
    ['położne', 'polozna', 'polska'],
    ['górnicy', 'gornik', 'polska'],
    ['diagności laboratoryjni', 'diagnosta-laboratoryjny', 'polska'],
    ['diagnostą laboratoryjnym', 'diagnosta-laboratoryjny', 'polska'],
    ['dietetycy', 'dietetyk', 'polska'],
    ['kierowcy autobusów', 'kierowca-autobusu', 'polska'],
    ['hydraulicy', 'hydraulik', 'polska'],
    ['hydraulikiem', 'hydraulik', 'polska'],
    ['automatycy', 'automatyk', 'polska'],
    ['mechatronicy', 'mechatronik', 'polska'],
    ['piloci samolotu', 'pilot-samolotu', 'polska'],
    ['marynarze', 'marynarz', 'polska'],
    ['informatycy', 'informatyk', 'polska'],
    ['kurierzy', 'kurier', 'polska'],
    ['aktorzy', 'aktor', 'polska'],
    ['dziennikarze', 'dziennikarz', 'polska'],
    ['fryzjerzy', 'fryzjer', 'polska'],
    ['kucharze', 'kucharz', 'polska'],
    ['kucharzem', 'kucharz', 'polska'],
    ['kelnerzy', 'kelner', 'polska'],
    ['stolarze', 'stolarz', 'polska'],
    ['przedstawiciele handlowi', 'przedstawiciel-handlowy', 'polska'],
    ['magazynierzy', 'magazynier', 'polska'],
    ['kasjerzy', 'kasjer', 'polska'],
    ['sprzedawcy', 'sprzedawca', 'polska'],
    ['doradcy podatkowi', 'doradca-podatkowy', 'polska'],
    ['doradcą podatkowym', 'doradca-podatkowy', 'polska'],
    ['barmani', 'barman', 'polska'],
    ['dekarze', 'dekarz', 'polska'],
    ['operatorzy CNC', 'operator-cnc', 'polska'],
    ['operatorem CNC', 'operator-cnc', 'polska'],
  ];

  for (const [query, expectedSlug, expectedRegion] of pluralAndInstrumentalCases) {
    const role = roleBySlug.get(expectedSlug);
    assert.ok(role, `Missing role ${expectedSlug}`);
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a match`);
    assert.equal(top.roleSlug, role.slug, query);
    assert.equal(top.code, role.code, query);
    assert.notEqual(top.matchQuality, 'fuzzy', `${query}: expected non-fuzzy matchQuality`);
    assert.equal(top.url, withUtm(`/zarobki/${role.slug}/`), query);
  }

  // 4. Fuzzy fallback for uncurated inflections and typos preserves roleSlug, roleName, relatedCodes,
  // and canonical /zarobki/<slug>/ URL while keeping matchQuality: "fuzzy" and ambiguous: true.
  for (const [query, expectedSlug] of [
    ['nauczycielami', 'nauczyciel'],
    ['nauczycielowi', 'nauczyciel'],
    ['programistami', 'programista'],
    ['programistx', 'programista'],
    ['elektrykx', 'elektryk'],
    ['ratownikami medycznymi', 'ratownik-medyczny'],
  ]) {
    const role = roleBySlug.get(expectedSlug);
    assert.ok(role, `Missing role ${expectedSlug}`);
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.ambiguous, true, `${query}: fuzzy match must remain ambiguous`);
    const top = envelope.data.matches[0];
    assert.ok(top, `${query}: expected a fuzzy match`);
    assert.equal(top.matchQuality, 'fuzzy', query);
    assert.equal(top.code, role.code, query);
    assert.equal(top.roleSlug, role.slug, query);
    assert.equal(top.roleName, role.name, query);
    assert.deepEqual(top.relatedCodes, role.extra ?? [], query);
    assert.equal(top.url, withUtm(`/zarobki/${role.slug}/`), query);
  }
});

test('find_occupation masks voivodeship tokens inside unmapped multi-word cities and extracts trailing, leading, and comparison spans', async () => {
  // 1. Trailing 2-word and 3-word unmapped Polish cities after a role return clarify_region with no spurious voivodeship.
  for (const [query, expectedLabel] of [
    ['programista Stalowa Wola', 'Stalowa Wola'],
    ['programista stalowa wola', 'stalowa wola'],
    ['programista Nowy Targ', 'Nowy Targ'],
    ['programista Dąbrowa Górnicza', 'Dąbrowa Górnicza'],
    ['programista Szklarska Poręba', 'Szklarska Poręba'],
    ['programista Nowa Sól', 'Nowa Sól'],
    ['programista Zduńska Wola', 'Zduńska Wola'],
    ['programista Tarnowskie Góry', 'Tarnowskie Góry'],
    ['programista Starogard Gdański', 'Starogard Gdański'],
    ['programista Ruda Śląska', 'Ruda Śląska'],
    ['programista Siemianowice Śląskie', 'Siemianowice Śląskie'],
    ['programista Biała Podlaska', 'Biała Podlaska'],
    ['programista Tomaszów Mazowiecki', 'Tomaszów Mazowiecki'],
    ['programista Ostrowiec Świętokrzyski', 'Ostrowiec Świętokrzyski'],
    ['programista Mińsk Mazowiecki', 'Mińsk Mazowiecki'],
    ['programista Ostrów Wielkopolski', 'Ostrów Wielkopolski'],
    ['programista Nowy Dwór Mazowiecki', 'Nowy Dwór Mazowiecki'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.equal(envelope.data.locations, undefined, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.ok(envelope.explanation.includes(expectedLabel), query);
  }

  // 2. Leading 3-word and 2-word unmapped Polish cities (including voivodeship-adjective cities) return clarify_region.
  for (const [query, expectedLabel] of [
    ['Nowy Dwór Mazowiecki programista', 'Nowy Dwór Mazowiecki'],
    ['Ostrów Wielkopolski programista', 'Ostrów Wielkopolski'],
    ['Tomaszów Mazowiecki programista', 'Tomaszów Mazowiecki'],
    ['Mińsk Mazowiecki programista', 'Mińsk Mazowiecki'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.equal(envelope.data.locations, undefined, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.ok(envelope.explanation.includes(expectedLabel), query);
  }

  // 3. Voivodeship-adjective unmapped cities in prepositional, z-prefixed, and parenthesized forms produce zero spurious voivodeships.
  for (const [query, expectedLabel] of [
    ['programista w Tomaszowie Mazowieckim', 'Tomaszowie Mazowieckim'],
    ['programista w Ostrowcu Świętokrzyskim', 'Ostrowcu Świętokrzyskim'],
    ['programista w Mińsku Mazowieckim', 'Mińsku Mazowieckim'],
    ['programista w Ostrowie Wielkopolskim', 'Ostrowie Wielkopolskim'],
    ['programista w Nowym Dworze Mazowieckim', 'Nowym Dworze Mazowieckim'],
    ['programista w Rudzie Śląskiej', 'Rudzie Śląskiej'],
    ['programista w Białej Podlaskiej', 'Białej Podlaskiej'],
    ['programista w Starogardzie Gdańskim', 'Starogardzie Gdańskim'],
    ['programista z Tomaszowa Mazowieckiego', 'Tomaszowa Mazowieckiego'],
    ['programista (Ostrów Wielkopolski)', 'Ostrów Wielkopolski'],
    ['programista (Tomaszów Mazowiecki)', 'Tomaszów Mazowiecki'],
    ['programista (Nowy Dwór Mazowiecki)', 'Nowy Dwór Mazowiecki'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.equal(envelope.data.locations, undefined, query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.ok(envelope.explanation.includes(expectedLabel), query);
  }

  // 4. Comparison queries pairing a multi-word unmapped city with a mapped city return clarify_region with only the mapped city in locations.
  for (const [query, expectedLabel] of [
    ['programista Ostrów Wielkopolski vs Warszawa', 'Ostrów Wielkopolski'],
    ['programista Nowy Dwór Mazowiecki vs Warszawa', 'Nowy Dwór Mazowiecki'],
    ['programista Warszawa vs Ostrów Wielkopolski', 'Ostrów Wielkopolski'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'clarify_region', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.equal(envelope.data.ambiguous, true, query);
    assert.deepEqual(envelope.data.locations, [{ name: 'Warszawa', region: 'warszawa' }], query);
    assert.deepEqual(envelope.data.matches, [], query);
    assert.deepEqual(envelope.nextSteps, [], query);
    assert.ok(envelope.explanation.includes(expectedLabel), query);
  }

  // 5. Explicit voivodeship alongside a voivodeship-adjective unmapped city resolves to the explicit voivodeship.
  {
    const query = 'programista w Tomaszowie Mazowieckim, woj. łódzkie';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, 'łódzkie', query);
    assert.equal(envelope.data.matches[0]?.roleSlug, 'programista', query);
  }

  // 6. Negative controls: standalone voivodeships, mapped cities, non-place qualifiers, multi-word roles, and foreign cities.
  for (const [query, expectedRegion] of [
    ['programista mazowieckie', 'mazowieckie'],
    ['programista wielkopolskie', 'wielkopolskie'],
    ['programista w wielkopolskim', 'wielkopolskie'],
    ['programista świętokrzyskie', 'świętokrzyskie'],
    ['programista Warszawa', 'warszawa'],
    ['Dobra księgowa', 'polska'],
    ['kierownik projektu IT', 'polska'],
  ]) {
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, undefined, query);
    assert.equal(envelope.data.detectedContext.region, expectedRegion, query);
    assert.ok(envelope.data.matches.length > 0, query);
    assert.ok(envelope.nextSteps.length > 0, query);
  }
  {
    const query = 'software engineer New York';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.equal(envelope.data.intent, 'unsupported_geography', query);
    assert.equal(envelope.data.detectedContext.region, null, query);
    assert.ok(envelope.data.foreignPlaces?.includes('New York'), query);
  }
  {
    const query = 'software engineer San Francisco';
    const { rawResult, envelope } = await callToolHttp('find_occupation', { query });
    assert.equal(rawResult.isError, undefined, query);
    assert.notEqual(envelope.data.intent, 'clarify_region', query);
  }
});

