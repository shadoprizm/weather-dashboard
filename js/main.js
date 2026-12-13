/**
 * WeatherView — application shell.
 *
 * Owns data loading, state wiring and render orchestration. The views stay
 * pure; everything that touches the network, the DOM or the URL lives here.
 */

import * as api from './api.js?v=25';
import * as state from './state.js';
import * as fmt from './format.js';
import { esc, $, delegate, setHTML } from './dom.js';
import { skyTheme } from './wmo.js';
import { weatherIcon } from './icons.js';
import { buildViewModel as toViewModel } from './viewmodel.js?v=24';
import { createRadarMap } from './radar.js?v=21';
import * as weatherWatch from './weather-watch.js';
import { trackAction } from './analytics.js?v=24';
import { resolvePlan } from './planning.js?v=24';
import { weatherSource } from './sources.js?v=24';
import { calendarEvent } from './calendar.js';
import { planReasons, renderPlanner } from './views/planner.js?v=24';
import { renderWeekAhead } from './views/tables.js?v=25';
import { planPreferencesFromUrl, sharePlan } from './plan-share.js?v=24';
import {
  renderHero, renderHourly, renderDetails, renderDaily, errorPanel,
} from './views/forecast.js?v=24';
import {
  renderAlerts, renderAstro, renderAir, renderAlmanac, renderCompare,
} from './views/panels.js';

const REFRESH_MS = 10 * 60 * 1000;
const MAX_COMPARISONS = 8;

/**
 * What the server already knows about this page.
 *
 * City pages under `/weather/` arrive fully rendered, with a JSON block saying
 * which place they are showing and which section is open. Reading it means
 * hydration continues the page rather than restarting it: no flash of a
 * different location, no bounce back to the default view, and the clean URL
 * survives because the app stops appending `?lat=&lon=` to it.
 */
function readBootstrap() {
  const node = document.getElementById('wv-bootstrap');
  if (!node) return { page: 'app' };
  try {
    return JSON.parse(node.textContent) || { page: 'app' };
  } catch (error) {
    return { page: 'app' };
  }
}

const page = readBootstrap();

/**
 * Sections behind the tab bar.
 *
 * The hub above them — alerts and the hero, which now carries the briefing —
 * is never tabbed: it answers the question almost every visit is actually
 * asking, and hiding it behind a click would trade one problem for a worse
 * one. Everything here is rendered lazily, so opening the page costs one
 * view's worth of work instead of ten panels', and the radar does not fetch a
 * single map tile until you ask for it.
 */
const VIEWS = {
  today: ['hourly', 'details', 'air'],
  week: ['week-ahead-full', 'daily'],
  radar: [],
  almanac: ['almanac', 'compare'],
  plan: ['activities', 'astro'],
};

const VIEW_ORDER = Object.keys(VIEWS);
const visibleViews = () => VIEW_ORDER.filter(view => !$(`#tab-${view}`)?.hidden);
const DEFAULT_VIEW = 'today';

const RENDERERS = {
  hourly: renderHourly,
  details: renderDetails,
  air: renderAir,
  daily: renderDaily,
  'week-ahead-full': (vm) => renderWeekAhead(vm),
  activities: renderPlanner,
  astro: renderAstro,
  almanac: renderAlmanac,
  compare: renderCompare,
};

const session = {
  place: null,
  data: null,
  alerts: null,
  almanac: null,
  space: null,
  comparisons: [],
  selectedDay: null,
  radar: null,
  loading: false,
  view: DEFAULT_VIEW,
  // Views already painted for the current data; cleared whenever it changes.
  painted: new Set(),
  measuredPlan: null,
  planRevision: 0,
  planLoading: false,
};

/* ---------------------------------------------------------------- render */

function buildViewModel() {
  const vm = toViewModel({
    data: session.data,
    place: session.place,
    units: state.getUnits(),
    alerts: session.alerts,
    almanac: session.almanac,
    space: session.space,
    comparisons: session.comparisons,
    selectedDay: session.selectedDay,
    planPreferences: state.getPlanPreferences(),
  });
  // Keep the server's H1 ("Toronto Weather", not "Toronto"): it is what the
  // page was indexed as, and swapping it after load would be a bait-and-switch.
  if (page.heading) vm.heading = page.heading;
  vm.planLoading = session.planLoading;
  return vm;
}

