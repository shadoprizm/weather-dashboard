'use strict';

/**
 * `/widgets` — the page that gives the widget away.
 *
 * A builder rather than a code sample: pick a place, see it live, copy the
 * snippet. Every step that a site owner would otherwise have to guess at is
 * one they abandon at, and an embed that nobody installs is worth nothing.
 */

const site = require('../site');
const seo = require('../seo');
const cities = require('../cities');
const { renderDocument, escapeHtml } = require('./shell');

const AUDIENCE = [
  'Hotels and inns', 'Campgrounds', 'Marinas and yacht clubs', 'Ski hills',
  'Golf courses', 'Municipal and township sites', 'Community associations',
  'Tourism and visitor boards', 'Cottage and cabin rentals', 'Fishing and paddling clubs',
  'Farm stands and markets', 'Event and festival pages',
];

/**
 * What site owners actually search before they install a widget, answered.
 * The same pairs render on the page and as FAQ structured data.
 */
const FAQ = [
  {
    question: 'Is the weather widget really free?',
    answer: 'Yes. There is no paid tier, no account and no API key. The only condition is keeping the small credit line that links back to the forecast.',
  },
  {
    question: 'How do I add a weather widget to my website?',
    answer: 'Pick a location above, then copy either snippet. The iframe embed code works on any site that accepts HTML, including WordPress, Squarespace, Wix and plain HTML pages. The script version does the same thing and sizes itself.',
  },
  {
    question: 'Does it use cookies or track my visitors?',
    answer: 'No. The widget sets no cookies, uses no browser storage and runs no analytics. A plain iframe embed runs no JavaScript on your page at all.',
  },
  {
    question: 'Can it show the week ahead?',
    answer: 'Yes. Choose up to seven forecast days, and turn on the weekly summary for one plain sentence about the week, such as which days look wet and which is warmest.',
  },
  {
    question: 'Is there a radar widget?',
    answer: 'Not yet. Each published city has a live radar page at /weather/{city}/radar that you can link to from your site.',
  },
  {
    question: 'Can I show Fahrenheit or Celsius?',
    answer: 'Both. The widget uses the units of the location by default, and the units option switches it to metric or imperial.',
  },
];

