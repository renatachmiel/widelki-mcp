import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Shared modules use extensionless TypeScript imports and JSON without import attributes.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.\.?\//.test(specifier) && !/\.[a-z0-9]+$/i.test(specifier) && /\/(?:src|mcp)\//.test(context.parentURL ?? '')) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    return nextLoad(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context);
  },
});

const { default: worker } = await import('../mcp/src/index.ts');
const { TOOLS } = await import('../mcp/src/tools.ts');
const { ENTITLEMENT_PATHS } = await import('../mcp/src/entitlements.ts');
const { getCurrentRatesYear } = await import('../mcp/src/envelope.ts');
const { holidayDates, holidays, workYear } = await import('../src/lib/calendar.ts');
const { parseIsoDateUtc } = await import('../src/lib/wypowiedzenie.ts');
const { nightRates } = await import('../src/lib/night.ts');
const { S } = await import('../src/data/sources.ts');

async function call(name, args) {
  const res = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }), {});
  const { result } = await res.json();
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  return result;
}
async function ok(name, args, path = ENTITLEMENT_PATHS[name]) {
  const result = await call(name, args);
  assert.notEqual(result.isError, true, JSON.stringify(result.structuredContent));
  const payload = result.structuredContent;
  assert.equal(payload.url, `https://widelkiplacowe.pl${path}?utm_source=mcp`);
  assert.ok(payload.disclaimer && payload.method && payload.nextSteps.length);
  assert.ok(payload.source.sources.every((s) => s.note && !/[ąćęłńóśźż]/i.test(s.note.replace(/zasiłek/g, ''))), 'source notes are in English');
  return payload;
}
async function fails(name, args, pattern) {
  const result = await call(name, args);
  assert.equal(result.isError, true, `${name} ${JSON.stringify(args)} should fail`);
  assert.match(result.structuredContent.error, pattern);
  assert.equal(result.structuredContent.url, `https://widelkiplacowe.pl${ENTITLEMENT_PATHS[name]}?utm_source=mcp`);
}
const subset = (actual, expected) => assert.deepEqual(Object.fromEntries(Object.keys(expected).map((k) => [k, actual[k]])), expected);

// Expected amounts below were worked out by hand from the cited provisions, not read from the modules.
test('sick pay: base minus 13.71%, 1/30 per calendar day, 80% or 100%', async () => {
  // 6,000 × 86.29% = 5,177.40; / 30 = 172.58; × 80% = 138.06; × 10 days = 1,380.60. Salary: 6,000 × 20/30.
  const { data, ratesYear } = await ok('calculate_sick_pay', { monthlyGross: 6000, sickDays: 10 });
  subset(data, { assessmentBase: 5177.4, dailySickPay: 138.06, sickPayGross: 1380.6, payForWorkedPartGross: 4000 });
  assert.equal(ratesYear, 2027);
  // Full-time pay below the 2026 minimum wage: 4,806 × 86.29% = 4,147.10; / 30 = 138.24.
  const low = (await ok('calculate_sick_pay', { monthlyGross: 3000, sickDays: 30, rate: 100, payer: 'benefit', year: 2026 })).data;
  subset(low, { monthlyGrossUsed: 4806, raisedToMinimumWage: true, dailySickPay: 138.24, sickPayGross: 4147.2, payForWorkedPartGross: 0 });
  // Tax on a benefit: 12% of 4,147 minus 300 = 198; no health contribution.
  assert.equal(low.takeHomeForMonth, 3949.2);
  assert.match((await ok('calculate_sick_pay', { monthlyGross: 6000, sickDays: 28 })).explanation, /whole of February/);
  const partTime = (await ok('calculate_sick_pay', { monthlyGross: 3000, sickDays: 1, fullTime: false })).data;
  assert.equal(partTime.raisedToMinimumWage, false);
});

