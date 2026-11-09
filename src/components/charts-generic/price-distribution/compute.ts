import {
  groups as groupBy,
  interpolateHsl,
  max,
  min,
  scaleLinear,
  scaleThreshold,
} from "d3";

import { LEFT_MARGIN_OFFSET } from "src/components/charts-generic/constants";
import {
  computeScene,
  resolveScaleSpec,
  resolveScales,
} from "src/components/charts-generic/grammar/compute";
import { partitionRect } from "src/components/charts-generic/grammar/partition";
import { runPositionTransforms } from "src/components/charts-generic/grammar/position";
import {
  ChartSpec,
  ScaleSpec,
  Scene,
} from "src/components/charts-generic/grammar/types";
import {
  computeBins,
  HistogramBin,
} from "src/components/charts-generic/histogram/compute-bins";
import {
  makePriceGroups,
  PriceGroup,
  PriceGroupsData,
} from "src/components/charts-generic/histogram/price-groups";
import { GenericObservation } from "src/domain/data";
import {
  createThresholdsAroundMedian,
  DEFAULT_THRESHOLD_COEFFS,
} from "src/domain/map-encodings";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { chartPalette } from "src/themes/palette";

import type { ScaleLinear } from "d3";

export type DotSize = "fixed" | "sqrt" | "log";
export type Stems = "on" | "off";
export type NumberColor = "white" | "dark";
export type SwissColors = "gray" | "price";

/**
 * The price distribution chart comes in a few shapes. They share the same
 * data transforms, scales and guides; only the layer set differs.
 */
export type PriceDistributionVariant =
  | { type: "beeswarm"; dotSize: DotSize; stems: Stems }
  | { type: "dots" }
  | { type: "operators" }
  | { type: "numbered"; numberColor: NumberColor }
  | {
      type: "overlay";
      swissColors: SwissColors;
      dotSize?: DotSize;
      stems?: Stems;
    }
  /** Each bar is split into one cell per price of the selected operators. */
  | { type: "partition"; dotSize?: DotSize; stems?: Stems };

export type PriceDistributionTheme = {
  axisLabelColor: string;
  domainColor: string;
  gridColor: string;
  labelColor: string;
  labelFontSize: number;
  fontFamily: string;
  annotationColor: string;
  annotationLineColor: string;
};

export type PriceDistributionInput = {
  width: number;
  /** Observations behind the histogram bars. Defaults to `markerObservations`. */
  observations: GenericObservation[];
  /** Observations behind the price groups (dots, lines, numbered). */
  markerObservations?: GenericObservation[];
  operators: string[];
  medianValue?: number;
  /** Target zoom domain. When absent, the chart shows every municipality. */
  xDomain?: [number, number];
  variant: PriceDistributionVariant;
  /** Draw the five price zones around the median under the x-axis. */
  showPriceBands?: boolean;
  radiusRange?: [number, number];
  aspectRatio: number;
  minChartHeight: number;
  unit: string;
  yAxisLabel: string;
  formatAxis: (value: number) => string;
  formatDisplay: (value: number) => string;
  theme: PriceDistributionTheme;
};

type PriceDistributionOperatorCount = {
  label: string;
  count: number;
  color: string;
};

export type PriceDistributionBin = {
  x0: number;
  x1: number;
  label: string;
  count: number;
  color: string;
  x: number;
  width: number;
  y: number;
  height: number;
  operators: PriceDistributionOperatorCount[];
};

type PriceDistributionDot = {
  group: PriceGroup;
  x: number;
  y: number;
  r: number;
};

/** One cell of the partition inside a bar: a price group, or the other operators. */
export type PriceDistributionCell = {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  count: number;
  /** Exact price of the group; absent for the municipalities of the other operators. */
  value?: number;
  operator?: string;
  municipalityLabel?: string;
};

type PartitionNode = {
  key: string;
  count: number;
  children?: PartitionNode[];
  operator?: string;
  value?: number;
  municipalityLabel?: string;
};

/** What the React layer receives when the pointer hits an interactive mark. */
export type PriceDistributionTarget =
  | { kind: "dot"; group: PriceGroup }
  | { kind: "bin"; bin: PriceDistributionBin }
  | { kind: "cell"; cell: PriceDistributionCell };

type DotMarkDatum = {
  key: string;
  x: number;
  y: number;
  count?: number;
  fill: string;
  group?: PriceGroup;
};

