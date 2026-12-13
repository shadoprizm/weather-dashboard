# Audience: who WeatherView is built for

Decided 2026-12-12 from a Google Search Console export (Performance on Search,
last 3 months, about 2026-09-11 to 2026-12-10). Re-check on **2026-01-24**.

## The decision

1. **Primary: the week-ahead searcher.** Someone typing "weather in chicago this
   week", "chicago 10 day forecast" or "weather in chicago next week" wants one
   direct answer: which days are wet, which is warmest, which is best, and how
   the week compares to normal.
2. **Secondary: website owners looking for a free weather widget** ("weather
   widget for website", "weather iframe widget").
3. **Outdoor planning becomes a secondary feature.** The Plan tab, `/outdoor-planning`,
   `?view=plan` and `/api/plan` all keep working; they just stop leading.

## Evidence

| Measure | Value |
|---|---|
| Impressions, 3 months | 3,080 |
| Clicks, 3 months | 21 (0.7%) |
| Impressions by month | Sep 367, Oct 398, Nov 1,375, Dec 1 to 10: 940 |
| Countries | US 41%, Canada 14%, Ireland 11% |
| Devices | desktop 67% of impressions; mobile click rate 1.1% vs desktop 0.5% |

Query buckets (1,865 impressions that Google attributes to a query, 622 queries):

| Bucket | Share | Example queries |
|---|---|---|
| Plain city weather | 40.1% | dublin weather, weather in dublin |
| Week ahead / 10-day | 32.7% | weather in chicago this week, chicago 10 day forecast |
| Hourly / today | 7.5% | ottawa weather hourly |
| Widget / embed | 6.7% | weather widget for your website, weather iframe widget |
| Radar | 4.2% | local live weather radar |
| Winter (snow day, rink, commute) | 0.1% | |
| Night sky (aurora, stargazing) | 0% | |
| Trades (concrete, roofing) | 0% | |

Other signals:
- Chicago week-ahead queries already rank at positions 8 to 10 with 0 clicks:
  visible but not chosen.
- `/outdoor-planning` drew 16 impressions in 3 months.
- `/widgets` ranks around position 52 yet earned 3 of the 21 clicks.
- Dublin pages get 819 impressions at about position 46, too low to win clicks.

## The rule that was applied

Agreed before the data was read: if core forecast searches (plain city,
week-ahead, hourly, radar) exceed 80% and the niche audiences together stay
under 5%, the audience is the core forecast searcher, and phase 1 sharpens the
answer they came for. Result: core 84.5%, niches 0.1%.

## What shipped in release 2.5

- A week-ahead panel on every city page (compact) and on the 10-day page (full,
  with short answers and FAQ structured data).
- 10-day titles and descriptions that match the query: "{City} Weather This
  Week & 10-Day Forecast", with the week's headline in the description.
- Daily normals for the next 14 days from the almanac, so the week is compared
  to normal when Open-Meteo is available.
- `/widget?summary=week` and a rewritten `/widgets` page with iframe code and an FAQ.

## Re-check on 2026-01-24

Export the same report and run it through the same buckets. Targets for
week-ahead queries:
- average position 6 or better (now 8 to 13 for Chicago);
- click rate 2% or better (now 0%).

Caveats: 21 clicks is a small sample, the window leans towards winter, and title
changes can dip rankings for a few weeks before they settle.

## Deferred

- Forecast confidence from model spread (Open-Meteo ensemble service).
- A radar widget. The `/widgets` FAQ says plainly it is not offered yet.