test('maternity pay: 100%, 70% and 81.5% with the 1,000 PLN floor', async () => {
  const regular = await ok('calculate_maternity_pay', { monthlyGross: 6000 });
  const { data } = regular;
  // 5,177.40 − (5,177 × 12% − 300 = 321) = 4,856.40; 3,624.18 − 135 = 3,489.18; 4,219.58 − 206 = 4,013.58.
  subset(data.variant100Then70, { maternityMonthlyTakeHome: 4856.4, parentalMonthlyTakeHome: 3489.18 });
  assert.equal(data.variant81_5.monthlyTakeHome, 4013.58);
  assert.deepEqual(regular.nextSteps[0].arguments, { amount: 6000, year: 2027 });
  const lifted2027 = await ok('calculate_maternity_pay', { monthlyGross: 3000 });
  assert.equal(lifted2027.data.raisedToMinimumBase, true);
  assert.deepEqual(lifted2027.nextSteps[0].arguments, { amount: 4950, year: 2027 });
  const lifted2026 = await ok('calculate_maternity_pay', { monthlyGross: 3000, year: 2026 });
  assert.equal(lifted2026.data.raisedToMinimumBase, true);
  assert.deepEqual(lifted2026.nextSteps[0].arguments, { amount: 4806, year: 2026 });
  const smallPayload = await ok('calculate_maternity_pay', { monthlyGross: 1000, fullTime: false });
  const small = smallPayload.data;
  assert.equal(small.toppedUpToFloor, true);
  assert.equal(small.variant100Then70.parentalMonthlyTakeHome, 1000);
  assert.deepEqual(smallPayload.nextSteps[0].arguments, { amount: 1000, year: 2027 });
  for (const [monthlyGross, parentalMonthlyTakeHome, toppedUpToFloor] of [
    [1655.53, 1000, true],
    [1655.54, 1000, false],
    [1655.55, 1000, false],
    [1655.56, 1000.01, false],
  ]) {
    const boundary = (await ok('calculate_maternity_pay', { monthlyGross, fullTime: false, year: 2027 })).data;
    assert.equal(boundary.variant100Then70.parentalMonthlyTakeHome, parentalMonthlyTakeHome, `n70 for gross=${monthlyGross}`);
    assert.equal(boundary.toppedUpToFloor, toppedUpToFloor, `toppedUpToFloor for gross=${monthlyGross}`);
  }
});

test('annual leave: 20 or 26 days, part time, part year and payout', async () => {
  const sourceUrls = (payload) => payload.source.sources.map((s) => s.url);
  const days = async (args) => (await ok('calculate_annual_leave', args)).data.entitlement.daysThisYear;
  assert.equal(await days({ yearsWorked: 1, education: 'university' }), 20);
  assert.equal(await days({ yearsWorked: 2, education: 'university' }), 26);
  // Tenure just below 10 years must not round up into the 26-day bracket (art. 154 § 1).
  for (const args of [
    { yearsWorked: 9.995 },
    { yearsWorked: 9.999 },
    { yearsWorked: 1.995, education: 'university' },
  ]) {
    const res = await ok('calculate_annual_leave', args);
    subset(res.data.entitlement, {
      serviceYearsWithEducation: 9.99,
      fullTimeDaysPerYear: 20,
      daysPerYear: 20,
      daysThisYear: 20,
      hoursThisYear: 160,
      yearsTo26Days: 0.01,
    });
  }
  for (const args of [{ yearsWorked: 10 }, { yearsWorked: 2, education: 'university' }]) {
    const res = await ok('calculate_annual_leave', args);
    subset(res.data.entitlement, {
      serviceYearsWithEducation: 10,
      fullTimeDaysPerYear: 26,
      daysPerYear: 26,
      daysThisYear: 26,
      hoursThisYear: 208,
      yearsTo26Days: 0,
    });
  }
  assert.equal(await days({ yearsWorked: 12, workingTime: '3/4' }), 20); // 19.5 rounded up
  assert.equal(await days({ yearsWorked: 0, monthsThisYear: 5 }), 9); // 20 × 5/12 = 8.33
  // 251 working days / 12 = 20.92; 6,000 / 20.92 = 286.81; × 10.
  const payout = await ok('calculate_annual_leave', { monthlyGross: 6000, unusedDays: 10 }, '/ekwiwalent-za-urlop/');
  subset(payout.data.unusedLeavePayout, { coefficient: 20.92, dailyGross: 286.81, totalGross: 2868.1 });
  assert.deepEqual(sourceUrls(payout), [S.kp.url, S.urlop97.url, S.holidays.url]);
  const entitlementOnly = await ok('calculate_annual_leave', { yearsWorked: 1 });
  assert.equal(entitlementOnly.ratesYear, null);
  assert.deepEqual(sourceUrls(entitlementOnly), [S.kp.url, S.stazAct.url]);
  const combined = await ok('calculate_annual_leave', { yearsWorked: 2, education: 'university', monthlyGross: 6000, unusedDays: 10 });
  subset(combined.data.entitlement, { serviceYearsWithEducation: 10, daysThisYear: 26 });
  subset(combined.data.unusedLeavePayout, { coefficient: 20.92, dailyGross: 286.81, totalGross: 2868.1 });
  assert.deepEqual(sourceUrls(combined), [S.kp.url, S.stazAct.url, S.urlop97.url, S.holidays.url]);
  await fails('calculate_annual_leave', {}, /Enter yearsWorked/);
  await fails('calculate_annual_leave', { education: 'university', monthlyGross: 6000, unusedDays: 2 }, /together/);
  await fails('calculate_annual_leave', { monthlyGross: 6000 }, /unusedDays/);
});

