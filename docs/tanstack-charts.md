# TanStack Charts

The price distribution chart is the reference implementation of
[TanStack Charts](https://tanstack.com/charts) in this app. It shows how to
keep the chart declarative while reusing the app's theme, tooltip chrome and
accessibility conventions.

Reference files:

- Chart: `src/components/charts-generic/price-distribution/tanstack-chart.tsx`
- Custom mark: `src/components/charts-generic/price-distribution/top-anchored-rect.ts`
- Tooltip card: `src/components/charts-generic/interaction/tooltip-box.tsx`
- Tooltip theme tokens: `src/themes/tooltip.ts`
- Chart theme tokens: `src/components/charts-generic/use-chart-theme.ts`
- Story: `PriceDistributionMergedTanStack` in `src/components/charts-generic/histogram/histogram.stories.tsx`
- Test: `src/components/charts-generic/histogram/price-distribution-tanstack.spec.tsx`

Use this document as the porting guide for other charts. It describes the
approach and the non-obvious constraints, not every line of the reference
implementation.

## When to use it

TanStack Charts works well when a chart can be expressed as:

- prepared data rows;
- one or more marks with channels and scales;
- composed views that share axes;
- semantic focus (hover/keyboard) that maps to data points.

Keep the existing D3/imperative approach for maps, highly custom pointer
gestures, or scenes whose interaction model is not point-based. The goal is not
to rewrite every chart; it is to make declarative charts consistent.

## Mental model

1. **Prepare data outside the chart.** Bins, groups, stacking and layout
   decisions stay ordinary TypeScript. The mark only declares channels,
   scales and paint.
2. **Compose views, not one mega-mark.** The reference chart uses a grid with
   header, main plot, price bands, dot strip and labels, linked on `x`.
3. **Pick one interaction owner per semantic target.** Bars/dots own focus;
   bands, annotations, labels and operator overlays use `decorative(...)` so
   they do not create duplicate tooltip or keyboard points.
4. **Keep the scene renderer-neutral.** Do not read or mutate the DOM inside a
   mark. Use `createMark`/scene nodes, and `resolveLayout` only for final-layout
   work.

## Theme

Theme is split into three layers. Use the lowest layer that fits.

| Layer                  | Where                    | Use for                                                         |
| ---------------------- | ------------------------ | --------------------------------------------------------------- |
| MUI theme              | `src/themes`             | App-wide typography, palette, shadows, tooltip card             |
| Chart tokens           | `useChartTheme()`        | Mark strokes/fills, axis label colors, font sizes               |
| TanStack chart `theme` | `defineChart({ theme })` | Default foreground/muted/grid/background/palette and focus ring |

### Tooltip card

The tooltip card is part of the MUI theme, not the chart definition:

- `tooltipCardSx(theme)` in `src/themes/tooltip.ts` owns padding, background,
  radius and shadow.
- `TooltipCard` in `src/components/charts-generic/interaction/tooltip-box.tsx`
  owns the pointer triangle.
- Existing hand-built charts use the same tokens through `TooltipBox`.

New charts should import `TooltipCard` for their tooltip body rather than
styling the native TanStack tooltip. This keeps one source of truth and avoids
depending on the library's internal tooltip class names and inline styles.

### Chart tokens

Use `useChartTheme()` for the app's chart design tokens instead of hardcoded
colors or font sizes. In the reference chart:

- `chartTheme.fontFamily` is applied to the wrapper element;
- `labelColor`/`domainColor` drive labels and the median annotation;
- `gridColor` is reused for the "all municipalities" bars;
- `labelFontSize` drives text marks;
- `axisLabelColor` drives axis titles.

TanStack tick labels have no `fill` option; they use the chart theme's `muted`
token. Set `theme.muted` to `chartTheme.labelColor` and pass
`tickLabels: { fontSize: chartTheme.labelFontSize, opacity: 1 }`. Leaving
`opacity` unset applies the library's default `0.68`, which looks lighter than
the hand-built axes. Axis lines also default to a translucent stroke; pass
`line: { stroke: chartTheme.domainColor, strokeOpacity: 1 }` when matching the
old chart. Use `ticks.size`/`ticks.padding` to match the old label offset
(the D3 axes placed y labels 6px left of the plot).

Data-driven color scales come from `src/themes/palette.ts`
(`chartPalette`, `getPalette`).

If a token has a direct TanStack equivalent, prefer the chart `theme` for
defaults (axes, guides, focus ring). Override specific marks when the product
design needs a different value.

## Tooltip management

The reference chart uses the DOM tooltip extension with a React body:

```ts
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { Chart } from "@tanstack/charts/react/tooltip";
```

Key decisions:

- **`portal`** — keeps the tooltip out of the chart surface so a bar at the
  top of the chart does not force the tooltip inside the chart bounds.
- **`renderTooltipBody`** — renders the visible body with the app's MUI
  components and `TooltipCard`.
- **`content`** — remains the semantic model used for the tooltip's accessible
  description (`aria-label`). Do not remove it just because the body is custom.
- **`anchor`** — the default anchor is the interaction point. Use a custom
  anchor when the design anchors somewhere else (the reference chart lifts
  dots from their centre to the top of the circle).
- **`placement: "top"`** — the hand-built chart never flips its tooltip. Pass a
  single placement to keep that behaviour; pass an array only if the design
  explicitly supports flipping, and make the custom body's triangle match.
- **`focusRing: false`** — the hand-built chart has no hover dot. This also
  removes the built-in keyboard focus ring, so provide another focus cue if the
  chart is keyboard-driven.
- **`tooltip.content` / `format`** — keep user-facing labels localized and
  numbers through `useFormatDisplayNumber`.
- **`className: CHART_TOOLTIP_CLASS`** — the portal host is a native
  `popover`. Its user-agent stylesheet sets `overflow: auto`, which clips the
  card shadow and adds scrollbars because the pointer triangle sits outside the
  card box. The app class (see `src/themes/tooltip.ts` and the global
  `MuiCssBaseline` rule) restores `overflow: visible`.

Do not add `!important` overrides or target `ts-chart-tooltip__*` internals.
Those are implementation details of the library.

## Custom marks

Built-in marks cover most charts. Extend with `createMark` only when the
interaction semantics cannot be expressed by a built-in mark.

The reference chart needs bars whose interaction point is the **top edge**
instead of the centre. `top-anchored-rect.ts` emits the same `SceneRect`
geometry as the built-in `rect` mark, but attaches a `ChartPoint` at the top:

```ts
interaction: {
  point: { ...datumPoint, x: centerX, y: topEdge },
}
```

Rules that keep a custom mark safe:

- keep the **original datum** on the point; tooltip content and anchors read it;
- emit stable node and point keys so zoom/animation can reconcile them;
- declare the x/y channel values so the chart can infer the domains;
- do not map values through a private scale inside `render`;
- **read the bound scale by id**, not by channel. The `scales` object passed to
  `render` is keyed by scale id, so a mark bound to `yPixel` must use
  `scales.yPixel`. Reading `scales.y` silently maps through the count domain
  and can put annotation arrows thousands of pixels outside the chart;
- use `decorative(...)` for supporting geometry that should not become a focus
  target.

Focus hit-testing uses the node geometry, so anchoring the point at the top
still selects the whole bar when the pointer is in the middle or bottom of it.

## Cross-view annotations

The median line spans the plot, price bands, dot strip and labels, which are
separate composed views. The technique is:

- add a full-frame view (`fill("median")`) inside `layer(...)`;
- give it a pixel-identity y scale
  (`domain([totalHeight, 0])`, matching the chart's `[plotHeight, 0]` range);
- draw a `decorative(link(...))` segment from the plot top to just above the
  value label;
- place it after the grid in the layout so it paints over the bars, bands and
  dots.

The same z-order rule applies inside a single view: the histogram's dashed
median rule is emitted **after** the bar mark, otherwise the bars paint over
the rule. Annotation text and triangles live above the plot, so their order
relative to the bars only matters for the leader lines that cross the plot.

The price-distribution chart also uses a dedicated `xLabels` row **after** the
price bands. The main view keeps the axis line and tick marks but sets
`tickLabels: false`; the labels are text marks in their own row. This keeps the
old order (plot → bands → tick labels → dots) instead of letting the main
view's bottom margin put the labels above the bands.

The view's pixel span depends on the composition rows and label offsets. Keep
those values in one `LAYOUT` object shared by the grid, margins, labels and
annotation; see the reference chart.

## Identifiable marks

A bare TanStack scene renders anonymous `<g>`, `<text>` and `<path>` nodes, so
design-review tools and tests cannot tell a median label from an axis label.
Wrap every mark with `tagMark` from `tanstack/chart-shared.tsx`:

```ts
import { tagMark } from "./chart-shared";

marks: [
  decorative(tagMark(text(labelRows, { id: "median-label", ... }))),
  tagMark(dot(rows, { id: "dots", ... })),
];
```

`tagMark` prefixes the mark id onto every scene node:

```html
<g class="ts-chart__text ts-chart__mark ts-chart__mark--median-label">
  <text ...>…</text>
</g>
```

Use stable, descriptive ids (`median-label`, `highlight-label`, `x-axis-label`,
`category-grid`). Marks that need a full-width guide or a median annotation
can use `fullWidthRuleY` and `medianAnnotation` from the same
module. `medianAnnotation` is a custom mark that paints the bold value and
normal-weight explanation as two runs, plus the dotted guide, arrow and
connector over the median rule. HTML labels that live outside the SVG (the compact chart
axis labels) should expose
`data-chart-mark="x-axis-label"` plus the same
`ts-chart__mark--x-axis-label` class.

The line chart does not use `tagMark`. Its marks are found through TanStack's
own `data-ts-key` attribute, which starts with the mark id
(`[data-ts-key^="highlight-label"]`).

Built-in axes have no `className` option. Pass `renderSvg={renderChartSvgTagged}`
to `<Chart>`; it adds `ts-chart__axis-tick--x`, `ts-chart__axis-label--y`,
`ts-chart__grid-line--x` and similar classes to generated axis nodes.

## Porting checklist

1. Prepare data in plain TypeScript. Keep a `Prepared` type separate from React.
2. Build the chart with `defineChart`, `composeViews`, `grid` and `shareX`.
3. Mark supporting layers as `decorative`; leave one interaction owner per
   semantic target.
4. Read colors, fonts and label sizes from `useChartTheme()` and the app
   palette.
5. Configure the tooltip with `tooltip` + `portal`, `renderTooltipBody` +
   `TooltipCard`, and `content` for the accessible description.
6. Use a custom `anchor` when the design does not anchor at the interaction
   point; use `placement: "top"` if the design should not flip.
7. Add a custom mark only when built-in interaction geometry cannot express the
   design. Keep the original datum and stable keys.
8. Keep layout constants in one object and share them with annotations.
9. Add a Storybook story and a jsdom test like
   `price-distribution-tanstack.spec.tsx`.
10. Localize user-facing strings and format numbers with the app helpers.

## Shared chart layer and fixtures

The converted charts share one presentation layer:

- `src/components/charts-generic/tanstack/chart-shared.tsx` — measured width,
  chart tokens and the MUI `TooltipCard` body.
- `line-chart.tsx`, `dots-chart.tsx`, `stacked-bars-chart.tsx`,
  `grouped-bars-chart.tsx`, `range-chart.tsx`, `histogram-chart.tsx` — the
  renderer-neutral scenes used by both detail pages and sunshine cards.
- `src/mocks/charts/` — shared fixtures recorded through the GraphQL endpoint
  plus the existing sunshine mocks. Stories and parity tests use the same rows.

The shared fixtures deliberately include edge cases: a missing year in a line
series, a single-point series, all-operators/selected-operator dot plots,
planned/unplanned ratio and median cases, dynamic tariffs, missing operators,
annotations and outliers.

## Storybook layout

There are two complementary story groups:

- `Charts/TanStack/*` — the reusable chart scenes with the shared fixtures.
- `Charts/TanStack Parity/*` — the same production component rendered twice,
  once with `renderer="legacy"` and once with `renderer="tanstack"`, using the
  same fixture object. The parity groups are line, progress-over-time, dots and
  stacked bars. They use the real implementations from the production modules;
  there are no Storybook-only copies.

The parity surface is the quickest way to spot geometry, spacing, label and
tooltip drift during review. It is a reference harness, not a second
production path.

## Renderer switch

Every migrated chart is split into a `*-legacy` and a `*-tanstack` module with
the original path acting as the adapter. The adapter reads the
`tanstackCharts` flag (default off) and renders the legacy implementation, so
the migration can land incrementally and roll back with a flag flip:

```tsx
// src/components/charts-generic/chart-renderer.tsx
export type ChartRenderer = "legacy" | "tanstack";
export const useResolvedChartRenderer = (override?: ChartRenderer) =>
  override ?? (useFlag("tanstackCharts") ? "tanstack" : "legacy");
```

Stories and tests pass `renderer` explicitly when they need a fixed side.
Application call sites omit it and follow the flag.

## Current conversion status

The TanStack scenes for price evolution, progress-over-time lines, latest-year
dot plots, power-stability stacked bars, price-component grouped bars, canton
range plots, price distribution histograms and the merged price distribution
card are implemented and available through the renderer adapter. Production
still defaults to the legacy renderer until `tanstackCharts` is enabled. Maps
and the exploratory sunshine/visx notebook remain on their existing renderer.

## Conversion notes: what was hard to port

The chart families had different latent assumptions. The short version: the
mark geometry was usually the easy part. The hard parts were preserving the old
D3 composition (margins, wrapped labels, annotations), representing missing
values as gaps, keeping grouped tooltips semantically grouped, and matching
the domain/colour rules that made separate mini charts comparable.

These are the decisions that mattered most when moving them to TanStack Charts.

### Shared scene and layout

- **TanStack owns the responsive range; the app still owns the visual
  margins.** The old charts calculated `chartWidth`, `chartHeight`, left
  margins and label wrapping themselves. The new scenes keep the same semantic
  margins, but let the host measure the container. The line scene computes its
  height once in the shell with `getChartHeight({ chrome })`:
  `height = (width - horizontalChrome) * aspectRatio + verticalChrome`. This
  keeps the old *plot* aspect ratio without measuring ticks or margins first;
  the chart itself owns the plot rectangle.
- **Axes do not expose D3 scales to application code.** Do not rebuild a scale
  inside `render` to place a tooltip, annotation or highlight. Put the desired
  semantic value on the mark's interaction point, or use
  `ChartTooltipAnchor`/`createMark`. `scene.scales` is not a public escape hatch
  for composed scenes.
- **Pixel-positioned annotations read the resolved bounds.** A mark's `render`
  receives `{ chart, scales }` after margins are solved, so pixel-positioned
  annotations position themselves against the final plot. Do not precompute a
  parallel plot rectangle from guessed margins.
- **Automatic axis margins are not always a pixel-perfect replacement for the
  old margins.** The line scene omits `margin.left`, so the solver measures the
  y tick labels. Scenes that must reproduce an exact legacy gutter (histogram,
  range) still measure the formatted labels with `estimateTextWidth` and pass
  an explicit `margin.left`.
- **Tooltip rows are a typed data model.** `ChartTooltipContent.rows` requires
  a string `value`; custom row types with optional values need normalising
  before they reach the chart. The visible body is still the MUI
  `TooltipCard`, not the native TanStack tooltip DOM.

### Line charts: price evolution and progress overtime

- **Date spacing:** the old line charts used a D3 time scale. The new line scene
  uses `scaleTime` over parsed dates, not `scalePoint`, so year spacing and the
  x domain match the old chart.
- **Missing years are connected.** Like the old chart, a series without a value
  for a year is drawn straight from the previous to the next value. Rows with a
  null y are dropped before the line mark, so no gap appears.
- **Single-point series disappear if left to `lineY`.** They are emitted as a
  separate `dot` mark so a one-year series remains visible.
- **The unit is HTML above the chart.** The old chart drew a horizontal title
  at the top left; TanStack's axis label is rotated. The line chart renders the
  unit ("ct./kWh") as plain HTML above the SVG and takes its height from the top
  margin, so the plot starts at the same place with or without it.
- **Grouped line tooltips need a custom anchor.** The old chart anchored x at
  the focused datum and used the pointer y only when several series shared the
  x value. That behaviour is encoded in the tooltip `anchor` callback.
- **Mini highlights are not the same as mini layout.** Price-evolution mini
  charts show the highlighted-year rule/dot/label; progress-over-time mini
  charts do not. `showHighlight` is therefore separate from `mini`.
- **Highlight label collision avoidance was not fully ported.** The old
  `getHighlightLabelY` avoided crossing lines; the new scene has no equivalent
  final-layout pass. Dense mini charts are the remaining risk.

### Dots and latest-year charts

- **There is no built-in rotated-square median mark.** `diamond.ts` is a small
  `createMark` extension that emits the diamond scene geometry and a stable
  interaction point. It is deliberately not a text glyph, so it works across
  renderers.
- **Compact mode is a different composition, not just a smaller chart.** The
  old mobile view rendered one row per category, each with its own x axis,
  baseline and tooltip. The new dots scene keeps that model by rendering
  `CompactDotsRow` components rather than stretching a single plot.
- **Dots focus by category, not by nearest pixel.** The old tooltip compared
  all operators in a category. The new scene uses `focus: "group-y"` and
  derives the tooltip rows from the focused group.
- **Hover connector lines were not ported.** The old dots view drew lines from
  the hovered dot to the highlighted operator's dots; the new scene currently
  uses the shared focus ring and tooltip instead.

### Stacked horizontal bars

- **Stack semantics matter.** Rows are prepared as one row per operator and
  segment, then rendered with `barX` + `stack()`. The order is `planned` then
  `unplanned`; missing values are zero in the stack but not emitted as
  synthetic tooltip points.
- **The quantitative domain is shared and zero-based.** In ratio mode it is
  `[0, 100]`; otherwise it starts at zero and ends at the largest operator
  total. The old chart's median annotation is a separate vertical rule.
- **Compact mode again uses one chart per operator row.** This keeps the
  per-row axis, median rule and row-specific tooltip intact.
- **Median annotation is a composition.** The line, value/unit and label are
  separate text marks; the old triangle/dashed-underline decoration is a
  remaining visual difference.

### Grouped price-component bars

- **Use one x-domain across all price components.** This was the most
  consequential fix during the port. The old card computed a single `extent`
  across every price component and reused it for every mini chart. Computing
  `[0, max]` per component made identical values look different between the
  Total, Grid usage and Energy panels. `TanStackGroupedBarsChart` therefore
  accepts an optional `xDomain`; the card passes the global extent.
- **Labels are pre-wrapped and pre-formatted.** TanStack does not provide the
  old SVG `wrapText` layout. Rows carry a fully formatted label (including
  `(min - max, dynamic)`), and the scene measures the longest label for the
  left margin. Expanded rows are labels without a bar, matching the old
  collapsed/expanded distinction.
- **Opacity encodes period and highlight state.** When several years are
  selected, the row opacity domain is passed explicitly so the current period
  remains visually distinct.

### Range plots

- **A range is a composition of interval geometry and semantic endpoints.**
  The track is a `rect`, the range is a `link`, and the endpoints are `dot`
  marks. The Swiss median and canton medians are separate `ruleX` marks.
- **Tooltip rows carry the extreme labels.** The row aggregation must keep the
  municipality (or operator) names for the min and max observations, not just
  the canton name. Otherwise the tooltip falls back to the canton label for
  both ends and hides which municipalities define the range.
- **Annotations need their own scene layer.** Leader lines, dots, labels and
  underlines are ordinary marks; they must not become duplicate interaction
  points.
- **The old range track was a smooth SVG gradient.** The current TanStack scene
  approximates it with coloured interval segments. This is a known visual
  difference, not a data difference.
- **Row-label hover styling is approximate.** The old chart changed the canton
  label to black while the row was hovered; the current row wash does not yet
  restyle the label.

### Histograms

- **Binning stays in application code.** The old `scale.ticks(25)` thresholds
  are reused so bin edges and counts match. The scene receives `BinDatum[]`
  rather than raw observations.
- **Min/max/median labels and annotation callouts are separate marks.**
  TanStack’s axis labels cannot replace the old in-plot labels. The histogram
  scene therefore draws them as decorative text and keeps the old vertical
  positions as much as possible.
- **Annotation hit areas matter.** Invisible full-height hit rects preserve the
  old behaviour where hovering above a bar still opens the bin tooltip.
- **Annotation arrows use the pixel scale.** Histogram annotations are placed
  in chart pixels, so their triangle mark is bound to `yPixel`. A custom mark
  that reads `scales.y` instead of `scales[scaleId]` maps the arrow through the
  count domain and draws it far outside the SVG.
- **The median rule is drawn after the bars.** It is a dashed overlay, not
  part of the plot background; emit it after the bar mark so bars do not hide
  it.
- **White label halos and some annotation decorations were not reproduced.**
  These are the remaining visual differences in the histogram/range parity
  stories.
- **Tooltip placement is simpler.** Dots and stacked bars use the shared
  top-placed tooltip card; the old charts selected left/right/center from the
  anchor position. The custom card’s triangle therefore stays correct, but the
  flip is less exact at the edges.

### Interaction and accessibility

- Use `focus: "group-x"` or `"group-y"` for the old grouped tooltip behaviour.
  A plain nearest-point focus is not equivalent when several series share a
  category.
- `maxFocusDistance: Number.POSITIVE_INFINITY` is intentional for charts that
  should keep a snapped cursor across the whole plot (for example the line
  ruler). Other scenes keep a finite distance so empty space clears focus.
- `focusRing: false` is used where the old chart had no hover ring; line charts
  add their own focus dots and crosshair. Keep a visible keyboard cue when
  changing this.
- The accessible tooltip `content` is still passed even when a custom React
  `renderTooltipBody` is used. Without it, the chart falls back to generic
  `x`/`y` channel labels.

### Parity harness

The `Charts/TanStack Parity/*` stories render the production component twice
with the same fixture, once through the legacy renderer and once through the
TanStack renderer. They are useful for finding exactly the kind of drift
described above. Both sides are real production implementations; the adapter
is the only switch.

The parity tests assert structure, finite geometry and the presence of the same
fixture in both panels. They cannot assert pixel equality; final visual review
still belongs in Storybook or Playwright.

## Pitfalls

- **Composed scenes expose no top-level y scale.** `scene.scales` is `null` for
  composed x/y; the tooltip anchor only receives scene pixels. Put the desired
  semantics in the mark's interaction point instead of reconstructing scales.
- **Tooltip anchor coordinates are scene pixels**, not data values.
- **`maxFocusDistance` is finite by default.** Empty space clears transient
  focus; geometry containment still selects the whole rect under the pointer.
- **jsdom has no layout.** Use it for structure/content tests; use Storybook or
  Playwright when verifying computed styles, tooltip placement or the arrow.
- **A custom tooltip body replaces the whole card.** Include `TooltipCard`; the
  outer library element becomes transparent.
- **The tooltip portal host is a popover.** Its UA `overflow: auto` clips the
  shadow and can add scrollbars for the pointer triangle. Give every chart's
  tooltip `className: CHART_TOOLTIP_CLASS`; the global rule sets
  `overflow: visible` without targeting library internals.
- **Custom mark scale ids are not channel names.** Use `scales[scaleId]` in
  `render`. `scales.y` is the count scale even when the mark's y channel is
  bound to `yPixel`.
- **The custom body is inert while transient.** Only render interactive
  controls when the tooltip is pinned.
- **Keep `content`.** Without it, the accessible label falls back to generic
  channel labels such as `x`/`y`.
- **Keyboard focus needs a cue.** `focusRing: false` matches the hand-built
  chart but removes the built-in indicator.
- **Animation and focus are separate.** The interaction point is part of the
  scene; the renderer animates geometry by key. Keep keys stable.
