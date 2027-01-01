import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

let trackedUrlCalls = 0;
let trackUrlCalls = false;
const OriginalURL = globalThis.URL;
globalThis.URL = new Proxy(OriginalURL, {
  construct(target, args, newTarget) {
    if (trackUrlCalls) trackedUrlCalls++;
    return Reflect.construct(target, args, newTarget);
  },
});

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
      const target = 'export function norm(raw: string): string {';
      assert.ok(source.includes(target), 'Expected norm signature in mcp/src/occupations.ts');
      const instrumented = source.replace(
        target,
        `${target}\n  __normCalls++;`,
      ) + `
let __normCalls = 0;
export const __startupTestInternals = {
  getNormCalls: () => __normCalls,
  resetNormCalls: () => { __normCalls = 0; },
  getCacheState: () => ({
    gusUrlCacheSize: gusUrlByCode.size,
    phraseIndexBuilt: cachedPhraseIndex !== null,
    regionIndexBuilt: cachedRegionIndex !== null,
    foreignPlacesBuilt: cachedForeignPlacesAny !== null,
    polishPhraseIndexBuilt: cachedPolishPhraseIndex !== null,
    fuzzyCandidatesBuilt: cachedFuzzyCandidates !== null,
    knownAliasSlugsBuilt: cachedKnownAliasSlugs !== null,
    nationalMedianSourceBuilt: cachedNationalMedianSource !== null,
  }),
};
`;
      return { ...result, source: instrumented };
    }
    return nextLoad(url, context);
  },
});

const { withUtm } = await import('../mcp/src/envelope.ts');

trackUrlCalls = true;
const {
  searchOccupations,
  getOccupationSalaries,
  __startupTestInternals,
} = await import('../mcp/src/occupations.ts');
trackUrlCalls = false;

const importUrlCalls = trackedUrlCalls;
const importNormCalls = __startupTestInternals.getNormCalls();
const initialCacheState = __startupTestInternals.getCacheState();

test('importing mcp/src/occupations.ts performs zero eager new URL() or norm() calls and builds no search indexes', () => {
  assert.equal(importUrlCalls, 0, 'Expected zero new URL() calls during occupations.ts import');
  assert.equal(importNormCalls, 0, 'Expected zero norm() calls during occupations.ts import');
  assert.deepEqual(initialCacheState, {
    gusUrlCacheSize: 0,
    phraseIndexBuilt: false,
    regionIndexBuilt: false,
    foreignPlacesBuilt: false,
    polishPhraseIndexBuilt: false,
    fuzzyCandidatesBuilt: false,
    knownAliasSlugsBuilt: false,
    nationalMedianSourceBuilt: false,
  });
});

test('occupation indexes and GUS URLs initialize lazily on first use with reduced norm() work', () => {
  // Known role slug salary lookup should not build search indexes or GUS URL cache.
  const roleRes = getOccupationSalaries({ slug: 'programista' });
  assert.equal(roleRes.data.roleSlug, 'programista');
  assert.deepEqual(__startupTestInternals.getCacheState(), {
    gusUrlCacheSize: 0,
    phraseIndexBuilt: false,
    regionIndexBuilt: false,
    foreignPlacesBuilt: false,
    polishPhraseIndexBuilt: false,
    fuzzyCandidatesBuilt: false,
    knownAliasSlugsBuilt: false,
    nationalMedianSourceBuilt: false,
  });

  // GUS code lookup caches only the requested code and matches withUtm() byte-for-byte.
  const codeRes = getOccupationSalaries({ code: '251' });
  assert.equal(codeRes.data.code, '251');
  assert.equal(
    codeRes.url,
    withUtm(`/widelki-dla-stanowiska/?q=${encodeURIComponent(String(codeRes.data.groupName))}`),
  );
  assert.equal(__startupTestInternals.getCacheState().gusUrlCacheSize, 1);
  assert.equal(__startupTestInternals.getCacheState().phraseIndexBuilt, false);

  // First search with an explicit city builds phrase and region indexes, but skips Polish phrase, fuzzy, and alias-slug caches.
  __startupTestInternals.resetNormCalls();
  const searchWarsaw = searchOccupations({ query: 'software engineer Warsaw' });
  const firstBuildNormCalls = __startupTestInternals.getNormCalls();
  assert.equal(searchWarsaw.data.matches[0]?.roleSlug, 'programista');
  assert.equal(searchWarsaw.data.detectedContext.region, 'warszawa');
  assert.ok(
    firstBuildNormCalls > 0 && firstBuildNormCalls < 2500,
    `Expected lazy index build to run far fewer than 5,313 norm() calls, got ${firstBuildNormCalls}`,
  );
  assert.deepEqual(__startupTestInternals.getCacheState(), {
    gusUrlCacheSize: 1 + searchWarsaw.data.matches[0].relatedCodes.length,
    phraseIndexBuilt: true,
    regionIndexBuilt: true,
    foreignPlacesBuilt: true,
    polishPhraseIndexBuilt: false,
    fuzzyCandidatesBuilt: false,
    knownAliasSlugsBuilt: false,
    nationalMedianSourceBuilt: false,
  });

  // Nationwide Polish title search triggers lazy Polish phrase index without building fuzzy or alias-slug caches.
  const searchPolish = searchOccupations({ query: 'programista' });
  assert.equal(searchPolish.data.matches[0]?.roleSlug, 'programista');
  assert.equal(__startupTestInternals.getCacheState().polishPhraseIndexBuilt, true);
  assert.equal(__startupTestInternals.getCacheState().fuzzyCandidatesBuilt, false);
  assert.equal(__startupTestInternals.getCacheState().knownAliasSlugsBuilt, false);

  // Typo search triggers lazy fuzzy candidate index.
  const searchFuzzy = searchOccupations({ query: 'programistx' });
  assert.ok(searchFuzzy.data.matches.length > 0);
  assert.equal(__startupTestInternals.getCacheState().fuzzyCandidatesBuilt, true);
  assert.equal(__startupTestInternals.getCacheState().knownAliasSlugsBuilt, false);

  // Unknown slug triggers suggestSlug and lazy KNOWN_ALIAS_SLUGS without calling norm() on phrase candidates.
  __startupTestInternals.resetNormCalls();
  assert.throws(
    () => getOccupationSalaries({ slug: 'programistx' }),
    /Did you mean "programista"\?/,
  );
  const suggestSlugNormCalls = __startupTestInternals.getNormCalls();
  assert.equal(__startupTestInternals.getCacheState().knownAliasSlugsBuilt, true);
  assert.equal(suggestSlugNormCalls, 1, 'Expected KNOWN_ALIAS_SLUGS build to skip NFD norm() on normalized phrases');
});