test('notice period: service thresholds, trial contracts, agreement and shortening', async () => {
  const notice = async (args) => (await ok('calculate_notice_period', args)).data;
  const permanent = { contract: 'permanent' };
  subset(await notice({ ...permanent, startedOn: '2026-11-02', deliveredOn: '2027-01-04' }), { noticePeriod: '2 weeks', contractEndsOn: '2027-01-23' });
  subset(await notice({ ...permanent, startedOn: '2026-03-01', deliveredOn: '2027-01-04' }), { noticePeriod: '1 month', contractEndsOn: '2027-02-28' });
  // Three years are completed during the notice itself.
  subset(await notice({ ...permanent, startedOn: '2024-01-01', deliveredOn: '2026-12-11' }), { noticePeriod: '3 months', contractEndsOn: '2027-03-31' });
  // 24, 25, 26 December and Sunday 27 December do not count as working days.
  subset(await notice({ contract: 'trial', trialLength: 'up_to_2_weeks', deliveredOn: '2026-12-23', contractEndsOn: '2027-01-05' }), { noticePeriod: '3 working days', contractEndsOn: '2026-12-30' });
  subset(await notice({ contract: 'fixed_term', startedOn: '2024-01-01', deliveredOn: '2027-01-04', contractEndsOn: '2027-02-15' }), { contractEndsOn: '2027-02-15', reason: 'expiry' });
  subset(await notice({ ...permanent, deliveredOn: '2027-01-04', agreedEndOn: '2027-01-10' }), { noticePeriod: 'none (mutual agreement)', contractEndsOn: '2027-01-10' });
  subset(await notice({ ...permanent, startedOn: '2020-01-01', deliveredOn: '2027-01-04', employerShortensToMonths: 1 }), { noticePeriod: '1 month', contractEndsOn: '2027-02-28', endWithoutShortening: '2027-04-30', compensationFrom: '2027-03-01' });
  // One year of mandate work and two years of employment make three years (from May 2026 in the private sector).
  const withMandate = { ...permanent, startedOn: '2025-01-01', priorPeriods: [{ from: '2024-01-01', to: '2024-12-31', kind: 'services' }] };
  assert.equal((await notice({ ...withMandate, deliveredOn: '2027-01-04' })).noticePeriod, '3 months');
  assert.equal((await notice({ ...withMandate, deliveredOn: '2026-04-30' })).noticePeriod, '1 month');

  const gaps = { ...permanent, startedOn: '2026-12-01', deliveredOn: '2027-01-02', priorPeriods: [{ from: '2026-01-01', to: '2026-05-15' }] };
  await fails('calculate_notice_period', gaps, /true or false in servedSixMonths/);
  assert.equal((await notice({ ...gaps, servedSixMonths: false })).noticePeriod, '2 weeks');
  // Lata 0–99 nie mogą przejść przez Date.UTC: staż 0099-01-01–0099-06-30 ma dać ten sam okres co 2026.
  const year99 = await notice({
    ...permanent, startedOn: '2027-01-02', deliveredOn: '2027-01-02',
    priorPeriods: [{ from: '0099-01-01', to: '0099-06-30', kind: 'employment' }],
  });
  const year2026 = await notice({
    ...permanent, startedOn: '2027-01-02', deliveredOn: '2027-01-02',
    priorPeriods: [{ from: '2026-01-01', to: '2026-06-30', kind: 'employment' }],
  });
  assert.equal(year99.noticePeriod, year2026.noticePeriod);
  assert.equal(year99.noticePeriod, '1 month');
  await fails('calculate_notice_period', { ...permanent, deliveredOn: '2027-01-02' }, /startedOn/);
  await fails('calculate_notice_period', { ...permanent, deliveredOn: '2027-02-30', startedOn: '2026-01-01' }, /valid date from 2025/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ from: 'x', to: '2026-01-01' }] }, /from of priorPeriods\[0\]/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ from: '2026-01-01', to: '2026-02-01', person: 'x' }] }, /Unknown parameter "person"/);
  await fails('calculate_notice_period', { contract: 'trial', deliveredOn: '2027-01-02', contractEndsOn: '2027-02-02' }, /trialLength/);
  await fails('calculate_notice_period', { ...permanent, startedOn: '2026-11-02', deliveredOn: '2027-01-04', employerShortensToMonths: 1 }, /three-month/);
  // Arguments that do not fit the contract type are rejected, not ignored.
  const current = { deliveredOn: '2027-01-04', startedOn: '2020-01-01' };
  await fails('calculate_notice_period', { ...permanent, ...current, contractEndsOn: '2027-01-10' }, /contractEndsOn applies only/);
  await fails('calculate_notice_period', { ...permanent, ...current, trialLength: 'three_months' }, /trialLength applies only/);
  const trial = { contract: 'trial', trialLength: 'three_months', startedOn: '2026-12-01', deliveredOn: '2027-01-04', contractEndsOn: '2027-02-28', publicSector: false };
  subset(await notice(trial), { noticePeriod: '2 weeks', contractEndsOn: '2027-01-23' });
  await fails('calculate_notice_period', { ...trial, employerShortensToMonths: 1 }, /does not apply to a trial/);
  await fails('calculate_notice_period', { ...permanent, ...current, agreedEndOn: '2027-01-10', employerShortensToMonths: 1 }, /cannot be combined/);
  // Date syntax, calendar rollovers, ordering, and mode-specific fields are validated before calling calculateNotice().
  const agreed = { ...permanent, deliveredOn: '2027-01-04', agreedEndOn: '2027-01-10' };
  subset(await notice({ ...agreed, startedOn: '2026-01-01', publicSector: true }), { noticePeriod: 'none (mutual agreement)', contractEndsOn: '2027-01-10' });
  subset(await notice({ contract: 'trial', deliveredOn: '2027-01-04', contractEndsOn: '2027-02-28', agreedEndOn: '2027-01-10' }), { noticePeriod: 'none (mutual agreement)', contractEndsOn: '2027-01-10' });
  await fails('calculate_notice_period', { ...trial, startedOn: 'not-a-date' }, /startedOn \(YYYY-MM-DD\)/);
  await fails('calculate_notice_period', { ...trial, startedOn: '2027-02-30' }, /startedOn \(YYYY-MM-DD\)/);
  await fails('calculate_notice_period', { ...trial, startedOn: '2027-01-10' }, /startedOn must not be later than deliveredOn/);
  await fails('calculate_notice_period', { ...agreed, startedOn: 'not-a-date' }, /startedOn \(YYYY-MM-DD\)/);
  await fails('calculate_notice_period', { ...agreed, startedOn: '2027-02-30' }, /startedOn \(YYYY-MM-DD\)/);
  await fails('calculate_notice_period', { ...agreed, startedOn: '2027-01-10' }, /startedOn must not be later than deliveredOn/);
  await fails('calculate_notice_period', { ...agreed, priorPeriods: [{ from: '2025-01-01', to: '2025-06-01' }] }, /priorPeriods cannot be combined/);
  await fails('calculate_notice_period', { ...agreed, servedSixMonths: true }, /servedSixMonths cannot be combined/);
  await fails('calculate_notice_period', { ...agreed, servedThreeYears: false }, /servedThreeYears cannot be combined/);
  await fails('calculate_notice_period', { contract: 'trial', trialLength: 'three_months', deliveredOn: '2027-01-04', contractEndsOn: '2027-02-28', agreedEndOn: '2027-01-10' }, /trialLength cannot be combined/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ to: '2026-01-01' }] }, /from of priorPeriods\[0\]/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ from: '2026-01-01' }] }, /to of priorPeriods\[0\]/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ from: '2026-02-30', to: '2026-03-01' }] }, /from of priorPeriods\[0\]/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ from: '2026-01-01', to: '2026-02-30' }] }, /to of priorPeriods\[0\]/);
  await fails('calculate_notice_period', { ...gaps, priorPeriods: [{ from: '2026-05-01', to: '2026-01-01' }] }, /to of priorPeriods\[0\]/);
});

