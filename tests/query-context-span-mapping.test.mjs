import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Instrument mcp/src/occupations.ts in memory to verify rawSpansForMatches parity
// and assert call counts for rawSpansForMatches, matchedLocations, and norm without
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

      const rawSpansTarget = '): { start: number; end: number }[] | null {\n  if (matches.length === 0) return [];';
      const matchedLocsTarget = 'function matchedLocations(query: string) {';
      const normTarget = 'export function norm(raw: string): string {';

      assert.ok(source.includes(rawSpansTarget), 'Expected rawSpansForMatches empty-matches guard in mcp/src/occupations.ts');
      assert.ok(source.includes(matchedLocsTarget), 'Expected matchedLocations in mcp/src/occupations.ts');
      assert.ok(source.includes(normTarget), 'Expected norm in mcp/src/occupations.ts');

      const instrumented = source
        .replace(rawSpansTarget, '): { start: number; end: number }[] | null {\n  __rawSpansCalls++;\n  if (matches.length === 0) return [];')
        .replace(matchedLocsTarget, `${matchedLocsTarget}\n  __matchedLocationsCalls++;`)
        .replace(normTarget, `${normTarget}\n  __normCalls++;`) + `
let __rawSpansCalls = 0;
let __matchedLocationsCalls = 0;
let __normCalls = 0;
export const __testInternals = {
  resetCounts: () => {
    __rawSpansCalls = 0;
    __matchedLocationsCalls = 0;
    __normCalls = 0;
  },
  getCounts: () => ({
    rawSpans: __rawSpansCalls,
    matchedLocations: __matchedLocationsCalls,
    norm: __normCalls,
  }),
  rawSpansForMatches,
  matchedLocations,
  unresolvedWorkPlaceSpans,
  unresolvedWorkPlaces,
};
`;
      return { ...result, source: instrumented };
    }
    return nextLoad(url, context);
  },
});

const { norm, searchOccupations, getOccupationSalaries, __testInternals } = await import('../mcp/src/occupations.ts');
const {
  resetCounts,
  getCounts,
  rawSpansForMatches,
  matchedLocations,
  unresolvedWorkPlaceSpans,
  unresolvedWorkPlaces,
} = __testInternals;

// Reference three-pass implementation for exact parity comparison.
function referenceRawSpansForMatches(rawQuery, normQuery, matches) {
  if (matches.length === 0) return [];
  if (!rawQuery) return null;
  const chars = [];
  for (let i = 0; i < rawQuery.length; i++) {
    const stripped = rawQuery[i]
      .toLowerCase()
      .replace(/ł/g, 'l')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!stripped) {
      if (chars.length) chars[chars.length - 1].end = i + 1;
      continue;
    }
    for (let k = 0; k < stripped.length; k++) {
      chars.push({ ch: stripped[k], start: i, end: i + 1 });
    }
  }
  for (let i = 0; i < chars.length; i++) {
    if (/[\u2010-\u2015\u2212]/.test(chars[i].ch)) {
      const prevAlnum = i > 0 && /[a-z0-9]/.test(chars[i - 1].ch);
      const nextAlnum = i + 1 < chars.length && /[a-z0-9]/.test(chars[i + 1].ch);
      chars[i].ch = prevAlnum && nextAlnum ? '-' : ' ';
    } else if (/[^a-z0-9+#.&/ -]/.test(chars[i].ch)) {
      chars[i].ch = ' ';
    }
  }
  let out = '';
  const normStarts = [];
  const normEnds = [];
  let pendingSpace = false;
  let pendingSpaceStart = 0;
  let pendingSpaceEnd = 0;
  for (let i = 0; i < chars.length; i++) {
    const { ch, start, end } = chars[i];
    if (ch === '.' && (i + 1 === chars.length || /\s/.test(chars[i + 1].ch))) continue;
    if (/\s/.test(ch)) {
      if (out.length > 0) {
        if (!pendingSpace) pendingSpaceStart = start;
        pendingSpace = true;
        pendingSpaceEnd = end;
      }
      continue;
    }
    if (pendingSpace) {
      out += ' ';
      normStarts.push(pendingSpaceStart);
      normEnds.push(pendingSpaceEnd);
      pendingSpace = false;
    }
    out += ch;
    normStarts.push(start);
    normEnds.push(end);
  }
  if (out !== normQuery) return null;
  return matches.map(({ index, phrase }) => ({
    start: normStarts[index],
    end: normEnds[index + phrase.length - 1],
  }));
}