export type PriceDistributionLayout = {
  scene: Scene;
  groups: PriceGroupsData;
  spacerHeight: number;
};

export const SWARM_DOT_RADIUS = 5;

/** The radius is a grammar scale: data only carries the municipality count. */
export const dotRadiusScaleSpec = (
  countDomain: [number, number],
  dotSize: DotSize,
  range: [number, number] = [4, 16],
): ScaleSpec | undefined =>
  dotSize === "fixed"
    ? undefined
    : { type: dotSize, domain: countDomain, range };

export const makeDotRadius = (
  countDomain: [number, number],
  dotSize: DotSize,
  range: [number, number] = [4, 16],
): ((count: number) => number) => {
  const spec = dotRadiusScaleSpec(countDomain, dotSize, range);
  return spec ? resolveScaleSpec(spec) : () => SWARM_DOT_RADIUS;
};

/** Diverging price colour, shared by the bars and by the numbered list. */
export const makePriceColors = (
  minValue: number,
  maxValue: number,
  median?: number,
): ((value: number) => string) => {
  const domain = median
    ? [minValue, median - median * 0.1, median, median + median * 0.1, maxValue]
    : scaleLinear().domain([minValue, maxValue]).nice().ticks(5);
  return scaleLinear<string>()
    .domain(domain)
    .range(chartPalette.diverging.GreenToOrange)
    .interpolate(interpolateHsl);
};

const SWARM_DOT_GAP = 2;
const DODGE_DOT_RADIUS = 6;
const NUMBER_DOT_RADIUS = 8;
const MARKER_GAP = 8;
const ROW_GAP = 14;
const MEDIAN_TICK_DISTANCE = 20;
const TICK_LABEL_GAP = 8;
const TOP = 36;
const RIGHT = 40;
const BOTTOM = 100;
const PRICE_BAND_HEIGHT = 4;
const PRICE_BAND_GAP = 2;
const PRICE_BAND_OFFSET = 10;

const getX = (d: GenericObservation) => d.value as number;

/**
 * One entry point for the chart. It hides the pipeline stages from the adapter:
 * data transforms (bins, price groups, stacking) → scales (x, y, r) → position
 * transforms (beeswarm, dodge) → scene composition (marks + guides). Nothing
 * here touches React or the DOM.
 */
