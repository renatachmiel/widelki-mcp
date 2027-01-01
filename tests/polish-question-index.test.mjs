import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Instrument mcp/src/occupations.ts in memory for this test process so we can verify
// exact parity against linear scanning and assert isPolishQuestion call counts without
// adding test-only exports to production code.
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
    if (url.endsWith('/mcp/src/occupations.ts')) {
      const result = nextLoad(url, context);
      const source = typeof result.source === 'string'
        ? result.source
        : Buffer.from(result.source).toString('utf8');
      const target = 'function isPolishQuestion(query: string, qNorm?: string): boolean {';
      assert.ok(source.includes(target), 'Expected isPolishQuestion signature in mcp/src/occupations.ts');
      const instrumented = source.replace(
        target,
        `${target}\n  __isPolishQuestionCalls++;`,
      ) + `
let __isPolishQuestionCalls = 0;
export const __testInternals = {
  getIsPolishQuestionCalls: () => __isPolishQuestionCalls,
  resetIsPolishQuestionCalls: () => { __isPolishQuestionCalls = 0; },
  isPolishQuestion,
  hasWord,
  getPolishPhraseIndex,
  getLinearPolishOccupationPhrases: () => [...new Set(
    getPhraseIndex().phraseCandidates
      .filter((cand) => !cand.addedEnglish
        && !cand.phrase.split(/[\\s/&-]+/).filter(Boolean).every((w) => ENGLISH_ALIAS_WORDS.has(w)))
      .map(({ phrase }) => phrase),
  )],
};
`;
      return { ...result, source: instrumented };
    }
    return nextLoad(url, context);
  },
});

const { norm, searchOccupations, __testInternals } = await import('../mcp/src/occupations.ts');
const {
  getIsPolishQuestionCalls,
  resetIsPolishQuestionCalls,
  isPolishQuestion,
  hasWord,
  getPolishPhraseIndex,
  getLinearPolishOccupationPhrases,
} = __testInternals;
const {
  byFirstToken: POLISH_PHRASES_BY_FIRST_TOKEN,
  fallback: POLISH_PHRASE_FALLBACK,
} = getPolishPhraseIndex();
const LINEAR_POLISH_OCCUPATION_PHRASES = getLinearPolishOccupationPhrases();

function linearIsPolishQuestion(query) {
  if (/[ąćęłńóśźż]/i.test(query)) return true;
  const qNorm = norm(query);
  if (/\b(?:ile|zarabia\w*|zarobk\w*|pensj\w*|wynagrodzen\w*|widelk\w*|stawk\w*|miejsce pracy|w|we|na|czy|albo|lub|oraz|firma|pracodawca|kraj|wojewodztw\w*|brutto|netto|sredni\w*|median[aye])\b/.test(qNorm)) {
    return true;
  }
  if (/\b(?:in|for|or|and|salary|salaries|pay|earnings|wages?|compensation|work location|city|country)\b/.test(qNorm)) {
    return false;
  }
  return LINEAR_POLISH_OCCUPATION_PHRASES.some((phrase) => hasWord(qNorm, phrase));
}

test('POLISH_PHRASES_BY_FIRST_TOKEN indexes all unique Polish occupation phrases cleanly', () => {
  let indexedCount = POLISH_PHRASE_FALLBACK.length;
  for (const bucket of POLISH_PHRASES_BY_FIRST_TOKEN.values()) {
    indexedCount += bucket.length;
  }
  assert.equal(indexedCount, LINEAR_POLISH_OCCUPATION_PHRASES.length);
  assert.ok(POLISH_PHRASES_BY_FIRST_TOKEN.size > 500, 'Expected hundreds of first-token buckets');
});

