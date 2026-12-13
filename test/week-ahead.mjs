/**
 * The week-ahead summary: the pure outlook, the sentences built from it, the
 * panel that shows it, and the fourteen days of normals behind "colder than
 * normal". Offline: the archive is a stubbed `fetch`.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const base = new URL('../js/', import.meta.url).href;
const ins = await import(base + 'insights.js');
const tables = await import(base + 'views/tables.js');

const metric = { temp: 'c', wind: 'kmh', precip: 'mm', pressure: 'hpa', distance: 'km', clock: '12' };
const imperial = { temp: 'f', wind: 'mph', precip: 'in', pressure: 'inhg', distance: 'mi', clock: '12' };

/** `count` days from 2026-12-13 (a Sunday), each overridable by index. */
function week(count, overrides = {}) {
  const start = Date.UTC(2026, 11, 13);
  return Array.from({ length: count }, (_, i) => ({
    index: i,
    time: new Date(start + i * 86400000).toISOString().slice(0, 10),
    code: 1, high: 2, low: -4, feelsHigh: 0, popMax: 10, precipSum: 0, snowSum: 0,
    windMax: 15, gustMax: 30,
    ...(overrides[i] || {}),
  }));
}
const vmFor = (days, extra = {}) => ({ units: metric, days, todayIndex: 0, place: { name: 'Chicago' }, almanac: null, ...extra });

// --- wet days, snow and dry weeks ---------------------------------------
const wet = ins.weekOutlook(week(14, {
  1: { popMax: 70, precipSum: 4 },
  2: { popMax: 20, precipSum: 1.5 },                 // 1 mm or more counts even at a low chance
  4: { popMax: 80, precipSum: 6, snowSum: 3, code: 73 },
  6: { popMax: 35, precipSum: 0.4 },                 // below both thresholds: not wet
}));
assert.deepEqual(wet.wetDays.map((w) => w.day.index), [1, 2, 4]);
assert.equal(wet.wetDays.find((w) => w.day.index === 4).snow, true);
assert.equal(wet.wetDays.find((w) => w.day.index === 1).snow, false);
assert.equal(wet.thisWeek.length, 7);
assert.equal(wet.nextWeek.days.length, 7);
assert.equal(wet.nextWeek.lowConfidence, true);
assert.notEqual(wet.bestDay.index, 1, 'a wet day is not the best day');

const dry = ins.weekOutlook(week(7));
assert.equal(dry.wetDays.length, 0);
assert.equal(dry.rainKnown, true);
assert.equal(dry.nextWeek, null);
assert.match(tables.weekHeadline(vmFor(week(7))), /^A dry week, warmest today at 2°C\.$/);

const allSnow = week(7, Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, { popMax: 90, precipSum: 8, snowSum: 5, code: 75 }])));
assert.match(tables.weekHeadline(vmFor(allSnow)), /^Snow on 5 of 7 days/);

const mixed = week(7, { 2: { popMax: 60, precipSum: 3 }, 3: { popMax: 60, precipSum: 3, snowSum: 2, code: 71 } });
assert.match(tables.weekHeadline(vmFor(mixed)), /^Rain or snow Tuesday and Wednesday/);

// Unknown precipitation is never reported as a dry week.
const unknown = week(7, Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, { popMax: null, precipSum: null }])));
const unknownOutlook = ins.weekOutlook(unknown);
assert.equal(unknownOutlook.rainKnown, false);
assert.doesNotMatch(tables.weekHeadline(vmFor(unknown)), /dry/i);
assert.ok(!tables.weekQuestions(vmFor(unknown)).some((qa) => /rain/i.test(qa.question)));

// --- extremes and ties --------------------------------------------------
const tie = ins.weekOutlook(week(7, { 2: { high: 9 }, 5: { high: 9 }, 3: { low: -12 }, 6: { gustMax: 70 } }));
assert.equal(tie.warmest.index, 2, 'the earlier day wins a tie');
assert.equal(tie.coldest.index, 3);
assert.equal(tie.windiest.index, 6);

// --- normals ------------------------------------------------------------
const days = week(14, { 0: { high: -2 }, 1: { high: -3 }, 2: { high: -4 }, 3: { high: -1 }, 4: { high: -2 }, 5: { high: -3 }, 6: { high: -6 } });
const normals = days.map((d) => ({ date: d.time, normalHigh: 1, normalLow: -6, wetDayOdds: 0.3 }));
const cold = ins.weekOutlook(days, 0, normals);
assert.equal(cold.vsNormal.verdict, 'colder than normal');
assert.ok(Math.abs(cold.vsNormal.delta - (-4)) < 1e-9);
assert.match(tables.weekHeadline(vmFor(days, { almanac: { daily: normals } })), /about 4°C colder than normal\.$/);
assert.match(tables.weekHeadline(vmFor(days, { almanac: { daily: normals }, units: imperial })), /about 7°F colder than normal\.$/);
assert.equal(ins.weekOutlook(days, 0, null).vsNormal, null, 'no normals, no comparison');
assert.doesNotMatch(tables.weekHeadline(vmFor(days)), /normal/);
assert.equal(ins.weekOutlook(days, 0, normals.slice(0, 2)).vsNormal, null, 'two matching days are too few to call a week');

