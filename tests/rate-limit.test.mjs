import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Same resolution as tests/mcp.test.mjs: extensionless TypeScript imports and JSON modules.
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
    if (url.endsWith('.json')) return nextLoad(url, { ...context, importAttributes: { type: 'json' } });
    return nextLoad(url, context);
  },
});

const { default: worker } = await import('../mcp/src/index.ts');

test('rate limit counts each message of a JSON-RPC batch', async () => {
  let allowed = 0;
  // A limiter that allows exactly 60 units a minute per key, like the production binding.
  const limiter = { async limit() { allowed += 1; return { success: allowed <= 60 }; } };
  const batch = Array.from({ length: 20 }, (_, i) => ({
    jsonrpc: '2.0', id: i, method: 'tools/call',
    params: { name: 'calculate_net_pay', arguments: { amount: 8000 + i, mode: 'gross' } },
  }));
  let toolCalls = 0;
  for (let r = 0; r < 60; r++) {
    const res = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.9' },
      body: JSON.stringify(batch),
    }), { LIMITER: limiter });
    if (res.status === 200) toolCalls += (await res.json()).length;
  }
  assert.equal(toolCalls, 60,
    `the limit is 60 requests a minute per IP; one IP got ${toolCalls} calls answered`);
});

test('rate limit groups IPv6 clients by /64 and keeps IPv4 addresses apart', async () => {
  const keyFor = async (ip) => {
    let used;
    await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }), { LIMITER: { async limit({ key }) { used = key; return { success: true }; } } });
    return used;
  };
  const key = await keyFor('2001:db8:1:2::1');
  assert.equal(await keyFor('2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd'), key);
  assert.notEqual(await keyFor('2001:db8:1:3::1'), key);
  assert.equal(await keyFor('2001:db8::1'), await keyFor('2001:db8:0:0:5::1'));
  assert.equal(await keyFor('198.51.100.9'), '198.51.100.9');
  assert.notEqual(await keyFor('198.51.100.9'), await keyFor('198.51.100.10'));
});
