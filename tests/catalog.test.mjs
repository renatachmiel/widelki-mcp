import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCatalog } from '../scripts/build-catalog.mjs';

const { getCurrentRatesYear } = await import('../mcp/src/envelope.ts');
const { TOOLS } = await import('../mcp/src/tools.ts');
const { SERVER_INSTRUCTIONS } = await import('../mcp/src/instructions.ts');
const year = getCurrentRatesYear();
const files = renderCatalog();
const claude = files['claude.md'].toString('utf8');
const pluginText = files['chatgpt/plugin.json'].toString('utf8');
const plugin = JSON.parse(pluginText);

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
