// Publishes server.json to the Official MCP Registry.
// Domain proof: a fresh Ed25519 key goes into the "v=MCPv1" TXT record of the apex domain.
// No other DNS record is touched and the private key never leaves memory.
// Needs CLOUDFLARE_API_TOKEN with DNS edit rights. Behind a proxy, also set NODE_USE_ENV_PROXY=1.
// Usage: node scripts/publish-registry.mjs [--dry-run]
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const DOMAIN = 'widelkiplacowe.pl';
const REGISTRY = 'https://registry.modelcontextprotocol.io/v0';
const CF = 'https://api.cloudflare.com/client/v4';
const dryRun = process.argv.includes('--dry-run');
const server = JSON.parse(readFileSync(new URL('../server.json', import.meta.url), 'utf8'));

async function json(url, init = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${url}: ${res.status} ${text.slice(0, 500)}`);
  return JSON.parse(text);
}

const live = await json(`https://mcp.${DOMAIN}/health`);
if (live.version !== server.version) throw new Error(`Live server is ${live.version}, server.json is ${server.version}. Deploy first.`);

const listed = await json(`${REGISTRY}/servers?search=${encodeURIComponent(server.name)}&version=latest`);
const latest = listed.servers.find((entry) => entry.server.name === server.name)?.server.version;
console.log(`Registry: ${latest ?? 'none'}, server.json: ${server.version}`);
if (latest === server.version) process.exit(0);

const cf = { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' };
const zone = (await json(`${CF}/zones?name=${DOMAIN}`, { headers: cf })).result[0].id;
const records = (await json(`${CF}/zones/${zone}/dns_records?type=TXT&name=${DOMAIN}&per_page=100`, { headers: cf })).result
  .filter((record) => record.content.replaceAll('"', '').startsWith('v=MCPv1;'));
if (records.length !== 1) throw new Error(`Expected one v=MCPv1 TXT record, found ${records.length}.`);
if (dryRun) {
  console.log('Dry run: nothing changed.');
  process.exit(0);
}

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const raw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
await json(`${CF}/zones/${zone}/dns_records/${records[0].id}`, {
  method: 'PATCH', headers: cf, body: JSON.stringify({ content: `"v=MCPv1; k=ed25519; p=${raw}"` }),
});
console.log('TXT record updated. Waiting for the registry to see it (up to 8 minutes).');

let token;
for (let attempt = 1; !token; attempt += 1) {
  await sleep(20_000);
  const timestamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const signedTimestamp = sign(null, Buffer.from(timestamp), privateKey).toString('hex');
  try {
    token = (await json(`${REGISTRY}/auth/dns`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain: DOMAIN, timestamp, signed_timestamp: signedTimestamp }),
    })).registry_token;
  } catch (error) {
    if (attempt >= 24) throw error;
  }
}

const published = await json(`${REGISTRY}/publish`, {
  method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(server),
});
console.log(`Published ${published.server.name} ${published.server.version}`);
