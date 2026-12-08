# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

You can also check the
[release page](https://github.com/visualize-admin/electricity-prices-switzerland/releases)

# Unreleased

Nothing yet.

# 2.58.12 - 2026-12-08

- Security: the Docker image re-runs `apt upgrade` on every build and ships `cross-spawn` 7.1.1, resolving the OpenSSL and cross-spawn HIGH findings that blocked the 2.58.11 image publish (#838)

# 2.58.11 - 2026-12-08

- Fix: the Sunshine CSV link in the footer points to the latest published Sunshine data instead of the energy-prices period, which is already 2027 while no 2027 Sunshine data exists yet (PELCOMDB-2825, #837)

# 2.58.10 - 2026-12-02

- Release 2.58.9 again with the German and Italian translations updated from Accent: its Docker image was not published because those locale files were behind Accent, so the `pnpm locales:export` check in the publish workflow failed

# 2.58.9 - 2026-12-02

- Fix: the list filter no longer crashes on regex metacharacters such as `wil SG)`; search terms are matched as literal text instead of a regular expression (#832)
- Storybook: the map screenshot stories take their filters and data as args and a SUNSHINE SAIDI map story joins them; the map colour scale is shared with the app, the deck.gl canvas has an explicit size (React 19 ignored its `100%` default), and recorded GraphQL mocks accept enum values as strings (ELC-709, ELC-747, #828, #835)
- CI: the E2E tests start when the Vercel preview is ready, are skipped for outdated commits, and pass the branch and PR to Argos and the metrics reporter (ELC-744, #830)
- CI: cancel superseded workflow runs, cache only Chromium, retry failed Playwright tests once, make the frozen lockfile explicit, and fetch only the latest commit for the static checks (ELC-717, #827)
- Security: resolve the Trivy HIGH/CRITICAL findings: cross-spawn 7.1.0, `ws` 8.23.0, pnpm dropped from the runtime image (its bundled `tar` and `cross-spawn` were flagged), and a rebuilt base image with Debian's `krb5` and `zstd` security updates

# 2.58.8 - 2026-11-10

- Power stability chart: in the compact (mobile) view, the unit ("Anzahl/Jahr" / "%") sits on the operator name's line, right-aligned, and each row reserves space for its axis numbers instead of overlapping the row above (ELC-743, #826)

# 2.58.7 - 2026-11-10

- Release 2.58.6 again: its Docker image was not published because the Italian locale file was missing the trailing semicolon in its `Plural-Forms` header, which Accent exports

# 2.58.6 - 2026-11-09

- Price components: the dynamic tariff range no longer depends on the `dynamicElectricityTariffs` flag, which was already active in production; the range now reads "(min. 7.75 – max. 9.25, dynamic)" (ELC-741, #815, #821)
- Operator pages: operators without municipalities have a detail page again, with their name loaded from LINDAS; the empty municipalities row is hidden and a bare `/sunshine/operator/<id>` URL redirects to the overview (ELC-655, #818)
- Price components, price distribution and canton comparison warn by name about selected operators without prices; the warning is hidden when the price components chart shows "No data" (#818)
- Price distribution chart: the legend has its own row with percentage labels and ticks, min and max labels sit above the median line with a white outline, annotation lines end at the x-axis and no longer cross labels, the chart has a minimum height, and the tooltip is positioned relative to the chart and uses the hovered bar's colour (ELC-707, #777, #820)
- Power stability chart: the median threshold line is labelled, and the compact ratio layout keeps a 100% axis and its spacing (ELC-697, #772, #824)
- CI: bump GitHub Actions (docker/login-action 4.8.0, docker/build-push-action 7.4.0, docker/setup-buildx-action 4.4.1, upload-artifact 7.0.2, download-artifact 8.0.2) and group Dependabot Actions updates into one PR per run (#811, #823)
- Tooling: bump Playwright to 1.65.0 and drop Playwright Testing Library, fixing Chromium installs on Ubuntu 26.04 runners; Sunshine integration snapshots follow the current LINDAS data, where 585 operators shift the network cost medians (ELC-742, #817)

# 2.58.5 - 2026-10-27

- Fix: Vercel deployments failed because Node.js 26 is not available there; `engines.node` is back to `24.x` while development, CI and Docker stay on Node.js 26
- Security: resolve Trivy HIGH findings: `@graphql-tools/utils` 12.0.2, `undici` 8.12.3 and `zod` 4.6.7 (with the query-state and flag helpers migrated to the zod 4 API)

# 2.58.4 - 2026-10-27

- Tooling: update to Node.js 26 across CI, Docker, `.nvmrc`, `engines` and `@types/node`; the Nix dev shell and lockfile follow
- Fix: remove an unused `useFlags` re-export flagged by knip

# 2.58.3 - 2026-10-22

- Price components: the dynamic tariff ranges and their hint are behind the `dynamicElectricityTariffs` flag again; append `?flag__dynamicElectricityTariffs=true` to show them
- Tariffs Development: the compare-with chips use the same colours as the chart lines, and the lines follow the chip order (#774)
- Security: bump vite from 7.3.5 to 7.3.7 (CVE-2026-112942)

# 2.58.2 - 2026-10-15

- Fix: select styling: placeholder on the comparison multi-selects, focus only changes border and arrow colour (shared `--input-border-color`), popup matches the input width with the same gap above and below
- Security: resolve Dependabot alerts: bump next to 15.5.28, @sentry/nextjs to 10 (drops the vulnerable OpenTelemetry instrumentations), Storybook to 8.6.19 and Argos to the current majors; pin patched shell-quote, pbkdf2, smol-toml, @graphql-tools/*, postcss-selector-parser, @fastify/busboy, webpack-dev-middleware, adm-zip, serialize-javascript, moment, fast-uri, js-yaml and browserslist via pnpm overrides
- CI: bump GitHub Actions (actions/checkout, docker/build-push-action, docker/setup-buildx-action, docker/metadata-action, wearerequired/git-mirror-action)

# 2.58.1 - 2026-10-15

- Canton pages show the metering rate in Tariffs Development (empty chart before) and Price Components (ELC-737, #800)

# 2.58.0 - 2026-10-15

- Price components show the dynamic tariff range on the total too, computed from the grid usage rates (ELC-164, #795)
- English (development only): price component tooltips, the grouped/individual municipalities toggle and the Indicators tab show text instead of translation keys (#793)
- Sunshine overview: the network level filter shows the full description (e.g. "Medium-voltage network (network level 5)") instead of the bare code; the English, French and Italian descriptions now match the German ones (ELC-696, #791)
- Sunshine Costs and Tariffs: the network costs card is titled "Network Costs" instead of repeating the network level selected in the dropdown above (ELC-696, #796)

# 2.57.1 - 2026-10-15

- Release 2.57.0 again: its Docker image was not published because the German, French and Italian dynamic tariffs hint in the repository differed from Accent. The hint now reads "Es handelt sich um einen dynamischen Tarif." and its French and Italian equivalents

# 2.57.0 - 2026-10-15

- Price components show the range of dynamic grid usage tariffs from LINDAS in brackets, with a hint; this replaces the `dynamicElectricityTariffs` flag (#788)
- Price components warn about compared operators without prices, and leave them out of the legend, which now shows names instead of ids (#788)
- Price components without a value, like the metering rate of canton medians, are hidden instead of showing "undefined" (#788)
- Tariffs Development shows the metering rate again, now that there is more than one year of data; it is listed after grid usage and no longer resets to total when switching tabs (ELC-730, #783)
- Line charts hide the tooltip for years without a value, and start the y-axis at 0 when all values are equal (ELC-730, #783)
- CSV exports, coverage ratios and the municipality lookup are cached in Redis when `REDIS_URL` is set, shared by all instances and by the CSV warmup at server start (#787)
- Price observations are no longer cached on their own: the GraphQL response cache covers them, as it already did in `vanilla` cube query mode (#787)
- Fix the CSV export warmup at server start failing with "this.fetch is not a function" (#787)
- Coverage ratios are cached per SPARQL endpoint, so an admin's endpoint override no longer leaks into other users' results (#787)
- Admin caches page counts only GraphQL response cache keys instead of every key in Redis (#787)
- Admin API Status page shows the `CUBE_QUERY_MODE` next to the default SPARQL endpoint (#787)
- `Hint` with a `severity` replaces `HintBlue` (#788)
- `pnpm mocks:graphql <url>` records the GraphQL responses of a page as typed unit test mocks (#788)

# 2.56.1 - 2026-10-14

- Release 2.56.0 again: its Docker image was not published because the locale files were missing a source reference

# 2.56.0 - 2026-10-14

- Electricity tariff tabs label years consistently when multiple years are selected: Canton Comparison shows "Year: …" above each chart, Tariffs Development and Price Components no longer show a single year in the subtitle, and Price Components bar labels start with their year (ELC-729, #780)
- Operator price evolution chart in the map details panel fetches one averaged row per period from the new `operatorMeanObservations` GraphQL field instead of every municipality row (BKW: 1.4 MB → 2.6 kB) (#781, #785)
- Operator page loads the documents for the "Download reports & tariffs" popover only when the popover is first opened, instead of on every page load (#782)
- Hand-written SPARQL for the cube queries (observations, dimension values, cube health), selected with `CUBE_QUERY_MODE` (`cube-view` default, `vanilla`, or `shadow` to compare both in the background and report mismatches). No change unless the variable is set (#786)

# 2.55.1 - 2026-10-07

- Update French Sunshine indicator descriptions (energy and network tariffs, network costs, outage information, SAIDI, SAIFI) from Accent

# 2.55.0 - 2026-10-07

- GraphQL response cache can be shared between server instances through Redis, enabled by setting `REDIS_URL`. The admin caches page shows which backend is in use (#779)
- Keep merged or renumbered municipalities (e.g. Andelfingen, Neckertal, Moutier) on the map with their prices, and fix their detail pages returning 404 (#778)
- Admin caches page shows and clears the caches used by API routes (previously showed 0 entries for most), and lists the new municipality lookup cache (#778)
- Operator page price components chart: a legend explains the bar colors, the "Compare with" chips use the same colors, and the current operator is shown first (ELC-703, #773)
- Security: bump sharp to 0.35.5 (GHSA-wq5f-xc86-pv6w), source-map-js to 1.2.2 (CVE-2026-93749) and @graphql-tools/utils 10.x to 12.0.1 (CVE-2026-104852)

# 2.54.9 - 2026-10-01

- Fix the map detail panel freezing the browser when the highlighted value label touches a line (infinite loop in the label placement)

# 2.54.8 - 2026-10-01

- Security: bump brace-expansion (CVE-2026-102276, CVE-2026-102278) and undici (CVE-2026-19534, CVE-2026-84961, CVE-2026-85152); upgrade pnpm to 10.34.6 in the Docker image, removing the bundled-dependency version patches

# 2.54.7 - 2026-09-29

- Map detail panel chart shows the selected price component instead of always Total; annual metering cost is charted in CHF/year
- Keep the highlighted value label on detail panel charts inside the chart and clear of the lines
- Map detail panel for an operator shows the operator mean (as in the tooltip and list) instead of the first municipality's value, and its chart shows one averaged line per year instead of one line per municipality (ELC-726)
- Results list shows a municipality's coverage-weighted mean, as its map color does, instead of a plain mean of its operators
- Municipality map colors ignore operator rows without a value instead of counting them as 0; a municipality with no value at all is shown as without data
- Operator tooltip shows no value instead of 0.00 for an operator without data, as on the map and in the list
- Canton map colors use the canton median shown in the list and tooltip instead of a weighted mean of all municipalities
- Map legend min and max show the range of the canton or operator figures in those views, instead of always the municipality range
- Sunshine map legend min and max come from the operator figures drawn on the map and no longer skip 0 values

# 2.54.6 - 2026-09-28

- Write CHF per year as "CHF/Jahr" (fr "CHF/an", it "CHF/anno", en "CHF/year") instead of "CHF p. a.", matching the other per-year units. This also changes the annual metering cost column headers in the CSV data export
- Align the annual metering cost map legend with the Rp./kWh legend
- Fix German SAIFI description ("Unterbrüche" instead of "Minuten" per year) and French count per year unit ("Nombre/an")
- Translate the SAIDI/SAIFI typology (e.g. "Unplanned") and network level values in the Sunshine map detail panel
- Show "SAIDI/SAIFI Unplanned" instead of "Total" in the Sunshine map legend and tooltip when the unplanned typology is selected
- Show the peer group name instead of its id in the Sunshine map image export caption
- Remove the trailing period from the long indicator labels in the Sunshine indicator selector and map image export caption
- Fix missing accent in French "Catégories"

# 2.54.5 - 2026-09-24

- Translate price component and product values in the map detail panel (ELC-723)
- Show CHF p.a. instead of Rp./kWh for annual metering cost in the map tooltip and detail panel (ELC-725)

# 2.54.4 - 2026-09-17

- Show operators with a 0 tariff in the map detail panel (ELC-724)

# 2.54.3 - 2026-09-11

- Fix municipality detail panel using another municipality's price for the same operator (ELC-722)

# 2.54.2 - 2026-09-10

- Sync pnpm overrides with the lockfile so CI frozen-lockfile install succeeds
- Bump next to 15.5.24 and sharp to 0.35.4 for Trivy CRITICAL/HIGH (CVE-2026-75604, GHSA-2xp9-vwfh-vxw4, GHSA-rgj7-g3m4-5g8c)

# 2.54.0 - 2026-09-10

- Add /admin/caches to clear in-process LRU caches without a restart
- Fix production CSV downloads timing out (504) on cold SPARQL queries by caching tariff and municipalities exports and warming current + previous period on boot (#741)
- Speed up the map popover tariff-development chart: skip empty pre-2025 coverage SPARQL and fetch only the plotted price component (#744)
- Improve municipality detail-page loading with an immediate spinner and concurrent fetches (#745)
- Fix price development mini-chart in the map popover: show the highlighted price, stop clipping the last-year dot, and allow scrubbing on touch (#743)
- Show a keyboard focus ring on interactive elements (#751)
- Cap mobile drawers at 90% of the viewport so they no longer overshoot on small phones (#750)
- Tell users to type a canton in the comparison dropdown empty state (#748)
- Put a space between the operator name and unit in map tooltips (#749)
- Draw canton-comparison vertical guidelines through the annotation offset so they reach the last row (#747)
- Use a default cursor on chips that are not clickable or deletable (#746)

# 2.53.0 - 2026-09-03

- Pin fast-uri to a patched release for Trivy HIGH CVEs
- Fix canton comparison axis labels repeating and dots being misplaced on small domains like metering rate
- Fix chart tooltips drifting on scroll on operator detail pages (#698)
- Fix price components card labels being cut off when the card is narrow
- Hide peer-group median in chart legends when no median is available (#700)
- Disable cantons without data in the comparison dropdown (#685)
- Fix line-chart tooltips missing on mobile in municipality view (#683)
- Include applied filters and source on downloaded map images
- Match legend and tooltip line swatch widths (#711)
- Fix map electricity/indicators control collapsing into empty boxes on mobile by switching to a select
- Fix mobile search selecting a municipality on the map; Close now clears the selection, View on map applies it (#691)
- Fix operator comparison dropdown overflowing the viewport on mobile (#699)
- Fix mobile main nav staying open after selecting Overview on the home page (#694)
- Fix two municipality tooltips showing in parallel on mobile (#692)
- Switch electricity detail tabs to a select below the large breakpoint so labels stay readable

# 2.52.0 - 2026-08-31

- Add energy prices/sunshine diagnostics: CLI subcommands, admin page, map-URL inference (#681)
- Fix batch of Dependabot alerts via pnpm overrides and dependency bumps (#682)

# 2.51.1 - 2026-08-27

- Fix sunshine map using the electricity tab's period instead of its own, causing a gray map (#675)

# 2.50.0 - 2026-08-26

- Fix gray areas on the operator/municipality map
- Add gray-area scan mode to the energy prices debugging CLI
- Add e2e check for deck.gl console errors on the map

# 2.49.0 - 2026-08-24

- Add offers feature, with fallback to 2025 data when unavailable
- Fix ability to compare with more than one municipality (#667)
- Fix design imperfection in language switcher (#666)
- Add source for operator/municipality provenance
- Make observations coverage ratio respect network level
- Add energy prices debugging CLI and integration tests
- Upgrade Node.js to 24 and vulnerable dependencies
- Update current period to 2027

# 2.48.1 - 2026-06-16

- Fixed duplicate observations rows

# 2.48.0 - 2026-06-10

- Derive operator municipality coverage from offers, not observations

# 2.47.0

- API status, document download debug & Municipality status moved to admin

# 2.46.0 - 2026-05-27

- Add units in Preisverteilung & Kantonsvergleich chart on operator page #650
- Fix tooltip positioning in those charts #649

# 2.45.3 - 2026-05-26

- Better debugging for Gever download documents

# 2.45.0 - 2026-05-11

- Address CSV problems from #643 and #645
- Use reference id to download gever documents #647
- Add year legend in price distribution histograms when multiple years are selected #644

# 2.44.0 - 2026-04-23

- Changed main menu navigation on mobile to use a burger menu
- Improvements towards the mini charts: Removed any occurrences of NaN, prevented label overlaps and fixed chart alignments.
- Mini charts period indicator now highlights the selected period
- Added missing formatting to costs and tariffs card values

# 2.43.0 - 2026-04-16

- Added small resolution in map download
- Analytics is fixed and users need to consent before they are sent
- Fix home images on ref/abn
- Improve search (support for diacritics and remove municipalities without offers)

# 2.42.1 - 2026-04-14

- Update nextjs to 15.5.15

# 2.42.0 - 2026-04-09

- Improve map chart hovering with unit displays, text length adjustments and style changes
- Costs & tariffs (latest-year) dot chart: hovering or tapping a dot only changes **opacity**, not the base fill color (avoids a misleading jump to the highlight color).
- Cards on the sunshine indicator pages now break earlier to prevent weird visual bugs
- Numbers across the application follow a set of formatting rules which have been consolidated and improved for user experience

# 2.41.0 - 2026-04-09

- Ability to download the Sunshine data as CSV
- Operational standards charts show trends over time and peer comparison instead of histograms.
- Map: Hovering on a canton or operator now shows a tooltip with the entity name and current price component value ([#610](https://github.com/visualize-admin/electricity-prices-switzerland/pull/610))
- Map: Show "no data" tooltips when hovering over areas with no data ([#611](https://github.com/visualize-admin/electricity-prices-switzerland/pull/611))
- Electricity detail page: Tab-based layout with tabs ([#604](https://github.com/visualize-admin/electricity-prices-switzerland/pull/604))

# 2.40.4 - 2026-04-07

- Fix comparison group values on overview page ([#585](https://github.com/visualize-admin/electricity-prices-switzerland/pull/585))

# 2.40.3 - 2026-03-2

- Matomo should work again

# 2.40.2 - 2026-03-26

- Update undici and picomatch for vulnerabilities

# 2.40.0 - 2026-03-26

- Map
  - High-resolution map image download with A3/A4 paper size selection ([#444](https://github.com/visualize-admin/electricity-prices-switzerland/issues/444))
  - Fix map search highlighting wrong municipality ([#581](https://github.com/visualize-admin/electricity-prices-switzerland/issues/581))
  - Fix legend min/max values changing when switching comparison groups ([#583](https://github.com/visualize-admin/electricity-prices-switzerland/issues/583), [#589](https://github.com/visualize-admin/electricity-prices-switzerland/issues/589))
- Sunshine
  - Fix wrong comparison group medians displayed on the operator overview page ([#584](https://github.com/visualize-admin/electricity-prices-switzerland/issues/584))
  - Fix unit translations (Anzahl/Jahr, X Tage) not adapting to the selected language ([#572](https://github.com/visualize-admin/electricity-prices-switzerland/issues/572))
- Add link to status page on error

# 2.39.1 - 2026-03-17

- Security
  - Upgrade serialize-javascript to address GHSA-5c6j-r48x-rmvq, bypass vuln detection of CVE-2026-29786 and CVE-2026-31802

# 2.39.0 - 2026-03-12

- Graphdb endpoints can be configured as env variable

# 2.38.12 - 2026-02-26

- Upgrade rollup & minimatch for fixable vulns

# 2.38.10 - 2026-02-19

- Use new locales exported from Accent

# 2.38.9 - 2026-02-17

- Use sha256 for SignatureMethod when communicating with eIAM

# 2.38.7 - 2026-02-16

- Upgrade apollo to fix vulnerability
- Use sha256 for DigestMethod when communicating with eIAM

# 2.38.1 - 2026-01-29

- Data
  - Consider https://lindas.cz-aws.net as a graphdb host. This allows the
    data from Lindas Graphdb to be correctly loaded

# 2.38.0 - 2026-01-28

- Map
  - Improve support for coverage ratio and operator filtering based on network level

# 2.37.0 - 2026-01-27

- Admin
  - Session config system was moved to /admin/session-config
- Performance
  - Allow for more usage of the Apollo server cache, improves page loading performance
    and dynamic data loading
  - Allow for metrics to be collected on Vercel preview deployments
- Chore
  - Use pnpm instead of yarn (improves CI performance and security)

# 2.36.4 - 2026-01-21

- Update locales

# 2.36.3 - 2026-01-20

- Bug
  - Map not a function due to older browser not putting a map on iterators
- Build
  - Detects and lower chances of inconsistencies in build id (#564)

# 2.36.1 - 2026-01-19

- Electricity page
  - Alignment of selects ([#560](https://github.com/visualize-admin/electricity-prices-switzerland/pull/560))

# 2.36.0 - 2026-01-19

- Map
  - Display municipality name on map ([#556](https://github.com/visualize-admin/electricity-prices-switzerland/pull/556))
  - Improve tooltip on mobile
  - Pointer events allow copy functionality to work correctly
- Sunshine detail pages
  - Correct unit for SAIFI/SAIDI chart on sunshine detail page ([#557](https://github.com/visualize-admin/electricity-prices-switzerland/issues/557))
- Tariffs
  - Align tariff combobox ([#550](https://github.com/visualize-admin/electricity-prices-switzerland/pull/550))
- General
  - Translate default label for "all_grid_operators" ([#549](https://github.com/visualize-admin/electricity-prices-switzerland/pull/549))
  - Improve "no data available" styling ([#548](https://github.com/visualize-admin/electricity-prices-switzerland/pull/548))

# 2.35.0 - 2026-01-14

- Sunshine Detail pages
  - Mobile: Can navigate across pages
  - Mobile: Controls improvements
  - Mobile: Tick labels appear on power stability horizontal stacked bar chart and costs/tariffs latest year dot chart
- Map
  - Mobile: Can scroll detail sheet

# 2.34.0 - 2026-01-14

- Overview page
  - Only show relevant sunshine categories in dropdown [#526](https://github.com/visualize-admin/electricity-prices-switzerland/issues/526)
- Overview page + Detail page
  - Correct handling of "0" & "null" data for SAIDI/SAIFI. Null shows "no data" while 0 is shown. [#499](https://github.com/visualize-admin/electricity-prices-switzerland/issues/499)
- Map
  - Ensures typology is not displayed on the sunshine map details panel, as for now Franc rule has no subcategories [#500](https://github.com/visualize-admin/electricity-prices-switzerland/issues/500)
  - Mobile: Improve the mobile drawer and map interaction [#380](https://github.com/visualize-admin/electricity-prices-switzerland/issues/380)
- Map details panel
  - SAIDI/SAIFI correctly show peer group median in details panel chart [#505](https://github.com/visualize-admin/electricity-prices-switzerland/issues/505)
- Operational standards detail page
  - Operator without data now display "-" and no chart, see `/sunshine/operator/85/operational-standards#main-content`, [#499](https://github.com/visualize-admin/electricity-prices-switzerland/issues/499)

# 2.33.1 - 2026-01-12

- Security
  - Ignore CVE-2025-68973 and CVE-2025-6020 that we are not affected with

# 2.33.0 - 2026-01-12

- Costs and Tariffs page

  - Show trends arrows on in tariffs tabs

- Sunshine map
  - Remove "keine Zuteilung" (no allocation) option from dropdown [#519](https://github.com/visualize-admin/electricity-prices-switzerland/issues/519)
  - Revert grid cost color thresholds [#435](https://github.com/visualize-admin/electricity-prices-switzerland/issues/435)

# 2.32.0 - 2026-01-08

- Map
  - Improve dropdown menu styling: titles now use secondary text color (#6B7280) for better visual distinction from clickable entries
  - Add loading indicator when downloading map images [#444](https://github.com/visualize-admin/electricity-prices-switzerland/issues/444)
  - Fix "Sort by" label being cut off in map list
  - Fix filter input field height to match adjacent select components
  - Align zoom button margins with legend positioning
- Overview page
  - Improve overview page responsive layout: cards now stack vertically below 1280px (xl breakpoint) and have better responsive padding
- Detail pages
  - Fix SAIDI/SAIFI Chart Download #513
  - Improve responsiveness of latest year dot charts #503
  - Make median diamond more visible [#508](https://github.com/visualize-admin/electricity-prices-switzerland/issues/508)
- General
  - Make layout generally more compact
  - Several design fixes from design review #501
- Home page
  - Removed "Service Quality" link in sunshine section

# 2.31.0 - 2026-01-06

- Franc rule is now a sequential color palette [#469](https://github.com/visualize-admin/electricity-prices-switzerland/issues/469)
- Display medians for power stability in overview page [#479](https://github.com/visualize-admin/electricity-prices-switzerland/issues/479)
- Display medians for power stability in power stability detail page [#479](https://github.com/visualize-admin/electricity-prices-switzerland/issues/479)
- Operational standards chart in detail pages shows other peer group operators [#493](https://github.com/visualize-admin/electricity-prices-switzerland/issues/493)
- Map update to reflect current data and remove outdated gray areas in Wallis region [#494](https://github.com/visualize-admin/electricity-prices-switzerland/issues/494)
- Fix inconsistent display of "Informationen zu Ausfällen" indicator, which showed "Yes/No" on the map but "0/1" in the detail sidebar [#400](https://github.com/visualize-admin/electricity-prices-switzerland/issues/400)

# 2.30.1 - 2025-12-15

- Update locales

# 2.30.0 - 2025-12-11

- Franc rule is now top level indicator, replaces compliance
- Days in advance and outage notification are removed from the map

# 2.29.1

- Upgrade esbuild to latest version 0.27.1 to prevent vulnerabilty problems (that did not affect us)

# 2.29.0

- Upgrade next.js to solve CVE-2025-55182 (app not using Server components, so we were not affect anyway)

# 2.28.1 - 2025-11-26

- Fix a bug where the SPARQL client would not take into account the session endpoint URL

# 2.28.0 - 2025-11-26

- Add new links in footer and fixing broken links ([#475](https://github.com/visualize-admin/electricity-prices-switzerland/pull/475))
- Improve display of /\_system/api-status

# 2.27.0 - 2025-11-25

- Feat: Display timely paper submissions on "compliance" tab (fix [#468](https://github.com/visualize-admin/electricity-prices-switzerland/issues/468))

# 2.26.2 - 2025-11-20

- Solve CVE-2025-64756 by removing npm after package installation in Docker image

# 2.26.0 - 2025-11-19

## Map

- Feat: Sunshine details panel only show relevant information according to indicator [#410](https://github.com/visualize-admin/electricity-prices-switzerland/issues/410)
- Fix: Hovering operator layer is fixed (see [#403](https://github.com/visualize-admin/electricity-prices-switzerland/issues/403))
- Fix: Custom color thresholds for network costs display correctly in the legend (see [#435](https://github.com/visualize-admin/electricity-prices-switzerland/issues/435))
- Fix: Custom franc rule for 2026 was not correctly applied (see [#434](https://github.com/visualize-admin/electricity-prices-switzerland/issues/434))

## Sunshine Overview

- Fix: Remove "Notification days in advance" from Sunshine Overview "Compliance" card (see [#455](https://github.com/visualize-admin/electricity-prices-switzerland/issues/455))

## Sunshine Costs and Tariffs

- Fix: Correctly show Rp/Kwh for net tariffs and energy tariffs (see [#460](https://github.com/visualize-admin/electricity-prices-switzerland/issues/460))
- Fix: Only display sunshine categories in Costs And Tariffs page (see [#411](https://github.com/visualize-admin/electricity-prices-switzerland/issues/411))

## Sunshine SAIDI SAIFI

- Fixed incorrect SAIDI/SAIFI values displayed on the map due to attribute name typo (#453)
- Added tooltips to SAIDI/SAIFI charts on the power stability details page (#432)
- Corrected planned value calculation in SAIDI/SAIFI charts (now: total - unplanned)
- Removed peer group comparisons and updated comparison table to use unplanned values instead

## Technical

- Deactivate map on end-to-end tests that do not need it (improves e2e tests speed)

# 2.25.2 - 2025-11-17

- Fix operator not showing on the sunshine map (#415)

# 2.25.1 - 2025-11-13

- Update translations

# 2.25.0 - 2025-11-13

- Technical improvements

  - Better E2E screenshot testing with Argos visual regression
  - Removed mock DuckDB for sunshine data, now using int.lindas.admin.ch
  - Refactored session config and SPARQL client handling

- Map Page

  - Different thresholds for network costs based on data requirements

- Developer Experience
  - Extracted advanced information from README to dedicated documentation

# 2.24.0 - 12/11/2025

- Map Page

  - When viewing Sunshine indicators on the map, the details panel now displays the relevant indicator information
  - Added info dialogs next to compliance indicator selector and in the legend to help users understand the data
  - Removed "planned" option in typology selector when viewing SAIDI/SAIFI
  - Compliance color palette on map has a different threshold depending on year (after 2026, we use 60CHF, before 75CHF)

- Detail Pages - Price Components

  - The grouping button now only appears when view an operator serving multiple municipalities or a municipality served by multiple operators
  - Fixed the layout when viewing grouped price data to be more readable

- Detail Pages - Sunshine Network Costs & Tariffs

  - Added information dialog buttons to overview cards
  - Fixed navigation years to properly use the current period (2026)
  - Only display relevant sunshine categories

- Detail Pages - Sunshine SAIDI/SAIFI

  - Improved the sorting in the chart
  - Do not display values with null

- Detail Pages - Operational Standards (Compliance)

  - Fixed incorrect label for "timely paper submission" on compliance pages

- Data & Technical Improvements

  - Default development period is now set to 2026
  - Fixed retrieval of peer group data from the database
  - Improved color mapping for peer group medians in charts
  - Better handling of electricity price yes/no values from data source
  - Fixed chip label colors to properly contrast with their background
  - Added missing translation for "high energy density"
  - Various translation corrections

# 2.23.0 - 2025-11-06

- Ability to switch SPARQL endpoint for the current user through a password protected interface

# 2.22.2 - 2025-10-16

- API Page Status
  - API queries were broken resulting in false positive alerts.

# 2.21.1 - 2025-10-15

- Updated translations from Accent

- Home page
  - Updated map preview images

# 2.21.0 - 2025-10-06

- Map pages

  - Lakes in blue on map

- Sunshine details page
  - Peer group options are sorted numerically in the selector
  - Correct unit for grid tariff
  - Correct unit for SAIFI

# 2.20.0 - 2025-09-30

- Sunshine Detail Page

  - Fix Progress Overtime colors when comparing

- Sunshine Map
  - Fix "Outage Information" on the map

# 2.19.0 - 2025-09-30

- Sunshine Map & Detail Pages

  - Feat: Periods go from 2024 to 2026
  - Feat: Can show outage info days in advance indicator on the map
  - Fix: Use CHF/km for NE5 & NE7, use CHF/kVA for NE6 when viewing Network Costs indicator
  - Fix: Remove mention of Product variety in compliance description
  - Fix: Year is correctly shown in operational standard cards
  - Fix: Peer group is correctly retrieved

- Localization
  - Feat: Update locales from accent

# 2.18.1 - 2025-09-30

- Sunshine Map page

  - Add Franc Rule support (currently only visible for Compliance indicator)

- Sunshine Details page

  - Fix: Progress over time chart for SAIDI/SAIFI now shows all available years
  - Fix: Source & date information is now properly displayed from Lindas

- Sunshine Overview page

  - Fix: Filters now default to H4/NE7 instead of previous defaults

- Refactoring

  - Add biome config for improved linting
  - Update wiki types to latest specifications
  - Upgrade Lingui to latest version 3
  - Rename typology into saidiSaifiType for better clarity
  - Apply some biome linting rules across codebase

- Chore

  - Use checkout v4 in CI/CD pipeline

- Testing
  - Update tests to reflect recent changes

# 2.18.0 - 2025-09-29

- Map

  - Fix: Tooltips z-index is now higher than the filters selects
  - Fix: Tooltips no longer cut by window

- Sunshine Map

  - Fix: Palette for compliance is reverted

- SPARQL client
  - Feat: Created at request time and part of the GraphQL context

# 2.17.0 - 2025-09-25

- Sunshine Map

  - Feat: Peer groups are now fetched server side to populate the Sunshine selectors
  - Feat: Add info dialog to Peer Group selector
  - Fix: Tooltip content was wrong when an operator was selected
  - Fix: Wrong layers would sometimes appear selected in case of operator serving multiple municipalities

- Map

  - Feat: Holding Cmd/Ctrl key when clicking on map directly opens the link in a new tab
  - Feat: Peer group selector filters the map according to the peer group
  - Feat: The median does not change when changing the peer group selector
  - Fix: Disable drag rotate on the map (was possible when holding Meta key)
  - Fix: Get correctly the overall median from Lindas

- Detail pages and map details panel
  - Feat: Skeletons are used when loading charts to prevent layout shifts

# 2.16.1 - 2025-09-18

- Fix

  - Translations for loading reports

- Chore
  - Adjust Sentry sample rate

# 2.16.0 - 2025-09-18

- Feat
  - Improve download documents (always show button)

# 2.15.8 - 2025-09-10

- Feat
  - Update translations

# 2.15.7 - 2025-09-09

- Fix
  - Page change glitch on localized domains

# 2.15.6 - 2025-09-09

- Fix
  - Domain locale routing should work again on prod

# 2.15.5 - 2025-09-08

- Fix
  - Removed bad string

# 2.15.4 - 2025-09-08

- Fix
  - Untranslated content for tooltip was removed

# 2.15.3 - 2025-09-08

- Fix
  - Update Perl to remove vuln CVE-2023-31484

# 2.15.1 - 2025-09-08

- Ignore two CVEs that cannot be exploited

# 2.15.0 - 2025-09-08

- Feat

  - `CURRENT_PERIOD`, `FIRST_PERIOD` can be set via runtime environment variables

- Refactor
  - Default flags for application can be set at runtime via the same
    method as runtime environment variables

# 2.14.0 - 2025-09-04

- Fix
  - Municipality details page: Operator municipalities displayed respect coverage ratio threshold (0.25) and depends on
    period selected.

# 2.13.0 - 2025-09-03

- Feat

  - Energy prices details links from details panel passes along the current filter state
  - Hide metering rate for price evolution charts in detail pages

- Fix
  - Hover on canton list correctly shows the canton median
  - Hover on canton list draws a canton overlay on the map

# 2.12.2 (2025-09-02)

- Feat

  - Validate and sanitize energy prices query parameters

- Fix
  - Language is persisted when navigating from overview to map page
  - Server side rendering

# 2.12.0 (2025-09-02)

- Style

  - Changed Median Peer Group to correct color and shape
  - Introduced Median Total to line charts

- Feat

  - Introduction of mobile drawer on map

- Fix
  - Do not show error message for "Annual metering rate" without years

# 2.11.5 (2025-08-27)

- Fix
  - Map image can be downloaded

# 2.11.4 (2025-08-27)

- Feat
  - Hide "Grid surcharge" from Price Distribution Histogram & Canton Comparison in details page

# 2.11.3 (2025-08-26)

- Feat

  - Smaller font sizes for combobox and multi-combobox
  - Button and IconButton sizes

- Fix
  - Active state of sidebar links for sunshine sidebar items

# 2.11.1 (2025-08-26)

- `CURRENT_PERIOD` is 2026

# 2.11.0 (2025-08-26)

- Fix
  - `PUBLIC_URL` can be configured at runtime

# 2.10.0 (2025-08-26)

- Feat

  - Added OG tags to the app
  - Added custom tooltip to all button groups

- Style
  - Support for meteringrate and annualmeteringcost predicates
    - Annual metering cost is shown on the map (CHF/year)
    - Metering rate is derived from annual metering cost and shown in Rp./kWh to be consistent with other price components. It is displayed in the operator details page.
  - Support for operator coverage ratio: The coverage ratio is used to filter out observations with a coverage ratio inferior to 25% and used to compute a weighted mean when a municipality has multiple operators.
  - Improved the styling of the info banner fixed alignment
  -
- Fix

  - Minor UI styling issues
  - Added custom tooltip to all button groups

# 2.9.0

- Feat

  - Map: Add zoom in/out buttons
  - Map: Boolean legend for "Service Quality" and "Compliance" sunshine tabs

- Fix

  - Improved Ratio view on Power Stability Charts

- Maintenance

  - Added Power Stability chart card to storybook
  - Correctly fetch indicator median from SPARQL
  - Made dots on dot chart correct hovering color when multiple operators are selected
  - Data: Correctly fetch indicator median from SPARQL
  - Charts: Made dots on dot chart correct hovering color when multiple operators are selected
  - Map: Search can be used while the details panel is opened

- Maintenance

  - Added dot chart Storybook
  - Dropdown design adjustments
  - Ascending and descending labels are translated when switching languages on the map page

- Feat
  - Anchor details page in order to skip large header

# 2.8.2 - 2025-08-19

- Fix

  - Vulnerability on form-data library

# 2.8.1 - 2025-08-19

- Fix

  - Prevents cache contamination in Apollo Response Cache
  - Disable URQL hydration (due to potentially confusing behavior with build time rendering)

- Feat
  - Default service is SPARQL

# 2.8.0 - 2025-07-16

- Feat

  - Mock data: Add data for years 2022 & 2023
  - Mock data: Add missing values for years 2024 & 2025

- Fix

  - Footer links can be updated through Accent

# 2.7.0 - 2025-07-15

- Feat

  - Map Page: Network costs is the default Sunshine indicator shown
  - Sunshine Details: Overview filter state is backed by URL, reloading the page keeps the filters
  - Overview: SAIDI & SAIFI charts correctly display

- Fix

  - Map Page: Zoom in/out animation works again

- Chore

  - Ability to set flags at runtime without rebuilding

# 2.6.2 - 2025-07-10

- Features

  - Sync locales from Accent

# 2.6.1 - 2025-07-10

- Fix

  - Download documents: Can download documents again

# 2.6.0 - 2025-07-10

- Features

  - Costs and Tariffs: Use Combobox instead of ButtonGroup for network level
  - Map Page: Same hover style on Energy Prices vs Sunshine Map
  - Map Page: Scroll is disabled on map unless user holds ctrl or cmd key
  - Map Page: Lower min zoom and larger max zoom
  - Map Detail Panel: Peer group median yearly data is shown in details panel
  - Network Costs: Yearly peer group medians are shown
  - Sunshine Overview: Only data for current operator is fetched
  - Sunshine Overview: Peer group median yearly data is shown
  - Sunshine Detail Pages: Invert comparison card & peer group card

- Fix

  - Charts: Tooltip legend symbol does not get squished
  - Map Page: Shadow for tooltip
  - Map Detail Panel: "viewBy.progress" no longer appears in "View By" select

# 2.5.0 - 2025-07-09

- Features

  - Sunshine Map Page: Added peer group filtering functionality
  - Sunshine Map Page: Enhanced map legend with indicator-specific titles, formatting, and info slugs
  - Sunshine Map Page: Implemented server-side median retrieval using database-stored values
  - Sunshine Map Details Panel: Add "Show all Sunshine Indicators" button in map details panel

- Refactors

  - Domain: Split domain data file to improve code organization

- Fix

  - Map Details Panel: Tab indicator correctly selected when switching between electricity & sunshine tabs
  - Details Page: Show more/less button in on municipalities list does not trigger layout change
  - App Banner: Header title is correctly translated
  - SAIFI/SAIDI Detail Page: Added tooltip to "Overall" & "Ratio"
  - Sunshine Map Parameters: Border of search field is correct
  - Sunshine Map Parameters: Show 2025 in year
  - Sunshine Overview: Prevent Network selector to be squished

- Dev

  - Progress Overtime Chart: Add stories

# 2.4.0 - 2025-07-07

- Features

  - Added Overview Details Page
  - Add Operational Standards Page
  - Add links to Sunshine Map to Home page
  - Add Operational Standards indicators to map page
  - Ability to switch behind Lindas or Mocked data (see Readme "Sunshine Data Service" for more information)

- Enhancements

  - Add Query state to details pages
  - Add ability to debug info dialog slugs (via flag\_\_debugInfoDialog)

- Fixes

  - Fix some of the info dialogs used

# 2.3.1 - 2025-06-26

- Fixes

  - Add missing translations

# 2.3.0 - 2025-06-25

- Features

  - Click on operator on Sunshine map brings details panel and zooms in the operator
  - Click Details button from details panel while showing a Sunshine indicator brings to the correct sunshine page
  - The details panel for the sunshine map shows the correct chart for the selected indicator

- Enhancements

  - Added sortable filters to Power Stability Chart
  - Added average annotations indicator to Power Stability Chart

- Maintenance

  - Added AA (Afar) language and script for populating it with msgid - this allows for finding msgid within the app, this is a temporary solution

# 2.2.0 - 2025-06-20

- Features

  - Operator list is showing in the map page when on sunshine indicators
  - Added story for map tooltip
  - Use same map tooltip as energy for sunshine map
  - Hover on operator list for sunshine indicators highlights operators on map
  - Sunshine map has better styling and is closer to the current prices map
  - Added Latest Year indicator to map details panel mini line chart
  - Added support for visualizing Dynamic Tariffs, data support to come in the future

- Fixes

  - Unify the way we handle different metrics in charts

- Maintenance

  - Added Screenshot testing to all sunshine details pages and sub categories

# 2.1.0 - 2025-06-19

- Features

  - Added stacked horizontal charts for power stability to the sunshine charts
  - Added Error States & enhanced existing hint styles
  - Added new Select All or MultiCombobox variant integrated into sunshine pages
  - Connected all Functionalities to all charts across all the sunshine pages
  - Added Missing Select Fields to costs and tariffs pages

- Storybook

  - Added stacked horizontal chart to storybook
  - SAIDI / SAIFI indicators can be shown on the map (behind "sunshine" flag)
  - Added Error States to storybook
  - Network costs, energy tariffs, and net tariffs can be shown on the map (behind "sunshine" flag)

- Fixes

  - Changes to Docker image to be able to use duckdb (alpine based to debian based)
  - Correct fetching of power stability metrics through graphql queries

- Maintenance
  - Updated tpo-deepl see README.md for details `https://www.npmjs.com/package/tpo-deepl`

# 2.0.0 - 2025-06-11

- Features

  - GraphQL API: Add new queries to get sunshine data
  - Added Sunshine Cards to the homepage (flagged)
  - Added Sunshine pages Power (with mock data, flagged, missing charts)
  - Load mocked data through duckdb in Sunshine pages, see README
  - Load data through urql in sunshine pages, urql client cache is primed by the server
  - Added Scatterplot Chart to sunshine charts
  - Ability to change network level on costs and tariffs > network costs page.

- Fixes
  - Fixed map layout issues on mobile
  - Dropdown adjustments
  - Fixed bar chart colors
  - Fixed accordion in info dialog
  - Fixed loading on image download
  - Added tooltip shadows
- Storybook
  - Add new map to show sunshine data for operators
  - Operator map has no overlap for operators
  - Add new Scatterplot Chart
- Styles
  - Update Design System to match the Bund new CI system
  - Improved map animations / transitions
- Maintenance
  - Added Sentry
  - Split Static checks and e2e tests
  - Improved Storybook screenshotting to avoid blank screenshots
  - Changed default language to english
  - Initialized all sunshine translation strings to accent
  - Updated tpo-deepl see README.md for details `https://www.npmjs.com/package/tpo-deepl`