function render() {
  if (!session.data) return;

  // New data or new units invalidate every painted view.
  session.painted.clear();

  const vm = buildViewModel();
  setHTML('#hero', renderHero(vm));
  setHTML('#alerts', renderAlerts(vm));
  setHTML('#week-ahead', renderWeekAhead(vm, { compact: true }));
  const historical = session.data.features?.almanac !== false;
  $('#tab-almanac').hidden = !historical;
  if (!historical && session.view === 'almanac') setView('today');
  $('#air').hidden = !session.data.air;

  paintView();
  applySky(vm);
  renderPlaces();
  renderForecastSource();
  syncWatchButton();
}

function renderForecastSource() {
  if (!session.data) return;
  const source = weatherSource(session.data.weatherProvider);
  setHTML('#forecast-source', `<a href="${source.url}" target="_blank" rel="noopener">${source.text}</a>${session.data.forecastNote ? `<span><br>${esc(session.data.forecastNote)}</span>` : ''}`);
}

/** Render the active view's panels, once per data revision. */
function paintView() {
  const view = session.view;
  if (view === 'plan' && session.data) measurePlanResults();

  if (view === 'radar' && session.place) {
    mountRadar(session.place);
    return;
  }

  if (!session.data || session.painted.has(view)) return;
  const vm = buildViewModel();
  for (const id of VIEWS[view]) {
    setHTML(`#${id}`, RENDERERS[id](vm));
  }
  session.painted.add(view);
}

/** Repaint one panel in place if its view is currently painted. */
function refreshPanel(id) {
  if (!session.data) return;
  const owner = VIEW_ORDER.find((view) => VIEWS[view].includes(id));
  if (!owner || !session.painted.has(owner)) return;
  setHTML(`#${id}`, RENDERERS[id](buildViewModel()));
}

function setView(view, { focusPanel = false } = {}) {
  if (!VIEWS[view] || view === session.view) {
    if (view === session.view && focusPanel) $(`#view-${view}`).focus();
    return;
  }

  session.view = view;
  document.body.dataset.view = view;
  trackAction('Forecast section', { section: view });
  if (view === 'plan') trackAction('Planning entered', { source: 'tab-or-link' });

  for (const name of VIEW_ORDER) {
    const tab = $(`#tab-${name}`);
    const panel = $(`#view-${name}`);
    const active = name === view;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
  }

  paintView();
  syncUrl(session.place);
  if (focusPanel) $(`#view-${view}`).focus();
}

function measurePlanResults() {
  if (session.planLoading) return;
  const plan = resolvePlan(buildViewModel(), state.getPlanPreferences());
  const key = JSON.stringify([session.place.id, session.data.fetchedAt, plan.preferences, plan.windows[0]?.start]);
  if (key === session.measuredPlan) return;
  session.measuredPlan = key;
  trackAction('Planning results', { ...plan.preferences, status: plan.status, hasResults: Boolean(plan.windows.length) });
}

/** Drive the page gradient and the auto light/dark decision from the sky. */
function applySky(vm) {
  const current = vm.current;
  if (!current) return;

  const sky = skyTheme(current.weather_code, current.is_day);
  const skyElement = $('.sky');
  if (skyElement) skyElement.dataset.sky = sky;

  const preference = state.getState().theme;
  const resolved = preference === 'auto' ? (current.is_day ? 'light' : 'dark') : preference;
  document.documentElement.dataset.theme = resolved;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#eef3fb' : '#0b1220');

  if (session.radar) session.radar.setTheme(resolved);
}

function renderPlaces() {
  const { locations, activeId } = state.getState();

  setHTML('#places', locations.map((place, i) => {
    const entry = session.comparisons.find((c) => c.place.id === place.id);
    const current = entry && entry.data && entry.data.current;
    const isActive = place.id === activeId;

    return `
      <div class="place-chip ${isActive ? 'is-active' : ''}">
        <button type="button" class="place-select" data-action="select-place" data-id="${esc(place.id)}"
                aria-current="${isActive}" title="${esc(state.placeLabel(place, { withCountry: true }))}">
          <span class="place-index" aria-hidden="true">${i < 9 ? i + 1 : ''}</span>
          <span class="place-name">${esc(place.name)}</span>
          ${current ? `<span class="place-temp">${esc(fmt.temp(current.temperature_2m, state.getUnits()))}</span>` : ''}
        </button>
        ${locations.length > 1 ? `
          <button type="button" class="place-remove" data-action="remove-place" data-id="${esc(place.id)}"
                  aria-label="${esc(`Remove ${place.name}`)}">×</button>` : ''}
      </div>`;
  }).join(''));
}