// --- short forecasts and empty input ------------------------------------
const nine = ins.weekOutlook(week(9));
assert.equal(nine.thisWeek.length, 7);
assert.equal(nine.nextWeek.days.length, 2);
const three = ins.weekOutlook(week(3));
assert.equal(three.thisWeek.length, 3);
assert.match(tables.renderWeekAhead(vmFor(week(3))), /The next 3 days in Chicago/);
assert.match(tables.weekQuestions(vmFor(week(3)))[0].question, /in the next 3 days\?$/);
assert.equal(ins.weekOutlook([], 0), null);
assert.equal(ins.weekOutlook(null, 0), null);
assert.equal(ins.weekOutlook(week(14), 20), null, 'today past the end of the data');
assert.equal(tables.renderWeekAhead(vmFor([])), '');
assert.equal(tables.weekHeadline(vmFor([])), '');
assert.deepEqual(tables.weekQuestions(vmFor([])), []);

// todayIndex skips the past days the forecast carries.
const withPast = week(16);
assert.equal(ins.weekOutlook(withPast, 2).thisWeek[0].index, 2);

// --- the panel ----------------------------------------------------------
const full = tables.renderWeekAhead(vmFor(wet.thisWeek.concat(wet.nextWeek.days)));
assert.equal((full.match(/<li class="wk-day/g) || []).length, 7);
assert.equal((full.match(/class="wk-day is-best/g) || []).length, 1, 'exactly one best day');
assert.match(full, /Will it rain in Chicago this week\?/);
assert.match(full, /next week\?/);
const compact = tables.renderWeekAhead(vmFor(week(14)), { compact: true });
assert.doesNotMatch(compact, /class="qa/);
assert.match(compact, /class="wk-strip"/);

const hostile = vmFor(week(7), { place: { name: '<img src=x onerror=alert(1)>' } });
for (const markup of [tables.renderWeekAhead(hostile), tables.renderWeekAhead(hostile, { compact: true })]) {
  assert.ok(!markup.includes('<img src=x'), 'unescaped place name reached the week panel');
}

// Every answer on the page is the one handed to structured data.
const { esc } = await import(base + 'dom.js');
for (const qa of tables.weekQuestions(vmFor(days, { almanac: { daily: normals } }))) {
  assert.ok(tables.renderWeekAhead(vmFor(days, { almanac: { daily: normals } })).includes(esc(qa.answer)), qa.question);
}

console.log('Week-ahead outlook, headline, questions and panel checks passed.');

// --- fourteen days of normals from one archive request ------------------
const require = createRequire(import.meta.url);
process.env.OPEN_METEO_API_KEY = 'test-key';
const handlers = require('../api/_lib/handlers');

// Twenty Decembers and Januaries: highs are the day of the month, so a
// window's mean is easy to predict; precipitation is wet on even days.
const time = []; const highs = []; const lows = []; const precip = [];
for (let year = 2006; year <= 2025; year += 1) {
  for (const [month, length] of [[1, 31], [12, 31]]) {
    for (let day = 1; day <= length; day += 1) {
      time.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
      highs.push(month === 12 ? day : 31 + day);
      lows.push(-5);
      precip.push(day % 2 ? 0 : 2);
    }
  }
}
let requests = 0;
globalThis.fetch = async (url) => {
  requests += 1;
  assert.match(String(url), /customer-archive-api\.open-meteo\.com/);
  return { ok: true, status: 200, json: async () => ({ daily: { time, temperature_2m_max: highs, temperature_2m_min: lows, precipitation_sum: precip } }) };
};

const single = await handlers.almanac({ lat: '41.88', lon: '-87.63', date: '2026-12-15' });
assert.equal(single.body.available, true);
assert.equal(single.body.daily, undefined, 'the single-day answer keeps its old shape');
assert.ok(Math.abs(single.body.normalHigh - 15) < 1e-9);

const fortnight = await handlers.almanac({ lat: '41.88', lon: '-87.63', date: '2026-12-28', days: '14' });
const daily = fortnight.body.daily;
assert.equal(daily.length, 14);
assert.equal(daily[0].date, '2026-12-28');
assert.equal(daily[13].date, '2027-01-10', 'the range crosses the year boundary');
assert.ok(Math.abs(daily[0].normalHigh - 28) < 1e-9, 'Dec 25 to 31 average to 28');
assert.ok(Math.abs(daily[13].normalHigh - (31 + 10)) < 1e-9, 'Jan 7 to 13 average to 41 on this scale');
assert.ok(daily.every((d) => d.wetDayOdds > 0 && d.wetDayOdds < 1));
assert.ok(Math.abs(fortnight.body.normalHigh - daily[0].normalHigh) < 1e-9, 'the top-level fields still describe the target date');

const clamped = await handlers.almanac({ lat: '41.88', lon: '-87.63', date: '2026-12-01', days: '40' });
assert.equal(clamped.body.daily.length, 14, 'days is capped at 14');
assert.equal(requests, 3, 'one archive request per cache entry');

console.log('Fourteen-day almanac normals checks passed.');
