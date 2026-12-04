import { Box, Typography } from "@mui/material";
import {
  barX,
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  ruleX,
  ruleY,
  stack,
  text,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { max, scaleLinear as scaleLinearD3 } from "d3";
import { useMemo } from "react";

import { LegendSymbol } from "src/components/charts-generic/legends/color";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { getPalette, useFormatAxisNumber } from "src/domain/helpers";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  ChartTooltipCard,
  fullWidthRuleY,
  medianAnnotation,
  TooltipRow,
  useChartFrame,
} from "./chart-shared";

export type StackedBarRow = {
  id: string;
  y: string;
  x: number;
  segment: string;
  seriesLabel?: string;
  color?: string;
  tooltipLabel?: string;
};

type TanStackStackedBarsChartProps = {
  rows: StackedBarRow[];
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  xFormat?: (value: number) => string;
  xTickFormat?: (value: number) => string;
  xDomain?: [number, number];
  colorDomain: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  medianValue?: number;
  medianLabel?: string;
  /** Bold category label, matching the highlighted operator in the D3 chart. */
  highlightCategory?: string;
  minHeight?: number;
  /** Row height used in compact mode. */
  rowHeight?: number;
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

const getTickAnchor = (
  index: number,
  count: number,
): "start" | "middle" | "end" =>
  index === 0 ? "start" : index === count - 1 ? "end" : "middle";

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

/** Mirrors the D3 axis' tick count heuristic. */
const getTickCount = (
  plotWidth: number,
  domain: [number, number],
  format: (value: number) => string,
) => {
  const maxLabelWidth = estimateTextWidth(format(domain[1]));
  return Math.max(
    2,
    Math.min(10, Math.floor(plotWidth / (maxLabelWidth + 40))),
  );
};

const createStackedBarsDefinition = ({
  rows,
  xDomain,
  xAxisLabel,
  yAxisLabel,
  xFormat,
  xTickFormat,
  tickCount,
  colorDomain,
  colorMapping,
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
  yAxisLabel?: string;
  xFormat: (value: number) => string;
  xTickFormat: (value: number) => string;
  tickCount: number;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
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
  const xScale = scaleLinearD3().domain(safeDomain).nice();
  const paletteColors = getPalette(palette);
  const colors = colorDomain.map(
    (value, index) =>
      colorMapping?.[value] ??
      paletteColors[index % Math.max(1, paletteColors.length)],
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

      // The D3 chart painted the zero baseline and the median annotation over
      // the bars, not underneath them.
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
      ...(medianRows.length > 0
        ? [
            decorative(
              ruleX(medianRows, {
                id: "median-rule",
                x: "value",
                // The D3 annotation used a solid annotation rule, not a dashed
                // line. In compact mode the same mark becomes the per-row line.
                stroke: compact
                  ? theme.palette.monochrome[800]
                  : theme.annotationLineColor,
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
        // The D3 stacked chart only drew a rule under the current operator,
        // not one grid line per category.
        grid: false,
        axis: compact
          ? false
          : {
              label: yAxisLabel,
              line: false,
              ticks: {
                count: yValues.length,
                size: 0,
                line: false,
                padding: 10,
              },
              // Drawn as text marks below: axis labels can't be grey or
              // left-aligned like in D3.
              tickLabels: false,
            },
      },
    },
    color: {
      domain: colorDomain,
      range: colors,
    },
    focus: "group-y",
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
      placement: "top",
      // Middle of the whole stacked bar, as in D3.
      anchor: (points, { focus, scales }) => {
        const total = points.reduce((sum, point) => sum + point.xValue, 0);
        return {
          x: (scales.x.map(0) + scales.x.map(total)) / 2,
          y: focus.primary.y,
        };
      },
      // The point is the middle of the bar; keep the arrow above the bar like D3.
      offset: BAR_HEIGHT / 2 + 10,
      content: (points: readonly Point[], context): ChartTooltipContent => {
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
  rowHeight,
  colorDomain,
  colorMapping,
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
  rowHeight: number;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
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
        colorMapping,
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
      colorMapping,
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
          height={rowHeight}
          idPrefix={idPrefix ? `${idPrefix}-${y}` : undefined}
          ariaLabel={`${ariaLabel} – ${y}`}
          ariaDescription={ariaDescription}
          renderTooltipBody={({ content }) => (
            <ChartTooltipCard
              title={typeof content === "string" ? undefined : content.title}
              rows={
                (typeof content === "string"
                  ? []
                  : content.rows) as TooltipRow[]
              }
              legendRows
            />
          )}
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
  yAxisLabel,
  xFormat,
  xTickFormat,
  xDomain,
  colorDomain,
  colorMapping,
  palette = "elcom",
  medianValue,
  medianLabel,
  highlightCategory,
  minHeight = 0,
  rowHeight = COMPACT_ROW_HEIGHT,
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
    const maxTotal = max([...totals.values()]) ?? 0;
    return {
      yValues,
      domain: xDomain ?? ([0, Math.max(1, maxTotal)] as [number, number]),
    };
  }, [rows, xDomain]);

  const leftMargin =
    prepared.yValues.length > 0
      ? Math.max(
          ...prepared.yValues.map((value) => estimateTextWidth(value, 12)),
        ) + 10
      : 0;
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
        yAxisLabel,
        xFormat: formatX,
        xTickFormat: tickFormat,
        tickCount,
        colorDomain,
        colorMapping,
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
      yAxisLabel,
      formatX,
      tickFormat,
      tickCount,
      colorDomain,
      colorMapping,
      palette,
      medianValue,
      medianLabel,
      highlightCategory,
      leftMargin,
      theme,
    ],
  );

  const height = Math.max(
    minHeight,
    prepared.yValues.length * (BAR_HEIGHT + BAR_PADDING) + 90,
  );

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
              rowHeight={rowHeight}
              colorDomain={colorDomain}
              colorMapping={colorMapping}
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
          renderTooltipBody={({ content }) => (
            <ChartTooltipCard
              title={typeof content === "string" ? undefined : content.title}
              rows={
                (typeof content === "string"
                  ? []
                  : content.rows) as TooltipRow[]
              }
              legendRows
            />
          )}
        />
      )}
    </div>
  );
};
