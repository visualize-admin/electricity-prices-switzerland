import { Box, Typography } from "@mui/material";
import {
  barX,
  type ChartPoint,
  defineChart,
  ruleX,
  ruleY,
  stack,
  text,
} from "@tanstack/charts";
import { focusGroupY } from "@tanstack/charts/focus";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { useMemo } from "react";

import {
  TOOLTIP_OFFSET,
  TRIANGLE_SIZE,
} from "src/components/charts-generic/interaction/tooltip";
import { LegendSymbol } from "src/components/charts-generic/legends/color";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { getPalette, useFormatAxisNumber } from "src/domain/helpers";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  fullWidthRuleY,
  getCategoryLabelWidth,
  getDomainFraction,
  getTickAnchor,
  getTickCount,
  getTooltipSide,
  medianAnnotation,
  renderChartTooltipBody,
  type SidedTooltipContent,
  TooltipRow,
  useChartFrame,
} from "./chart-shared";

export type StackedBarRow = {
  id: string;
  y: string;
  x: number;
  segment: string;
  seriesLabel?: string;
  tooltipLabel?: string;
};

type TanStackStackedBarsChartProps = {
  rows: StackedBarRow[];
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  xFormat?: (value: number) => string;
  xTickFormat?: (value: number) => string;
  xDomain?: [number, number];
  colorDomain: string[];
  palette?: string;
  medianValue?: number;
  medianLabel?: string;
  /** Bold category label, matching the highlighted operator in the D3 chart. */
  highlightCategory?: string;
  compact?: boolean;
  idPrefix?: string;
};

type Point = ChartPoint<unknown, number, string>;
type ChartThemeTokens = ReturnType<typeof useChartTheme>;

const rowKey = (row: StackedBarRow) => row.id;

const BAR_HEIGHT = 18;
const BAR_PADDING = 16;
// Bar area + axis area, as in the D3 compact rows.
const COMPACT_ROW_HEIGHT = 46 + 32;
const COMPACT_ROW_LABEL_HEIGHT = 18;
// The D3 rows are inline SVGs, which leave this gap below each row.
const COMPACT_ROW_GAP = 7;
// Distance from the bar top to the tooltip, as in D3.
const TOOLTIP_GAP = TRIANGLE_SIZE + TOOLTIP_OFFSET;
const COMPACT_TOOLTIP_GAP = 6;

/**
 * Same row pitch as D3, but each band is only as thick as the bar and starts
 * where D3 drew it: at the top of its row instead of centered.
 */
const topAlignedBands = (yValues: string[], plotHeight: number) => {
  const step = plotHeight / (yValues.length + 0.2);
  const paddingInner = 1 - BAR_HEIGHT / step;
  const spare = plotHeight - step * (yValues.length - paddingInner);
  return scaleBand<string>()
    .domain(yValues)
    .paddingInner(paddingInner)
    .paddingOuter((0.2 + paddingInner) / 2)
    .align((0.1 * step) / spare);
};

