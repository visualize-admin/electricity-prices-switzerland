import { useLingui } from "@lingui/react";
import { Box, Typography } from "@mui/material";
import {
  binX,
  defineChart,
  dot,
  groupBy,
  link,
  rect,
  stackRowsY,
  text,
  type ChartDefinitionOptions,
  type ChartPoint,
  type ChartTooltipContent,
  type ChartValue,
  type StaticChartDefinition,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleOrdinal } from "@tanstack/charts/scales/ordinal";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { composeViews, fill, grid, layer, shareX } from "@tanstack/charts/view";
import { max, min, scaleSqrt, scaleThreshold } from "d3";
import { useMemo } from "react";

import {
  TOOLTIP_OFFSET,
  TRIANGLE_SIZE,
} from "src/components/charts-generic/interaction/tooltip";
import { TooltipCard } from "src/components/charts-generic/interaction/tooltip-box";
import { LegendSymbol } from "src/components/charts-generic/legends/color";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { GenericObservation } from "src/domain/data";
import {
  getPalette,
  useFormatAxisNumber,
  useFormatDisplayNumber,
} from "src/domain/helpers";
import {
  createThresholdsAroundMedian,
  DEFAULT_THRESHOLD_COEFFS,
} from "src/domain/map-encodings";
import { RP_PER_KWH } from "src/domain/metrics";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { useResizeObserver } from "src/lib/use-resize-observer";
import { chartPalette } from "src/themes/palette";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import { runPositionTransforms } from "../grammar/position";

import { makePriceColors } from "./compute";
import { topAnchoredRect } from "./top-anchored-rect";

/**
 * The merged price distribution chart, expressed with the TanStack Charts
 * grammar instead of the hand-built scene in `compute.ts`.
 *
 * The chart is a composition of four views sharing one x scale:
 *
 *   main    histogram of every municipality + selected operators on top
 *   bands   the five price zones around the median
 *   dots    one dodged dot per price group of the selected operators
 *   labels  min/max or median labels, below the dots
 *
 * The data preparation stays ordinary TypeScript; the views only declare
 * marks, channels and scales.
 */

/**
 * The composition grid and the annotations share these values: the median
 * line is placed in composition pixels, so its span must use the same rows,
 * gaps and label offsets as the grid.
 */
const LAYOUT = {
  rightMargin: 40,
  headerHeight: 20,
  bandsHeight: 6,
  /** Tick labels sit below the price bands, as in the hand-built chart. */
  xLabelsHeight: 20,
  labelsHeight: 44,
  rowGap: 4,
  mainMarginTop: 16,
  mainMarginBottom: 4,
  yTickCount: 4,
  /** Baseline offsets of the value and caption rows below the dot strip. */
  labelValueDy: -30,
  labelCaptionDy: -16,
} as const;

const FIXED_ROW_HEIGHT =
  LAYOUT.headerHeight +
  LAYOUT.bandsHeight +
  LAYOUT.xLabelsHeight +
  LAYOUT.labelsHeight +
  LAYOUT.rowGap * 5;

type Observation = {
  value?: number | null;
  operatorLabel?: string | null;
  municipalityLabel?: string | null;
};

type OperatorCount = {
  label: string;
  count: number;
  color: string;
};

type BinDatum = {
  kind: "bin";
  key: string;
  x: number;
  x1: number;
  x2: number;
  count: number;
  color: string;
  operatorCounts: OperatorCount[];
};

type DotDatum = {
  kind: "dot";
  key: string;
  value: number;
  count: number;
  operatorLabel: string;
  municipalityLabel: string;
};

type PositionedDot = DotDatum & {
  /** Pixel position from the top of the dot strip, converted for the y scale. */
  y: number;
  r: number;
};

/** The datum types actually attached to focus points and tooltip anchors. */
type ChartDatum = BinDatum | PositionedDot | undefined;

