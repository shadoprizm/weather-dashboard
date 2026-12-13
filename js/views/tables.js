/**
 * Full data tables for the section pages.
 *
 * The dashboard shows the hourly strip and the daily outlook as compact,
 * scrollable graphics — right for a screen you glance at. The section URLs
 * (`/weather/toronto/hourly`, `/weather/toronto/10-day`) exist because people
 * search for exactly that, and they earn their own URL by carrying something
 * the overview genuinely does not: every reading, in a real table, readable
 * without JavaScript and legible to a crawler.
 *
 * Pure functions from view model to HTML string, like every other view.
 */

import { esc } from '../dom.js';
import { describe } from '../wmo.js';
import { weatherIcon, windArrow } from '../icons.js';
import * as fmt from '../format.js';
import { precipTiming, comfortScore, comfortLabel, weekOutlook, dayWetness } from '../insights.js';

/** Group hours into calendar days so the table can carry day headings. */
function groupByDay(hours) {
  const groups = [];
  for (const hour of hours) {
    const day = hour.time.slice(0, 10);
    if (!groups.length || groups[groups.length - 1].day !== day) {
      groups.push({ day, hours: [] });
    }
    groups[groups.length - 1].hours.push(hour);
  }
  return groups;
}

function precipCell(hour, units) {
  const frozen = (hour.snowfall || 0) > 0;
  const amount = frozen ? fmt.snow(hour.snowfall, units) : fmt.precip(hour.precip, units);
  if (!hour.precip && !hour.snowfall) return '<span class="muted">—</span>';
  return esc(amount);
}

/**
 * Hour-by-hour for the next two days: temperature, feels-like, chance and
 * amount of precipitation, wind with gusts, humidity, cloud and UV.
 */
export function renderHourlyTable(vm, { hours = 48 } = {}) {
  const { units } = vm;
  const window = vm.next48.slice(0, hours);
  if (!window.length) return '';

  const rows = groupByDay(window).map((group) => `
    <tbody>
      <tr class="table-daybreak">
        <th colspan="8" scope="colgroup">${esc(fmt.dayName(group.day, { long: true }))} ${esc(fmt.dayNumber(group.day))}</th>
      </tr>
      ${group.hours.map((hour) => {
        const condition = describe(hour.code, hour.isDay);
        return `
        <tr>
          <th scope="row">${esc(fmt.hourLabel(hour.time, units))}</th>
          <td class="cell-condition">
            ${weatherIcon(condition.icon, { size: 22, title: condition.label })}
            <span>${esc(condition.label)}</span>
          </td>
          <td>${esc(fmt.temp(hour.temp, units))}</td>
          <td>${esc(fmt.temp(hour.feels, units))}</td>
          <td>${esc(fmt.percent(hour.pop))}</td>
          <td>${precipCell(hour, units)}</td>
          <td class="cell-wind">
            ${windArrow(hour.windDir)}
            ${esc(fmt.wind(hour.wind, units))}${hour.gust && hour.gust > hour.wind + 10 ? esc(` (gusts ${fmt.wind(hour.gust, units)})`) : ''}
          </td>
          <td>${esc(fmt.percent(hour.humidity))}</td>
        </tr>`;
      }).join('')}
    </tbody>`).join('');

  return `
    <section class="panel panel-table">
      <header class="panel-head">
        <h2>Hour-by-hour forecast for ${esc(vm.place.name)}</h2>
        <p class="panel-sub">Every hour for the next ${window.length} hours, local time.</p>
      </header>
      <div class="table-scroll">
        <table class="data-table">
          <caption class="visually-hidden">Hourly weather forecast for ${esc(vm.place.name)}</caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Conditions</th>
              <th scope="col">Temp</th>
              <th scope="col">Feels</th>
              <th scope="col">Chance</th>
              <th scope="col">Amount</th>
              <th scope="col">Wind</th>
              <th scope="col">Humidity</th>
            </tr>
          </thead>
          ${rows}
        </table>
      </div>
    </section>`;
}