const createStackedBarsDefinition = ({
  rows,
  xDomain,
  xAxisLabel,
  xFormat,
  xTickFormat,
  tickCount,
  colorDomain,
  palette,
  medianValue,
  medianLabel,
  highlightCategory,
  compact,
  leftMargin,
  theme,
}: {
  rows: StackedBarRow[];
  xDomain: [number, number];
  xAxisLabel?: string;
  xFormat: (value: number) => string;
  xTickFormat: (value: number) => string;
  tickCount: number;
  colorDomain: string[];
  palette: string;
  medianValue?: number;
  medianLabel?: string;
  highlightCategory?: string;
  compact: boolean;
  leftMargin: number;
  theme: ChartThemeTokens;
}) => {
  const yValues = [...new Set(rows.map((row) => row.y))].filter(Boolean);
  const plotHeight = compact ? 20 : yValues.length * (BAR_HEIGHT + BAR_PADDING);
  const yScale = compact
    ? scaleBand<string>().domain(yValues).paddingInner(0).paddingOuter(0)
    : topAlignedBands(yValues, plotHeight);
  const [domainMin, domainMax] = xDomain;
  const safeDomain: [number, number] =
    domainMax > domainMin ? [domainMin, domainMax] : [domainMin, domainMin + 1];
  const xScale = scaleLinear().domain(safeDomain).nice();
  // D3 anchored the tooltip at the mean of the segments.
  const getAnchorValue = (points: readonly Point[]) =>
    points.reduce((sum, point) => sum + point.xValue, 0) /
    Math.max(1, colorDomain.length);
  const paletteColors = getPalette(palette);
  const colors = colorDomain.map(
    (value, index) => paletteColors[index % Math.max(1, paletteColors.length)],
  );

  const gridStyle = {
    stroke: theme.gridColor,
    strokeOpacity: 1,
    strokeWidth: 1,
  };
  const tickValues = xScale.ticks(tickCount);
  const medianRows =
    medianValue != null && Number.isFinite(medianValue)
      ? [{ value: medianValue }]
      : [];
  const medianText =
    medianRows.length > 0 && medianLabel
      ? `${xFormat(medianValue!)}${xAxisLabel ? ` ${xAxisLabel}` : ""} ${medianLabel}`
      : undefined;
  const firstBandCenterOffset =
    yValues.length > 0
      ? (plotHeight * 0.1) / (yValues.length + 0.2) + BAR_HEIGHT / 2
      : 0;
  const xLabelRows =
    !compact && xAxisLabel && yValues.length > 0
      ? [
          {
            id: "x-axis-label",
            x: xScale.domain()[1],
            y: yValues[0] ?? "",
            text: xAxisLabel,
          },
        ]
      : [];

  const stackOrder =
    colorDomain.length > 0 ? (colorDomain as [string, ...string[]]) : "input";

  return defineChart({
    margin: compact
      ? { top: 0, right: 40, bottom: COMPACT_ROW_HEIGHT - 20, left: 0 }
      : { top: 50, right: 40, bottom: 40, left: leftMargin },
    marks: [
      ...(compact
        ? [
            decorative(
              ruleY([{ y: yValues[0] ?? "" }], {
                id: "row-line",
                y: "y",
                stroke: theme.gridColor,
                strokeOpacity: 1,
                strokeWidth: 1,
              }),
            ),
          ]
        : highlightCategory && yValues.includes(highlightCategory)
          ? [
              decorative(
                fullWidthRuleY([{ id: "highlight", y: highlightCategory }], {
                  id: "highlight-row-line",
                  stroke: theme.gridColor,
                  dy: BAR_HEIGHT / 2 + 5,
                }),
              ),
            ]
          : []),

      barX(rows, {
        id: "stacked-bars",
        x: "x",
        y: "y",
        z: "segment",
        color: "segment",
        key: rowKey,
        layout: stack({ order: stackOrder }),
        maxThickness: BAR_HEIGHT,
        inset: 0,
      }),

      // Like D3, the baseline and median paint over the bars.
      ...(!compact
        ? [
            decorative(
              ruleX([{ value: 0 }], {
                id: "zero-line",
                x: "value",
                stroke: theme.domainColor,
                strokeOpacity: 1,
                strokeWidth: 2,
              }),
            ),
          ]
        : []),
      // With a label, the median annotation below draws the line itself.
      ...(medianRows.length > 0 && (compact || !medianText)
        ? [
            decorative(
              ruleX(medianRows, {
                id: "median-rule",
                x: "value",
                stroke: compact ? "black" : theme.annotationLineColor,
                strokeOpacity: 1,
                strokeWidth: compact ? 2 : 1,
              }),
            ),
          ]
        : []),
      ...(medianText && !compact
        ? [
            decorative(
              medianAnnotation(
                [
                  {
                    id: "median-label",
                    prefix: `${xFormat(medianValue!)}${
                      xAxisLabel ? ` ${xAxisLabel}` : ""
                    }`,
                    suffix: medianLabel ?? "",
                    value: medianValue!,
                  },
                ],
                {
                  id: "median-label",
                  fontSize: theme.annotationFontSize,
                  fill: theme.annotationColor,
                  lineColor: theme.annotationLineColor,
                  underlineColor: theme.annotationLabelUnderlineColor,
                },
              ),
            ),
          ]
        : []),
      ...(compact
        ? []
        : [false, true].map((bold) =>
            decorative(
              text(
                yValues
                  .filter((y) => (y === highlightCategory) === bold)
                  .map((y) => ({ y })),
                {
                  id: bold ? "category-label-highlighted" : "category-labels",
                  x: () => xScale.domain()[0],
                  y: "y",
                  text: "y",
                  anchor: "start",
                  dx: -leftMargin,
                  fontSize: theme.labelFontSize,
                  fontWeight: bold ? 700 : 400,
                  fill: theme.gridTicksColor,
                },
              ),
            ),
          )),
      ...(xLabelRows.length > 0
        ? [
            decorative(
              text(xLabelRows, {
                id: "x-axis-label",
                key: "id",
                x: "x",
                y: "y",
                text: "text",
                anchor: "end",
                dx: 40,
                dy: -(27 + firstBandCenterOffset),
                fontSize: theme.labelFontSize,
                fontWeight: 400,
                fill: theme.annotationColor,
              }),
            ),
          ]
        : []),
    ],
    scales: {
      x: {
        scale: xScale,
        side: compact ? "bottom" : "top",
        grid: compact ? false : gridStyle,
        axis: {
          line: false,
          ticks: {
            values: tickValues,
            size: 0,
            line: false,
            padding: compact ? 8 : 6,
            format: (value) => xTickFormat(value),
          },
          tickLabels: {
            fontSize: theme.labelFontSize,
            opacity: 1,
            // Match the D3 label baselines: 6px above the plot, or in compact
            // rows 5px lower than TanStack's default below it.
            dy: compact ? 5 : theme.labelFontSize * 0.8,
            anchor: (context) =>
              getTickAnchor(context.index, tickValues.length),
          },
        },
      },
      y: {
        scale: yScale,
        side: "left",
        grid: false,
        axis: false,
      },
    },
    color: {
      domain: colorDomain,
      range: colors,
    },
    // Like D3, the row labels left of the plot don't react to the pointer.
    focus: {
      ...focusGroupY,
      resolve: (points, context) =>
        context.x < leftMargin ? [] : focusGroupY.resolve(points, context),
    },
    keyboard: true,
    focusRing: false,
    maxFocusDistance: Number.POSITIVE_INFINITY,
    svgAnimation: {
      duration: 300,
      easing: "ease-in-out",
      respectReducedMotion: true,
    },
    tooltip: {
      use: tooltip,
      className: CHART_TOOLTIP_CLASS,
      portal,
      placement: "right",
      anchor: (points, { focus, scales }) => ({
        x: scales.x.map(getAnchorValue(points)),
        y:
          focus.primary.y -
          BAR_HEIGHT / 2 -
          (compact ? COMPACT_TOOLTIP_GAP : TOOLTIP_GAP),
      }),
      offset: 0,
      content: (points: readonly Point[], context): SidedTooltipContent => {
        const primary =
          (context.primaryPoint as Point | undefined) ?? points[0];
        const primaryDatum = primary?.datum as StackedBarRow | undefined;
        const segmentOrder = new Map(
          colorDomain.map((segment, index) => [segment, index]),
        );
        const tooltipRows: TooltipRow[] = points
          .slice()
          .sort(
            (a, b) =>
              (segmentOrder.get((a.datum as StackedBarRow).segment) ??
                Number.MAX_SAFE_INTEGER) -
              (segmentOrder.get((b.datum as StackedBarRow).segment) ??
                Number.MAX_SAFE_INTEGER),
          )
          .map((point) => {
            const datum = point.datum as StackedBarRow;
            return {
              label: datum.seriesLabel ?? datum.segment,
              value: xFormat(point.xValue),
              color: point.color,
              symbol: "square" as const,
            };
          });

        return {
          title:
            primaryDatum?.tooltipLabel ??
            String(primary?.yValue ?? rows[0]?.y ?? ""),
          rows: tooltipRows,
          side: getTooltipSide(
            getDomainFraction(getAnchorValue(points), xScale.domain()),
          ),
        };
      },
    },
    theme: {
      foreground: theme.domainColor,
      muted: theme.labelColor,
      grid: theme.gridColor,
    },
  });
};