type OperatorBarDatum = {
  key: string;
  x: number;
  x1: number;
  x2: number;
  operatorLabel: string;
  count: number;
  y1: number;
  y2: number;
};

type BandDatum = {
  key: string;
  x1: number;
  x2: number;
  color: string;
};

type LabelDatum = {
  key: string;
  x: number;
  text: string;
  fill: string;
  dy: number;
  anchor: "start" | "middle" | "end";
};

type Prepared = {
  bins: BinDatum[];
  operatorBars: OperatorBarDatum[];
  dots: DotDatum[];
  bands: BandDatum[];
  labels: LabelDatum[];
  countDomain: [number, number];
  minValue: number;
  maxValue: number;
  targetDomain: [number, number];
  yMax: number;
};

export type PriceDistributionTanStackChartProps = {
  observations: GenericObservation[];
  operators: string[];
  medianValue?: number;
  /** Target zoom domain. When absent, the chart shows every municipality. */
  xDomain?: [number, number];
  showPriceBands?: boolean;
  /** Minimum total height. The dot strip grows inside it when needed. */
  height?: number;
  yAxisLabel?: string;
  ariaLabel?: string;
  idPrefix?: string;
  radiusRange?: [number, number];
};

const asObservation = (d: GenericObservation): Observation => ({
  value: typeof d.value === "number" ? d.value : null,
  operatorLabel: typeof d.operatorLabel === "string" ? d.operatorLabel : null,
  municipalityLabel:
    typeof d.municipalityLabel === "string" ? d.municipalityLabel : null,
});

const operatorColor = (operators: string[], operator: string) => {
  const palette = getPalette("elcom");
  return palette[operators.indexOf(operator) % palette.length];
};