/** The extended outlook as a table: one row per day, every daily field. */
export function renderDailyTable(vm) {
  const { units, days, todayIndex } = vm;
  const window = days.slice(todayIndex, todayIndex + 14);
  if (!window.length) return '';

  const rows = window.map((day, offset) => {
    const condition = describe(day.code, 1);
    const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : fmt.dayName(day.time, { long: true });

    return `
      <tr>
        <th scope="row">
          <span class="cell-day">${esc(label)}</span>
          <span class="cell-date">${esc(fmt.dayNumber(day.time))}</span>
        </th>
        <td class="cell-condition">
          ${weatherIcon(condition.icon, { size: 26, title: condition.label })}
          <span>${esc(condition.label)}</span>
        </td>
        <td>${esc(fmt.temp(day.high, units))}</td>
        <td>${esc(fmt.temp(day.low, units))}</td>
        <td>${esc(fmt.percent(day.popMax))}</td>
        <td>${day.precipSum ? esc(fmt.precip(day.precipSum, units)) : '<span class="muted">—</span>'}</td>
        <td>${day.snowSum ? esc(fmt.snow(day.snowSum, units)) : '<span class="muted">—</span>'}</td>
        <td class="cell-wind">
          ${windArrow(day.windDir)}
          ${esc(fmt.wind(day.windMax, units))}
        </td>
        <td>${day.uvMax === null ? '<span class="muted">—</span>' : esc(String(Math.round(day.uvMax)))}</td>
        <td>${esc(fmt.timeLabel(day.sunrise, units))}</td>
        <td>${esc(fmt.timeLabel(day.sunset, units))}</td>
      </tr>`;
  }).join('');

  return `
    <section class="panel panel-table">
      <header class="panel-head">
        <h2>${esc(String(window.length))}-day forecast for ${esc(vm.place.name)}</h2>
        <p class="panel-sub">Daily highs and lows, precipitation, wind, UV and daylight.</p>
      </header>
      <div class="table-scroll">
        <table class="data-table">
          <caption class="visually-hidden">Extended daily forecast for ${esc(vm.place.name)}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Conditions</th>
              <th scope="col">High</th>
              <th scope="col">Low</th>
              <th scope="col">Chance</th>
              <th scope="col">Rain</th>
              <th scope="col">Snow</th>
              <th scope="col">Wind</th>
              <th scope="col">UV</th>
              <th scope="col">Sunrise</th>
              <th scope="col">Sunset</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
}

/**
 * What the radar page says when the map has not loaded (or cannot): where the
 * precipitation actually is in time, which is the question the radar is being
 * opened to answer.
 */
export function renderRadarSummary(vm) {
  const { units, series, nowIndex } = vm;
  const timing = precipTiming(series, nowIndex, 24);
  const next = vm.next48.slice(0, 12);

  let verdict;
  if (!timing) verdict = 'No precipitation data is available for this location right now.';
  else if (timing.state === 'active') {
    verdict = timing.openEnded
      ? 'Precipitation is falling now and continues through the next day.'
      : `Precipitation is falling now and should ease around ${fmt.hourLabel(timing.endsAt, units)}.`;
  } else if (timing.state === 'incoming') {
    verdict = `Dry now. ${timing.type === 'snow' ? 'Snow' : 'Rain'} is most likely to arrive around ${fmt.hourLabel(timing.startsAt, units)}` +
      (timing.endsAt ? `, easing by ${fmt.hourLabel(timing.endsAt, units)}.` : ' and lingering into the evening.');
  } else {
    verdict = 'Nothing on the way: the next 24 hours look dry.';
  }

  const strip = next.map((hour) => `
    <li class="nowcast-hour ${(hour.pop || 0) >= 50 ? 'is-wet' : ''}">
      <span class="nowcast-time">${esc(fmt.hourLabel(hour.time, units))}</span>
      <span class="nowcast-pop">${esc(fmt.percent(hour.pop))}</span>
      <span class="nowcast-amount">${hour.precip ? esc(fmt.precip(hour.precip, units)) : ''}</span>
    </li>`).join('');

  return `
    <section class="panel">
      <header class="panel-head">
        <h2>Rain and snow timing for ${esc(vm.place.name)}</h2>
        <p class="panel-sub">Hourly forecast timing, separate from the observed and projected radar map.</p>
      </header>
      <p class="radar-verdict">${esc(verdict)}</p>
      <ul class="nowcast-strip">${strip}</ul>
    </section>`;
}

/**
 * The plain-English answer block. Real questions, answered from the actual
 * forecast rather than boilerplate — the thing a weather page is for.
 */
export function renderQuestions(vm) {
  const questions = forecastQuestions(vm);
  if (!questions.length) return '';

  return `
    <section class="panel panel-questions">
      <header class="panel-head">
        <h2>${esc(vm.place.name)} weather questions, answered</h2>
      </header>
      <dl class="qa">
        ${questions.map((qa) => `
          <div class="qa-item">
            <dt>${esc(qa.question)}</dt>
            <dd>${esc(qa.answer)}</dd>
          </div>`).join('')}
      </dl>
    </section>`;
}

/**
 * The question/answer pairs behind the block above, as data.
 *
 * Exported separately because the server also emits them as FAQ structured
 * data, and the two must never drift apart — the answer a crawler is given has
 * to be the answer on the page.
 */
export function forecastQuestions(vm) {
  const { units, days, todayIndex, current, series, nowIndex } = vm;
  const today = days[todayIndex];
  const tomorrow = days[todayIndex + 1];
  const place = vm.place.name;
  const out = [];
  if (!current || !today) return out;

  const timing = precipTiming(series, nowIndex, 24);
  const nextHours = series.slice(nowIndex, nowIndex + 24);
  const probabilities = nextHours.map((hour) => hour.pop).filter(Number.isFinite);
  const nextChance = probabilities.length ? fmt.percent(Math.max(...probabilities)) : null;
  const chanceNote = nextChance ? ` The next 24 hours peak at a ${nextChance} chance.` : ' Rain probabilities are not supplied; timing uses forecast precipitation amounts.';
  if (timing && timing.state === 'active') {
    out.push({
      question: `Is it raining in ${place} right now?`,
      answer: vm.currentIsForecast ? `The forecast estimates precipitation around the current hour in ${place}${timing.endsAt ? `, easing around ${fmt.hourLabel(timing.endsAt,units)}` : ', continuing into the next day'}. Check recent radar for observations.` : timing.openEnded
        ? `Yes — precipitation is falling in ${place} and the models keep it going through the next day.`
        : `Yes — precipitation is falling in ${place} and should ease around ${fmt.hourLabel(timing.endsAt, units)}.`,
    });
  } else if (timing && timing.state === 'incoming') {
    out.push({
      question: `Will it rain in ${place} in the next 24 hours?`,
      answer: `${vm.currentIsForecast ? 'The current-hour forecast is dry.' : 'It is dry now.'} ${timing.type === 'snow' ? 'Snow' : 'Rain'} is forecast around ` +
        `${fmt.hourLabel(timing.startsAt, units)}` +
        (timing.endsAt ? `, easing by ${fmt.hourLabel(timing.endsAt, units)}.` : ', lingering into the evening.') +
        chanceNote,
    });
  } else {
    out.push({
      question: `Will it rain in ${place} in the next 24 hours?`,
      answer: timing
        ? `No significant precipitation is forecast in ${place} in the next 24 hours.${nextChance ? ` The hourly chance peaks at ${nextChance}.` : chanceNote}`
        : `Hourly precipitation data is unavailable for ${place} right now. Check again for the next 24-hour outlook.`,
    });
  }

  out.push({
    question: `How warm does it get in ${place} today?`,
    answer: `${place} reaches a high of ${fmt.temp(today.high, units, { withUnit: true })} and drops to ` +
      `${fmt.temp(today.low, units, { withUnit: true })} overnight. Right now it is ` +
      `${fmt.temp(current.temperature_2m, units, { withUnit: true })} and feels like ` +
      `${fmt.temp(current.apparent_temperature, units, { withUnit: true })}.`,
  });

  const best = bestWindow(vm);
  if (best) {
    out.push({
      question: `What is the best time to be outside in ${place} today?`,
      answer: `${fmt.hourLabel(best.time, units)} looks like the pick — ` +
        `${fmt.temp(best.temp, units, { withUnit: true })}, ${describe(best.code, best.isDay).label.toLowerCase()}, ` +
        `wind ${fmt.wind(best.wind, units)}. Outdoor comfort scores ${comfortScore(best)} out of 100 ` +
        `(${comfortLabel(comfortScore(best)).toLowerCase()}).`,
    });
  }

  if (tomorrow) {
    const delta = tomorrow.high - today.high;
    const direction = Math.abs(delta) < 1.5 ? 'about the same as today'
      : delta > 0 ? `${fmt.tempDelta(delta, units)} warmer than today`
      : `${fmt.tempDelta(Math.abs(delta), units)} cooler than today`;
    out.push({
      question: `What is the weather in ${place} tomorrow?`,
      answer: `${describe(tomorrow.code, 1).label}, with a high of ${fmt.temp(tomorrow.high, units, { withUnit: true })} ` +
        `and a low of ${fmt.temp(tomorrow.low, units, { withUnit: true })} — ${direction}. ` +
        (Number.isFinite(tomorrow.popMax) ? `Chance of precipitation peaks at ${fmt.percent(tomorrow.popMax)}.` : `Estimated precipitation: ${fmt.precip(tomorrow.precipSum,units)} across available forecast periods.`),
    });
  }

  if (today.sunrise && today.sunset) {
    out.push({
      question: `What time is sunrise and sunset in ${place}?`,
      answer: `The sun rises at ${fmt.timeLabel(today.sunrise, units)} and sets at ` +
        `${fmt.timeLabel(today.sunset, units)}, giving ${fmt.duration(today.daylight)} of daylight.`,
    });
  }

  return out;
}

/** The most pleasant daylight hour left today, by the comfort score. */
function bestWindow(vm) {
  const todayDate = vm.days[vm.todayIndex] && vm.days[vm.todayIndex].time;
  const candidates = vm.next48
    .filter((hour) => hour.time.startsWith(todayDate) && hour.isDay)
    .filter((hour) => comfortScore(hour) !== null);
  if (!candidates.length) return null;
  return candidates.reduce((best, hour) => (comfortScore(hour) > comfortScore(best) ? hour : best));
}

/* ------------------------------------------------------------ week ahead */

/** "today", "tomorrow" or the weekday, relative to the first forecast day. */
function weekDayLabel(day, outlook, { long = true } = {}) {
  const offset = outlook.thisWeek.indexOf(day);
  if (offset === 0) return 'today';
  if (offset === 1) return 'tomorrow';
  return fmt.dayName(day.time, { long });
}

function listWords(words) {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

function capitalize(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}

/** Rain or snow, and on which days, as a clause. */
function wetClause(outlook) {
  const { wetDays, thisWeek } = outlook;
  if (!outlook.rainKnown) return null;
  if (!wetDays.length) return thisWeek.length >= 5 ? 'a dry week' : `dry for the next ${thisWeek.length} days`;
  const snowy = wetDays.filter((w) => w.snow).length;
  const kind = snowy === wetDays.length ? 'snow' : snowy ? 'rain or snow' : 'rain';
  if (wetDays.length >= 4) return `${kind} on ${wetDays.length} of ${thisWeek.length} days`;
  return `${kind} ${listWords(wetDays.map((w) => weekDayLabel(w.day, outlook)))}`;
}

function normalClause(outlook, units) {
  const v = outlook.vsNormal;
  if (!v) return null;
  if (v.verdict === 'near normal') return 'temperatures near normal';
  const amount = Math.max(1, Math.round(Math.abs(v.delta) * (units.temp === 'f' ? 9 / 5 : 1)));
  return `about ${amount}°${units.temp === 'f' ? 'F' : 'C'} ${v.delta > 0 ? 'warmer' : 'colder'} than normal`;
}

/**
 * The week in one or two sentences, in the visitor's units. Used by the page,
 * the meta description and the widget, so all three always say the same thing.
 */
export function weekHeadline(vm, outlook = weekOutlook(vm.days, vm.todayIndex, vm.almanac && vm.almanac.daily)) {
  if (!outlook) return '';
  const { units } = vm;
  const parts = [];
  const wet = wetClause(outlook);
  if (wet) parts.push(capitalize(wet));
  if (outlook.warmest && Number.isFinite(outlook.warmest.high)) {
    parts.push(`${parts.length ? 'warmest' : 'Warmest'} ${weekDayLabel(outlook.warmest, outlook)} at ${fmt.temp(outlook.warmest.high, units, { withUnit: true })}`);
  }
  const normal = normalClause(outlook, units);
  if (normal) parts.push(normal);
  if (!parts.length) return '';
  return `${parts.join(', ')}.`;
}

/**
 * Question-and-answer pairs about the week, shared by the full panel and the
 * page's structured data so the two never disagree.
 */
export function weekQuestions(vm, outlook = weekOutlook(vm.days, vm.todayIndex, vm.almanac && vm.almanac.daily)) {
  if (!outlook) return [];
  const { units } = vm;
  const place = vm.place.name;
  const out = [];
  const n = outlook.thisWeek.length;
  const span = n >= 7 ? 'this week' : `in the next ${n} days`;

  if (outlook.rainKnown) {
    const wet = outlook.wetDays;
    out.push({
      question: `Will it rain in ${place} ${span}?`,
      answer: wet.length
        ? `${capitalize(wetClause(outlook))}. ` + wet.slice(0, 4).map((w) => {
          const bits = [];
          if (Number.isFinite(w.pop)) bits.push(`${fmt.percent(w.pop)} chance`);
          if (Number.isFinite(w.mm) && w.mm >= 0.5) bits.push(`about ${w.snow && Number.isFinite(w.day.snowSum) && w.day.snowSum > 0 ? fmt.snow(w.day.snowSum, units) : fmt.precip(w.mm, units)}`);
          return `${capitalize(weekDayLabel(w.day, outlook))}: ${bits.join(', ') || 'likely wet'}.`;
        }).join(' ')
        : `No day ${span} reaches a ${40}% chance of precipitation or 1 mm of rain, so it looks dry in ${place}.`,
    });
  }

  if (outlook.warmest && outlook.coldest) {
    out.push({
      question: `What is the warmest day in ${place} ${span}?`,
      answer: `${capitalize(weekDayLabel(outlook.warmest, outlook))}, with a high of ${fmt.temp(outlook.warmest.high, units, { withUnit: true })}. ` +
        `The coldest night is ${weekDayLabel(outlook.coldest, outlook)} at ${fmt.temp(outlook.coldest.low, units, { withUnit: true })}.`,
    });
  }

  if (outlook.bestDay) {
    const d = outlook.bestDay;
    const w = dayWetness(d);
    out.push({
      question: `Which day is best to be outside in ${place} ${span}?`,
      answer: `${capitalize(weekDayLabel(d, outlook))} is the pick of these ${n} days: ${describe(d.code, 1).label.toLowerCase()}, ` +
        `a high of ${fmt.temp(d.high, units, { withUnit: true })}` +
        (Number.isFinite(d.windMax) ? `, wind up to ${fmt.wind(d.windMax, units)}` : '') +
        (w && Number.isFinite(w.pop) ? `, ${fmt.percent(w.pop)} chance of precipitation` : '') +
        '. It is ranked against the other days, not against an ideal day.',
    });
  }

  if (outlook.vsNormal) {
    out.push({
      question: `How does ${span} compare with normal in ${place}?`,
      answer: `Daytime highs average ${fmt.tempDelta(outlook.vsNormal.delta, units)} against the 20-year normal for these dates, ` +
        `so ${span} is ${outlook.vsNormal.verdict}.`,
    });
  }

  if (outlook.nextWeek) {
    const nw = outlook.nextWeek;
    const range = Number.isFinite(nw.highMin) && Number.isFinite(nw.highMax)
      ? `highs between ${fmt.temp(nw.highMin, units, { withUnit: true })} and ${fmt.temp(nw.highMax, units, { withUnit: true })}`
      : 'no reliable temperature range yet';
    out.push({
      question: `What is the weather in ${place} next week?`,
      answer: `Early guidance shows ${range}` +
        (nw.wetCount ? `, with ${nw.wetCount} of ${nw.days.length} days likely wet` : ', with no clearly wet day') +
        '. Forecasts more than a week out often change, so treat this as a trend, not a plan.',
    });
  }

  return out;
}

/**
 * "This week in {place}": a seven-day strip and the headline. The full version
 * (the Week tab and the 10-day page) adds the question-and-answer block.
 */
export function renderWeekAhead(vm, { compact = false } = {}) {
  const outlook = weekOutlook(vm.days, vm.todayIndex, vm.almanac && vm.almanac.daily);
  if (!outlook) return '';
  const { units } = vm;
  const headline = weekHeadline(vm, outlook);
  const wetSet = new Set(outlook.wetDays.map((w) => w.day));

  const strip = outlook.thisWeek.map((day, i) => {
    const condition = describe(day.code, 1);
    const isBest = outlook.bestDay === day;
    const wet = wetSet.has(day);
    const label = i === 0 ? 'Today' : fmt.dayName(day.time);
    const marks = [isBest ? 'Best day of the week' : '', wet ? 'Likely wet' : ''].filter(Boolean).join(', ');
    return `
      <li class="wk-day${isBest ? ' is-best' : ''}${wet ? ' is-wet' : ''}">
        <span class="wk-name">${esc(label)}</span>
        ${weatherIcon(condition.icon, { size: 28, className: 'wk-icon', title: condition.label })}
        <span class="wk-temps"><span class="wk-high">${esc(fmt.temp(day.high, units))}</span>
          <span class="wk-low">${esc(fmt.temp(day.low, units))}</span></span>
        ${Number.isFinite(day.popMax) ? `<span class="wk-pop">${esc(fmt.percent(day.popMax))}</span>` : ''}
        ${marks ? `<span class="wk-mark">${esc(isBest ? 'Best' : 'Wet')}</span><span class="visually-hidden">${esc(marks)}</span>` : ''}
      </li>`;
  }).join('');

  const questions = compact ? [] : weekQuestions(vm, outlook);
  const title = outlook.thisWeek.length >= 7 ? `This week in ${vm.place.name}` : `The next ${outlook.thisWeek.length} days in ${vm.place.name}`;

  return `
    <header class="panel-head">
      <h2>${esc(title)}</h2>
      ${headline ? `<p class="wk-headline">${esc(headline)}</p>` : ''}
    </header>
    <ol class="wk-strip" aria-label="${esc(title)}">${strip}</ol>
    ${compact ? '' : questions.length ? `
    <dl class="qa qa-week">
      ${questions.map((qa) => `
        <div class="qa-item">
          <dt>${esc(qa.question)}</dt>
          <dd>${esc(qa.answer)}</dd>
        </div>`).join('')}
    </dl>` : ''}
    ${compact ? '' : `<p class="panel-foot muted">Best day is ranked against the other days this week. ${outlook.vsNormal ? 'Normals use the last 20 years for the same dates.' : ''}</p>`}`;
}