test('rawSpansForMatches returns [] immediately for empty match arrays and null on normQuery mismatch', () => {
  assert.deepEqual(rawSpansForMatches('programista Warszawa', 'programista warszawa', []), []);
  assert.deepEqual(rawSpansForMatches('', '', []), []);
  assert.deepEqual(rawSpansForMatches('Warszawa', 'mismatch', []), []);
  assert.equal(rawSpansForMatches('', 'warszawa', [{ name: 'Warszawa', region: 'warszawa', phrase: 'warszawa', index: 0 }]), null);
  assert.equal(
    rawSpansForMatches('Warszawa', 'krakow', [{ name: 'Warszawa', region: 'warszawa', phrase: 'warszawa', index: 0 }]),
    null,
  );
});

test('rawSpansForMatches preserves exact parity with norm and reference mapper across diacritics, combining marks, dashes, and dots', () => {
  const cases = [
    // Polish diacritics (uppercase & lowercase)
    'programista Łódź, Kraków',
    'Księgowa w Świętokrzyskiem, Małopolskie',
    'Gdańsk, Poznań, Wrocław, Białystok, Żory, Źródła, Ćmielów, Ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ',
    // Decomposed NFD combining marks
    'Krakow\u0301, Lo\u0301dz\u0301',
    'programista e\u0301\u2013a w Warszawie',
    'a\u2013\u0301b Warszawa',
    '\u0301Warszawa, Krako\u0301w',
    'Warszawa \u0301 Krako\u0301w',
    // Unicode dashes (\u2010-\u2015, \u2212) between alnums, spaced, chained, and at edges
    'Kraków\u2013Łódź',
    'Łódź\u2014Kraków',
    'Warszawa \u2013 Kraków',
    'Warszawa \u2014 Gdańsk',
    'a\u2010b a\u2011b a\u2012b a\u2013b a\u2014b a\u2015b a\u2212b',
    'a\u2013\u2013b',
    '\u2013Warszawa\u2013',
    'a\u2013.b',
    'a\u2013. ',
    // Trailing dots, internal dots, repeated dots, dots with spaces/combining marks
    'programista .NET w woj. małopolskim, Warszawa.',
    'ul. Puławska, Warszawa.',
    'a.. b',
    'a.. ',
    'a.,b',
    '.a',
    ' .a',
    '. a',
    'a . b',
    'a.\u0301b',
    'a.\u0301 b',
    // Special kept symbols & punctuation
    'C++ / C# & R&D Warszawa, Kraków!',
    '   Warszawa,,,   Kraków;;;  ',
    // Non-ASCII / other Latin / surrogate pairs
    'München – Łódź, İstanbul 🚀 Warszawa',
  ];

  for (const raw of cases) {
    const normalized = norm(raw);
    // Test span mapping for every single character position and whole-string span
    const syntheticMatches = [];
    for (let i = 0; i < normalized.length; i++) {
      syntheticMatches.push({ name: 'ch', region: 'polska', phrase: normalized[i], index: i });
    }
    if (normalized.length > 0) {
      syntheticMatches.push({ name: 'full', region: 'polska', phrase: normalized, index: 0 });
    }
    const actual = rawSpansForMatches(raw, normalized, syntheticMatches);
    const expected = referenceRawSpansForMatches(raw, normalized, syntheticMatches);
    assert.deepEqual(actual, expected, `Span parity mismatch for ${JSON.stringify(raw)} (norm=${JSON.stringify(normalized)})`);
    assert.notEqual(actual, null, `Expected non-null spans for ${JSON.stringify(raw)}`);
  }
});