const prepare = ({
  observations,
  operators,
  medianValue,
  xDomain,
  showPriceBands,
  formatDisplay,
  unit,
  theme,
}: {
  observations: Observation[];
  operators: string[];
  medianValue?: number;
  xDomain?: [number, number];
  showPriceBands: boolean;
  formatDisplay: (value: number) => string;
  unit: string;
  theme: { domainColor: string; labelColor: string };
}): Prepared => {
  const values = observations
    .map((d) => d.value)
    .filter((value): value is number => typeof value === "number");

  const minValue = min(values) ?? 0;
  const maxValue = max(values) ?? 10000;
  const priceColor = makePriceColors(minValue, maxValue, medianValue);
  const fullDomain = scaleLinear()
    .domain([minValue, maxValue])
    .nice()
    .domain() as [number, number];
  const targetDomain = (
    xDomain ? scaleLinear().domain(xDomain).nice().domain() : fullDomain
  ) as [number, number];

  // Stable thresholds across zoom and data updates, like the hand-built chart.
  // binX requires the explicit boundaries to start and end at the domain.
  const ticks = scaleLinear().domain(fullDomain).ticks(25);
  const thresholds = [
    fullDomain[0],
    ...ticks.filter((tick) => tick > fullDomain[0] && tick < fullDomain[1]),
    fullDomain[1],
  ];
  const allBins = binX(observations, {
    value: "value",
    domain: fullDomain,
    thresholds,
    outputs: { count: { reduce: "count" } },
  });

  const visibleBins = allBins.filter(
    (bin) => bin.x2 > targetDomain[0] && bin.x1 < targetDomain[1]
  );

  const bins: BinDatum[] = visibleBins.map((bin) => {
    const operatorCounts = groupBy(bin.source, {
      by: "operatorLabel",
      outputs: { count: { reduce: "count" } },
    })
      .filter((row) => operators.includes(String(row.operatorLabel)))
      .map((row) => ({
        label: String(row.operatorLabel),
        count: row.count,
        color: operatorColor(operators, String(row.operatorLabel)),
      }));

    return {
      kind: "bin",
      key: `bin-${bin.x1}-${bin.x2}`,
      x: bin.x,
      x1: bin.x1,
      x2: bin.x2,
      count: bin.count,
      color: priceColor((bin.x1 + bin.x2) / 2),
      operatorCounts,
    };
  });

  const operatorRows = visibleBins.flatMap((bin) =>
    groupBy(bin.source, {
      by: "operatorLabel",
      outputs: { count: { reduce: "count" } },
    })
      .filter((row) => operators.includes(String(row.operatorLabel)))
      .map((row) => ({
        key: `operator-${bin.x1}-${bin.x2}-${row.operatorLabel}`,
        x: bin.x,
        x1: bin.x1,
        x2: bin.x2,
        operatorLabel: String(row.operatorLabel),
        count: row.count,
      }))
  );

  const operatorBars: OperatorBarDatum[] = stackRowsY(operatorRows, {
    x: "x",
    y: "count",
    z: "operatorLabel",
  }).map((row) => ({
    key: row.key,
    x: row.x,
    x1: row.x1,
    x2: row.x2,
    operatorLabel: String(row.operatorLabel),
    count: row.count,
    y1: row.y1,
    y2: row.y2,
  }));

  const selected = observations.filter(
    (d) =>
      d.operatorLabel != null &&
      operators.includes(d.operatorLabel) &&
      typeof d.value === "number"
  );
  const dots: DotDatum[] = groupBy(selected, {
    by: { operatorLabel: "operatorLabel", value: "value" },
    outputs: { count: { reduce: "count" } },
  })
    .map((row) => ({
      kind: "dot" as const,
      key: `${row.operatorLabel}-${row.value}`,
      value: Number(row.value),
      count: row.count,
      operatorLabel: String(row.operatorLabel),
      municipalityLabel:
        row.count === 1 ? String(row.source[0]?.municipalityLabel ?? "") : "",
    }))
    .sort((a, b) => a.value - b.value);

  const counts = dots.map((d) => d.count);
  const countDomain: [number, number] = [min(counts) ?? 1, max(counts) ?? 1];

  const bands: BandDatum[] =
    showPriceBands && medianValue !== undefined && medianValue > 0
      ? (() => {
          const thresholds = createThresholdsAroundMedian(
            medianValue,
            DEFAULT_THRESHOLD_COEFFS
          );
          const zoneColor = scaleThreshold<number, string>()
            .domain(thresholds)
            .range(chartPalette.diverging.GreenToOrange);
          const edges = [
            targetDomain[0],
            ...thresholds.filter(
              (threshold) =>
                threshold > targetDomain[0] && threshold < targetDomain[1]
            ),
            targetDomain[1],
          ];
          return edges.slice(0, -1).map((x0, index) => ({
            key: `band-${x0}`,
            x1: x0,
            x2: edges[index + 1],
            color: zoneColor((x0 + edges[index + 1]) / 2),
          }));
        })()
      : [];

  const labels: LabelDatum[] = [];
  if (medianValue !== undefined) {
    const outsideZoom =
      xDomain !== undefined &&
      (medianValue < targetDomain[0] || medianValue > targetDomain[1]);
    const x = outsideZoom
      ? medianValue < targetDomain[0]
        ? targetDomain[0]
        : targetDomain[1]
      : medianValue;
    const anchor = outsideZoom
      ? medianValue < targetDomain[0]
        ? "start"
        : "end"
      : "middle";
    const arrowLeft = outsideZoom && medianValue < targetDomain[0] ? "◀ " : "";
    const arrowRight = outsideZoom && medianValue > targetDomain[1] ? " ▶" : "";
    labels.push(
      {
        key: "median-value",
        x,
        text: `${arrowLeft}${formatDisplay(medianValue)} ${unit}${arrowRight}`,
        fill: theme.domainColor,
        dy: LAYOUT.labelValueDy,
        anchor,
      },
      {
        key: "median-label",
        x,
        text: "CH Median",
        fill: theme.labelColor,
        dy: LAYOUT.labelCaptionDy,
        anchor,
      }
    );
  }
  if (xDomain === undefined) {
    labels.push(
      {
        key: "min-value",
        x: minValue,
        text: `${formatDisplay(minValue)} ${unit}`,
        fill: theme.domainColor,
        dy: LAYOUT.labelValueDy,
        anchor: "start",
      },
      {
        key: "min-label",
        x: minValue,
        text: "Min",
        fill: theme.labelColor,
        dy: LAYOUT.labelCaptionDy,
        anchor: "start",
      },
      {
        key: "max-value",
        x: maxValue,
        text: `${formatDisplay(maxValue)} ${unit}`,
        fill: theme.domainColor,
        dy: LAYOUT.labelValueDy,
        anchor: "end",
      },
      {
        key: "max-label",
        x: maxValue,
        text: "Max",
        fill: theme.labelColor,
        dy: LAYOUT.labelCaptionDy,
        anchor: "end",
      }
    );
  }

  return {
    bins,
    operatorBars,
    dots,
    bands,
    labels,
    countDomain,
    minValue,
    maxValue,
    targetDomain,
    yMax: max(bins, (d) => d.count) ?? 100,
  };
};