function renderWidgetsPage() {
  const options = cities.CITIES
    .map((city) => `<option value="${escapeHtml(city.slug)}">${escapeHtml(city.label)}</option>`)
    .join('');

  const hero = `
    <section class="panel panel-hero panel-intro">
      <h1>Put the weather on your website. Free.</h1>
      <p class="lede">
        A free weather widget for your website: current conditions, up to seven days ahead and
        an optional one-line summary of the week. Copy one iframe embed code and paste it into any
        page. No account, no API key, no tracking and no charge.
      </p>
      <p>
        The only thing we ask is that you keep the “Weather powered by ${escapeHtml(site.name)}”
        credit that ships with it.
      </p>
    </section>`;

  const builder = `
    <section class="panel panel-builder">
      <header class="panel-head">
        <h2>Build your widget</h2>
        <p class="panel-sub">Change anything and the preview updates. Then copy the snippet.</p>
      </header>

      <div class="builder">
        <form class="builder-controls" id="widget-builder">
          <label class="field">
            <span>Location</span>
            <select name="city">${options}</select>
          </label>

          <label class="field">
            <span>Forecast days</span>
            <select name="days">
              <option value="0">None — current conditions only</option>
              <option value="3" selected>3 days</option>
              <option value="5">5 days</option>
              <option value="7">7 days</option>
            </select>
          </label>

          <label class="field field-check">
            <input type="checkbox" name="summary" value="week">
            <span>Weekly summary: one sentence about the week</span>
          </label>

          <label class="field">
            <span>Theme</span>
            <select name="theme">
              <option value="auto" selected>Match the visitor's device</option>
              <option value="light">Always light</option>
              <option value="dark">Always dark</option>
            </select>
          </label>

          <label class="field">
            <span>Units</span>
            <select name="units">
              <option value="">Match the location</option>
              <option value="metric">Metric (°C)</option>
              <option value="imperial">Imperial (°F)</option>
            </select>
          </label>

          <label class="field">
            <span>Accent colour</span>
            <input type="color" name="accent" value="#3b82f6">
          </label>

          <label class="field">
            <span>Width</span>
            <input type="text" name="width" value="360px" spellcheck="false">
          </label>
        </form>

        <div class="builder-preview">
          <iframe id="widget-preview" title="Widget preview" loading="lazy"
                  src="/widget?city=toronto&amp;days=3&amp;theme=auto&amp;embed=1"></iframe>
        </div>
      </div>

      <div class="snippet">
        <div class="snippet-head">
          <h3>Iframe embed code: paste this into your page</h3>
          <button type="button" class="snippet-copy" data-copy="snippet-iframe">Copy</button>
        </div>
        <pre id="snippet-iframe" class="snippet-code"><code></code></pre>
        <p class="snippet-note">
          A plain iframe: no JavaScript runs on your page at all, and the height is fixed.
        </p>

        <div class="snippet-head">
          <h3>Or, if you want it to size itself</h3>
          <button type="button" class="snippet-copy" data-copy="snippet-script">Copy</button>
        </div>
        <pre id="snippet-script" class="snippet-code"><code></code></pre>
        <p class="snippet-note">
          Loads <code>embed.js</code>, which inserts the same iframe and adjusts its height
          to fit. It reads nothing from your page and sets no cookies.
        </p>
      </div>
    </section>`;

  const docs = `
    <section class="panel">
      <header class="panel-head"><h2>Options</h2></header>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr><th scope="col">Parameter</th><th scope="col">Values</th><th scope="col">What it does</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row"><code>city</code></th><td>a published city slug</td><td>The place to show. <a href="/weather">See the list</a>.</td></tr>
            <tr><th scope="row"><code>lat</code> / <code>lon</code></th><td>coordinates</td><td>Anywhere on Earth, if your place is not in the list.</td></tr>
            <tr><th scope="row"><code>name</code></th><td>text</td><td>What to call a coordinate pair.</td></tr>
            <tr><th scope="row"><code>days</code></th><td><code>0</code>–<code>7</code></td><td>How many days of outlook to show under the current conditions.</td></tr>
            <tr><th scope="row"><code>summary</code></th><td><code>week</code></td><td>Adds one sentence about the week under the forecast days.</td></tr>
            <tr><th scope="row"><code>theme</code></th><td><code>auto</code>, <code>light</code>, <code>dark</code></td><td><code>auto</code> follows the visitor's device setting.</td></tr>
            <tr><th scope="row"><code>units</code></th><td><code>metric</code>, <code>imperial</code></td><td>Defaults to what the location's country uses.</td></tr>
            <tr><th scope="row"><code>accent</code></th><td>a hex colour</td><td>Tints the icons to match your site.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel panel-questions">
      <header class="panel-head"><h2>Weather widget questions</h2></header>
      <dl class="qa">
        ${FAQ.map((qa) => `
          <div class="qa-item">
            <dt>${escapeHtml(qa.question)}</dt>
            <dd>${escapeHtml(qa.answer)}</dd>
          </div>`).join('')}
      </dl>
    </section>

    <section class="panel">
      <header class="panel-head"><h2>The small print, in full</h2></header>
      <ul class="plain-list">
        <li><strong>It is free, with no tier above it.</strong> There is no paid version of this widget to upsell you to.</li>
        <li><strong>No tracking.</strong> The widget sets no cookies, uses no storage, and runs no analytics. We never see who visits your site.</li>
        <li><strong>It refreshes itself</strong> every 15 minutes, and is cached at the edge, so it costs your page one small request.</li>
        <li><strong>Keep the credit.</strong> The “Weather powered by ${escapeHtml(site.name)}” line links back to the forecast — that link is the whole business model.</li>
        <li><strong>Forecast data</strong> is provided by <a href="https://api.met.no/doc/License" rel="noopener">MET Norway</a> under CC BY 4.0 and normalized by WeatherView. Official alerts come from Environment Canada and the US National Weather Service where they publish them.</li>
      </ul>
    </section>

    <section class="panel">
      <header class="panel-head">
        <h2>Built for sites like yours</h2>
        <p class="panel-sub">If your visitors check the weather before they visit you, this belongs on your page.</p>
      </header>
      <ul class="chip-list">
        ${AUDIENCE.map((who) => `<li>${escapeHtml(who)}</li>`).join('')}
      </ul>
    </section>`;

  const head = seo.headTags({
    title: `Free Weather Widget for Your Website | ${site.name}`,
    description:
      'Free weather widget for your website: current conditions, a 3 to 7 day forecast and an ' +
      'optional weekly summary. Copy the iframe embed code. No account, API key or tracking.',
    canonical: site.url('/widgets'),
    image: site.url('/api/og?city=toronto'),
    imageAlt: `${site.name} website widget`,
    jsonLd: [
      seo.breadcrumbJsonLd([
        { name: site.name, path: '/' },
        { name: 'Widgets', path: '/widgets' },
      ]),
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: `${site.name} Weather Widget`,
        applicationCategory: 'WebApplication',
        operatingSystem: 'Any',
        url: site.url('/widgets'),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      seo.faqJsonLd(FAQ),
    ],
  });

  return renderDocument({
    head,
    mounts: {
      alerts: '',
      hero,
      hourly: '', details: '', air: '', daily: '', activities: '', astro: '',
      almanac: '', compare: '',
      'page-detail': builder,
      'page-context': docs,
    },
    tabs: false,
    heroPanel: false,
    bootstrap: { page: 'widgets', origin: site.origin },
  });
}

module.exports = { renderWidgetsPage, FAQ };
