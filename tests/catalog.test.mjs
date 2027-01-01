import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32, inflateRawSync } from 'node:zlib';
import { renderCatalog } from '../scripts/build-catalog.mjs';

const { getCurrentRatesYear } = await import('../mcp/src/envelope.ts');
const { TOOLS } = await import('../mcp/src/tools.ts');
const { SERVER_INSTRUCTIONS } = await import('../mcp/src/instructions.ts');
const rootDir = fileURLToPath(new URL('../', import.meta.url));
const buildCatalogScript = fileURLToPath(new URL('../scripts/build-catalog.mjs', import.meta.url));
const year = getCurrentRatesYear();
const files = renderCatalog();
const claude = files['claude.md'].toString('utf8');
const pluginText = files['chatgpt/plugin.json'].toString('utf8');
const plugin = JSON.parse(pluginText);

function parseZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  assert.ok(eocd >= 0, 'missing ZIP end-of-central-directory record');
  const entryCount = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  assert.equal(cdOffset + cdSize, eocd, 'central directory size mismatch');

  const entries = [];
  let pos = cdOffset;
  for (let i = 0; i < entryCount; i++) {
    assert.equal(buf.readUInt32LE(pos), 0x02014b50, 'invalid central directory signature');
    const method = buf.readUInt16LE(pos + 10);
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    assert.equal(buf.readUInt32LE(localOffset), 0x04034b50, `invalid local file header for ${name}`);
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const localName = buf.subarray(localOffset + 30, localOffset + 30 + localNameLen).toString('utf8');
    assert.equal(localName, name, `local file header name mismatch for ${name}`);

    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compressedSize);
    assert.equal(method, 8, `${name} should use deflate compression`);
    const data = inflateRawSync(compressed);
    assert.equal(data.length, uncompressedSize, `${name} uncompressed length mismatch`);
    assert.equal(crc32(data), expectedCrc, `${name} CRC-32 mismatch`);
    entries.push({ name, data });
  }
  assert.equal(pos, cdOffset + cdSize, 'unexpected trailing bytes in central directory');
  return entries;
}

test('directory texts name only the current rate year', () => {
  for (const [name, body] of Object.entries(files)) {
    if (name.endsWith('.png')) continue;
    const text = body.toString('utf8');
    assert.doesNotMatch(text, /\{\{/, `${name} has an unfilled placeholder`);
    assert.doesNotMatch(text, new RegExp(`\\b${year - 1}\\b`), `${name} names last year`);
  }
  assert.match(claude, new RegExp(`under ${year} rules`));
  assert.match(pluginText, new RegExp(`under ${year} tax`));
});

test('tool titles and default years follow the current rate year', () => {
  for (const tool of TOOLS) {
    assert.doesNotMatch(tool.title, new RegExp(`\\b${year - 1}\\b`), tool.name);
    const property = tool.inputSchema.properties.year;
    if (property) {
      assert.equal(property.default, year, tool.name);
      assert.ok(property.enum.includes(year), tool.name);
    }
  }
  assert.ok(SERVER_INSTRUCTIONS.includes(`default to \`${year}\``));
});

test('directory texts fit the form limits and cover existing tools', () => {
  const section = (title) => claude.split(`## ${title}\n`)[1].split('\n## ')[0].trim();
  assert.ok(section('Description').length <= 2000, 'Claude description is over 2,000 characters');
  assert.ok(section('Basics: One-liner').length <= 80);
  const names = new Set(TOOLS.map(({ name }) => name));
  const { positive, negative } = plugin.extensions['com.openai'].review.test_cases;
  assert.equal(positive.length, 5);
  assert.equal(negative.length, 3);
  for (const testCase of positive) {
    for (const tool of testCase.tools_triggered.split(', ')) assert.ok(names.has(tool), tool);
  }
});

test('catalog CLI writes claude.md and a deterministic, valid ChatGPT ZIP archive', () => {
  const claudeOut = new URL('../dist/catalog/claude.md', import.meta.url);
  const archiveName = `widelki-placowe-chatgpt-${plugin.version}.zip`;
  const zipOut = new URL(`../dist/catalog/${archiveName}`, import.meta.url);

  const stdout1 = execFileSync(process.execPath, [buildCatalogScript], { cwd: rootDir, encoding: 'utf8' });
  assert.equal(stdout1.trim(), `dist/catalog/claude.md\ndist/catalog/${archiveName}`);
  assert.ok(existsSync(claudeOut), 'dist/catalog/claude.md was not created');
  assert.ok(existsSync(zipOut), `dist/catalog/${archiveName} was not created`);

  const claudeBytes1 = readFileSync(claudeOut);
  const zipBytes1 = readFileSync(zipOut);
  assert.ok(claudeBytes1.equals(files['claude.md']), 'dist/catalog/claude.md differs from renderCatalog()');

  const stdout2 = execFileSync(process.execPath, [buildCatalogScript], { cwd: rootDir, encoding: 'utf8' });
  assert.equal(stdout2, stdout1);
  const claudeBytes2 = readFileSync(claudeOut);
  const zipBytes2 = readFileSync(zipOut);
  assert.ok(claudeBytes2.equals(claudeBytes1), 'claude.md is not byte-identical across runs');
  assert.ok(zipBytes2.equals(zipBytes1), 'ChatGPT ZIP archive is not byte-identical across runs');

  const entries = parseZip(zipBytes1);
  const entryNames = entries.map(({ name }) => name);
  const codeUnitSort = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  assert.deepEqual(entryNames, [...entryNames].sort(codeUnitSort), 'ZIP entries are not in lexicographic order');

  const expectedNames = Object.keys(files)
    .filter((name) => name.startsWith('chatgpt/'))
    .map((name) => name.slice('chatgpt/'.length));
  assert.deepEqual(entryNames, expectedNames, 'ZIP entries do not match chatgpt/ catalog files');
  assert.ok(entries.length > 0, 'ZIP archive is empty');

  for (const { name, data } of entries) {
    assert.ok(data.equals(files[`chatgpt/${name}`]), `ZIP payload mismatch for ${name}`);
  }
});