test('notice period optimizations: O(1) month boundaries, cached holidays, and single-pass date validation', async () => {
  const notice = async (args) => (await ok('calculate_notice_period', args)).data;
  const DAY = 86400000;
  const isoStr = (t) => new Date(t).toISOString().slice(0, 10);

  // Month-end boundaries (28, 29, 30, 31) and leap years
  subset(await notice({ contract: 'permanent', startedOn: '2027-08-31', deliveredOn: '2028-02-10' }), { noticePeriod: '2 weeks', contractEndsOn: '2028-02-26' });
  subset(await notice({ contract: 'permanent', startedOn: '2027-08-31', deliveredOn: '2028-02-14' }), { noticePeriod: '1 month', contractEndsOn: '2028-03-31' });
  subset(await notice({ contract: 'permanent', startedOn: '2027-03-01', deliveredOn: '2028-01-31' }), { noticePeriod: '1 month', contractEndsOn: '2028-02-29' });
  subset(await notice({ contract: 'permanent', startedOn: '2025-01-31', deliveredOn: '2025-07-10' }), { noticePeriod: '2 weeks', contractEndsOn: '2025-07-26' });
  subset(await notice({ contract: 'permanent', startedOn: '2025-01-31', deliveredOn: '2025-07-14' }), { noticePeriod: '1 month', contractEndsOn: '2025-08-31' });

  // Multi-span histories with 20 prior periods (early exit at 36 months and 6 months)
  const makePrior = (startYear, spanDays, gapDays) => {
    let t = Date.UTC(startYear, 0, 31);
    return Array.from({ length: 20 }, (_, i) => {
      const p = { from: isoStr(t), to: isoStr(t + (spanDays - 1) * DAY), kind: i % 2 === 0 ? 'employment' : 'services' };
      t += (spanDays + gapDays) * DAY;
      return p;
    });
  };
  subset(await notice({
    contract: 'permanent',
    startedOn: '2026-12-01',
    deliveredOn: '2027-01-04',
    priorPeriods: makePrior(2019, 65, 30),
  }), { noticePeriod: '3 months', contractEndsOn: '2027-04-30' });
  subset(await notice({
    contract: 'permanent',
    startedOn: '2026-12-01',
    deliveredOn: '2027-01-04',
    priorPeriods: makePrior(2023, 15, 30),
  }), { noticePeriod: '1 month', contractEndsOn: '2027-02-28' });

  // Cached holiday sets are reused for 2025..2100, immutable against holidays() mutations, and bounded
  const cached2026 = holidayDates(2026);
  assert.equal(holidayDates(2026), cached2026);
  const copy2026 = holidays(2026);
  copy2026[0].date = '1999-01-01';
  copy2026.push({ date: '2026-07-07', name: 'Fake', dow: 2 });
  assert.equal(holidays(2026)[0].date, '2026-01-01');
  assert.equal(holidayDates(2026).has('2026-07-07'), false);
  assert.notEqual(holidayDates(2024), holidayDates(2024));
  assert.notEqual(holidayDates(2101), holidayDates(2101));

  // Short trial notices across year boundaries, Dec 24-26, and Easter holidays
  subset(await notice({ contract: 'trial', trialLength: 'up_to_2_weeks', deliveredOn: '2026-12-30', contractEndsOn: '2027-01-10' }), { noticePeriod: '3 working days', contractEndsOn: '2027-01-04' });
  subset(await notice({ contract: 'trial', trialLength: 'up_to_2_weeks', deliveredOn: '2099-12-30', contractEndsOn: '2100-01-10' }), { noticePeriod: '3 working days', contractEndsOn: '2100-01-04' });
  subset(await notice({ contract: 'trial', trialLength: 'up_to_2_weeks', deliveredOn: '2026-04-03', contractEndsOn: '2026-04-15' }), { noticePeriod: '3 working days', contractEndsOn: '2026-04-08' });

  // Single-pass ISO date validation catches calendar rollovers and preserves exact error messages
  assert.equal(parseIsoDateUtc('2024-02-29'), Date.UTC(2024, 1, 29));
  assert.ok(Number.isNaN(parseIsoDateUtc('2026-02-29')));
  assert.ok(Number.isNaN(parseIsoDateUtc('2027-02-30')));
  assert.ok(Number.isNaN(parseIsoDateUtc('2100-02-29')));
  assert.ok(Number.isNaN(parseIsoDateUtc('2026-04-31')));
  await fails('calculate_notice_period', { contract: 'permanent', deliveredOn: '2026-02-29', startedOn: '2025-01-01' }, /valid date from 2025 to 2099/);
  await fails('calculate_notice_period', { contract: 'permanent', deliveredOn: '2027-01-04', startedOn: '2026-04-31' }, /startedOn \(YYYY-MM-DD\)/);
  await fails('calculate_notice_period', { contract: 'permanent', deliveredOn: '2027-01-04', startedOn: '2026-01-01', priorPeriods: [{ from: '2025-01-01', to: '2025-06-01', kind: 'invalid' }] }, /priorPeriods\[0\]\.kind/);
});