/* ----------------------------------------------------------- data loading */

async function loadPlace(place, { silent = false } = {}) {
  if (session.loading) return;
  session.loading = true;
  session.place = place;
  session.selectedDay = null;
  session.planRevision += 1;
  session.planLoading = false;

  if (!silent) {
    setHTML('#hero', '<div class="skeleton skeleton-hero" aria-hidden="true"></div>');
  }
  document.body.classList.add('is-loading');
  if (session.view === 'radar') mountRadar(place);

  try {
    session.data = await api.fetchForecast(place.latitude, place.longitude, state.getPlanPreferences());
    weatherWatch.evaluateAndRecord({ place, data: session.data });
    // These panels were rendered from the previous location; clear them so a
    // slow secondary request never shows stale data next to fresh data.
    session.alerts = null;
    session.almanac = null;
    render();
    syncSaveButton();
    syncUrl(place);
    // The radar map is mounted by paintView() when its tab is opened; if it is
    // already on screen, just recentre it.
    if (session.radar) session.radar.setCenter(place.latitude, place.longitude);
    loadSecondary(place);
  } catch (error) {
    setHTML('#hero', errorPanel(`Could not load the forecast: ${error.message}`));
    toast('Forecast request failed. Check your connection and try refresh.');
  } finally {
    session.loading = false;
    document.body.classList.remove('is-loading');
  }
}

/** Optional panels, each independently failure-tolerant. */
function loadSecondary(place) {
  const localDate = session.data.current
    ? session.data.current.time.slice(0, 10)
    : undefined;

  api.soft(api.fetchAlerts(place.latitude, place.longitude)).then((alerts) => {
    if (session.place !== place || !alerts) return;
    session.alerts = alerts;
    setHTML('#alerts', renderAlerts(buildViewModel()));
    refreshPanel('activities');
  });

  if (session.data.features?.almanac !== false) api.soft(api.fetchAlmanac(place.latitude, place.longitude, localDate)).then((almanac) => {
    if (session.place !== place || !almanac) return;
    session.almanac = almanac;
    setHTML('#hero', renderHero(buildViewModel()));
    // Repainting the hero replaces the watch button, so restore its persisted
    // state just as the main render path does.
    syncWatchButton();
    refreshPanel('almanac');
    // Normals sharpen the week summary ("colder than normal").
    setHTML('#week-ahead', renderWeekAhead(buildViewModel(), { compact: true }));
    refreshPanel('week-ahead-full');
  });

  if (!session.space) {
    api.soft(api.fetchSpaceWeather()).then((space) => {
      if (!space) return;
      session.space = space;
      refreshPanel('astro');
    });
  }

  loadComparisons();
}

/** Current conditions for every saved location, for the ranking panel. */
async function loadComparisons() {
  const locations = state.getState().locations.slice(0, MAX_COMPARISONS);

  const results = await Promise.all(
    locations.map(async (place) => ({
      place,
      data: await api.soft(api.fetchForecast(place.latitude, place.longitude)),
    }))
  );

  session.comparisons = results.filter((entry) => entry.data);
  if (session.data) {
    refreshPanel('compare');
    renderPlaces();
  }
}

function mountRadar(place) {
  const mount = $('#radar-mount');
  if (!mount) return;

  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  if (session.radar) {
    session.radar.setCenter(place.latitude, place.longitude);
    session.radar.setUnits(state.getUnits());
    return;
  }
  session.radar = createRadarMap(mount, {
    lat: place.latitude,
    lon: place.longitude,
    zoom: 6,
    theme,
    units: state.getUnits(),
  });
}

/* ------------------------------------------------------------------ URL */