const CompactStackedBarRow = ({
  y,
  rows,
  xDomain,
  xFormat,
  xTickFormat,
  colorDomain,
  palette,
  medianValue,
  ariaLabel,
  ariaDescription,
  idPrefix,
}: {
  y: string;
  rows: StackedBarRow[];
  xDomain: [number, number];
  xFormat: (value: number) => string;
  xTickFormat: (value: number) => string;
  colorDomain: string[];
  palette: string;
  medianValue?: number;
  ariaLabel: string;
  ariaDescription?: string;
  idPrefix?: string;
}) => {
  const { ref, width, theme } = useChartFrame();
  const tickCount = getTickCount(Math.max(1, width - 40), xDomain, xTickFormat);

  const definition = useMemo(
    () =>
      createStackedBarsDefinition({
        rows,
        xDomain,
        xFormat,
        xTickFormat,
        tickCount,
        colorDomain,
        palette,
        medianValue,
        compact: true,
        leftMargin: 0,
        theme,
      }),
    [
      rows,
      xDomain,
      xFormat,
      xTickFormat,
      tickCount,
      colorDomain,
      palette,
      medianValue,
      theme,
    ],
  );

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={COMPACT_ROW_HEIGHT}
          idPrefix={idPrefix ? `${idPrefix}-${y}` : undefined}
          ariaLabel={`${ariaLabel} – ${y}`}
          ariaDescription={ariaDescription}
          renderTooltipBody={renderChartTooltipBody({ maxWidth: width })}
        />
      )}
    </div>
  );
};

