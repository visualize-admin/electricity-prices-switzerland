import { Box, Typography } from "@mui/material";
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  dot,
  ruleY,
  text,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { max, min, scaleLinear as scaleLinearD3 } from "d3";
import { useMemo } from "react";

import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { getPalette, useFormatAxisNumber } from "src/domain/helpers";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { chartPalette, palette as themePalette } from "src/themes/palette";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  ChartTooltipCard,
  fullWidthRuleY,
  renderChartSvgTagged,
  tagMark,
  TooltipRow,
  useChartFrame,
} from "./chart-shared";
import { diamond } from "./diamond";

export type DotsChartRow = {
  id: string;
  x: number;
  y: string;
  series: string;
  seriesLabel?: string;
  color?: string;
  tooltipLabel?: string;
  /** The row belongs to the operator currently selected in the compare filter. */
  highlighted?: boolean;
};

export type TanStackDotsChartProps = {
  rows: DotsChartRow[];
  ariaLabel: string;
  ariaDescription?: string;
  medianValue?: number;
  xAxisLabel?: string;
  yAxisLabel?: string;
  xFormat?: (value: number) => string;
  xTickFormat?: (value: number) => string;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  minHeight?: number;
  /** Plot height per category row in compact mode. */
  rowHeight?: number;
  compact?: boolean;
  /** Height / width ratio used by the non-compact plot, as in the D3 chart. */
  aspectRatio?: number;
  /** Selected "all operators" state paints every dot with the muted colour. */
  allOperatorsSelected?: boolean;
  idPrefix?: string;
};

type Point = ChartPoint<unknown, number, string>;
type ChartThemeTokens = ReturnType<typeof useChartTheme>;

const key = (row: DotsChartRow) => row.id;

const DOT_RADIUS = 8;
const COMPACT_ROW_HEIGHT = 80;
const COMPACT_ROW_LABEL_HEIGHT = 22;
const MEDIAN_DIAMOND_SIZE = 8;

const formatTooltipValue = (
  value: number,
  formatX: (value: number) => string,
  unit?: string,
) => (unit ? `${formatX(value)} ${unit}` : formatX(value));

const getTickAnchor = (
  index: number,
  count: number,
): "start" | "middle" | "end" =>
  index === 0 ? "start" : index === count - 1 ? "end" : "middle";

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