test('severance: statutory months, the cap and senior relief', async () => {
  const pay = async (args) => (await ok('calculate_severance', { type: 'redundancy', monthlyGross: 8000, ...args })).data;
  for (const [years, months] of [[1.9, 1], [2, 2], [8, 2], [8.1, 3]]) assert.equal((await pay({ yearsWithEmployer: years })).months, months);
  subset(await pay({ yearsWithEmployer: 5 }), { gross: 16000, tax: 1920, takeHome: 14080, capApplied: false });
  subset(await pay({ yearsWithEmployer: 9, monthlyGross: 30000 }), { statutoryCap: 74250, gross: 74250, capApplied: true }); // 15 × 4,950
  subset(await pay({ yearsWithEmployer: 9, monthlyGross: 30000, year: 2026 }), { statutoryCap: 72090, gross: 72090 }); // 15 × 4,806
  const retired = async (args) => (await ok('calculate_severance', { type: 'retirement', ...args }, '/odprawa-emerytalna/')).data;
  subset(await retired({ monthlyGross: 8000 }), { months: 1, gross: 8000, takeHome: 7040 });
  subset(await retired({ monthlyGross: 20000, retirementMonths: 6, seniorRelief: true }), { gross: 120000, tax: 4137 }); // (120,000 − 85,528) × 12%
  // Tax base rounded to full PLN before PIT (art. 63 § 1 Ordynacji podatkowej).
  subset(await retired({ monthlyGross: 4951.56, taxRate: 32 }), { gross: 4951.56, tax: 1585, takeHome: 3366.56 });
  subset(await retired({ monthlyGross: 4954.17, taxRate: 12 }), { gross: 4954.17, tax: 594, takeHome: 4360.17 });
  subset(await pay({ yearsWithEmployer: 1, monthlyGross: 4951.56, taxRate: 32 }), { gross: 4951.56, tax: 1585, takeHome: 3366.56 });
  subset(await retired({ monthlyGross: 85528, seniorRelief: true }), { gross: 85528, tax: 0, takeHome: 85528 });
  subset(await retired({ monthlyGross: 15080.37, retirementMonths: 6, seniorRelief: true }), { gross: 90482.22, tax: 594, takeHome: 89888.22 });
  await fails('calculate_severance', { type: 'redundancy', monthlyGross: 8000 }, /yearsWithEmployer/);
  await fails('calculate_severance', { type: 'redundancy', monthlyGross: 8000, yearsWithEmployer: 3, seniorRelief: true }, /only to type "retirement"/);
  await fails('calculate_severance', { type: 'retirement', monthlyGross: 8000, retirementMonths: 4 }, /1, 2, 3 or 6/);
  await fails('calculate_severance', { type: 'retirement', monthlyGross: 8000, seniorRelief: true, taxRate: 32 }, /not both/);
});