export const computePriceDistributionChart = (
  input: PriceDistributionInput,
): PriceDistributionLayout => {
  const {
    width,
    observations,
    markerObservations,
    operators,
    medianValue: median,
    xDomain: zoomDomain,
    variant,
    showPriceBands,
    radiusRange,
    aspectRatio,
    minChartHeight,
    theme,
    unit,
  } = input;

  const minValue = min(observations, getX) ?? 0;
  const maxValue = max(observations, getX) ?? 10000;
  const targetDomain = scaleLinear()
    .domain(zoomDomain ?? [minValue, maxValue])
    .nice()
    .domain() as [number, number];

  const fullXScale = scaleLinear().domain([minValue, maxValue]).nice();
  const allBins = computeBins(
    observations,
    getX,
    undefined,
    minValue,
    maxValue,
    fullXScale,
  ).bins;

  const visibleBins = allBins
    .map((bin) => ({
      bin,
      key: `bin-${bin.x0}-${bin.x1}`,
      x0: bin.x0 as number,
      x1: bin.x1 as number,
    }))
    .filter(
      ({ x0, x1 }) =>
        !zoomDomain || (x1 > targetDomain[0] && x0 < targetDomain[1]),
    )
    .map(({ bin, key, x0, x1 }) => ({
      bin,
      key,
      x0: zoomDomain ? Math.max(x0, targetDomain[0]) : x0,
      x1: zoomDomain ? Math.min(x1, targetDomain[1]) : x1,
    }));

  const yDomainMax = max(visibleBins, ({ bin }) => bin.length) || 100;

  // The cells inside a bar are laid out as if the chart were not zoomed, so the
  // reference height of a bar uses every bin, not only the visible ones.
  const yDomainMaxAll = max(allBins, (bin) => bin.length) || 100;

  const left =
    Math.max(
      estimateTextWidth(input.formatAxis(0)),
      estimateTextWidth(input.formatAxis(yDomainMax)),
    ) + LEFT_MARGIN_OFFSET;

  const chartWidth = width - left - RIGHT;
  const chartHeight = Math.max(chartWidth * aspectRatio, minChartHeight);

  const groups = makePriceGroups(markerObservations ?? observations, operators);
  const colors = makePriceColors(minValue, maxValue, median);

  // Five price zones around the median, as on the map. Drawing them on the x
  // scale shows where the thresholds actually fall, including when zoomed.
  const priceZones =
    showPriceBands && median !== undefined && median > 0
      ? (() => {
          const thresholds = createThresholdsAroundMedian(
            median,
            DEFAULT_THRESHOLD_COEFFS,
          );
          const zoneColor = scaleThreshold<number, string>()
            .domain(thresholds)
            .range(chartPalette.diverging.GreenToOrange);
          const edges = [
            targetDomain[0],
            ...thresholds.filter(
              (threshold) =>
                threshold > targetDomain[0] && threshold < targetDomain[1],
            ),
            targetDomain[1],
          ];
          return edges.slice(0, -1).map((x0, i) => ({
            x0,
            x1: edges[i + 1],
            color: zoneColor((x0 + edges[i + 1]) / 2),
          }));
        })()
      : [];
  const bandOffset = priceZones.length > 0 ? PRICE_BAND_OFFSET : 0;

  const swarmDotSize = "dotSize" in variant ? variant.dotSize : undefined;
  const stems = ("stems" in variant ? variant.stems : undefined) ?? "off";
  const hasSwarm = swarmDotSize !== undefined;

  const radiusSpec = swarmDotSize
    ? dotRadiusScaleSpec(groups.countDomain, swarmDotSize, radiusRange)
    : undefined;

  const scaleSpecs: ChartSpec["scales"] = {
    x: { type: "linear", domain: targetDomain, range: [0, chartWidth] },
    y: { type: "linear", domain: [0, yDomainMax], range: [chartHeight, 0] },
    ...(radiusSpec ? { r: radiusSpec } : {}),
  };
  const scales = resolveScales(scaleSpecs);
  const xScale = scales.x as ScaleLinear<number, number>;
  const yScale = scales.y as ScaleLinear<number, number>;
  const radius = scales.r ?? (() => SWARM_DOT_RADIUS);

  const countForValue = (value: number) => {
    const match = visibleBins.find(({ x0, x1 }) => value >= x0 && value <= x1);
    return match?.bin.length ?? 0;
  };

  // Dodge markers (dots, numbered) sit on top of their bar and stack upwards,
  // so they may need more room above the plot than the y-axis label does.
  const markerRadius =
    variant.type === "numbered" ? NUMBER_DOT_RADIUS : DODGE_DOT_RADIUS;
  const isDodged = variant.type === "dots" || variant.type === "numbered";
  const markerPoints = isDodged
    ? runPositionTransforms<PriceGroup>([
        {
          type: "dodgeY",
          data: groups.groupsByValue.filter(
            (group) =>
              group.value >= targetDomain[0] && group.value <= targetDomain[1],
          ),
          x: (group) => xScale(group.value),
          y: (group) =>
            yScale(countForValue(group.value)) - markerRadius - MARKER_GAP,
          r: () => markerRadius,
          step: markerRadius * 2 + SWARM_DOT_GAP,
          padding: SWARM_DOT_GAP,
        },
      ])[0]
    : undefined;
  const top = TOP;

  const operatorCounts = (
    bin: HistogramBin,
  ): PriceDistributionOperatorCount[] =>
    operators.flatMap((operator) => {
      const count = bin.filter((d) => d.operatorLabel === operator).length;
      return count === 0
        ? []
        : [{ label: operator, count, color: groups.color(operator) }];
    });

  const bins: PriceDistributionBin[] = visibleBins.map(({ bin, x0, x1 }) => ({
    x0,
    x1,
    label: bin.label ?? `${x0}-${x1}`,
    count: bin.length,
    color: colors((x0 + x1) / 2),
    x: left + xScale(x0) + 1,
    width: Math.max(0, xScale(x1) - xScale(x0) - 1),
    y: top + yScale(bin.length),
    height: Math.abs(yScale(bin.length) - yScale(0)),
    operators: operatorCounts(bin),
  }));

  // Stacked columns: how many municipalities of each selected operator fall in
  // each price bin. This is a data-space transform, like binning itself.
  const stackedColumns = visibleBins.flatMap(({ bin, x0, x1 }) => {
    const x = left + xScale(x0) + 1;
    const width = Math.max(0, xScale(x1) - xScale(x0) - 1);
    let stacked = 0;
    return operatorCounts(bin).flatMap(({ label, count, color }) => {
      const next = stacked + count;
      const column = {
        key: `${x0}-${x1}-${label}`,
        x,
        width,
        y: top + yScale(next),
        height: Math.abs(yScale(next) - yScale(stacked)),
        fill: color,
      };
      stacked = next;
      return [column];
    });
  });

  // Partition of each bar: one cell per price of the selected operators, plus a
  // cell for the municipalities of all the other operators, so the cells fill
  // the bar and their areas stay proportional to the counts.
  const cells: PriceDistributionCell[] =
    variant.type !== "partition"
      ? []
      : bins.flatMap((bar, i) => {
          const bin = visibleBins[i].bin;
          // Nested by price first, then by operator: a treemap only expresses
          // the hierarchical order, so this is what makes the cells read in
          // price order across the whole bar instead of operator block by
          // operator block.
          const priceNodes: PartitionNode[] = [
            ...groupBy(
              bin.filter((d) => operators.includes(String(d.operatorLabel))),
              (d) => d.value as number,
            ),
          ]
            .sort(([a], [b]) => a - b)
            .map(([value, atPrice]) => ({
              key: String(value),
              count: atPrice.length,
              children: [...groupBy(atPrice, (d) => String(d.operatorLabel))]
                .sort(
                  ([a], [b]) => operators.indexOf(a) - operators.indexOf(b),
                )
                .map(([operator, municipalities]) => ({
                  key: `${operator}-${value}`,
                  count: municipalities.length,
                  operator,
                  value,
                  municipalityLabel:
                    municipalities.length === 1
                      ? String(municipalities[0].municipalityLabel ?? "")
                      : undefined,
                })),
            }));
          const selected = priceNodes.reduce(
            (sum, node) => sum + node.count,
            0,
          );
          const other = bar.count - selected;
          // Lay the cells out in the bar as it would be drawn without zooming,
          // then stretch them into the drawn bar: zooming makes the cells wider
          // and taller, it never rearranges them.
          const refWidth =
            (chartWidth * ((bin.x1 ?? 0) - (bin.x0 ?? 0))) /
            (maxValue - minValue || 1);
          const refHeight = (chartHeight * bar.count) / yDomainMaxAll;
          const root: PartitionNode = {
            key: "bar",
            count: bar.count,
            children: [
              ...(other > 0 ? [{ key: "other", count: other }] : []),
              ...priceNodes,
            ],
          };
          return partitionRect({
            width: refWidth,
            height: refHeight,
            root,
            children: (node) => node.children,
            value: (node) => node.count,
          }).map(({ datum, x, y, width, height }) => ({
            key: `${bar.x0}-${bar.x1}-${datum.key}`,
            x: bar.x + (x * bar.width) / refWidth,
            y: bar.y + (y * bar.height) / refHeight,
            width: (width * bar.width) / refWidth,
            height: (height * bar.height) / refHeight,
            fill: datum.operator
              ? groups.color(datum.operator)
              : theme.gridColor,
            count: datum.count,
            value: datum.value,
            operator: datum.operator,
            municipalityLabel: datum.municipalityLabel,
          }));
        });

  const [swarm] = hasSwarm
    ? runPositionTransforms<PriceGroup>([
        {
          type: "beeswarm",
          data: groups.groupsByValue,
          x: (group) => xScale(group.value),
          r: (group) => radius(group.count),
          order: (a, b) =>
            (swarmDotSize !== "fixed" ? b.count - a.count : 0) ||
            a.value - b.value,
          padding: SWARM_DOT_GAP,
        },
      ])
    : [
        {
          points: [] as {
            datum: PriceGroup;
            x: number;
            y: number;
            r: number;
          }[],
          height: 0,
        },
      ];
  const swarmHeight = swarm.height;
  const tickRowY = chartHeight + ROW_GAP + bandOffset;
  const dotsTop = tickRowY + 6;
  const dotsBottom = dotsTop + swarmHeight;
  const labelRowY = hasSwarm
    ? dotsBottom + ROW_GAP + theme.labelFontSize
    : chartHeight + BOTTOM * 0.5 + theme.labelFontSize + bandOffset;
  const dots: PriceDistributionDot[] = swarm.points.map((point) => ({
    group: point.datum,
    x: point.x,
    y: dotsTop + point.y,
    r: point.r,
  }));

  const yTicks = yScale.ticks(4);
  const xTicks = xScale
    .ticks(5)
    .filter(
      (t) =>
        t > minValue &&
        t < maxValue &&
        (median === undefined ||
          Math.abs(xScale(t) - xScale(median)) > MEDIAN_TICK_DISTANCE),
    );
  const labelWidth = (v: number) =>
    estimateTextWidth(
      `${input.formatDisplay(v)} ${unit}`,
      theme.labelFontSize,
    ) + TICK_LABEL_GAP;
  const collidesWithMinMax = (t: number) =>
    xScale(t) < xScale(minValue) + labelWidth(minValue) ||
    xScale(t) > xScale(maxValue) - labelWidth(maxValue);

  const medianOutsideZoom =
    zoomDomain !== undefined &&
    median !== undefined &&
    (median < zoomDomain[0] || median > zoomDomain[1]);

  const markerMarks =
    markerPoints?.points.map((point) => ({
      key: point.datum.key,
      x: left + point.x,
      y: top + point.y,
      operator: point.datum.operatorLabel,
      value: point.datum.value,
    })) ?? [];

  const dotData: DotMarkDatum[] = isDodged
    ? markerMarks.map((marker) => ({
        key: marker.key,
        x: marker.x,
        y: marker.y,
        fill:
          variant.type === "numbered"
            ? colors(marker.value)
            : groups.color(marker.operator),
      }))
    : dots.map((dot) => ({
        key: dot.group.key,
        x: left + dot.x,
        y: top + dot.y,
        count: dot.group.count,
        fill: groups.color(dot.group.operatorLabel),
        group: dot.group,
      }));

  const layers: ChartSpec["layers"] = [
    {
      id: "y-grid",
      mark: "line",
      key: ({ value }: { value: number }) => `y-grid-${value}`,
      data: yTicks.map((value) => ({ value, y: top + yScale(value) + 0.5 })),
      attrs: {
        x1: { value: left },
        y1: { field: "y" },
        x2: { value: left + chartWidth },
        y2: { field: "y" },
        stroke: { value: theme.gridColor },
      },
    },
    {
      id: "axis-label",
      mark: "text",
      key: () => "axis-label",
      data: [{ label: input.yAxisLabel }],
      attrs: {
        x: { value: 0 },
        y: { value: TOP - 24 },
        text: { field: "label" },
        fill: { value: theme.axisLabelColor },
        "font-size": { value: theme.labelFontSize },
        "font-family": { value: theme.fontFamily },
      },
    },
    {
      id: "y-labels",
      mark: "text",
      key: ({ value }: { value: number }) => `y-label-${value}`,
      data: yTicks.map((value) => ({ value, y: top + yScale(value) + 0.5 })),
      attrs: {
        x: { value: left - 6 },
        y: { field: "y" },
        dy: { value: 3 },
        text: { fn: (d) => input.formatAxis(d.value) },
        "text-anchor": { value: "end" },
        fill: { value: theme.labelColor },
        "font-size": { value: theme.labelFontSize },
        "font-family": { value: theme.fontFamily },
      },
    },
    {
      id: "x-axis-domain",
      mark: "path",
      key: () => "x-axis-domain",
      data: [{}],
      attrs: {
        d: {
          value: `M${left + 0.5},${top + chartHeight + 0.5}H${
            left + chartWidth + 0.5
          }`,
        },
        fill: { value: "none" },
        stroke: { value: theme.domainColor },
        "data-name": { value: "width-axis-domain" },
      },
    },
    ...(priceZones.length === 0
      ? []
      : [
          {
            id: "price-bands",
            mark: "rect" as const,
            key: ({ x0 }: { x0: number }) => `price-band-${x0}`,
            data: priceZones,
            attrs: {
              x: { fn: (d: { x0: number }) => left + xScale(d.x0) },
              y: { value: top + chartHeight + PRICE_BAND_GAP },
              width: {
                fn: (d: { x0: number; x1: number }) =>
                  Math.max(0, xScale(d.x1) - xScale(d.x0)),
              },
              height: { value: PRICE_BAND_HEIGHT },
              fill: { field: "color" },
            },
          },
        ]),
    {
      id: "bins",
      mark: "rect",
      key: ({ key }: { key: string }) => key,
      data: visibleBins.map(({ key }, i) => ({ key, bin: bins[i] })),
      attrs: {
        x: { fn: (d: { bin: PriceDistributionBin }) => d.bin.x },
        y: { fn: (d: { bin: PriceDistributionBin }) => d.bin.y },
        width: { fn: (d: { bin: PriceDistributionBin }) => d.bin.width },
        height: { fn: (d: { bin: PriceDistributionBin }) => d.bin.height },
        fill: {
          fn: (d: { bin: PriceDistributionBin }) =>
            variant.type === "partition" ||
            (variant.type === "overlay" && variant.swissColors === "gray")
              ? theme.gridColor
              : d.bin.color,
        },
      },
      ...(variant.type === "operators"
        ? { style: { "fill-opacity": { value: 0.75 } } }
        : {}),
    },
    // Hit-only layer: one full-height target per bin, so hovering anywhere in
    // the column opens the bin tooltip (including the operator breakdown).
    {
      id: "bin-hits",
      mark: "rect",
      visible: false,
      interactive: "contains" as const,
      key: ({ key }: { key: string }) => key,
      data: bins.map((bin) => ({
        key: `hit-${bin.x0}-${bin.x1}`,
        x: bin.x,
        y: top,
        width: bin.width,
        height: chartHeight,
        bin,
      })),
      attrs: {
        x: { field: "x" },
        y: { field: "y" },
        width: { field: "width" },
        height: { field: "height" },
      },
      datum: (d: { bin: PriceDistributionBin }) => ({
        kind: "bin" as const,
        bin: d.bin,
      }),
    },
    ...(variant.type === "partition"
      ? [
          {
            id: "partition",
            mark: "rect" as const,
            key: ({ key }: { key: string }) => key,
            data: cells,
            attrs: {
              x: { field: "x" },
              y: { field: "y" },
              width: { field: "width" },
              height: { field: "height" },
              fill: { field: "fill" },
              stroke: { value: "white" },
              "stroke-width": { value: 0.5 },
            },
            interactive: "contains" as const,
            datum: (cell: PriceDistributionCell) => ({
              kind: "cell" as const,
              cell,
            }),
          },
        ]
      : []),
    ...(variant.type === "overlay"
      ? [
          {
            id: "operator-bins",
            mark: "rect" as const,
            key: ({ key }: { key: string }) => key,
            data: stackedColumns,
            attrs: {
              x: { field: "x" },
              y: { field: "y" },
              width: { field: "width" },
              height: { field: "height" },
              fill: { field: "fill" },
            },
          },
        ]
      : []),
    ...(variant.type === "operators"
      ? [
          {
            id: "operator-lines",
            mark: "line" as const,
            key: ({ key }: { key: string }) => key,
            data: groups.groupsByValue
              .filter(
                (group) =>
                  group.value >= targetDomain[0] &&
                  group.value <= targetDomain[1],
              )
              .map((group) => ({
                key: group.key,
                x: left + xScale(group.value),
                operator: group.operatorLabel,
              })),
            attrs: {
              x1: { field: "x" },
              y1: { value: top },
              x2: { field: "x" },
              y2: { value: top + chartHeight },
              stroke: {
                fn: (d: { operator: string }) => groups.color(d.operator),
              },
              "stroke-width": { value: 2 },
            },
          },
        ]
      : []),
    ...(stems === "on"
      ? [
          {
            id: "stems",
            mark: "line" as const,
            key: ({ key }: { key: string }) => key,
            data: dots.map((dot) => ({
              key: `stem-${dot.group.key}`,
              x: left + dot.x,
              y: top + dot.y,
            })),
            attrs: {
              x1: { field: "x" },
              y1: { value: top + chartHeight },
              x2: { field: "x" },
              y2: { field: "y" },
              stroke: { value: theme.annotationLineColor },
              "stroke-opacity": { value: 0.2 },
            },
          },
        ]
      : []),
    ...(isDodged
      ? [
          {
            id: "stems",
            mark: "line" as const,
            key: ({ key }: { key: string }) => key,
            data: markerMarks.map((marker) => ({
              key: `stem-${marker.key}`,
              x: marker.x,
              y: marker.y,
            })),
            attrs: {
              x1: { field: "x" },
              y1: { field: "y" },
              x2: { field: "x" },
              y2: { value: top + chartHeight },
              stroke: {
                value:
                  variant.type === "numbered"
                    ? theme.annotationLineColor
                    : theme.annotationColor,
              },
            },
          },
        ]
      : []),
    {
      id: "dots",
      mark: "circle",
      key: ({ key }: { key: string }) => key,
      data: dotData,
      attrs: {
        cx: { field: "x" },
        cy: { field: "y" },
        r: isDodged
          ? { value: markerRadius }
          : radiusSpec
            ? { field: "count", scale: "r" }
            : { value: SWARM_DOT_RADIUS },
        fill: { field: "fill" },
        stroke: { value: "white" },
      },
      ...(isDodged
        ? {}
        : {
            interactive: "nearest" as const,
            area: {
              x: left,
              y: top + dotsTop,
              width: chartWidth,
              height: swarmHeight,
            },
            datum: (d: DotMarkDatum) =>
              d.group ? { kind: "dot" as const, group: d.group } : undefined,
          }),
    },
    ...(variant.type === "numbered"
      ? [
          {
            id: "numbers",
            mark: "text" as const,
            key: ({ key }: { key: string }) => key,
            data: markerMarks.map((marker, i) => ({
              key: marker.key,
              x: marker.x,
              y: marker.y,
              text: String(i + 1),
            })),
            attrs: {
              x: { field: "x" },
              y: { field: "y" },
              dy: { value: "0.35em" },
              text: { field: "text" },
              "text-anchor": { value: "middle" },
              "font-size": { value: 10 },
              "font-weight": { value: 700 },
              "font-family": { value: theme.fontFamily },
              fill: {
                value: variant.numberColor === "dark" ? "black" : "white",
              },
            },
          },
        ]
      : []),
    ...(median === undefined
      ? []
      : medianOutsideZoom
        ? [
            {
              id: "median-edge",
              mark: "text" as const,
              key: ({ key }: { key: string }) => key,
              data: [
                {
                  key: "median-edge-value",
                  text: `${
                    median < targetDomain[0] ? "◀ " : ""
                  }${input.formatDisplay(median)} ${unit}${
                    median > targetDomain[1] ? " ▶" : ""
                  }`,
                  x: median < targetDomain[0] ? left : left + chartWidth,
                  anchor: median < targetDomain[0] ? "start" : "end",
                  y: top + labelRowY,
                  dy: 0,
                  fill: theme.domainColor,
                },
                {
                  key: "median-edge-label",
                  text: "CH Median",
                  x: median < targetDomain[0] ? left : left + chartWidth,
                  anchor: median < targetDomain[0] ? "start" : "end",
                  y: top + labelRowY,
                  dy: theme.labelFontSize * 1.4,
                  fill: theme.labelColor,
                },
              ],
              attrs: {
                x: { fn: (d: { x: number }) => d.x },
                y: { fn: (d: { y: number }) => d.y },
                dy: { fn: (d: { dy: number }) => d.dy },
                text: { fn: (d: { text: string }) => d.text },
                fill: { fn: (d: { fill: string }) => d.fill },
                "font-size": { value: `${theme.labelFontSize}px` },
                "font-family": { value: theme.fontFamily },
                "font-weight": { value: 700 },
              },
              style: {
                "text-anchor": { fn: (d: { anchor: string }) => d.anchor },
              },
            },
          ]
        : [
            {
              id: "median-line",
              mark: "line" as const,
              key: () => "median-line",
              data: [{}],
              attrs: {
                x1: { value: left + xScale(median) },
                y1: { value: top + labelRowY - theme.labelFontSize },
                x2: { value: left + xScale(median) },
                y2: { value: top },
                stroke: { value: theme.domainColor },
                "stroke-dasharray": { value: "4px 2px" },
              },
            },
            {
              id: "median-labels",
              mark: "text" as const,
              key: ({ key }: { key: string }) => key,
              data: [
                {
                  key: "median-value",
                  text: `${input.formatDisplay(median)} ${unit}`,
                  fill: theme.domainColor,
                  dy: theme.labelFontSize,
                },
                {
                  key: "median-label",
                  text: "CH Median",
                  fill: theme.labelColor,
                  dy: theme.labelFontSize * 2.4,
                },
              ],
              attrs: {
                x: { value: left + xScale(median) },
                y: { value: top + labelRowY - theme.labelFontSize },
                dy: { fn: (d: { dy: number }) => d.dy },
                text: { fn: (d: { text: string }) => d.text },
                fill: { fn: (d: { fill: string }) => d.fill },
                "font-size": { value: `${theme.labelFontSize}px` },
                "font-family": { value: theme.fontFamily },
                "font-weight": { value: 700 },
              },
              style: {
                "text-anchor": { value: "middle" },
              },
            },
          ]),
    ...(zoomDomain
      ? []
      : [
          {
            id: "min-max",
            mark: "text" as const,
            key: ({ key }: { key: string }) => key,
            data: [
              {
                key: "min",
                text: `${input.formatDisplay(minValue)} ${unit}`,
                label: "Min",
                x: left + xScale(minValue),
                anchor: "start",
              },
              {
                key: "max",
                text: `${input.formatDisplay(maxValue)} ${unit}`,
                label: "Max",
                x: left + xScale(maxValue),
                anchor: "end",
              },
            ].flatMap((d) => [
              { ...d, key: `${d.key}-value`, dy: theme.labelFontSize },
              {
                ...d,
                key: `${d.key}-label`,
                text: d.label,
                dy: theme.labelFontSize * 2.4,
              },
            ]),
            attrs: {
              x: { fn: (d: { x: number }) => d.x },
              y: { value: top + chartHeight + BOTTOM * 0.1 + bandOffset },
              dy: { fn: (d: { dy: number }) => d.dy },
              text: { fn: (d: { text: string }) => d.text },
              fill: {
                fn: (d: { key: string }) =>
                  d.key.includes("label")
                    ? theme.labelColor
                    : theme.domainColor,
              },
              "font-size": { value: `${theme.labelFontSize}px` },
              "font-family": { value: theme.fontFamily },
            },
            style: {
              "text-anchor": { fn: (d: { anchor: string }) => d.anchor },
            },
          },
        ]),
    ...(!hasSwarm
      ? []
      : [
          {
            id: "x-ticks",
            mark: "line" as const,
            key: ({ value }: { value: number }) => `x-tick-${value}`,
            data: xTicks.map((value) => ({ value, x: left + xScale(value) })),
            attrs: {
              x1: { field: "x" },
              y1: { value: top + chartHeight },
              x2: { field: "x" },
              y2: { value: top + chartHeight + 4 },
              stroke: { value: theme.domainColor },
            },
          },
        ]),
    ...(!hasSwarm
      ? []
      : [
          {
            id: "x-tick-labels",
            mark: "text" as const,
            key: ({ value }: { value: number }) => `x-tick-label-${value}`,
            data: xTicks
              .filter((tick) => !collidesWithMinMax(tick))
              .map((value) => ({ value, x: left + xScale(value) })),
            attrs: {
              x: { field: "x" },
              y: { value: top + tickRowY },
              text: { fn: (d: { value: number }) => String(d.value) },
              "text-anchor": { value: "middle" },
              fill: { value: theme.labelColor },
              "font-family": { value: theme.fontFamily },
              "font-size": { value: "10px" },
              stroke: { value: "white" },
              "stroke-width": { value: 3 },
              "stroke-linejoin": { value: "round" },
              "paint-order": { value: "stroke" },
            },
          },
        ]),
    {
      id: "interaction",
      mark: "rect",
      key: () => "overlay",
      data: [{}],
      attrs: {
        x: { value: 0 },
        y: { value: 0 },
        width: { value: width },
        height: { value: top + chartHeight + BOTTOM },
        fill: { value: "transparent" },
        "pointer-events": { value: "all" },
      },
    },
  ];

  const height = top + chartHeight + BOTTOM;
  const spacerHeight = Math.max(0, top + labelRowY + 30 - height);

  const spec: ChartSpec = {
    width,
    height,
    margins: { top, right: RIGHT, bottom: BOTTOM, left },
    chartWidth,
    chartHeight,
    scales: scaleSpecs,
    layers,
    meta: {},
  };

  return {
    scene: computeScene(spec, scales),
    groups,
    spacerHeight,
  };
};