export const TanStackStackedBarsChart = ({
  rows,
  ariaLabel,
  ariaDescription,
  xAxisLabel,
  xFormat,
  xTickFormat,
  xDomain,
  colorDomain,
  palette = "elcom",
  medianValue,
  medianLabel,
  highlightCategory,
  compact = false,
  idPrefix,
}: TanStackStackedBarsChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatX = xFormat ?? formatAxis;
  const tickFormat = xTickFormat ?? formatAxis;

  const prepared = useMemo(() => {
    const yValues = [...new Set(rows.map((row) => row.y))].filter(Boolean);
    const totals = new Map<string, number>();
    for (const row of rows) {
      totals.set(row.y, (totals.get(row.y) ?? 0) + row.x);
    }
    // Skips broken totals (NaN), as d3's max did.
    const validTotals = [...totals.values()].filter(Number.isFinite);
    const maxTotal = validTotals.length > 0 ? Math.max(...validTotals) : 0;
    return {
      yValues,
      domain: xDomain ?? ([0, Math.max(1, maxTotal)] as [number, number]),
    };
  }, [rows, xDomain]);

  const leftMargin = getCategoryLabelWidth(prepared.yValues);
  const tickCount = getTickCount(
    Math.max(1, width - leftMargin - 40),
    prepared.domain,
    tickFormat,
  );

  const definition = useMemo(
    () =>
      createStackedBarsDefinition({
        rows,
        xDomain: prepared.domain,
        xAxisLabel,
        xFormat: formatX,
        xTickFormat: tickFormat,
        tickCount,
        colorDomain,
        palette,
        medianValue,
        medianLabel,
        highlightCategory,
        compact: false,
        leftMargin,
        theme,
      }),
    [
      rows,
      prepared,
      xAxisLabel,
      formatX,
      tickFormat,
      tickCount,
      colorDomain,
      palette,
      medianValue,
      medianLabel,
      highlightCategory,
      leftMargin,
      theme,
    ],
  );

  const height = prepared.yValues.length * (BAR_HEIGHT + BAR_PADDING) + 90;

  if (compact) {
    return (
      <Box mt={2}>
        {medianValue != null && medianLabel && (
          <Box
            display="flex"
            alignItems="center"
            gap={3}
            mb={3}
            sx={{
              fontSize: theme.annotationFontSize,
              color: theme.annotationColor,
              lineHeight: 1.5,
              // Same offset as the D3 median label.
              transform: "translate3d(5px, -1.2em, 0)",
            }}
          >
            <LegendSymbol symbol="line" color={theme.annotationColor} />
            <span>
              <Box component="span" fontWeight={700}>
                {formatX(medianValue)} {xAxisLabel}{" "}
              </Box>
              {medianLabel}
            </span>
          </Box>
        )}
        {prepared.yValues.map((y) => (
          <Box key={y} position="relative" pb={`${COMPACT_ROW_GAP}px`}>
            <Box
              display="flex"
              alignItems="baseline"
              justifyContent="space-between"
              height={COMPACT_ROW_LABEL_HEIGHT}
            >
              <Typography
                variant="caption"
                pl={1}
                display="block"
                sx={{
                  lineHeight: 1.5,
                  fontWeight: y === highlightCategory ? "bold" : "normal",
                }}
              >
                {y}
              </Typography>
              {xAxisLabel && (
                <Typography
                  variant="caption"
                  display="block"
                  data-chart-mark="x-axis-label"
                  sx={{
                    color: theme.annotationColor,
                    fontSize: theme.labelFontSize,
                    lineHeight: 1.5,
                  }}
                >
                  {xAxisLabel}
                </Typography>
              )}
            </Box>
            <CompactStackedBarRow
              y={y}
              rows={rows.filter((row) => row.y === y)}
              xDomain={prepared.domain}
              xFormat={formatX}
              xTickFormat={tickFormat}
              colorDomain={colorDomain}
              palette={palette}
              medianValue={medianValue}
              ariaLabel={ariaLabel}
              ariaDescription={ariaDescription}
              idPrefix={idPrefix}
            />
          </Box>
        ))}
      </Box>
    );
  }

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={height}
          idPrefix={idPrefix}
          ariaLabel={ariaLabel}
          ariaDescription={ariaDescription}
          renderTooltipBody={renderChartTooltipBody({ maxWidth: width })}
        />
      )}
    </div>
  );
};