test('overtime: hours of the month, 50% and 100% supplements, night supplement', async () => {
  // November 2027: 22 weekdays minus 1 and 11 November = 160 hours; 6,000 / 160 = 37.50. Night: 4,950 / 160 × 20%.
  const inRange = await ok('calculate_overtime', { monthlyGross: 6000, month: 11, hours50: 10, hours100: 4, nightHours: 8 });
  const { data } = inRange;
  subset(data, { month: '2027-11', workingHours: 160, totalExtraGross: 912.02 });
  subset(data.overtime, { hourlyRate: 37.5, rateWith50: 56.25, rateWith100: 75, totalGross: 862.5 });
  subset(data.nightWork, { supplementPerHour: 6.19, totalGross: 49.52 });
  assert.deepEqual(inRange.nextSteps[0].arguments, { amount: 6912.02, year: 2027 });
  const aboveCeiling = await ok('calculate_overtime', { monthlyGross: 1_000_000, month: 2, hours100: 10 });
  assert.equal(aboveCeiling.nextSteps[0].tool, 'calculate_net_pay');
  assert.equal(aboveCeiling.nextSteps[0].arguments, undefined);
  assert.match(aboveCeiling.nextSteps[0].description, /1,000,000 PLN/);
  await ok('calculate_overtime', { month: 1, nightHours: 8 }, '/dodatek-nocny/');
  await fails('calculate_overtime', { month: 1 }, /above 0/);
  await fails('calculate_overtime', { month: 1, hours50: 2 }, /monthlyGross/);
  await fails('calculate_overtime', { month: 13, nightHours: 2 }, /1 to 12/);

  const round2 = (v) => Math.round(v * 100) / 100;
  for (const year of [2026, 2027]) {
    const calendar = workYear(year).months;
    const nights = nightRates(year);
    // Run twice per year to cover both cache population and repeated cached lookups.
    for (let pass = 0; pass < 2; pass++) {
      for (const month of [1, 5, 11, 12]) {
        const expectedHours = calendar[month - 1].hours;
        const expectedRate = nights[month - 1].rate;
        assert.equal(nights[month - 1].hours, expectedHours);

        const otOnly = await ok('calculate_overtime', { monthlyGross: 7200, month, hours50: 6, hours100: 2, year });
        assert.equal(otOnly.ratesYear, year);
        assert.equal(otOnly.data.workingHours, expectedHours);
        assert.equal(otOnly.data.nightWork, undefined);
        assert.equal(otOnly.data.totalExtraGross, otOnly.data.overtime.totalGross);

        const nightOnly = await ok('calculate_overtime', { month, nightHours: 12, year }, '/dodatek-nocny/');
        assert.equal(nightOnly.ratesYear, year);
        assert.equal(nightOnly.data.workingHours, expectedHours);
        assert.equal(nightOnly.data.overtime, undefined);
        subset(nightOnly.data.nightWork, { nightHours: 12, supplementPerHour: expectedRate, totalGross: round2(expectedRate * 12) });
        assert.equal(nightOnly.data.totalExtraGross, round2(expectedRate * 12));

        const combined = await ok('calculate_overtime', { monthlyGross: 7200, month, hours50: 6, hours100: 2, nightHours: 12, year });
        assert.equal(combined.ratesYear, year);
        assert.equal(combined.data.workingHours, expectedHours);
        assert.deepEqual(combined.data.overtime, otOnly.data.overtime);
        assert.deepEqual(combined.data.nightWork, nightOnly.data.nightWork);
        assert.equal(combined.data.totalExtraGross, round2(otOnly.data.overtime.totalGross + nightOnly.data.nightWork.totalGross));
      }
    }
  }
});