function syncUrl(place) {
  // On a city page the URL is the canonical one the page was indexed under.
  // Switching sections moves along its own clean paths; nothing appends query
  // parameters to it, and following the search box away from the city drops
  // back to the dashboard rather than pretending the city page is showing
  // somewhere else.
  if (page.page === 'city') {
    const url = new URL(window.location.href);
    url.pathname = page.sectionPaths[session.view] || page.basePath;
    if (['plan', 'almanac'].includes(session.view)) url.searchParams.set('view', session.view);
    else url.searchParams.delete('view');
    syncPlanParameters(url);
    window.history.replaceState(null, '', url);
    return;
  }

  const url = new URL(window.location.href);

  // setView() can run before the first forecast has loaded, so the place is
  // optional here; the location params are filled in once it arrives.
  if (place) {
    url.searchParams.set('lat', place.latitude.toFixed(4));
    url.searchParams.set('lon', place.longitude.toFixed(4));
    url.searchParams.set('name', place.name);
  }
  if (session.view && session.view !== DEFAULT_VIEW) url.searchParams.set('view', session.view);
  else url.searchParams.delete('view');
  syncPlanParameters(url);
  window.history.replaceState(null, '', url);
}

function syncPlanParameters(url) {
  for (const [key, value] of Object.entries(state.getPlanPreferences())) {
    if (session.view === 'plan') url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
}

/**
 * Switch to another place.
 *
 * On the dashboard that is a fetch. On a city page the URL *is* the place, so
 * changing place means navigating — otherwise `/weather/toronto` would sit
 * there showing Calgary, which is exactly the mismatch between URL and content
 * that a canonical tag is supposed to prevent.
 */
function goToPlace(place) {
  if (page.page !== 'app') {
    window.location.assign(appUrl(place, session.view));
    return;
  }
  loadPlace(place);
}

/** The dashboard URL for a place, used when leaving a city page. */
function appUrl(place, view) {
  const url = new URL('/', window.location.origin);
  url.searchParams.set('lat', place.latitude.toFixed(4));
  url.searchParams.set('lon', place.longitude.toFixed(4));
  url.searchParams.set('name', place.name);
  if (view && view !== DEFAULT_VIEW) url.searchParams.set('view', view);
  return url.toString();
}

function placeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const lat = Number.parseFloat(params.get('lat'));
  const lon = Number.parseFloat(params.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  return state.normalizePlace({
    name: params.get('name') || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    latitude: lat,
    longitude: lon,
  });
}

/* --------------------------------------------------------------- search */

const searchInput = $('#search-input');
const searchResults = $('#search-results');
let searchTimer = null;
let searchHighlight = -1;
let searchItems = [];

function closeSearch() {
  searchResults.hidden = true;
  searchResults.innerHTML = '';
  searchInput.setAttribute('aria-expanded', 'false');
  searchHighlight = -1;
  searchItems = [];
}

function renderSearchResults(places, message = '') {
  searchItems = places;
  if (message) {
    searchResults.innerHTML = `<li class="search-empty" role="status">${esc(message)}</li>`;
  } else if (!places.length) {
    searchResults.innerHTML = '<li class="search-empty" role="status">No matching places</li>';
  } else {
    searchResults.innerHTML = places.map((place, i) => `
      <li role="option" id="search-option-${i}" aria-selected="false">
        <button type="button" class="search-result" data-action="pick-place" data-index="${i}">
          <span class="result-name">${esc(place.name)}</span>
          <span class="result-detail">${esc([place.admin1, place.country].filter(Boolean).join(', '))}</span>
        </button>
      </li>`).join('');
  }
  searchResults.hidden = false;
  searchInput.setAttribute('aria-expanded', 'true');
  searchHighlight = -1;
}

function moveHighlight(offset) {
  if (!searchItems.length) return;
  searchHighlight = (searchHighlight + offset + searchItems.length) % searchItems.length;
  Array.from(searchResults.children).forEach((item, i) => {
    const selected = i === searchHighlight;
    item.setAttribute('aria-selected', String(selected));
    item.classList.toggle('is-highlighted', selected);
  });
}

function pickPlace(place) {
  const added = state.addLocation(place);
  closeSearch();
  searchInput.value = '';
  searchInput.blur();
  goToPlace(added);
}

searchInput.addEventListener('input', () => {
  const term = searchInput.value.trim();
  clearTimeout(searchTimer);
  if (term.length < 2) { closeSearch(); return; }

  searchTimer = setTimeout(async () => {
    try {
      const response = await api.searchPlaces(term);
      // A slower earlier request must not overwrite a newer one.
      if (searchInput.value.trim() !== term) return;
      renderSearchResults(response.results || []);
    } catch (error) {
      if (searchInput.value.trim() !== term) return;
      renderSearchResults([], 'Location search is temporarily unavailable. Please try again.');
    }
  }, 250);
});

searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); moveHighlight(1); }
  else if (event.key === 'ArrowUp') { event.preventDefault(); moveHighlight(-1); }
  else if (event.key === 'Enter') {
    event.preventDefault();
    const chosen = searchItems[searchHighlight >= 0 ? searchHighlight : 0];
    if (chosen) pickPlace(chosen);
  } else if (event.key === 'Escape') {
    closeSearch();
    searchInput.blur();
  }
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.search')) closeSearch();
});