test('searchOccupations skips rawSpansForMatches on zero-location comparisons and avoids duplicate calls on comma-separated locations', () => {
  // Warm up lazy indexes before measuring call counts.
  searchOccupations({ query: 'programista Warszawa' });

  // 1. Zero-location comparison queries (including 94-char comparison query) -> 0 rawSpansForMatches calls
  const zeroLocationComparisons = [
    'porównanie programista czy analityk biznesowy',
    'programista vs analityk danych',
    'porównanie starszy programista oprogramowania oraz główny analityk systemów informatycznych w!',
  ];
  for (const query of zeroLocationComparisons) {
    resetCounts();
    const res = searchOccupations({ query });
    const counts = getCounts();
    assert.equal(counts.rawSpans, 0, `Expected 0 rawSpansForMatches calls for "${query}", got ${counts.rawSpans}`);
    assert.equal(counts.matchedLocations, 1, `Expected 1 matchedLocations call for "${query}", got ${counts.matchedLocations}`);
    assert.ok(Array.isArray(res.data.matches));
  }

  // 2. Comma-separated location queries -> at most 1 rawSpansForMatches call and 1 matchedLocations call
  const commaLocationQueries = [
    'księgowa Warszawa, Kraków',
    'programista Łódź, Wrocław',
    'lekarz Gdańsk, Poznań',
  ];
  for (const query of commaLocationQueries) {
    resetCounts();
    const res = searchOccupations({ query });
    const counts = getCounts();
    assert.ok(counts.rawSpans <= 1, `Expected <= 1 rawSpansForMatches calls for "${query}", got ${counts.rawSpans}`);
    assert.equal(counts.matchedLocations, 1, `Expected 1 matchedLocations call for "${query}", got ${counts.matchedLocations}`);
    assert.equal(res.data.intent, 'compare_locations', `Expected compare_locations intent for "${query}"`);
  }
});

test('unresolvedWorkPlaceSpans keeps two-argument signature backward-compatible and skips rawSpansForMatches when locations is empty', () => {
  const queries = [
    'programista w Zakopanem vs Krakowie',
    'programista Warszawa, Kraków',
    'programista czy analityk biznesowy',
    'programista Zakopane',
    'programista (Zakopane)',
  ];
  for (const query of queries) {
    const fullNorm = norm(query);
    const locations = matchedLocations(fullNorm);
    const withoutContext = unresolvedWorkPlaceSpans(query, true);
    const withContext = unresolvedWorkPlaceSpans(query, true, { fullNorm, locations });
    assert.deepEqual(withContext, withoutContext, `Context parity mismatch for "${query}"`);
  }

  // Zero-location comparison query directly into unresolvedWorkPlaceSpans
  const noLocQuery = 'programista czy analityk biznesowy';
  const noLocNorm = norm(noLocQuery);
  resetCounts();
  const spans = unresolvedWorkPlaceSpans(noLocQuery, true, { fullNorm: noLocNorm, locations: [] });
  const counts = getCounts();
  assert.deepEqual(spans, []);
  assert.equal(counts.rawSpans, 0, 'Expected 0 rawSpansForMatches calls when locations is empty');
  assert.equal(counts.matchedLocations, 0, 'Expected 0 matchedLocations calls when locations is provided');
});

test('get_occupation_salary reuses normalized region and locations when checking unresolvedWorkPlaces', () => {
  // Warm up lazy indexes.
  searchOccupations({ query: 'programista' });

  resetCounts();
  assert.throws(
    () => getOccupationSalaries({ code: '251', region: 'w Zakopanem' }),
    (err) => err instanceof Error && err.message === 'Could not resolve every work location. Use find_occupation to clarify the place before requesting pay.',
  );
  const counts = getCounts();
  assert.equal(counts.matchedLocations, 1, `Expected 1 matchedLocations call in resolveRegionSlug, got ${counts.matchedLocations}`);
  assert.equal(counts.rawSpans, 0, `Expected 0 rawSpansForMatches calls for invalid region without comparisons, got ${counts.rawSpans}`);

  // Also verify unresolvedWorkPlaces backward compatibility
  assert.deepEqual(unresolvedWorkPlaces('w Zakopanem'), ['Zakopanem']);
  assert.deepEqual(unresolvedWorkPlaces('w Zakopanem', { fullNorm: 'w zakopanem', locations: [] }), ['Zakopanem']);
});