test('inflation: chained GUS indices', async () => {
  const cpi = JSON.parse(fs.readFileSync(new URL('../src/data/cpi.json', import.meta.url), 'utf8'));
  const { wages } = await import('../src/lib/podwyzka.ts');
  // Independent chain: month-on-month indices only. Rounding of published indices allows a small difference.
  const start = (2020 - cpi.first) * 12;
  const chained = cpi.mom.slice(start + 1).reduce((f, m) => f * m / 100, 1);
  const { data, nextSteps } = await ok('adjust_pay_for_inflation', { monthlyGross: 6000, sinceYear: 2020 });
  assert.ok(Math.abs(data.grossToMatchPrices / (6000 * chained) - 1) < 0.01, `${data.grossToMatchPrices} vs ${6000 * chained}`);
  assert.equal(data.raiseToMatchPrices, data.grossToMatchPrices - 6000);
  assert.equal(data.until, cpi.last);
  assert.deepEqual(nextSteps[0].arguments, { amount: data.grossToMatchPrices, year: getCurrentRatesYear() });
  // Early 2010 interpolates across the 2009-2010 wage anchor rather than clamping to July 2010.
  const y2010 = (await ok('adjust_pay_for_inflation', { monthlyGross: 6000, sinceYear: 2010 })).data;
  const fromJuly2010Pct = Math.round((wages('2010-07', cpi.last) - 1) * 1000) / 10;
  assert.equal(y2010.since, '2010-01');
  assert.ok(y2010.averagePayGrowthPercent > fromJuly2010Pct, `${y2010.averagePayGrowthPercent} should exceed ${fromJuly2010Pct}`);
  assert.equal(y2010.grossToMatchAveragePay, Math.round(6000 * wages('2010-01', cpi.last) / 10) * 10);
  await fails('adjust_pay_for_inflation', { monthlyGross: 6000, sinceYear: 2009 }, /2010/);
  await fails('adjust_pay_for_inflation', { monthlyGross: 500, sinceYear: 2020 }, /1,000 PLN/);
});

test('both READMEs list every tool and their example calls work', async () => {
  for (const file of ['README.md', 'README.pl.md']) {
    const text = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const { name } of TOOLS) {
      assert.match(text, new RegExp(`^\\| \`${name}\` \\|`, 'm'), `${file}: table row for ${name}`);
      const example = text.match(new RegExp(`^- \`${name}\`: \`(\\{[^\`]+\\})\``, 'm'));
      assert.ok(example, `${file}: example for ${name}`);
      assert.notEqual((await call(name, JSON.parse(example[1]))).isError, true, `${file}: ${name}`);
    }
  }
});

test('suggested follow-up calls with arguments run', async () => {
  for (const [name, args] of [
    ['calculate_sick_pay', { monthlyGross: 6000, sickDays: 3 }],
    ['calculate_maternity_pay', { monthlyGross: 6000 }],
    ['calculate_maternity_pay', { monthlyGross: 3000 }],
    ['calculate_overtime', { monthlyGross: 6000, month: 11, hours50: 10 }],
    ['calculate_overtime', { monthlyGross: 1_000_000, month: 2, hours100: 10 }],
    ['adjust_pay_for_inflation', { monthlyGross: 100000, sinceYear: 2010 }],
  ]) {
    for (const step of (await call(name, args)).structuredContent.nextSteps.filter((s) => s.arguments)) {
      assert.notEqual((await call(step.tool, step.arguments)).isError, true, `${name} -> ${step.tool}`);
    }
  }
});