/**
 * The beeswarm depends on the final plot width, so it is an application
 * transform: TanStack owns the marks and the scene, while this keeps the
 * proven collision packing and returns the exact strip height.
 */
const computeSwarm = ({
  dots,
  targetDomain,
  countDomain,
  plotWidth,
  radiusRange,
}: {
  dots: DotDatum[];
  targetDomain: [number, number];
  countDomain: [number, number];
  plotWidth: number;
  radiusRange?: [number, number];
}): { dots: PositionedDot[]; height: number } => {
  if (plotWidth <= 0) return { dots: [], height: 0 };

  const radius = scaleSqrt()
    .domain(countDomain)
    .range(radiusRange ?? [4, 16]);
  const x = scaleLinear().domain(targetDomain).range([0, plotWidth]);
  const visible = dots.filter(
    (dot) => dot.value >= targetDomain[0] && dot.value <= targetDomain[1]
  );
  if (visible.length === 0) return { dots: [], height: 0 };

  const [swarm] = runPositionTransforms<DotDatum>([
    {
      type: "beeswarm",
      data: visible,
      x: (dot) => x(dot.value) ?? 0,
      r: (dot) => radius(dot.count),
      order: (a, b) => b.count - a.count || a.value - b.value,
      padding: 2,
    },
  ]);
  const height = Math.ceil(swarm.height + 4);

  return {
    height,
    dots: swarm.points.map((point) => ({
      ...point.datum,
      y: height - point.y,
      r: point.r,
    })),
  };
};

/**
 * Semantic tooltip content. TanStack uses it for the accessible description;
 * the visible body is composed by `PriceDistributionTooltip`.
 */
const tooltipContent = (
  points: readonly ChartPoint<ChartDatum>[],
  {
    formatDisplay,
    unit,
  }: { formatDisplay: (value: number) => string; unit: string }
): ChartTooltipContent => {
  const point = points[0];
  if (!point?.datum) return { rows: [] };
  const datum = point.datum;
  if (datum.kind === "bin") {
    return {
      title: `${formatDisplay(datum.x1)}–${formatDisplay(datum.x2)} ${unit}`,
      rows: [
        { label: "Switzerland", value: String(datum.count) },
        ...datum.operatorCounts.map((row) => ({
          label: row.label,
          value: String(row.count),
        })),
      ],
    };
  }
  return {
    title: `${formatDisplay(datum.value)} ${unit}`,
    rows: [
      {
        label: datum.operatorLabel,
        value:
          datum.count > 1
            ? `${datum.count} municipalities`
            : datum.municipalityLabel,
      },
    ],
  };
};

/**
 * The tooltip body, authored with the same MUI typography and legend symbols
 * as the hand-built charts. TanStack keeps ownership of focus, placement,
 * portaling and dismissal; only the card content lives here.
 */
