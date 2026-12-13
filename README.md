# WeatherView

A weather service. No ads, no autoplay video, no cookie wall, no "unlock the
14-day forecast" upsell — just a dense, fast, detailed forecast.

Vanilla JavaScript ES modules, one dependency (Express, and only for local
dev), no build step. Deploys to Vercel as static files plus a handful of
serverless functions.

Live at **[weatherview.cloud](https://www.weatherview.cloud)**.

```bash
npm install
npm start          # http://localhost:3000
npm test           # views + parsers, offline
npm run verify     # checks the live upstream providers
```

## Release 2.5: week-ahead

Built for the people who actually search: "weather in {city} this week" and
"{city} 10 day forecast" were a third of Search Console impressions, while
outdoor planning drew almost none. Evidence and the re-check date are in
[docs/AUDIENCE.md](docs/AUDIENCE.md).

- **This week panel.** Every city page opens with one sentence about the week
  ("Rain Tuesday and Wednesday, warmest Friday at 12°C, about 3°C colder than
  normal.") and a seven-day strip marking wet days and the best day. The 10-day
  page carries the full version with short answers and FAQ structured data.
- **Normals.** `GET /api/almanac?days=14` adds a `daily` array of 20-year normal
  highs, lows and wet-day odds, from the same single archive fetch.
- **Titles that match the search.** 10-day pages are titled "{City} Weather
  This Week & 10-Day Forecast" and lead their description with the week.
- **Widget summary.** `/widget?summary=week` (or `data-summary="week"`) adds
  the same sentence to the embeddable widget; the `/widgets` page now has
  iframe code up front and an FAQ.
- The Plan tab moves to the end and the planning guide leaves the home hero.
  Its URLs, shared plans and `/api/plan` are unchanged.

## Release 2.1: outdoor plans (now a secondary feature)

The Plan tab accepts an activity, a 30–180 minute duration and daylight/night preferences.
It returns up to three future, non-overlapping suggestions with complete hourly coverage and
weather reasons. Missing rain or wind data never implies favourable conditions. Calendar
export uses the forecast location's time zone and rejects clock-change intervals.
Preferences remain on the visitor's device; analytics receives only activity, duration and
time-of-day enums. `GET /api/plan?lat=&lon=&activity=run&duration=60&timeOfDay=daylight`
exposes the same planner for native clients, with no cache of time-sensitive suggestions.
Mobile section pages use a compact conditions header; city pages reuse server-delivered
forecast data while refreshing in the background. Existing city URLs and structured data remain.

## What it does

**Forecast**
- Current conditions with feels-like, dew point, pressure trend, visibility,
  UV, cloud cover and gusts
- 48-hour hourly strip with a temperature curve and precipitation-probability
  bars; click any of the next 14 days to load that day hour by hour
- 14-day outlook with proportional high/low range bars
- Metric ⇄ imperial toggle that re-renders instantly (data is always fetched
  in metric and converted client-side, so one cache entry serves everyone)

**The briefing** — a plain-language summary written from the raw numbers:
when precipitation starts and stops, where the temperature is heading, whether
the wind is the story, what tomorrow looks like relative to today.

**Live radar** — animated recent precipitation on a slippy map built from
scratch. Drag to pan, scroll to zoom, scrub the timeline.

**Alerts** — official government warnings from Environment Canada and the
US National Weather Service, plus locally computed watches (heat, cold, wind,
snow, rainfall, freezing rain, thunderstorms, fog, frost, UV, air quality)
that work everywhere on Earth. Computed watches are labelled as such and
never dressed up as official.

**Best time to…** — every hour of the next two days scored for running,
walking the dog, cycling, patio weather, gardening, line-drying laundry,
stargazing and golden-hour photography, then reduced to the best window.

**Sun & moon** — sunrise/sunset with a live sun-position arc, day length and
how much it changed since yesterday, golden hour, moon phase drawn from the
synodic cycle, a stargazing score for tonight, and an aurora watch driven by
NOAA's planetary K index.

**Air quality** — AQI with the pollutant breakdown, plus pollen where the
upstream model covers it.

**Almanac** — today against 20 years of records for the same calendar day:
normal high and low, record high and low with their years, typical rainfall,
and the odds of a wet day. This is what makes "18°" mean something.

**Your locations, ranked** — saved cities sorted by how pleasant it is to be
outside in each of them right now.

**Watch this weather (device beta)** — four deterministic presets compare the
next 36 hours with the prior forecast and keep deduplicated candidate changes
in this browser. It creates no account, sends no notification and makes no
claim to run while the browser is closed; it is the silent proving ground for
the future monitoring product.

**Share cards** — the forecast as a picture: where, how warm, and what the sky
is about to do. The share button renders it on a canvas and hands it to the OS
share sheet; `/api/og` renders the same card server-side so a pasted link
previews as the actual weather. The PNG encoder and the stroke font it draws
with are in `api/_lib/og/` — about 600 lines, no dependencies.

**A free website widget** — `/widget` is a small server-rendered forecast panel
any site can embed, with a builder and documentation at `/widgets`. A plain
`<iframe>` embed runs no JavaScript at all, sets no cookies, and shows no ads.
It carries one link back.

**Weather stories** — a deterministic scan finds material forecast events,
then GPT-5.6 Luna turns the selected evidence into one concise draft. A person
checks every claim before publishing. Public stories show their source data and
automatically leave the index and sitemap when the forecast is no longer
current. See [docs/WEATHER_STORIES.md](docs/WEATHER_STORIES.md) for the workflow
and cost guardrail.

**Install it** — a web app manifest and a service worker, so it opens from the
home screen instantly and still shows the last forecast with no signal. The
install prompt waits for a second visit before it says anything.

## Pages

Three kinds of URL, and the difference between them matters.

**`/` — the dashboard.** The app: your saved locations, live radar, the unit
toggle, keyboard shortcuts. Client-rendered, because it is a tool you come back
to rather than a page you land on.

**`/weather/{city}` — the city pages.** 149 cities, each with three sections:

```
/weather/toronto              current conditions, briefing, hourly, air, alerts, answers
/weather/toronto/hourly       every hour of the next 48, as a table
/weather/toronto/10-day       14 days, as a table, with sunrise and sunset
/weather/toronto/radar        live radar plus when the precipitation reaches you
```

These are **rendered on the server**. The complete forecast is in the first
HTTP response — no JavaScript needed to read it, nothing fetched afterwards to
make it make sense — and then the same markup hydrates into the dashboard, so
the tab bar, the radar and the unit toggle all come alive in place. A crawler,
a screen reader and a phone on a train platform all get the same page.

Each section exists because it is a distinct thing people search for *and*
carries content the overview does not. A section that could not justify both
would just be the overview under a second URL.

The catalogue in `api/_lib/cities.js` is curated rather than generated. Every
city on Earth is searchable in the dashboard; a *published page* is a promise
that the place is worth one. See [docs/GROWTH.md](docs/GROWTH.md) for how the
list grows.

**`/weather`, `/widgets`** — the directory of every published city, and the
widget builder.

**`/weather-stories`** — timely, reviewed weather briefings. Drafts are stored
in Git and return 404 until published; expired stories remain readable as
archived forecast snapshots but become `noindex`.

## Layout

The dashboard is a **hub plus five sections**, not one long scroll.

The hub is always visible and never tabbed: active alerts, current conditions,
today's high and low, how that compares with normal, an outdoor-comfort score,
and the plain-language briefing. That is what almost every visit is actually
asking, and it answers without scrolling.

Everything else sits behind a tab bar that pins below the header as you scroll:

| Section | Contents |
|---|---|
| **Today** | Hourly strip, condition detail tiles, air quality |
| **Week** | 14-day outlook (pick a day to load it hour by hour in Today) |
| **Radar** | Animated precipitation map |
| **Plan** | Best-time-to activity windows, sun and moon |
| **Almanac** | 20-year records, your locations ranked |

Sections render lazily, so opening the page costs one section's work rather
than ten panels', and the radar does not request a single map tile until you
open it. The active section lives in the URL (`?view=radar`), so a shared link
opens where it was shared from.

Keyboard: `/` search · `u` units · `r` refresh · `s` save this location ·
`1`–`9` location · `←` `→` section.

## Architecture

```
index.html            Shell and panel mount points
style.css             Design system: tokens, sky themes, components
js/
  main.js             Data loading, state wiring, render orchestration
  api.js              Client for this app's own /api/* proxy
  viewmodel.js        Payloads -> the shape every view reads (shared with the server)
  state.js            Units, saved locations, theme (localStorage)
  weather-watch.js    Device-local watch presets, baselines and candidate events
  share.js            Canvas share card + Web Share
  install.js          Add-to-home-screen prompt
  widgets.js          The widget builder on /widgets
  widget-frame.js     Height reporting, inside an embedded widget only
  format.js           Unit conversion and display formatting
  wmo.js              WMO code → label, icon, sky theme, intensity
  icons.js            Hand-built SVG weather icons and glyphs
  insights.js         Narrative, activity scoring, watches, moon, comfort
  radar.js            Dependency-free slippy map + radar animation
  dom.js              Escaping, delegation, small helpers
  views/forecast.js   Hero, briefing, hourly, details, daily
  views/panels.js     Alerts, activities, astro, air, almanac, compare
  views/tables.js     Full hourly/daily tables and the Q&A block
api/
  _lib/handlers.js    Transport-agnostic request handlers
  _lib/pages.js       Document handlers: city pages, directory, sitemap, robots
  _lib/site.js        Brand and absolute origin, in one place
  _lib/cities.js      The published city catalogue
  _lib/stories.js     Story validation, publishing state and freshness
  _lib/story-generation.js  Event selection + Luna structured-output client
  _lib/seo.js         Titles, descriptions, canonicals, structured data
  _lib/render/        Server rendering: shell injection, city, widget, sitemap
  _lib/og/            PNG encoder, stroke font, raster surface, share card
  _lib/alerts/        Alert providers (nws, eccc) + merge registry
  _lib/xml.js         Minimal XML reader for ECCC's feeds
  _lib/upstream.js    Outbound fetch with timeouts and soft failure
  _lib/cache.js       In-process TTL cache
  _lib/serve.js       Vercel function adapters (JSON and document)
  *.js                One thin file per route
embed.js              The one-line widget loader for third-party sites
sw.js                 Service worker: shell cache + last good forecast
manifest.webmanifest  Web app manifest
icons/                App icons (npm run build:icons regenerates the PNGs)
server.js             Local dev server, mounts the same handlers
scripts/              Provider verification, icon build
content/stories/      Version-controlled story drafts and published articles
test/                 Smoke, parser and page-rendering tests
docs/GROWTH.md        The growth plan, and what is left for a person to do
docs/WEATHER_DATA.md  Commercial provider decision and release gates
docs/WEATHER_STORIES.md  Editorial workflow, cost guardrail and rollout gates
docs/WIDGET_OUTREACH.md  Outreach templates and privacy-safe conversion reporting
```

Two things are worth calling out:

**The views are pure functions** from view-model to HTML string. They never
touch the network or global state. That is why `npm test` can exercise the
entire render path in Node against a synthetic forecast — no browser, no
network, no mocking framework.

**Local dev and production run the same code.** `server.js` and the Vercel
functions both mount `api/_lib/handlers.js`, and both mount the same document
handlers behind the same paths. There is no "works locally, breaks on deploy"
gap.

**The server renders with the browser's own views.** `api/_lib/render/views.js`
imports the ES modules in `js/` and calls the identical functions — there is no
second implementation of the hero, or the hourly strip, or the alert card to
keep in step. The page shell comes from `index.html` itself: the server fills
in its mount points rather than keeping a copy of the markup. That is why
`npm test` can assert on a complete city page without a browser.

## Data sources

| Source | Used for | Key required |
|---|---|---|
| [Visual Crossing](https://www.visualcrossing.com/) | Primary current, hourly and extended forecast when `WEATHER_PROVIDER=visual-crossing` | Yes; server-only `VISUAL_CROSSING_API_KEY` |
| [Open-Meteo](https://open-meteo.com/) | Forecast fallback during the trial, air quality, geocoding and historical archive | No for the non-commercial prototype; paid customer endpoints require `OPEN_METEO_API_KEY` |
| [RainViewer](https://www.rainviewer.com/) | Radar frames and tiles | No |
| [NWS](https://www.weather.gov/documentation/services-web-api) | Official US alerts | No |
| [ECCC](https://eccc-msc.github.io/open-data/) | Official Canadian alerts | No |
| [NOAA SWPC](https://www.swpc.noaa.gov/) | Planetary K index | No |
| [CARTO](https://carto.com/attributions) / [OpenStreetMap](https://www.openstreetmap.org/copyright) | Radar base map tiles | No |
| [BigDataCloud](https://www.bigdatacloud.com/) | Browser-only reverse geocoding after explicit geolocation consent | No |
| [Vercel AI Gateway](https://vercel.com/ai-gateway/models/gpt-5.6-luna) | Optional GPT-5.6 Luna story drafts, usage and budgets | Automatic OIDC on Vercel |

Forecast and search calls are proxied through `/api/*`, so credentials stay on
the server and responses can be cached. BigDataCloud's free client endpoint is
the deliberate exception: its terms prohibit server-side calls, so the browser
contacts it only after the visitor clicks **Use my location** and grants location
permission. See [docs/WEATHER_DATA.md](docs/WEATHER_DATA.md) for the licensing,
privacy and commercial-release gates.

### Alert coverage

| Region | Provider | How |
|---|---|---|
| Canada | Environment and Climate Change Canada | Nearest site's citypage document, discovered from the Datamart |
| United States | National Weather Service | Point-queryable GeoJSON alerts API |
| Everywhere else | — | Locally computed watches only |

Providers live in `api/_lib/alerts/`. Each exports
`{ id, label, covers(lat, lon), fetchAlerts(lat, lon) }` and returns the
normalised shape `{ id, event, headline, description, instruction, severity,
onset, expires, area, sender, url, source }`. `alerts/index.js` queries every
provider whose bounds contain the point, concurrently, and merges the results.
Adding a country is one module plus one line in the registry.

**How the Canadian lookup works.** ECCC has no point-queryable alert API, and
the Datamart layout is not what its own documentation describes — the paths
below were established by probing the live service. Warnings ship either as
CAP XML in a date/office/hour tree, or inside the per-site citypage documents.
WeatherView uses the citypage route:

1. `today/citypage_weather/docs/site_list_en.csv` — ~844 named sites with
   coordinates, cached for a week.
2. Find the nearest site to your point.
3. Per-site documents are **not addressable by site code**. They live under
   `today/citypage_weather/{PROV}/{HH}/` with timestamped filenames like
   `20260818T013045.101Z_MSC_CitypageWeather_s0000430_en.xml`, so the filename
   has to be discovered from the hour's directory listing rather than
   constructed. The resolver walks back from the current UTC hour until the
   site turns up, and takes the newest revision. Listings are cached for five
   minutes and amortise across every site in a province.
4. Read the `<warnings>` block from that document.

Because MSC has already moved this tree once (everything gained a `/today/`
prefix), the root is resolved from a candidate list rather than hardcoded, and
the legacy path remains a fallback.

Two consequences worth knowing:

- Warnings are reported for the **nearest named site**, not for your exact
  coordinates. ECCC issues by forecast region and the named site anchors that
  region, so they normally agree — but the lookup refuses any point more than
  150 km from a site rather than report something misleading.
- Border cities legitimately match both providers. Detroit sits 5 km from
  Windsor, so you may see an ECCC warning next to an NWS one. Each card is
  labelled with its source and area, and that cross-border view is usually
  what you want. NWS answers an out-of-area point with HTTP 400 rather than an
  empty list, which the registry treats as coverage information, not a fault.

The citypage feed carries the warning headline and a link to the full
bulletin, not the bulletin text, so Canadian alerts render as a headline plus
a "Read the full bulletin" link. NWS alerts include the complete text inline.

### Verifying the upstream providers

The parsers are unit-tested against captured payloads, but formats drift and
only a live check proves the real endpoints still match:

```bash
npm run verify                    # defaults to Ottawa
npm run verify -- 43.65 -79.38    # any lat/lon
```

There is also a probe on the live service itself:

```
/api/health?probe=1&lat=45.42&lon=-75.70
```

It reports, per provider, whether the upstream is reachable, how many ECCC
sites parsed, which site your point resolved to and how far away it is. This
matters because "no warnings in effect" and "the feed broke" both return an
empty alert list — the probe is what tells them apart.

The offline verifier checks every field the UI reads, confirms a radar tile actually renders at
the URL template the app builds, and exits non-zero if a required assumption
broke. Optional providers only warn, because the app already degrades
gracefully when they are down. Worth running after any upstream outage, or on
a schedule.

The silent monitoring trial samples Toronto, Ottawa, Vancouver, New York,
London and Sydney every six hours through GitHub Actions. It compares each
forecast with the previous sample, retains only the normalized fields used by
the deterministic evaluator, and sends nothing to visitors:

```bash
npm run monitoring:sample   # samples the cached production weather endpoint
npm run monitoring:summary  # summarize the accumulated local trial directory
npm run monitoring:replay   # replay stored v2 evidence through the current 36-hour policy
```

The scheduled workflow carries its state in an Actions cache scoped to the
repository and keeps 30-day artifacts for review. `monitoring-trial/` is ignored locally; it never
contains visitor data or provider credentials. Sampling the production endpoint
also records whether the primary provider or automatic fallback answered.

## API

| Endpoint | Purpose | CDN cache |
|---|---|---|
| `GET /api/weather?lat=&lon=` | Forecast + air quality | 5 min |
| `GET /api/geocode?q=` | Place search | 24 h |
| `GET /api/alerts?lat=&lon=` | Official alerts | 3 min |
| `GET /api/radar` | Radar frame index | 2 min |
| `GET /api/almanac?lat=&lon=&date=` | 20-year normals and records | 24 h |
| `GET /api/space` | Planetary K index | 15 min |
| `GET /api/health` | Health and cache stats | — |
| `GET /api/health?probe=1&lat=&lon=` | Alert-provider self-check | — |
| `GET /api/og?city=` | Share card as a 1200x630 PNG | 10 min |
| `GET /widget?city=` | Embeddable forecast panel | 5 min |
| `GET /weather/{city}` | Server-rendered city page | 5 min |
| `GET /weather-stories[/{slug}]` | Reviewed weather-story pages | 1 h |
| `GET /sitemap.xml`, `/robots.txt` | Crawl surfaces | 1 h |

## Deploying

Push to a Vercel-connected repository. `vercel.json` sets the CSP and security
headers, maps the clean URLs onto the functions, and disables the build step;
`api/*.js` are picked up as Node functions automatically. Serving the site
needs no AI key. The separate draft-generation command accepts a direct
`OPENAI_API_KEY` or Vercel AI Gateway; Gateway deployments authenticate
automatically with `VERCEL_OIDC_TOKEN`.

Before enabling subscriptions or advertising, configure commercially permitted
weather sources and set `COMMERCIAL_MODE=1`. In that mode WeatherView refuses
the free Open-Meteo hosts unless `OPEN_METEO_API_KEY` is present; customer keys
automatically select Open-Meteo's `customer-` endpoints. The complete decision
record and unresolved Visual Crossing contract question are in
[docs/WEATHER_DATA.md](docs/WEATHER_DATA.md).

Two details worth knowing:

- `functions["api/*.js"].includeFiles` ships `js/**` and
  `content/stories/**` into the function bundle. The server imports the views
  dynamically and reads story JSON at runtime, neither of which the bundler can
  trace on its own.
- `SITE_ORIGIN` overrides the canonical origin. It defaults to
  `https://www.weatherview.cloud`, which is the host the apex redirects to —
  canonicals, the sitemap, share-card URLs and the widget embed snippet all
  derive from it, so pointing it at a host that redirects would put a few
  hundred redirecting URLs in the sitemap. Set it on preview deployments so
  they do not claim production's canonicals.

### Website analytics (PostHog)

`js/posthog-analytics.js` adds PostHog page views and three named clicks on the
public pages, alongside the unchanged Vercel Web Analytics module. The site has
no build step, so the project key and host are the placeholders
`__POSTHOG_PROJECT_TOKEN__` and `__POSTHOG_API_HOST__`. While either is a
placeholder, nothing loads. A release commit sets them to the project's public
client key and `https://us.i.posthog.com`. The SDK is self-hosted under
`assets/vendor/posthog-js-1.445.6/`, and the CSP allows only that ingestion
host. The privacy page describes exactly what is sent, so change it together
with the module. `test/posthog-analytics.mjs` checks the two against each other.

### After deploying, once

Verify the domain in Google Search Console and submit `/sitemap.xml`. Nothing
in this repository can do that for you, and until it is done the 599 URLs it
generates are invisible. [docs/GROWTH.md](docs/GROWTH.md) has the rest.

## Ideas not yet built

Roughly in order of value for effort:

1. **Push alerts** — a Web Push subscription so severe watches reach your
   phone. Needs VAPID keys, a subscription store and a cron function to
   evaluate thresholds. The highest-value thing left: it is what turns a
   return visitor into someone who never opens a search engine for weather.
2. **Commute-cast** — save two times and two places; get a one-line verdict
   for each leg of the day.
3. **Lightning proximity** — strike density near the point, from a public
   sferics feed.
4. **Snow-day / school-bus index** — a Canadian-winter composite of snowfall
   rate, wind chill, visibility and freezing rain.
5. **Historical charts** — "this month vs the last 20 Augusts" as a small
   multiple. The archive endpoint already returns the data.
6. **Ski and rink conditions** — base depth, freeze-thaw cycles, and a
   backyard-rink index from consecutive sub-zero nights.
7. **Model disagreement** — Open-Meteo exposes multiple weather models; a
   spread indicator would show when forecasters are actually guessing.
8. **More cities** — the catalogue is 149 places, grown from real query data
   rather than generated. [docs/GROWTH.md](docs/GROWTH.md) explains the rule.

The account boundary and first paid workflow are specified in
[docs/PRO_MONITORING.md](docs/PRO_MONITORING.md). Free visitors remain
anonymous; accounts begin when a customer asks WeatherView to persistently
monitor, synchronize or deliver personalized weather.

## Attribution and licence

Forecast data provided by [Visual Crossing](https://www.visualcrossing.com/).
Fallback, air-quality, geocoding and current Almanac data use
[Open-Meteo](https://open-meteo.com/) under its non-commercial prototype terms
and CC BY 4.0 attribution requirements. Radar imagery by RainViewer. Base map
tiles by CARTO, data © OpenStreetMap contributors.

MIT.
