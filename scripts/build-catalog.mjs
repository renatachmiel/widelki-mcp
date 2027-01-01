// Fills catalog/ templates with the current rate year, version and figures computed by the server's own tools.
// Output: dist/catalog/claude.md and dist/catalog/widelki-placowe-chatgpt-<version>.zip
// Usage: npm run catalog
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

// Shared modules use extensionless TypeScript imports and JSON without import attributes.
registerHooks({
  resolve: (specifier, context, next) =>
    next(/^\.\.?\//.test(specifier) && !/\.[a-z0-9]+$/i.test(specifier) ? `${specifier}.ts` : specifier, context),
  load: (url, context, next) =>
    next(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context),
});

const { callMcpTool } = await import('../mcp/src/tools.ts');
const { getCurrentRatesYear, fmtInt, fmtNum } = await import('../mcp/src/envelope.ts');
const root = new URL('../', import.meta.url);
const catalog = new URL('catalog/', root);

function call(name, args) {
  const result = callMcpTool(name, args);
  if (result.isError) throw new Error(`${name}: ${result.content[0].text}`);
  return result.structuredContent.data;
}

function values() {
  const year = getCurrentRatesYear();
  const nurse = call('get_occupation_salary', { code: '222', region: 'warszawa' });
  const net = call('calculate_net_pay', { amount: 10000 });
  const compare = call('compare_contracts', { gross: 15000, b2bRate: 20000 });
  const sick = call('calculate_sick_pay', { monthlyGross: 6000, sickDays: 10 });
  const notice = call('calculate_notice_period', { contract: 'permanent', startedOn: `${year - 3}-01-01`, deliveredOn: `${year}-01-11` });
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return {
    YEAR: year,
    'YEAR-3': year - 3,
    VERSION: JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).version,
    'nurse.median': fmtInt(nurse.decilesIndexed.d5_median),
    'nurse.low': fmtInt(nurse.bandEstimate.lowGross),
    'nurse.high': fmtInt(nurse.bandEstimate.highGross),
    'net.takeHome': fmtInt(net.net),
    'net.employerCost': fmtInt(net.employerCostAvgMonthly),
    'compare.employment': fmtInt(compare.uop.netAvgMonthly),
    'compare.b2b': fmtInt(compare.b2b.offeredComparison.netInPocketAvgMonthly),
    'compare.breakEven': fmtInt(compare.b2b.breakEvenInvoiceNet),
    'sick.takeHome': fmtInt(sick.takeHomeForMonth),
    'sick.fullMonth': fmtInt(sick.takeHomeWithoutSickLeave),
    'sick.perDay': fmtNum(sick.dailySickPay),
    'notice.lastDay': day.format(new Date(`${notice.contractEndsOn}T00:00:00Z`)),
  };
}

// Returns { 'claude.md': Buffer, 'chatgpt/plugin.json': Buffer, … } with every placeholder filled.
export function renderCatalog() {
  const known = values();
  const fill = (text) => text.replace(/\{\{([^}]+)\}\}/g, (_, key) => {
    if (!(key in known)) throw new Error(`Unknown placeholder {{${key}}}`);
    return String(known[key]);
  });
  known.RELEASE_NOTES = fill(readFileSync(new URL('release-notes.txt', catalog), 'utf8').trim());
  const dir = fileURLToPath(catalog);
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      const body = readFileSync(path);
      return [relative(dir, path).replaceAll('\\', '/'), entry.name.endsWith('.png') ? body : Buffer.from(fill(body.toString('utf8')))];
    })
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(files);
}

function zip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, body] of files) {
    const path = Buffer.from(name);
    const packed = deflateRawSync(body);
    const meta = Buffer.alloc(26);
    meta.writeUInt16LE(20, 0); // version needed
    meta.writeUInt16LE(0x0800, 2); // UTF-8 names
    meta.writeUInt16LE(8, 4); // deflate
    meta.writeUInt16LE(0x0021, 8); // 1980-01-01, so the same input gives the same file
    meta.writeUInt32LE(crc32(body), 10);
    meta.writeUInt32LE(packed.length, 14);
    meta.writeUInt32LE(body.length, 18);
    meta.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), meta, path, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), meta, tail, path);
    offset += 30 + path.length + packed.length;
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, index, end]);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = renderCatalog();
  const out = new URL('dist/catalog/', root);
  const version = JSON.parse(files['chatgpt/plugin.json']).version;
  const archive = `widelki-placowe-chatgpt-${version}.zip`;
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL('claude.md', out), files['claude.md']);
  writeFileSync(new URL(archive, out), zip(Object.entries(files)
    .filter(([name]) => name.startsWith('chatgpt/'))
    .map(([name, body]) => [name.slice('chatgpt/'.length), body])));
  console.log(`dist/catalog/claude.md\ndist/catalog/${archive}`);
}