const PriceDistributionTooltip = ({
  point,
  unit,
  formatDisplay,
}: {
  point: ChartPoint<ChartDatum> | undefined;
  unit: string;
  formatDisplay: (value: number) => string;
}) => {
  const datum = point?.datum;
  if (!datum) return null;

  if (datum.kind === "dot") {
    return (
      <Typography variant="caption">
        <Box component="span" fontWeight={700}>
          {formatDisplay(datum.value)} {unit}
        </Box>{" "}
        {datum.count > 1
          ? `${datum.count} municipalities`
          : datum.municipalityLabel}
      </Typography>
    );
  }

  return (
    <Box display="flex" flexDirection="column" gap="0.25rem">
      <Box alignItems="center" gap="0.375rem" display="flex">
        <LegendSymbol symbol="square" color={datum.color} />
        <Typography variant="caption" fontWeight={700}>
          {formatDisplay(datum.x1)}–{formatDisplay(datum.x2)} {unit}
        </Typography>
      </Box>
      <Typography variant="caption" lineHeight={1.5} display="block">
        Switzerland: {datum.count}
      </Typography>
      {datum.operatorCounts.map((row) => (
        <Box key={row.label} alignItems="center" gap="0.375rem" display="flex">
          <LegendSymbol symbol="square" color={row.color} />
          <Typography variant="caption" lineHeight={1.5}>
            {row.label}: {row.count}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

/**
 * Bars already carry their interaction point at the top edge through
 * `topAnchoredRect`. Dots still anchor at their centre, so lift them to the top
 * of the circle.
 */
const tooltipAnchor = (
  point: ChartPoint<ChartDatum> | undefined
): { x: number; y: number } | null => {
  const datum = point?.datum;
  if (!point || !datum) return null;
  return datum.kind === "dot"
    ? { x: point.x, y: point.y - datum.r }
    : { x: point.x, y: point.y };
};

const buildViews = ({
  prepared,
  dots,
  swarmHeight,
  totalHeight,
  left,
  operators,
  medianValue,
  formatAxis,
  yAxisLabel,
  theme,
  swissColor,
}: {
  prepared: Prepared;
  dots: PositionedDot[];
  swarmHeight: number;
  totalHeight: number;
  left: number;
  operators: string[];
  medianValue?: number;
  formatAxis: (value: number) => string;
  yAxisLabel: string;
  theme: {
    domainColor: string;
    labelColor: string;
    labelFontSize: number;
    axisLabelColor: string;
    gridColor: string;
  };
  swissColor: string;
}): StaticChartDefinition<ChartDatum, ChartValue, ChartValue, "dom"> => {
  const { bins, operatorBars, bands, labels, targetDomain } = prepared;

  const right = LAYOUT.rightMargin;
  const xScale = scaleLinear().domain(targetDomain);
  const xTickValues = xScale.ticks(5);
  const medianLineStart =
    LAYOUT.headerHeight + LAYOUT.rowGap + LAYOUT.mainMarginTop;
  const medianLineEnd = totalHeight + LAYOUT.labelValueDy - theme.labelFontSize;
  const colorScale = scaleOrdinal<string, string>(
    operators,
    operators.map((operator) => operatorColor(operators, operator))
  );

  const header = defineChart({
    marks: [
      decorative(
        text([{ id: "y-axis-label", text: yAxisLabel }], {
          id: "y-axis-label",
          key: "id",
          x: () => 0,
          y: () => 0.5,
          text: "text",
          anchor: "start",
          dy: 4,
          fontSize: theme.labelFontSize,
          fill: theme.axisLabelColor,
        })
      ),
    ],
    scales: {
      x: { scale: scaleLinear().domain([0, 1]) },
      y: { scale: scaleLinear().domain([0, 1]) },
    },
    guides: false,
    margin: { left: 0, right: 0, top: 0, bottom: 0 },
  });

  const main = defineChart({
    marks: [
      topAnchoredRect(bins, {
        key: (bin) => bin.key,
        x: (bin) => bin.x,
        x1: (bin) => bin.x1,
        x2: (bin) => bin.x2,
        y1: () => 0,
        y2: (bin) => bin.count,
        fill: swissColor,
        inset: 0.5,
      }),
      ...operators.map((operator) =>
        decorative(
          rect(
            operatorBars.filter((row) => row.operatorLabel === operator),
            {
              id: `operator-bars-${operator}`,
              key: "key",
              x1: "x1",
              x2: "x2",
              y1: "y1",
              y2: "y2",
              fill: operatorColor(operators, operator),
              inset: 0,
            }
          )
        )
      ),
    ],
    scales: {
      x: {
        scale: xScale,
        axis: {
          line: { stroke: theme.domainColor, strokeOpacity: 1 },
          ticks: { count: 5, format: formatAxis, size: 4, padding: 4 },
          // Labels are drawn in their own row below the price bands.
          tickLabels: false,
        },
      },
      y: {
        scale: scaleLinear,
        nice: true,
        grid: {
          stroke: theme.gridColor,
          strokeOpacity: 1,
          strokeWidth: 1,
        },
        axis: {
          line: false,
          ticks: { count: LAYOUT.yTickCount, size: 0, padding: 6 },
          tickLabels: {
            fontSize: theme.labelFontSize,
            opacity: 1,
          },
        },
      },
    },
    clip: true,
    margin: {
      left,
      right,
      top: LAYOUT.mainMarginTop,
      bottom: LAYOUT.mainMarginBottom,
    },
  });

  const bandsView = defineChart({
    marks: bands.map((band) =>
      decorative(
        rect([band], {
          id: band.key,
          key: "key",
          x1: "x1",
          x2: "x2",
          y1: () => 0,
          y2: () => 1,
          fill: band.color,
          inset: 0,
        })
      )
    ),
    scales: {
      x: { scale: xScale },
      y: { scale: scaleLinear().domain([0, 1]) },
    },
    guides: false,
    margin: { left, right, top: 0, bottom: 0 },
  });

  const xLabelsView = defineChart({
    marks: [
      decorative(
        text(
          xTickValues.map((value) => ({
            id: `x-label-${value}`,
            value,
            text: formatAxis(value),
          })),
          {
            id: "x-axis-labels",
            key: "id",
            x: "value",
            // y = 1 is the top of the label row; the chart's y range is
            // inverted, so y = 0 would sit below the row.
            y: () => 1,
            text: "text",
            anchor: "middle",
            dy: 14,
            fontSize: 10,
            fill: theme.labelColor,
          }
        )
      ),
    ],
    scales: {
      x: { scale: xScale },
      y: { scale: scaleLinear().domain([0, 1]) },
    },
    guides: false,
    margin: { left, right, top: 0, bottom: 0 },
  });

  const medianView = defineChart({
    marks: [
      decorative(
        link(
          medianValue !== undefined &&
            medianValue >= targetDomain[0] &&
            medianValue <= targetDomain[1]
            ? [
                {
                  key: "median-guide",
                  x1: medianValue,
                  x2: medianValue,
                  y1: medianLineStart,
                  y2: medianLineEnd,
                },
              ]
            : [],
          {
            id: "median-guide",
            key: "key",
            x1: "x1",
            x2: "x2",
            y1: "y1",
            y2: "y2",
            stroke: theme.domainColor,
            strokeDasharray: "4 2",
            lineCap: "butt",
          }
        )
      ),
    ],
    scales: {
      x: { scale: xScale },
      y: { scale: scaleLinear().domain([totalHeight, 0]) },
    },
    guides: false,
    margin: { left, right, top: 0, bottom: 0 },
  });

  const dotsView = defineChart({
    marks: [
      dot(dots, {
        id: "price-groups",
        x: "value",
        y: "y",
        key: "key",
        r: "r",
        color: "operatorLabel",
        stroke: "white",
        strokeWidth: 1,
      }),
    ],
    scales: {
      x: { scale: xScale },
      y: { scale: scaleLinear().domain([0, Math.max(1, swarmHeight)]) },
    },
    color: { scale: colorScale },
    guides: false,
    clip: true,
    margin: { left, right, top: 0, bottom: 0 },
  });

  const labelsView = defineChart({
    marks: [
      decorative(
        text(labels, {
          id: "labels",
          key: "key",
          x: "x",
          y: () => 0,
          text: "text",
          fill: (row: LabelDatum) => row.fill,
          dy: (row: LabelDatum) => row.dy,
          anchor: (row: LabelDatum) => row.anchor,
          fontSize: theme.labelFontSize,
          fontWeight: 700,
        })
      ),
    ],
    scales: {
      x: { scale: xScale },
      y: { scale: scaleLinear().domain([0, 1]) },
    },
    guides: false,
    margin: { left, right, top: 0, bottom: 0 },
  });

  // composeViews returns a definition whose scale record is wider than the
  // checked spec. Pin the datum and tooltip-host types we actually build.
  const composed = composeViews({
    views: {
      header,
      main,
      bands: bandsView,
      xLabels: xLabelsView,
      median: medianView,
      dots: dotsView,
      labels: labelsView,
    },
    layout: layer(
      grid({
        rows: [
          { id: "header", size: LAYOUT.headerHeight },
          { id: "main", grow: 1 },
          { id: "bands", size: LAYOUT.bandsHeight },
          { id: "xLabels", size: LAYOUT.xLabelsHeight },
          { id: "dots", size: swarmHeight },
          { id: "labels", size: LAYOUT.labelsHeight },
        ],
        columns: [{ id: "main", grow: 1 }],
        cells: {
          header: { row: "header", column: "main" },
          main: { row: "main", column: "main" },
          bands: { row: "bands", column: "main" },
          xLabels: { row: "xLabels", column: "main" },
          dots: { row: "dots", column: "main" },
          labels: { row: "labels", column: "main" },
        },
        rowGap: LAYOUT.rowGap,
      }),
      fill("median")
    ),
    links: [
      shareX("bands", "main"),
      shareX("xLabels", "main"),
      shareX("dots", "main"),
      shareX("labels", "main"),
    ],
  });

  return {
    ...composed,
    theme: {
      foreground: theme.domainColor,
      muted: theme.labelColor,
      grid: theme.gridColor,
    },
  } as unknown as StaticChartDefinition<
    ChartDatum,
    ChartValue,
    ChartValue,
    "dom"
  >;
};

export const PriceDistributionTanStackChart = ({
  observations,
  operators,
  medianValue,
  xDomain,
  showPriceBands = true,
  height = 520,
  yAxisLabel = "Number of municipalities",
  ariaLabel = "Price distribution in Switzerland",
  idPrefix,
  radiusRange,
}: PriceDistributionTanStackChartProps) => {
  const { i18n } = useLingui();
  const formatAxis = useFormatAxisNumber();
  const formatDisplay = useFormatDisplayNumber();
  const chartTheme = useChartTheme();
  const [resizeRef, width] = useResizeObserver<HTMLDivElement>();
  const unit = i18n._(RP_PER_KWH);
  const swissColor = chartTheme.gridColor;
  const zoomMin = xDomain?.[0];
  const zoomMax = xDomain?.[1];
  const radiusMin = radiusRange?.[0];
  const radiusMax = radiusRange?.[1];

  const prepared = useMemo(
    () =>
      prepare({
        observations: observations.map(asObservation),
        operators,
        medianValue,
        xDomain:
          zoomMin !== undefined && zoomMax !== undefined
            ? [zoomMin, zoomMax]
            : undefined,
        showPriceBands,
        formatDisplay,
        unit,
        theme: {
          domainColor: chartTheme.domainColor,
          labelColor: chartTheme.labelColor,
        },
      }),
    [
      observations,
      operators,
      medianValue,
      zoomMin,
      zoomMax,
      showPriceBands,
      formatDisplay,
      unit,
      chartTheme.domainColor,
      chartTheme.labelColor,
    ]
  );

  const layout = useMemo(() => {
    const left = Math.min(
      84,
      Math.max(
        44,
        Math.max(
          estimateTextWidth(formatAxis(0), chartTheme.labelFontSize),
          estimateTextWidth(formatAxis(prepared.yMax), chartTheme.labelFontSize)
        ) + 14
      )
    );
    const plotWidth = Math.max(0, width - left - LAYOUT.rightMargin);
    const swarm = computeSwarm({
      dots: prepared.dots,
      targetDomain: prepared.targetDomain,
      countDomain: prepared.countDomain,
      plotWidth,
      radiusRange:
        radiusMin !== undefined && radiusMax !== undefined
          ? [radiusMin, radiusMax]
          : undefined,
    });
    const dotRowHeight = Math.max(1, swarm.height);
    const minMainHeight = 200;
    const totalHeight = Math.max(
      height,
      FIXED_ROW_HEIGHT + dotRowHeight + minMainHeight
    );

    return {
      left,
      swarm,
      dotRowHeight,
      totalHeight,
    };
  }, [
    width,
    height,
    prepared,
    formatAxis,
    chartTheme.labelFontSize,
    radiusMin,
    radiusMax,
  ]);

  const definition = useMemo(() => {
    const options: ChartDefinitionOptions<
      ChartDatum,
      ChartValue,
      ChartValue,
      "dom"
    > = {
      tooltip: {
        use: tooltip,
        className: CHART_TOOLTIP_CLASS,
        portal,
        content: (points) => tooltipContent(points, { formatDisplay, unit }),
        anchor: (points) => tooltipAnchor(points[0]),
        placement: "top",
        offset: TRIANGLE_SIZE + TOOLTIP_OFFSET,
        sticky: false,
      },
      focusRing: false,
      svgAnimation: {
        duration: 500,
        easing: "ease-in-out",
        respectReducedMotion: true,
      },
      keyboard: true,
      maxFocusDistance: 48,
    };

    const composed = buildViews({
      prepared,
      dots: layout.swarm.dots,
      swarmHeight: layout.dotRowHeight,
      totalHeight: layout.totalHeight,
      left: layout.left,
      operators,
      medianValue,
      formatAxis,
      yAxisLabel,
      theme: {
        domainColor: chartTheme.domainColor,
        labelColor: chartTheme.labelColor,
        labelFontSize: chartTheme.labelFontSize,
        axisLabelColor: chartTheme.axisLabelColor,
        gridColor: chartTheme.gridColor,
      },
      swissColor,
    });

    return defineChart(composed, options);
  }, [
    prepared,
    layout,
    operators,
    medianValue,
    formatAxis,
    yAxisLabel,
    chartTheme.domainColor,
    chartTheme.labelColor,
    chartTheme.labelFontSize,
    chartTheme.axisLabelColor,
    chartTheme.gridColor,
    swissColor,
    formatDisplay,
    unit,
  ]);

  return (
    <Box
      ref={resizeRef}
      width="100%"
      sx={{ fontFamily: chartTheme.fontFamily }}
    >
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={layout.totalHeight}
          idPrefix={idPrefix}
          ariaLabel={ariaLabel}
          ariaDescription="Histogram of all Swiss municipalities, with the selected operators overlaid and their price groups as dots below the x-axis."
          renderTooltipBody={({ points }) => (
            <TooltipCard placement={{ x: "center", y: "top" }}>
              <PriceDistributionTooltip
                point={points[0]}
                unit={unit}
                formatDisplay={formatDisplay}
              />
            </TooltipCard>
          )}
        />
      )}
    </Box>
  );
};