test('indexed isPolishQuestion matches linear hasWord scanning across diverse and edge-case queries', () => {
  const queries = [
    // English queries
    'software engineer',
    'senior java developer',
    'accountant',
    'data analyst',
    'product manager',
    'frontend developer',
    'software engineer salary',
    'nurse in Poland',
    'software/engineer',
    'senior-java-developer',
    'c++',
    'c#',
    '.net developer',
    // GUS codes
    '251',
    '221',
    '331',
    '2512',
    // Polish diacritic and keyword queries
    'księgowa',
    'pielęgniarka',
    'ile zarabia programista',
    'wynagrodzenie lekarz',
    'programista w Warszawie',
    // Non-diacritic Polish occupation queries
    'programista',
    'lekarz',
    'ksiegowy',
    'analityk biznesowy',
    'kierowca ciezarowki',
    'spawacz',
    // Punctuation-separated queries (slashes, hyphens, dots)
    'programista/analityk',
    'analityk/programista',
    'lekarz-dentysta',
    'ksiegowy.audytor',
    'foo/programista',
    'bar-lekarz',
    'test.ksiegowy',
    // Repeated tokens
    'software software software engineer',
    'programista programista programista',
    '251 251 251',
    // Unresolved-location queries
    'programista Zakopane',
    'software engineer Zakopane',
    'programista Zakopane Polska',
    'software engineer Zakopane Poland',
    'accountant Hel',
    'lekarz Hel',
    // Empty / punctuation-only / non-matching
    '',
    '   ',
    '---',
    '+/#.&',
    'xyzzy',
    'xyzzy/quux-baz.123',
  ];

  for (const query of queries) {
    const expected = linearIsPolishQuestion(query);
    assert.equal(isPolishQuestion(query), expected, `without qNorm: ${JSON.stringify(query)}`);
    assert.equal(isPolishQuestion(query, norm(query)), expected, `with qNorm: ${JSON.stringify(query)}`);
  }

  // Exhaustive parity check over every single Polish occupation phrase directly and with punctuation boundaries.
  for (const phrase of LINEAR_POLISH_OCCUPATION_PHRASES) {
    for (const variant of [phrase, `foo/${phrase}`, `${phrase}-bar`, `x.${phrase}.y`]) {
      const expected = linearIsPolishQuestion(variant);
      const actual = isPolishQuestion(variant, norm(variant));
      assert.equal(actual, expected, `parity mismatch on ${JSON.stringify(variant)}`);
    }
  }
});

test('searchOccupations evaluates isPolishQuestion at most once and preserves Polish/English copy', () => {
  const cases = [
    // Unresolved location (ambiguous) — previously called isPolishQuestion twice via workLocationQuestion
    {
      query: 'programista Zakopane',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: true,
      intent: 'clarify_region',
    },
    {
      query: 'software engineer Zakopane',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: false,
      intent: 'clarify_region',
    },
    // Unresolved location (declared domestic)
    {
      query: 'programista w Zakopanem, Polska',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: true,
      intent: 'unsupported_geography',
    },
    {
      query: 'software engineer in Zakopane, Poland',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: false,
      intent: 'unsupported_geography',
    },
    // Nationwide GUS matches
    {
      query: 'software engineer',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: false,
    },
    {
      query: 'senior java developer',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: false,
    },
    {
      query: 'accountant',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: false,
    },
    {
      query: '251',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: false,
    },
    {
      query: 'programista/analityk',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: true,
    },
    {
      query: 'lekarz-dentysta',
      maxCalls: 1,
      exactCalls: 1,
      expectPolish: true,
    },
    // Paths that should not call isPolishQuestion at all
    {
      query: 'software engineer Warsaw',
      maxCalls: 0,
      exactCalls: 0,
    },
    {
      query: 'programista Kraków',
      maxCalls: 0,
      exactCalls: 0,
    },
    {
      query: 'software engineer Berlin',
      maxCalls: 0,
      exactCalls: 0,
      intent: 'unsupported_geography',
    },
    {
      query: 'policjant',
      maxCalls: 0,
      exactCalls: 0,
    },
  ];

  for (const tc of cases) {
    resetIsPolishQuestionCalls();
    const res = searchOccupations({ query: tc.query });
    const calls = getIsPolishQuestionCalls();
    assert.ok(calls <= tc.maxCalls, `${tc.query}: expected <= ${tc.maxCalls} calls, got ${calls}`);
    assert.equal(calls, tc.exactCalls, `${tc.query}: expected ${tc.exactCalls} calls, got ${calls}`);
    if (tc.intent) {
      assert.equal(res.data.intent, tc.intent, tc.query);
    }
    if (tc.expectPolish === true) {
      assert.match(
        res.explanation,
        /(Zakres danych: Polska, dane ogólnokrajowe\.|Jakie miasto i kraj|Miejsce pracy jest w Polsce)/,
        tc.query,
      );
    } else if (tc.expectPolish === false) {
      assert.match(
        res.explanation,
        /(Geographic scope: Poland, nationwide data\.|Which city and country|The work location is in Poland)/,
        tc.query,
      );
    }
  }
});

test('workLocationQuestion accepts precomputed polish boolean instead of calling isPolishQuestion', () => {
  const src = fs.readFileSync(new URL('../mcp/src/occupations.ts', import.meta.url), 'utf8');
  const fnMatch = src.match(/function workLocationQuestion\(([^)]+)\)[^{]*\{([\s\S]*?)\n\}/);
  assert.ok(fnMatch, 'Expected workLocationQuestion in mcp/src/occupations.ts');
  assert.match(fnMatch[1], /\bpolish\s*:\s*boolean\b/);
  assert.doesNotMatch(fnMatch[2], /\bisPolishQuestion\b/);
});