delegate(searchResults, 'click', '[data-action="pick-place"]', (event, button) => {
  const place = searchItems[Number(button.dataset.index)];
  if (place) pickPlace(place);
});

/* -------------------------------------------------------------- actions */

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;

  const { action } = trigger.dataset;

  if (action === 'select-place') {
    const place = state.getState().locations.find((l) => l.id === trigger.dataset.id);
    if (place) { state.setActive(place.id); goToPlace(place); }
  }

  if (action === 'remove-place') {
    state.removeLocation(trigger.dataset.id);
    session.comparisons = session.comparisons.filter((c) => c.place.id !== trigger.dataset.id);
    renderPlaces();
    const active = state.getActiveLocation();
    if (active && (!session.place || session.place.id !== active.id)) loadPlace(active);
    else render();
  }

  if (action === 'select-day') {
    const day = trigger.dataset.day;
    session.selectedDay = session.selectedDay === day ? null : day;
    // The hourly strip lives in Today, so picking a day in Week hops there.
    session.painted.delete('today');
    session.painted.delete('week');
    setView('today');
    paintView();
  }

  if (action === 'clear-day') {
    session.selectedDay = null;
    session.painted.delete('today');
    session.painted.delete('week');
    paintView();
  }

  if (action === 'open-plan') {
    trackAction('Planning CTA', { source: 'forecast-preview' });
    setView('plan', { focusPanel: true });
    document.getElementById('activities')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (action === 'plan-share') shareSelectedPlan(trigger.dataset.start, trigger.dataset.end);
  if (action === 'plan-calendar') downloadPlan(trigger.dataset.start, trigger.dataset.end);
  if (action === 'open-watch') openWatchDialog();
  if (action === 'close-watch') $('#watch-dialog')?.close();
  if (action === 'remove-watch' && session.place) {
    weatherWatch.removeWatch(session.place);
    renderWatchDialog();
    syncWatchButton();
    toast(`Stopped watching ${session.place.name}`);
  }
});

async function shareSelectedPlan(start, end) {
  if (!session.data) return;
  const vm = buildViewModel();
  const plan = resolvePlan(vm, state.getPlanPreferences());
  const selected = plan.windows.find(w => w.start === start && w.end === end);
  if (!selected) { refreshPanel('activities'); toast('That suggestion has passed. Choose a current window.'); return; }
  const method = await sharePlan(vm, plan, selected, { toast });
  if (method) trackAction('Plan shared', { ...plan.preferences, method });
}

function downloadPlan(start, end) {
  if (!session.data) return;
  const vm = buildViewModel();
  const plan = resolvePlan(vm, state.getPlanPreferences());
  const window = plan.windows.find(w => w.start === start && w.end === end);
  if (!window) { refreshPanel('activities'); toast('That suggestion has passed. Choose a current window.'); return; }
  try {
    const text = calendarEvent({ window, activity: plan.activity, place: session.place,
      timezone: vm.timezone, utcOffsetSeconds: vm.utcOffsetSeconds,
      description: planReasons(window, plan.activity, vm.units).join(' · ') });
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url;
    link.download = `weatherview-${plan.activity.id}-${window.start.slice(0,10)}.ics`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    trackAction('Plan calendar', plan.preferences);
    toast('Open the downloaded calendar file to review and save your plan.');
  } catch (error) { toast(error.message); }
}

document.addEventListener('change', (event) => {
  const key = event.target.dataset.plan;
  if (!key) return;
  const id = event.target.id;
  const change = { [key]: event.target.value };
  if (key === 'activity') change.timeOfDay = change.activity === 'stargaze' ? 'night' : 'daylight';
  state.setPlanPreferences(change);
  trackAction('Plan preference', state.getPlanPreferences());
  syncUrl(session.place);
  refreshPlan();
  refreshPanel('activities');
  if (session.data && session.view === 'plan') measurePlanResults();
  document.getElementById(id)?.focus();
});