const createDotsDefinition = ({
  rows,
  xDomain,
  xAxisLabel,
  yAxisLabel,
  xFormat,
  xTickFormat,
  tickCount,
  plotHeight,
  colorDomain,
  colorMapping,
  palette,
  medianValue,
  compact,
  allOperatorsSelected,
  theme,
}: {
  rows: DotsChartRow[];
  xDomain: [number, number];
  xAxisLabel?: string;
  yAxisLabel?: string;
  xFormat: (value: number) => string;
  xTickFormat: (value: number) => string;
  tickCount: number;
  plotHeight: number;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
  palette: string;
  medianValue?: number;
  compact: boolean;
  allOperatorsSelected: boolean;
  theme: ChartThemeTokens;
}) => {
  const yValues = [...new Set(rows.map((row) => row.y))].filter(Boolean);
  const yScale = scaleBand<string>()
    .domain(yValues)
    .paddingInner(compact ? 0 : 0.3)
    .paddingOuter(compact ? 0 : 0.2);
  const xScale = scaleLinearD3().domain(xDomain).nice();
  const paletteColors = getPalette(palette);
  const colors = colorDomain.map(
    (value, index) =>
      colorMapping?.[value] ??
      paletteColors[index % Math.max(1, paletteColors.length)],
  );

  const mutedDotColor = themePalette.monochrome[200];
  const highlightedDotColor = allOperatorsSelected
    ? mutedDotColor
    : chartPalette.categorical[0];
  const baseRows = rows.filter((row) => !row.highlighted);
  const highlightedRows = rows.filter((row) => row.highlighted);

  const medianRows =
    medianValue != null && Number.isFinite(medianValue)
      ? yValues.map((y) => ({
          id: `median-${y}`,
          y,
          value: medianValue,
        }))
      : [];
  const firstBandCenterOffset =
    yValues.length > 0 ? (plotHeight * 0.55) / (yValues.length + 0.1) : 0;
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

  const gridStyle = {
    stroke: theme.gridColor,
    strokeOpacity: 1,
    strokeWidth: 1,
  };
  const tickValues = xScale.ticks(tickCount);

  return defineChart({
    // Match the legacy margins: 80px top for the top axis/label, 60px right,
    // 60px bottom. The chart height supplies the remaining aspect-ratio plot.
    margin: compact
      ? { top: 0, right: 60, bottom: 20, left: 0 }
      : { top: 80, right: 60, bottom: 60 },
    marks: [
      // In compact mode each category is its own row, so the old chart drew a
      // single baseline through the middle of the row instead of category grids.
      ...(compact
        ? [
            decorative(
              tagMark(
                ruleY([{ y: yValues[0] ?? "" }], {
                  id: "row-line",
                  y: "y",
                  stroke: theme.gridColor,
                  strokeOpacity: 1,
                  strokeWidth: 1,
                }),
              ),
            ),
          ]
        : [
            // The hand-built category axis drew its grid from the left edge of
            // the chart container to the right edge, through the category
            // labels, not just across the plot.
            decorative(
              tagMark(
                fullWidthRuleY(
                  yValues.map((y) => ({ id: `grid-${y}`, y })),
                  {
                    id: "category-grid",
                    stroke: theme.gridColor,
                    strokeOpacity: 1,
                    strokeWidth: 1,
                  },
                ),
              ),
            ),
          ]),
      tagMark(
        dot(baseRows, {
          id: "dots",
          x: "x",
          y: "y",
          z: "series",
          color: "series",
          key,
          r: DOT_RADIUS,
          fill: allOperatorsSelected ? mutedDotColor : undefined,
          fillOpacity: 0.75,
          states: [
            {
              when: { focus: "primary" },
              style: { fillOpacity: 1 },
            },
          ],
        }),
      ),
      // The current operator is always opaque and uses the accent colour.
      // Splitting the mark is needed because inline mark states only resolve
      // while there is active focus; the highlight must be persistent.
      tagMark(
        dot(highlightedRows, {
          id: "dots-highlighted",
          x: "x",
          y: "y",
          z: "series",
          color: "series",
          key,
          r: DOT_RADIUS,
          fill: highlightedDotColor,
          fillOpacity: 1,
          states: [
            {
              when: { focus: "primary" },
              style: { fillOpacity: 1 },
            },
          ],
        }),
      ),
      // Diamonds paint over the dots, as in the D3 stack order.
      ...(medianRows.length > 0
        ? [
            decorative(
              tagMark(
                diamond(medianRows, {
                  x: (row) => row.value,
                  y: (row) => row.y,
                  key: (row) => row.id,
                  size: MEDIAN_DIAMOND_SIZE,
                  fill: themePalette.monochrome[800],
                  stroke: themePalette.background.paper,
                  strokeWidth: 1,
                }),
              ),
            ),
          ]
        : []),
      ...(xLabelRows.length > 0
        ? [
            decorative(
              tagMark(
                text(xLabelRows, {
                  id: "x-axis-label",
                  key: "id",
                  x: "x",
                  y: "y",
                  text: "text",
                  anchor: "end",
                  // The D3 label sat at the far right edge of the chart and
                  // 24px above the plot, inside the 80px top margin.
                  dx: 60,
                  dy: -(24 + firstBandCenterOffset),
                  fontSize: theme.labelFontSize,
                  fontWeight: 400,
                  fill: theme.annotationColor,
                }),
              ),
            ),
          ]
        : []),
    ],
    scales: {
      x: {
        scale: xScale,
        nice: true,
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
            // The top axis put labels 6px above the plot. TanStack reserves
            // 0.8em for the text box, so lower them back onto that baseline.
            // Compact rows use a bottom axis; match the D3 label baseline.
            dy: compact ? -15 : theme.labelFontSize * 0.8,
            anchor: (context) =>
              getTickAnchor(context.index, tickValues.length),
          },
        },
      },
      y: {
        scale: yScale,
        side: "left",
        // Drawn as full-width decorative rules above.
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
              tickLabels: {
                fontSize: theme.labelFontSize,
                opacity: 1,
                dy: -10,
              },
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
    maxFocusDistance: 10,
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
      content: (points: readonly Point[], context): ChartTooltipContent => {
        const primary =
          (context.primaryPoint as Point | undefined) ?? points[0];
        const primaryDatum = primary?.datum as DotsChartRow | undefined;
        const highlightedPoint = points.find(
          (point) => (point.datum as DotsChartRow).highlighted,
        );

        const tooltipRows: TooltipRow[] = [];
        const seen = new Set<string>();
        const addRow = (
          point: Point | undefined,
          color: string | undefined,
        ) => {
          if (!point) return;
          const datum = point.datum as DotsChartRow;
          const rowKey = String(point.key ?? datum.id);
          if (seen.has(rowKey)) return;
          seen.add(rowKey);
          tooltipRows.push({
            label: datum.seriesLabel ?? datum.series,
            value: formatTooltipValue(point.xValue, xFormat, xAxisLabel),
            color,
            symbol: "circle",
          });
        };

        if (highlightedPoint) {
          addRow(highlightedPoint, chartPalette.categorical[0]);
        }
        if (
          primary &&
          (!highlightedPoint || primary.key !== highlightedPoint.key)
        ) {
          addRow(primary, primary.color);
        }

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

const CompactDotsRow = ({
  y,
  rows,
  xDomain,
  xAxisLabel,
  xFormat,
  xTickFormat,
  rowHeight,
  colorDomain,
  colorMapping,
  palette,
  medianValue,
  allOperatorsSelected,
  ariaLabel,
  ariaDescription,
  idPrefix,
}: {
  y: string;
  rows: DotsChartRow[];
  xDomain: [number, number];
  xAxisLabel?: string;
  xFormat: (value: number) => string;
  xTickFormat: (value: number) => string;
  rowHeight: number;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
  palette: string;
  medianValue?: number;
  allOperatorsSelected: boolean;
  ariaLabel: string;
  ariaDescription?: string;
  idPrefix?: string;
}) => {
  const { ref, width, theme } = useChartFrame();
  const tickCount = getTickCount(Math.max(1, width - 60), xDomain, xTickFormat);

  const definition = useMemo(
    () =>
      createDotsDefinition({
        rows,
        xDomain,
        xAxisLabel,
        xTickFormat,
        xFormat,
        tickCount,
        plotHeight: 0,
        colorDomain,
        colorMapping,
        palette,
        medianValue,
        compact: true,
        allOperatorsSelected,
        theme,
      }),
    [
      rows,
      xDomain,
      xAxisLabel,
      xTickFormat,
      xFormat,
      tickCount,
      colorDomain,
      colorMapping,
      palette,
      medianValue,
      allOperatorsSelected,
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
          renderSvg={renderChartSvgTagged}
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
            />
          )}
        />
      )}
    </div>
  );
};

export const TanStackDotsChart = ({
  rows,
  ariaLabel,
  ariaDescription,
  medianValue,
  xAxisLabel,
  yAxisLabel,
  xFormat,
  xTickFormat,
  colorDomain,
  colorMapping,
  palette = "elcom2",
  minHeight = 160,
  rowHeight = COMPACT_ROW_HEIGHT,
  compact = false,
  aspectRatio = 0.15,
  allOperatorsSelected = false,
  idPrefix,
}: TanStackDotsChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatX = xFormat ?? formatAxis;
  const tickFormat = xTickFormat ?? formatAxis;

  const prepared = useMemo(() => {
    const yValues = [...new Set(rows.map((row) => row.y))].filter(Boolean);
    const xs = rows
      .map((row) => row.x)
      .filter((value): value is number => Number.isFinite(value));
    if (medianValue != null && Number.isFinite(medianValue)) {
      xs.push(medianValue);
    }
    let xMin = xs.length > 0 ? (min(xs) ?? 0) : 0;
    let xMax = xs.length > 0 ? (max(xs) ?? 1) : 1;
    if (xMin === xMax) {
      xMin -= 1;
      xMax += 1;
    }
    return {
      yValues,
      xDomain: [xMin, xMax] as [number, number],
    };
  }, [rows, medianValue]);

  // Mirror the D3 layout: the plot height is a fraction of the width left
  // after the category labels and right margin, and the chart adds 80 + 60px.
  const leftMargin =
    prepared.yValues.length > 0
      ? Math.max(
          ...prepared.yValues.map((value) => estimateTextWidth(value, 12)),
        ) + 10
      : 0;
  const plotWidth = Math.max(1, width - leftMargin - 60);
  const tickCount = getTickCount(plotWidth, prepared.xDomain, tickFormat);
  const height = Math.max(minHeight, plotWidth * aspectRatio + 140);
  const plotHeight = Math.max(1, height - 140);

  const definition = useMemo(
    () =>
      createDotsDefinition({
        rows,
        xDomain: prepared.xDomain,
        xAxisLabel,
        yAxisLabel,
        xFormat: formatX,
        xTickFormat: tickFormat,
        tickCount,
        plotHeight,
        colorDomain,
        colorMapping,
        palette,
        medianValue,
        compact: false,
        allOperatorsSelected,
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
      plotHeight,
      colorDomain,
      colorMapping,
      palette,
      medianValue,
      allOperatorsSelected,
      theme,
    ],
  );

  if (compact) {
    return (
      <Box mt={2}>
        {prepared.yValues.map((y) => (
          <Box key={y} position="relative">
            <Box
              display="flex"
              alignItems="baseline"
              justifyContent="space-between"
              height={COMPACT_ROW_LABEL_HEIGHT}
            >
              <Typography
                variant="caption"
                fontWeight="bold"
                pl={1}
                display="block"
                sx={{ lineHeight: 1.5 }}
              >
                {y}
              </Typography>
              {xAxisLabel && (
                <Typography
                  variant="caption"
                  display="block"
                  data-chart-mark="x-axis-label"
                  className="ts-chart__mark ts-chart__mark--x-axis-label"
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
            <CompactDotsRow
              y={y}
              rows={rows.filter((row) => row.y === y)}
              xDomain={prepared.xDomain}
              xAxisLabel={xAxisLabel}
              xFormat={formatX}
              xTickFormat={tickFormat}
              rowHeight={rowHeight}
              colorDomain={colorDomain}
              colorMapping={colorMapping}
              palette={palette}
              medianValue={medianValue}
              allOperatorsSelected={allOperatorsSelected}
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
    <div
      ref={ref}
      style={{
        width: "100%",
        fontFamily: theme.fontFamily,
        // Keep the legacy layout generous at the top for the top x-axis label.
        paddingTop: 0,
      }}
    >
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={height}
          idPrefix={idPrefix}
          renderSvg={renderChartSvgTagged}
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
            />
          )}
        />
      )}
    </div>
  );
};