test('entitlement tools stay compatible with clients that materialize declared schema defaults', async () => {
  const listRes = await worker.fetch(new Request('https://mcp.widelkiplacowe.pl/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  }), {});
  assert.equal(listRes.status, 200);
  const { result: { tools } } = await listRes.json();

  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const extractDefaults = (properties = {}) => Object.fromEntries(
    Object.entries(properties)
      .filter(([, prop]) => Object.hasOwn(prop, 'default'))
      .map(([key, prop]) => [key, prop.default]),
  );

  // Mode-conditional annual-leave parameters must document defaults in prose without declaring `default`.
  const leaveProps = byName.get('calculate_annual_leave').inputSchema.properties;
  assert.equal(Object.hasOwn(leaveProps.education, 'default'), false);
  assert.equal(Object.hasOwn(leaveProps.monthsThisYear, 'default'), false);
  assert.match(leaveProps.education.description, /Defaults to "none"/);
  assert.match(leaveProps.monthsThisYear.description, /Defaults to 12\./);

  // Explicitly passing education or monthsThisYear without yearsWorked is still rejected.
  for (const invalidArgs of [
    { education: 'none', monthlyGross: 6000, unusedDays: 10 },
    { monthsThisYear: 12, monthlyGross: 6000, unusedDays: 10 },
  ]) {
    const res = await call('calculate_annual_leave', invalidArgs);
    assert.equal(res.isError, true);
    assert.equal(res.structuredContent.error, 'Enter yearsWorked together with education and monthsThisYear.');
  }

  const priorItemDefaults = extractDefaults(
    byName.get('calculate_notice_period').inputSchema.properties.priorPeriods.items.properties,
  );

  const modesByTool = {
    calculate_sick_pay: [
      { label: 'ordinary full-time', args: { monthlyGross: 6000, sickDays: 10 } },
      { label: 'benefit 100% part-time', args: { monthlyGross: 3000, sickDays: 30, rate: 100, payer: 'benefit', fullTime: false, year: 2026 } },
    ],
    calculate_maternity_pay: [
      { label: 'full-time', args: { monthlyGross: 6000 } },
      { label: 'part-time', args: { monthlyGross: 1000, fullTime: false } },
    ],
    calculate_annual_leave: [
      {
        label: 'entitlement-only',
        args: { yearsWorked: 6 },
        check: (payload) => {
          assert.equal(payload.data.entitlement.yearsCreditedForEducation, 0);
          assert.equal(payload.data.entitlement.monthsThisYear, 12);
          assert.equal(payload.data.entitlement.daysThisYear, 20);
        },
      },
      {
        label: 'payout-only',
        args: { monthlyGross: 6000, unusedDays: 10 },
        path: '/ekwiwalent-za-urlop/',
        check: (payload) => {
          subset(payload.data.unusedLeavePayout, { coefficient: 20.92, dailyGross: 286.81, totalGross: 2868.1 });
        },
      },
      {
        label: 'combined entitlement and payout',
        args: { yearsWorked: 6, monthlyGross: 6000, unusedDays: 10 },
        check: (payload) => {
          assert.equal(payload.data.entitlement.daysThisYear, 20);
          assert.equal(payload.data.unusedLeavePayout.totalGross, 2868.1);
        },
      },
    ],
    calculate_notice_period: [
      { label: 'permanent', args: { contract: 'permanent', startedOn: '2026-03-01', deliveredOn: '2027-01-04' } },
      { label: 'fixed-term', args: { contract: 'fixed_term', startedOn: '2024-01-01', deliveredOn: '2027-01-04', contractEndsOn: '2027-02-15' } },
      { label: 'trial', args: { contract: 'trial', trialLength: 'up_to_2_weeks', deliveredOn: '2026-12-23', contractEndsOn: '2027-01-05' } },
      { label: 'mutual agreement', args: { contract: 'permanent', deliveredOn: '2027-01-04', agreedEndOn: '2027-01-10' } },
      { label: 'employer shortening', args: { contract: 'permanent', startedOn: '2020-01-01', deliveredOn: '2027-01-04', employerShortensToMonths: 1 } },
      {
        label: 'with prior periods',
        args: {
          contract: 'permanent',
          startedOn: '2025-01-01',
          deliveredOn: '2027-01-04',
          priorPeriods: [{ ...priorItemDefaults, from: '2024-01-01', to: '2024-12-31' }],
        },
      },
    ],
    calculate_severance: [
      { label: 'redundancy', args: { type: 'redundancy', monthlyGross: 8000, yearsWithEmployer: 5 } },
      { label: 'retirement', args: { type: 'retirement', monthlyGross: 8000 }, path: '/odprawa-emerytalna/' },
      { label: 'retirement with senior relief', args: { type: 'retirement', monthlyGross: 20000, retirementMonths: 6, seniorRelief: true }, path: '/odprawa-emerytalna/' },
    ],
    calculate_overtime: [
      { label: 'overtime-only', args: { monthlyGross: 6000, month: 11, hours50: 10 } },
      { label: 'night-only', args: { month: 1, nightHours: 8 }, path: '/dodatek-nocny/' },
      { label: 'combined overtime and night', args: { monthlyGross: 6000, month: 11, hours50: 10, hours100: 4, nightHours: 8 } },
    ],
    adjust_pay_for_inflation: [
      { label: 'standard', args: { monthlyGross: 6000, sinceYear: 2020 } },
    ],
  };

  assert.deepEqual(Object.keys(modesByTool).sort(), Object.keys(ENTITLEMENT_PATHS).sort());

  for (const [name, modes] of Object.entries(modesByTool)) {
    const schemaDefaults = extractDefaults(byName.get(name).inputSchema.properties);
    for (const { label, args, path = ENTITLEMENT_PATHS[name], check } of modes) {
      const result = await call(name, { ...schemaDefaults, ...args });
      assert.equal(result.isError, undefined, `${name} (${label}) failed with schema defaults: ${JSON.stringify(result.structuredContent)}`);
      const payload = result.structuredContent;
      assert.equal(payload.url, `https://widelkiplacowe.pl${path}?utm_source=mcp`, `${name} (${label}) url`);
      if (check) check(payload);
    }
  }
});

test('favicon requests go to the website icon', async () => {
  for (const path of ['/favicon.ico', '/favicon.svg']) {
    const res = await worker.fetch(new Request(`https://mcp.widelkiplacowe.pl${path}`), {});
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('Location'), `https://widelkiplacowe.pl${path}`);
  }
});
