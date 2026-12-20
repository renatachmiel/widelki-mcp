import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';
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

test('batch rate-limit checks run concurrently via Promise.all', async () => {
  const delayMs = 20;
  let calls = 0;
  let inFlight = 0;
  let maxInFlight = 0;
  const limiter = {
    async limit({ key }) {
      assert.equal(key, '198.51.100.10');
      calls += 1;
      inFlight += 1;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      inFlight -= 1;
      return { success: true };
    },
  };
  const batch = Array.from({ length: 20 }, (_, i) => ({
    jsonrpc: '2.0', id: i + 1, method: 'tools/call',
    params: { name: 'calculate_net_pay', arguments: { amount: 8000 + i, mode: 'gross' } },
  }));

  const start = performance.now();
  const res = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.10' },
    body: JSON.stringify(batch),
  }), { LIMITER: limiter });
  const elapsedMs = performance.now() - start;

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.length, 20);
  assert.equal(calls, 20);
  assert.equal(maxInFlight, 20, `expected 20 concurrent checks, saw ${maxInFlight}`);
  assert.ok(
    elapsedMs < (batch.length * delayMs) / 2,
    `expected parallel completion well below sequential ${batch.length * delayMs} ms, took ${elapsedMs.toFixed(2)} ms`,
  );
});

test('batch returns HTTP 429 when any concurrent rate-limit check fails', async () => {
  let calls = 0;
  let inFlight = 0;
  let maxInFlight = 0;
  const limiter = {
    async limit() {
      const unit = ++calls;
      inFlight += 1;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      await new Promise((resolve) => setTimeout(resolve, 10));
      inFlight -= 1;
      return { success: unit <= 10 };
    },
  };
  const batch = Array.from({ length: 20 }, (_, i) => ({
    jsonrpc: '2.0', id: i + 1, method: 'tools/call',
    params: { name: 'calculate_net_pay', arguments: { amount: 8000 + i, mode: 'gross' } },
  }));

  const res = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.11' },
    body: JSON.stringify(batch),
  }), { LIMITER: limiter });

  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '60');
  const body = await res.json();
  assert.equal(body.error?.code, -32000);
  assert.equal(calls, 20);
  assert.equal(maxInFlight, 20);
});

test('batch returns HTTP 503 when a rate-limit promise rejects', async () => {
  let calls = 0;
  const limiter = {
    async limit() {
      const unit = ++calls;
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (unit === 7) {
        throw new Error('simulated limiter outage');
      }
      return { success: true };
    },
  };
  const batch = Array.from({ length: 20 }, (_, i) => ({
    jsonrpc: '2.0', id: i + 1, method: 'tools/call',
    params: { name: 'calculate_net_pay', arguments: { amount: 8000 + i, mode: 'gross' } },
  }));

  const res = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.12' },
    body: JSON.stringify(batch),
  }), { LIMITER: limiter });

  assert.equal(res.status, 503);
  const raw = await res.text();
  assert.doesNotMatch(raw, /simulated limiter outage/);
  const body = JSON.parse(raw);
  assert.equal(body.error?.code, -32603);
});