async function refreshPlan() {
  if (!session.data || !session.place) return;
  const revision = ++session.planRevision;
  const place = session.place;
  const preferences = state.getPlanPreferences();
  session.planLoading = true;
  session.data.activityPlan = null;
  try {
    const result = await api.fetchPlan(place.latitude, place.longitude, preferences);
    if (revision !== session.planRevision || place !== session.place) return;
    session.data.activityPlan = result;
  } catch { /* Missing input is shown as unavailable, never as dry weather. */ }
  finally {
    if (revision === session.planRevision && place === session.place) {
      session.planLoading = false;
      refreshPanel('activities');
      if (session.view === 'plan') measurePlanResults();
    }
  }
}

const tablist = $('.tabs');

tablist.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-view]');
  if (tab) setView(tab.dataset.view);
});

// Standard tablist keyboard model: arrows move between tabs, Home/End jump.
tablist.addEventListener('keydown', (event) => {
  const order = visibleViews();
  const index = order.indexOf(session.view);
  let next = null;

  if (event.key === 'ArrowRight') next = order[(index + 1) % order.length];
  else if (event.key === 'ArrowLeft') next = order[(index - 1 + order.length) % order.length];
  else if (event.key === 'Home') next = order[0];
  else if (event.key === 'End') next = order[order.length - 1];

  if (!next) return;
  event.preventDefault();
  setView(next);
  $(`#tab-${next}`).focus();
});

$('#refresh').addEventListener('click', () => {
  if (session.place) loadPlace(session.place, { silent: true });
});

document.querySelectorAll('[data-units]').forEach((button) => {
  button.addEventListener('click', () => {
    state.setUnitSystem(button.dataset.units);
    syncUnitButtons();
    if (session.radar) session.radar.setUnits(state.getUnits());
    render();
  });
});

function syncUnitButtons() {
  const metric = state.isMetric();
  document.querySelectorAll('[data-units]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.units === (metric ? 'metric' : 'imperial'));
  });
}

$('#theme-toggle').addEventListener('click', () => {
  const order = ['auto', 'light', 'dark'];
  const next = order[(order.indexOf(state.getState().theme) + 1) % order.length];
  state.setTheme(next);
  toast(`Theme: ${next}`);
  if (session.data) applySky(buildViewModel());
});

/* ------------------------------------------------------- saved locations */

/**
 * The single highest-leverage thing a visitor can do: keep the place.
 *
 * Someone who arrives from a search result and saves their city has stopped
 * needing a search engine tomorrow. City pages deliberately do *not* save
 * themselves on arrival -- a saved-locations bar that fills up with every city
 * you ever glanced at is noise, and noise is the thing this site is against.
 */
/**
 * Saved locations are identified by coordinates, not by id.
 *
 * `addLocation` dedupes that way, and the same city can arrive with different
 * ids depending on whether it came from the geocoder, a deep link or a city
 * page — so anything else would show an unsaved star over a saved city.
 */
function savedMatch(place) {
  if (!place) return null;
  const id = state.locationId(place);
  return state.getState().locations.find((l) => state.locationId(l) === id) || null;
}

function isSaved(place) {
  return Boolean(savedMatch(place));
}

function syncSaveButton() {
  const button = $('#save-place');
  if (!button) return;
  const saved = isSaved(session.place);
  button.setAttribute('aria-pressed', String(saved));
  button.classList.toggle('is-active', saved);
  button.title = saved ? 'Saved — click to remove (s)' : 'Save this location (s)';
  button.setAttribute('aria-label', button.title);
}

function toggleSaved() {
  if (!session.place) return;
  const saved = savedMatch(session.place);

  if (saved) {
    if (state.getState().locations.length === 1) {
      toast('Keep at least one saved location.');
      return;
    }
    state.removeLocation(saved.id);
    session.comparisons = session.comparisons.filter((c) => c.place.id !== saved.id);
    toast(`Removed ${session.place.name}`);
  } else {
    const added = state.addLocation(session.place);
    state.setActive(added.id);
    toast(`Saved ${session.place.name} — it will be here next time`);
    trackAction('Location saved');
    loadComparisons();
  }

  syncSaveButton();
  renderPlaces();
}

