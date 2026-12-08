# TanStack Charts

The detail-page and sunshine charts are being migrated from hand-built D3 to
[TanStack Charts](https://tanstack.com/charts) (`@tanstack/charts` 1.1.0).
**Goal:** the TanStack charts look and behave like the D3 charts, with code
that stays easy to read.

This document is the porting guide. It explains the approach, what TanStack
does on its own, what we had to change and why, and what is still open.

Reference files:

- Charts: `src/components/charts-generic/tanstack/*-chart.tsx`
- Shared helpers: `src/components/charts-generic/tanstack/chart-shared.tsx`
- Diamond mark: `src/components/charts-generic/tanstack/diamond.ts`
- Wrappers (query data → chart rows): `src/components/**/*-tanstack.tsx`
- Renderer switch: `src/components/charts-generic/chart-renderer.tsx`
- Parity stories: `src/components/charts-generic/tanstack/parity/*.stories.tsx`
- Tests: `src/components/charts-generic/tanstack/*.spec.tsx` and
  `parity/*.spec.tsx`
- Tooltip card: `src/components/charts-generic/interaction/tooltip-box.tsx`
- Theme tokens: `src/components/charts-generic/use-chart-theme.ts`,
  `src/themes/tooltip.ts`, `src/themes/palette.ts`

## When to use it

TanStack works well when a chart can be described as prepared data rows, marks
with channels and scales, and focus (hover/keyboard) that maps to data points.

Keep D3 or other renderers for maps, custom pointer gestures, and scenes whose
interaction is not point-based.

## Mental model

1. **Prepare data outside the chart.** Sorting, grouping, binning and layout
   are plain TypeScript in a `useMemo`. Marks only declare channels and paint.
2. **One `defineChart` per chart.** Each chart is a single
   `defineChart({ marks, scales, ... })`. Rows of different heights (grouped
   bars) or labels outside the plot (range, histogram) are laid out in pixels
   with a pixel y scale.
3. **Marks paint in the order they are listed.** Put a mark later to draw it
   on top. Example: the median line comes before the operator lines, and
   labels come last so no line crosses them.
4. **One focus owner per target.** Bars, dots or hit rows own focus. Labels,
   annotations and guides use `decorative(...)` so they don't create extra
   tooltip or keyboard points.
5. **TanStack first.** Use TanStack settings and built-in marks. Write a custom
   mark only when TanStack can't do it (see the table below).

> **Changed from the first approach:** the price distribution prototype
> composed several views in a grid (`composeViews`, `grid`, `shareX`). The
> migrated charts don't need that: one chart with marks is simpler and matches
> the D3 layouts directly.

## Renderer switch

Every migrated chart has a `*-legacy` (D3) and a `*-tanstack` module. The
original path is the adapter that picks one:

```tsx
// src/components/charts-generic/chart-renderer.tsx
export const useResolvedChartRenderer = (override?: ChartRenderer) =>
  override ?? (useFlag("tanstackCharts") ? "tanstack" : "legacy");
```

- The flag is off by default.
- Try it in the app with `?flag__tanstackCharts=true`. The value is saved in
  local storage; switch back with `=false`.
- Stories and tests pass `renderer` explicitly.

## Theme

Use the lowest layer that fits:

| Layer                  | Where                    | Use for                                         |
| ---------------------- | ------------------------ | ----------------------------------------------- |
| MUI theme              | `src/themes`             | Typography, palette, shadows, tooltip card      |
| Chart tokens           | `useChartTheme()`        | Mark colors, label colors, font sizes           |
| TanStack chart `theme` | `defineChart({ theme })` | Axis, grid, background and focus ring defaults  |

`useChartFrame()` in `chart-shared.tsx` returns the measured width and the
chart tokens.

TanStack defaults that look different from D3:

- **Tick labels** use `theme.muted` for all axes. Set it to `labelColor` and
  pass `tickLabels: { opacity: 1 }` (the default is lighter). To make one axis
  lighter, lower `tickLabels.opacity` on that axis (dots chart).
- **Axis lines** are translucent by default. Pass
  `line: { stroke: domainColor, strokeOpacity: 1 }`.
- **Grid lines** are drawn at low opacity, so they need a darker color than
  D3's.

Data color scales come from `chartPalette` / `getPalette` in
`src/themes/palette.ts`. Color scales that interpolate (range, histogram) still
use d3's `scaleLinear` with `interpolateLab`/`interpolateHsl`.

## Scales and ticks

- Use the TanStack scales: `@tanstack/charts/scales/linear` and `/band`. Their
  ticks are the same as d3's.
- **`scaleLinear([a, b])` with one argument sets the range, not the domain.**
  Use `scaleLinear().domain([a, b])` or `scaleLinear(domain, range)`.
- **D3 uses a fractional tick count** (for example `4.6`). TanStack's
  `ticks.count` rounds it down, which can give fewer ticks. Compute the ticks
  yourself and pass them as values:

  ```ts
  const tickValues = xScale.ticks(getTickCount(plotWidth, domain, format));
  // axis: { ticks: { values: tickValues } }
  ```

- `getTickAnchor(index, count)` aligns the first label to the start and the
  last to the end, like D3.

## Tooltip

```ts
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { Chart } from "@tanstack/charts/react/tooltip";
```

- **`portal`** keeps the tooltip out of the chart, so it is not clipped at the
  chart edges.
- **`className: CHART_TOOLTIP_CLASS`**: the portal host is a native popover
  with `overflow: auto`, which clips the card shadow and arrow. The app class
  sets `overflow: visible`.
- **`content`** stays: it is the accessible description. Without it, screen
  readers get generic `x`/`y` labels.
- **The visible body is the app's card.** `ChartTooltipCard` in
  `chart-shared.tsx` wraps `TooltipCard`. Don't style TanStack's own tooltip
  DOM or target `ts-chart-tooltip__*` classes.

### Tooltip side like D3

D3 opens the tooltip to the right near the left edge, to the left near the
right edge, and centered in between. TanStack's `placement` is one list per
chart and is checked against the window, not per point.

So:

1. The chart puts the side into the tooltip content:
   `side: getTooltipSide(getDomainFraction(value, xScale.domain()))`.
2. TanStack only positions an empty box at the anchor
   (`placement: "right", offset: 0`).
3. `renderChartTooltipBody({ maxWidth })` renders the card and moves it from
   there with D3's `mkTranslation`. Like D3, the card is never wider than the
   chart.

Used in line, dots and stacked bars. Range and histogram still use TanStack's
own placement (open point).

> **Changed from the first approach:** the prototype always placed the tooltip
> above the point (`placement: "top"`) and never changed sides. D3 does change
> sides, and the client expects the charts to behave like before.

## Custom marks

Built-in marks cover most of each chart. Use `createMark` only when TanStack
can't express the design.

Rules that keep a custom mark safe:

- Keep the original datum on interaction points; tooltips read it.
- Use stable node keys, so animation and focus can match nodes.
- **Read scales by scale id, not by channel.** A mark bound to `yPixel` must
  use `scales.yPixel`. `scales.y` maps through the data domain and puts the
  mark far outside the chart.
- Use `decorative(...)` for marks that should not get focus.

Custom marks in this app:

| Mark                     | File               | Why                                                        |
| ------------------------ | ------------------ | ---------------------------------------------------------- |
| `textLines`              | `chart-shared.tsx` | Bold and regular text in one line; optional white outline   |
| `medianAnnotation`       | `chart-shared.tsx` | D3's median label: bold value, label, dashed line, arrow    |
| `annotationTriangleMark` | `chart-shared.tsx` | TanStack has no triangle                                    |
| `fullWidthRuleY`         | `chart-shared.tsx` | A rule across the whole chart, margins included             |
| `highlightLabel`         | `line-chart.tsx`   | Year label that avoids the lines (D3's `getHighlightLabelY`) |
| `diamond`                | `diamond.ts`       | TanStack has no diamond                                     |

### Text with mixed weights and outlines

TanStack's `text` mark can't mix bold and regular text, and has no outline
(stroke). `textLines` places each run after the previous one, using the
browser's text width (canvas `measureText`). It falls back to an estimate in
tests. Leading spaces are skipped by moving x, because SVG drops them. With
`halo`, all outlines are drawn first, then all text. `anchor: "end"` aligns a
line to the right.

> **Changed from the first approach:** the prototype said marks must not touch
> the DOM. `textLines` reads text widths from a canvas, because TanStack's own
> `layout.measureText` returns the painted glyph box, not the advance width.
> Without it, the runs overlap or leave gaps.

## TanStack can't X → we do Y

| TanStack can't…                                                    | So we…                                                                                    | Where                     |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------- |
| Use a fractional tick count                                        | Pass `ticks.values: scale.ticks(getTickCount(...))`                                        | all charts with an x axis |
| Draw a guide between two marks (the crosshair is under or over all) | Draw the hover line as `whenFocused(ruleX)` before the hover dots                          | `line-chart.tsx`          |
| Choose the tooltip side per point                                  | Side in the content + empty anchor box + card moves itself                                 | see Tooltip               |
| Mix text weights, or outline text                                  | `textLines`                                                                               | `chart-shared.tsx`        |
| Keep a label off the lines                                         | `highlightLabel`, reusing D3's `getHighlightLabelY`                                        | `line-chart.tsx`          |
| Limit pointer focus to the plot                                    | Wrap the preset: `{ ...focusGroupY, resolve }`                                             | `stacked-bars-chart.tsx`  |
| Color tick labels per axis                                         | Lower `tickLabels.opacity` on that axis                                                    | `dots-chart.tsx`          |
| Set fill opacity per row (`fillOpacity` is one value per mark)     | One `rect` mark per opacity level                                                          | `grouped-bars-chart.tsx`  |
| Lay out rows of different heights                                  | Compute row positions in pixels, use a pixel y scale                                       | `grouped-bars-chart.tsx`  |
| Place marks in the margins (annotations above the plot)            | Pixel y scale (`yPixel`) + `link` marks                                                    | range, histogram          |
| Align bands to the top of their row                                | Custom `scaleBand` padding and align                                                       | `stacked-bars-chart.tsx`  |
| Draw a line for a series with one value (`lineY` draws nothing)    | Draw single values as dots                                                                 | `line-chart.tsx`          |
| Fill each row with its own gradient in one `rect`                  | 12 colored segments per row (one gradient per row is possible, not done yet)               | `range-chart.tsx`         |

## Focus and hover

- `focus: "group-x"` (line) or `"group-y"` (dots, stacked bars) for D3's grouped
  tooltips. `"nearest"` for range and histogram.
- Hover-only marks use `whenFocused(mark, { match })`. With `match: "key"`, the
  hover mark must use the same keys as the focused mark. Example: the range row
  labels are built from the hit rows, so the hovered canton's name turns black.
- A mark that should always be highlighted (the current operator in dots) is
  its own mark, not a `states` entry. `states` only apply while something is
  focused.
- Hit areas: range and histogram add invisible full-height rects, so hovering
  above a bar or beside a row works like D3.
- `focusRing: false` where D3 had no ring. The line chart draws its own hover
  dots. Keyboard focus is TanStack-only; D3 had none.

## Identifiable marks

TanStack writes `data-ts-key` on every scene node, starting with the mark id.
Tests find marks through it:

```ts
svg.querySelector('[data-ts-key^="histogram-bars:"]');
```

Use stable, descriptive ids (`median-label`, `range-row-labels`). HTML labels
outside the SVG use `data-chart-mark` (for example `x-axis-label`).

## Storybook and tests

- `Charts/TanStack/*`: the chart components with shared fixtures.
- `Charts/TanStack Parity/*`: the production component twice, D3 left and
  TanStack right, with the same data. Use it to check every change.
  - Line, Dots and stacked bars: fixtures from `src/mocks/charts/` and
    `parity/dots-stacked-fixtures.ts`.
  - Grouped bars, Range, Histogram: recorded GraphQL responses from
    `src/mocks/graphql/<scenario>/`, injected with `withRecordedData` from
    `parity/parity-columns.tsx`. The page state goes in
    `parameters.nextjs.router.query`.
- jsdom tests (`*.spec.tsx`) check structure, labels and key positions. jsdom
  has no layout, so check tooltips and pixel positions in Storybook.

## Porting checklist

1. Prepare data in plain TypeScript, in a `useMemo`.
2. Build one `defineChart`. List marks in paint order.
3. Mark supporting layers as `decorative`; keep one focus owner per target.
4. Take colors, fonts and sizes from `useChartTheme()` and the palette.
5. Use TanStack scales and pass tick values (`getTickCount`, `getTickAnchor`).
6. Tooltip: `tooltip` + `portal`, `className: CHART_TOOLTIP_CLASS`, `content`,
   and `renderChartTooltipBody` with a `side`.
7. Add a custom mark only for what the table above lists, or after checking
   the TanStack types and source.
8. Copy D3 pixel offsets as named constants.
9. Add a parity story and a jsdom test.
10. Localize user-facing strings (`t()`), including aria labels, and format
    numbers with the app helpers.
11. Comments only where the code isn't readable without them.

## Known differences from D3 (kept on purpose)

- **Range, annotation text:** D3 drops the label of grouped annotations (bug).
  TanStack shows the full text, for example "BKW Energie AG,
  29 Municipalities".
- **Range, axis:** D3 draws the axis at the top, over the annotations. TanStack
  draws it above the canton rows.
- **Range, tooltip:** when it doesn't fit in the window, TanStack moves it
  inward, over the dots.
- **Grouped bars, font:** D3 hardcodes "Inter", which isn't loaded. TanStack
  uses the app font.
- **D3 bugs not copied:** duplicate legend entries in the progress charts; a
  connector in the wrong row in the dots chart.
- **Pixel level:** 1–3px offsets from TanStack's own margins.
- **Keyboard:** only in TanStack. Escape doesn't close the tooltip; in dots the
  arrow keys move between rows.

## Open points

- **Tooltip cards** are slightly smaller than D3's.
- **Histogram bars** sit about 3px further left than in D3.
- **Range and histogram** still use d3 scales for x/y and TanStack's own tooltip
  placement. Move them to the TanStack scales and `renderChartTooltipBody`.
- **Range gradient:** use one gradient per row instead of 12 segments.
- **Histogram:** `binX`, the `rect` `inset` option and fewer text marks could
  replace manual code.
- **`medianAnnotation`** could reuse `textLines` and `annotationTriangleMark`.
- **Canton tooltip** (range on a canton page): not compared with D3 yet; no
  story exists.
- **Wrappers** (`*-tanstack.tsx`) are mostly copies of the legacy cards. Once
  the legacy files are gone, there is one card again.
- **Stories:** three different parity layouts; `withRecordedData` duplicates
  `withMockData` in `map-screenshot.stories.tsx`.
- **Specs:** the lingui mocks and the ResizeObserver stub are copied between
  spec files.
- **Color props:** merge `colorDomain`/`colorMapping`/`palette` into one.
- **Price distribution prototype** (`charts-generic/price-distribution/`,
  `grammar/`): not used in production. See the PR notes.
- **`Charts/Histogram → Grouped Histogram`:** a D3-only mode the app doesn't
  use. It goes away with the D3 code.

## Finishing the migration

1. Turn the flag on by default and check the visual tests (Argos).
2. Delete the `*-legacy.tsx` files, the parity stories, the D3 chart components
   (`pnpm knip` lists what becomes unused) and the flag.
3. Run `pnpm locales:extract`.
