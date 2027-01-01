import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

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

const { default: worker } = await import('../mcp/src/index.ts');

// Context-cost ceilings (UTF-8 bytes) so tool descriptions and canonical responses
// do not silently bloat client context windows above the 48,000 B 4-tool target.
const BUDGETS = {
  initialize: 6_500, // baseline ~5,234 B
  toolsList: 10_000, // baseline ~8,202 B (the 4 salary and payroll tools)
  entitlementToolsList: 10_500, // baseline ~9,850 B (the 7 tools added in 2.0.0)
  maxToolCount: 11,
  maxEntitlementCallBytes: 8_500,
  maxTotalToolCallBytes: 48_000, // tightened from 50,000 B after source/prose cleanup
  toolCalls: [
    {
      name: 'find_occupation',
      args: { query: 'programista' },
      maxBytes: 7_000, // compact baseline 6,503 B
    },
    {
      name: 'get_occupation_salary',
      args: { code: '251', level: 'typical' },
      maxBytes: 14_000, // compact baseline 13,191 B
    },
    {
      name: 'calculate_net_pay',
      args: { amount: 10_000, mode: 'gross', year: 2026 },
      maxBytes: 9_500, // compact baseline 8,897 B
    },
    {
      name: 'compare_contracts',
      args: {
        gross: 10_000,
        b2bRate: 13_000,
        b2bForm: 'flat_rate',
        b2bFlatRate: 0.12,
        b2bSocialInsurance: 'full',
      },
      maxBytes: 20_500, // compact baseline 19,799 B (content + structuredContent)
    },
  ],
};

async function mcpPost(body) {
  const res = await worker.fetch(
    new Request('https://mcp.widelkiplacowe.pl/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify(body),
    }),
    {},
  );
  assert.equal(res.status, 200);
  const raw = await res.text();
  return { raw, bytes: Buffer.byteLength(raw, 'utf8'), json: JSON.parse(raw) };
}

test('initialize payload stays within context budget', async () => {
  const { bytes, json } = await mcpPost({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'context-budget-test', version: '1.0.0' },
    },
  });
  assert.ok(json.result?.instructions, 'initialize should return instructions');
  assert.ok(
    bytes <= BUDGETS.initialize,
    `initialize payload ${bytes} B exceeds budget ${BUDGETS.initialize} B`,
  );
});

test('tools/list stays within upfront context budget and tool count cap', async () => {
  const { json } = await mcpPost({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list',
    params: {},
  });
  const tools = json.result?.tools ?? [];
  assert.ok(tools.length > 0 && tools.length <= BUDGETS.maxToolCount, `unexpected tool count: ${tools.length}`);
  const core = new Set(BUDGETS.toolCalls.map(({ name }) => name));
  const wireBytes = (items) => Buffer.byteLength(
    JSON.stringify({ ...json, result: { ...json.result, tools: items } }), 'utf8',
  );
  for (const [label, items, budget] of [
    ['salary and payroll tools', tools.filter(({ name }) => core.has(name)), BUDGETS.toolsList],
    ['entitlement tools', tools.filter(({ name }) => !core.has(name)), BUDGETS.entitlementToolsList],
  ]) {
    const bytes = wireBytes(items);
    assert.ok(bytes <= budget, `tools/list payload for ${label} ${bytes} B exceeds budget ${budget} B`);
  }
});

for (const tc of BUDGETS.toolCalls) {
  test(`tools/call ${tc.name} response stays within context budget`, async () => {
    const { bytes, json } = await mcpPost({
      jsonrpc: '2.0',
      id: 10,
      method: 'tools/call',
      params: { name: tc.name, arguments: tc.args },
    });
    assert.ok(json.result && !json.result.isError, `${tc.name} returned error`);
    const text = json.result.content?.[0]?.text;
    assert.equal(
      text,
      JSON.stringify(json.result.structuredContent),
      `${tc.name} content[0].text must be serialized as compact JSON`,
    );
    assert.equal(text.includes('\n'), false, `${tc.name} content[0].text must not contain pretty-print newlines`);
    assert.ok(
      bytes <= tc.maxBytes,
      `${tc.name} response ${bytes} B exceeds budget ${tc.maxBytes} B`,
    );
  });
}

const ENTITLEMENT_CALLS = [
  ['calculate_sick_pay', { monthlyGross: 6000, sickDays: 10 }],
  ['calculate_maternity_pay', { monthlyGross: 6000 }],
  ['calculate_annual_leave', { yearsWorked: 6, education: 'general_secondary', monthlyGross: 6000, unusedDays: 10 }],
  ['calculate_notice_period', { contract: 'permanent', startedOn: '2024-01-01', deliveredOn: '2026-12-11' }],
  ['calculate_severance', { type: 'redundancy', monthlyGross: 8000, yearsWithEmployer: 5 }],
  ['calculate_overtime', { monthlyGross: 6000, month: 11, hours50: 10, nightHours: 8 }],
  ['adjust_pay_for_inflation', { monthlyGross: 6000, sinceYear: 2020 }],
];

for (const [name, args] of ENTITLEMENT_CALLS) {
  test(`tools/call ${name} response stays within context budget`, async () => {
    const { bytes, json } = await mcpPost({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name, arguments: args } });
    assert.ok(json.result && !json.result.isError, `${name} returned error`);
    assert.ok(
      bytes <= BUDGETS.maxEntitlementCallBytes,
      `${name} response ${bytes} B exceeds budget ${BUDGETS.maxEntitlementCallBytes} B`,
    );
  });
}

test('combined canonical 4-tool wire total stays within 48,000 B context budget', async () => {
  let totalBytes = 0;
  for (const tc of BUDGETS.toolCalls) {
    const { bytes, json } = await mcpPost({
      jsonrpc: '2.0',
      id: 10,
      method: 'tools/call',
      params: { name: tc.name, arguments: tc.args },
    });
    assert.ok(json.result && !json.result.isError, `${tc.name} returned error`);
    totalBytes += bytes;
  }
  assert.ok(
    totalBytes <= BUDGETS.maxTotalToolCallBytes,
    `combined canonical 4-tool wire total ${totalBytes} B exceeds budget ${BUDGETS.maxTotalToolCallBytes} B`,
  );
});