const saveButton = $('#save-place');
if (saveButton) saveButton.addEventListener('click', toggleSaved);

const shareButton = $('#share');
if (shareButton) {
  shareButton.addEventListener('click', async () => {
    if (!session.data) return;
    // Loaded on demand: the canvas renderer is dead weight for the majority of
    // visits that never press it.
    trackAction('Share opened');
    const { shareForecast } = await import('./share.js?v=24');
    shareForecast(buildViewModel(), { toast });
  });
}

/* ------------------------------------------------------ local watch beta */

function syncWatchButton() {
  const button = document.querySelector('[data-action="open-watch"]');
  if (!button || !session.place) return;
  const active = Boolean(weatherWatch.getWatch(session.place));
  button.setAttribute('aria-pressed', String(active));
  button.classList.toggle('is-active', active);
  button.innerHTML = active
    ? 'Watching locally <span class="beta-tag">beta</span>'
    : 'Watch this weather <span class="beta-tag">beta</span>';
}

function renderWatchDialog() {
  if (!session.place) return;
  const active = weatherWatch.getWatch(session.place);
  $('#watch-place').textContent = state.placeLabel(session.place, { withCountry: true });

  const preset = active?.preset || 'all';
  document.querySelectorAll('input[name="watch-preset"]').forEach((input) => {
    input.checked = input.value === preset;
  });

  const remove = document.querySelector('[data-action="remove-watch"]');
  remove.hidden = !active;
  $('#watch-status').textContent = active
    ? `Last checked ${active.lastCheckedAt ? fmt.relative(active.lastCheckedAt) : 'when saved'}`
    : 'Not watching yet';

  const events = active?.events || [];
  setHTML('#watch-events', events.length
    ? events.map((item) => `
        <li>
          <p>${esc(weatherWatch.describeWatchEvent(item))}</p>
          <time datetime="${esc(item.detectedAt)}">Detected ${esc(fmt.relative(item.detectedAt))}</time>
        </li>`).join('')
    : '<li class="watch-empty">No candidate changes recorded on this device.</li>');
}

function openWatchDialog() {
  const dialog = $('#watch-dialog');
  if (!dialog || !session.place || !session.data) return;
  renderWatchDialog();
  if (!dialog.open) dialog.showModal();
}

const watchForm = $('#watch-form');
if (watchForm) {
  watchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!session.place || !session.data) return;
    const preset = new FormData(watchForm).get('watch-preset');
    try {
      weatherWatch.saveWatch({ place: session.place, preset, data: session.data });
      trackAction('Device watch saved', { preset });
      renderWatchDialog();
      syncWatchButton();
      toast(`Watching ${session.place.name} on this device`);
    } catch (error) {
      toast(error.message);
    }
  });
}

$('#geolocate').addEventListener('click', () => {
  if (!navigator.geolocation) { toast('Geolocation is not available in this browser.'); return; }
  toast('Finding your location…');

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;
      const info = await api.soft(api.reverseGeocode(latitude, longitude), {});
      pickPlace({
        name: info.city || info.locality || info.principalSubdivision || `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
        admin1: info.principalSubdivision,
        country: info.countryName,
        countryCode: info.countryCode,
        latitude,
        longitude,
      });
    },
    () => toast('Location permission denied.'),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
});

/* ---------------------------------------------------------- keyboard */

document.addEventListener('keydown', (event) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
  // The tab bar runs the standard roving-focus model itself; without this the
  // global shortcut fires too and each press skips two sections.
  if (event.target.closest('.tabs')) return;

  if (event.key === '/') { event.preventDefault(); searchInput.focus(); }
  if (event.key === 'r') { event.preventDefault(); if (session.place) loadPlace(session.place, { silent: true }); }
  if (event.key === 'u') {
    event.preventDefault();
    state.setUnitSystem(state.isMetric() ? 'imperial' : 'metric');
    syncUnitButtons();
    render();
  }
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    const order = visibleViews();
    const index = order.indexOf(session.view);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    setView(order[(index + step + order.length) % order.length]);
    return;
  }
  if (/^[1-9]$/.test(event.key)) {
    const place = state.getState().locations[Number(event.key) - 1];
    if (place) { state.setActive(place.id); goToPlace(place); }
  }
  if (event.key === 's') { event.preventDefault(); toggleSaved(); }
});

/* ------------------------------------------------------- sticky offsets */

/**
 * Publish the topbar's height so the tab bar can stick directly beneath it.
 * It changes with the saved-location row and wraps on narrow screens, so a
 * hardcoded offset would leave the tabs sliding under the header.
 */
function syncTopbarOffset() {
  const topbar = document.querySelector('.topbar');
  if (!topbar) return;
  const height = Math.round(topbar.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--topbar-h', `${height}px`);
}

let offsetFrame = null;
function scheduleOffsetSync() {
  cancelAnimationFrame(offsetFrame);
  offsetFrame = requestAnimationFrame(syncTopbarOffset);
}

window.addEventListener('resize', scheduleOffsetSync);
if ('ResizeObserver' in window) {
  new ResizeObserver(scheduleOffsetSync).observe(document.querySelector('.topbar'));
}

/* ------------------------------------------------------------- toast */

let toastTimer = null;
function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3200);
}

/* ------------------------------------------------------------- startup */

function viewFromUrl() {
  const requested = new URLSearchParams(window.location.search).get('view');
  const serverView = { overview: 'today', hourly: 'today', '10-day': 'week', radar: 'radar' }[page.section];
  return VIEWS[requested] ? requested : (serverView || DEFAULT_VIEW);
}

/**
 * Offline support and installability.
 *
 * Registered after first paint so it never competes with the forecast for
 * bandwidth, and skipped entirely on a city page render that has no JS budget
 * to spare -- it will register on the next navigation.
 */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  const register = () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      /* An unavailable service worker costs nothing; the app works without it. */
    });
  };
  // Cached modules can finish after load has already fired.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

function start() {
  document.body.dataset.view = viewFromUrl();
  document.body.dataset.section = page.section || 'overview';
  syncUnitButtons();
  renderPlaces();
  syncTopbarOffset();

  // Restore the section from the URL before the first paint, so a shared
  // link opens on the section it was shared from.
  const linkedPlan = planPreferencesFromUrl(window.location.href, state.getPlanPreferences());
  if (linkedPlan) state.setPlanPreferences(linkedPlan);
  const initialView = viewFromUrl();
  if (initialView !== DEFAULT_VIEW) {
    session.view = DEFAULT_VIEW;
    setView(initialView);
  }

  if (page.page === 'city') {
    // The page already shows this city, rendered on the server. Adopt its unit
    // system for first-time visitors, then refresh quietly in the background
    // so nothing on screen is replaced by a skeleton.
    if (state.adoptUnits(page.units)) syncUnitButtons();
    session.place = state.normalizePlace(page.place);
    if (page.data) {
      session.data = page.data; session.alerts = page.alerts; session.almanac = page.almanac;
      render();
    } else paintView();
    syncSaveButton();
    loadPlace(session.place, { silent: true });
  } else if (page.page === 'app') {
    const deepLink = placeFromUrl();
    const place = deepLink ? state.addLocation(deepLink) : state.getActiveLocation();
    if (place) loadPlace(place);
  } else {
    // Directory, guide, stories, widget builder and 404 pages are
    // server-rendered content rather than forecasts. Search, units and theme
    // still work, but forecast-only actions stay out of their header and
    // nothing here may paint over the page.
    for (const id of ['#save-place', '#share', '#refresh']) {
      const button = $(id);
      if (button) button.hidden = true;
    }

    if (page.page === 'widgets') {
      import('./widgets.js')
        .then((m) => m.setupWidgetBuilder({ origin: page.origin, toast }))
        .catch(() => {});
    }
  }

  // Keep the dashboard live without hammering the API.
  setInterval(() => {
    if (session.place && document.visibilityState === 'visible') {
      loadPlace(session.place, { silent: true });
    }
  }, REFRESH_MS);

  // The hero shows a live local clock; nudge it every minute so it stays honest.
  setInterval(() => {
    if (session.data) {
      setHTML('#hero', renderHero(buildViewModel()));
      syncWatchButton();
      refreshPanel('activities');
    }
  }, 60000);

  registerServiceWorker();
  import('./install.js').then((m) => m.setupInstallPrompt({ toast })).catch(() => {});
}

start();
