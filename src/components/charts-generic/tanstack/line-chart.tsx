import {
  type ChartPoint,
  type ChartTooltipContent,
  type ChartValue,
  createMark,
  defineChart,
  dot,
  lineY,
  link,
  whenFocused,
} from "@tanstack/charts";
import { crosshair } from "@tanstack/charts/crosshair";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { extent, max, min, scaleLinear, scaleTime } from "d3";
import { useMemo } from "react";

import { getHighlightLabelY } from "src/components/charts-generic/interaction/highlight-indicator";
import {
  parseDate,
  useFormatAxisNumber,
  useFormatDisplayNumber,
  useFormatFullDateAuto,
  useFormatShortDateAuto,
} from "src/domain/helpers";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  ChartTooltipCard,
  getChartHeight,
  haloLabelNodes,
  makeColorScale,
  renderChartSvgTagged,
  tagMark,
  TooltipRow,
  useChartFrame,
} from "./chart-shared";

import type { SceneLabel } from "@tanstack/charts";

export type LineChartRow = {
  id: string;
  x: string;
  xLabel?: string;
  y: number | null;
  series: string;
  colorLabel?: string;
};

export type TanStackLineChartProps = {
  rows: LineChartRow[];
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  /** Number formatter used by the tooltip (and by default for the y ticks). */
  yFormat?: (value: number) => string;
  /** Number formatter used by the y ticks. Defaults to the axis formatter. */
  yTickFormat?: (value: number) => string;
  /** Date formatter used by the x ticks. Defaults to the short-date formatter. */
  xTickFormat?: (value: Date) => string;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  aspectRatio?: number;
  minHeight?: number;
  mini?: boolean;
  idPrefix?: string;
  /**
   * Fill absent x values per series with null rows so lines break at gaps.
   * Off by default: the hand-built chart connects consecutive observations
   * and only breaks a line at its own start/end.
   */
  fillGaps?: boolean;
  /** Optional vertical marker (for the highlighted year in mini charts). */
  highlightX?: string;
  /** Show the highlight annotation in mini mode. Progress charts do not. */
  showHighlight?: boolean;
  /** Draw the vertical ruler and its x label while a point is focused. */
  showRuler?: boolean;
  /** Series drawn with the peer-group dash pattern. */
  medianSeries?: string;
  /** Optional display label for a series (e.g. the localised peer median). */
  seriesLabel?: (series: string) => string;
  /** Force the tooltip presentation; defaults to single/multiple from the data. */
  tooltipType?: "single" | "multiple";
  /** Disable pointer/keyboard inspection (e.g. the "all operators" view). */
  interactive?: boolean;
};

type Point = ChartPoint<unknown, Date, number>;
type PreparedRow = LineChartRow & { xValue: Date };

const FOCUS_POINT_RADIUS = 3;
const SINGLE_POINT_RADIUS = 2;
const LINE_WIDTH = 2;
const MEDIAN_DASH = "10,5,3,5";
const HIGHLIGHT_DOT_RADIUS = 5;
const HIGHLIGHT_LABEL_GAP = 10;
const RULER_LABEL_FONT_SIZE = 14;

/**
 * Fixed margins kept for parity with the hand-built chart. `left` is measured
 * by the solver; the estimate below only feeds the height policy.
 */
const MARGINS = { top: 50, bottom: 40, right: 40 } as const;
const COMPACT_RIGHT_MARGIN = 12;
const ESTIMATED_LEFT_MARGIN = 40;

/**
 * The legacy y title's centre sat 17px below the container top, i.e. 33px
 * above the plot. Positioning from the resolved plot avoids guessing margins.
 */
const TITLE_OFFSET_Y = -33;

export const getLineYDomain = (values: readonly number[]): [number, number] => {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length === 0) return [0, 0];
  const yMin = min(finite) ?? 0;
  const yMax = max(finite) ?? yMin;
  // Match the hand-built line chart: a flat series gets a readable domain.
  if (yMin === yMax) return [0, Math.max(5, Math.ceil(yMax))];
  return [yMin, yMax];
};

const completeLineRows = (
  rows: PreparedRow[],
  xValues: string[],
): PreparedRow[] => {
  const bySeries = new Map<string, Map<string, PreparedRow>>();
  for (const row of rows) {
    const seriesRows = bySeries.get(row.series) ?? new Map();
    seriesRows.set(row.x, row);
    bySeries.set(row.series, seriesRows);
  }

  return [...bySeries.entries()].flatMap(([series, seriesRows]) =>
    xValues.map((x) => {
      const row = seriesRows.get(x);
      if (row) return row;
      const sample = seriesRows.values().next().value as
        | PreparedRow
        | undefined;
      return {
        id: `${series}\u0000${x}`,
        x,
        xValue: parseDate(x),
        y: null,
        series,
        colorLabel: sample?.colorLabel,
      };
    }),
  );
};

const lineKey = (row: LineChartRow) => `${row.series}\u0000${row.x}`;
const xKey = (row: PreparedRow) => row.xValue;
const identitySeries = (series: string) => series;

/**
 * Sort the input into the row sets each mark needs. A series with several
 * observations becomes a line; a lone observation would disappear in the line
 * mark, so it is collected separately and drawn as a dot.
 */
const prepareLineRows = (
  rows: LineChartRow[],
  {
    fillGaps,
    medianSeries,
  }: { fillGaps: boolean; medianSeries: string | undefined },
) => {
  const xValues = [...new Set(rows.map((row) => row.x))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const ordered = [...rows]
    .map((row) => ({ ...row, xValue: parseDate(row.x) }))
    .sort(
      (a, b) =>
        a.series.localeCompare(b.series) ||
        a.x.localeCompare(b.x, undefined, { numeric: true }),
    );
  const complete = fillGaps ? completeLineRows(ordered, xValues) : ordered;

  const values = complete.flatMap((row) =>
    row.y != null && Number.isFinite(row.y) ? [row.y] : [],
  );
  const pointCount = new Map<string, number>();
  for (const row of complete) {
    if (row.y == null) continue;
    pointCount.set(row.series, (pointCount.get(row.series) ?? 0) + 1);
  }
  const isLine = (row: PreparedRow) => (pointCount.get(row.series) ?? 0) > 1;
  const multiPointRows = complete.filter(isLine);
  const isMedian = (row: PreparedRow) => row.series === medianSeries;
  const [firstX, lastX] = extent(complete, (row) => row.xValue);
  const xDomain: [Date, Date] = [firstX ?? new Date(0), lastX ?? new Date(0)];

  return {
    xValues,
    complete,
    mainRows: medianSeries
      ? multiPointRows.filter((row) => !isMedian(row))
      : multiPointRows,
    medianRows: medianSeries ? multiPointRows.filter(isMedian) : [],
    singlePointRows: complete.filter((row) => !isLine(row) && row.y != null),
    hasMultipleSeries: pointCount.size > 1,
    xDomain,
    yScale: scaleLinear().domain(getLineYDomain(values)).nice(4),
  };
};

type LineHighlight = {
  xValue: Date;
  y: number;
  yMin: number;
  label: string;
};

/** The requested x, or the closest x by year when it is not in the data. */
const pickNearestX = (
  xValues: string[],
  highlightX: string | undefined,
): string | undefined => {
  if (xValues.length === 0) return undefined;
  const wanted = highlightX ?? xValues[xValues.length - 1];
  if (xValues.includes(wanted)) return wanted;
  const year = parseDate(wanted).getFullYear();
  const yearDistance = (x: string) =>
    Math.abs(parseDate(x).getFullYear() - year);
  return xValues.reduce((best, x) =>
    yearDistance(x) < yearDistance(best) ? x : best,
  );
};

/** Pixel points per series, sorted by x, used for label collision avoidance. */
const toPixelLines = (
  rows: PreparedRow[],
  xScale: (value: Date) => number,
  yScale: (value: number) => number,
) => {
  const bySeries = new Map<string, { x: number; y: number }[]>();
  for (const row of rows) {
    if (row.y == null) continue;
    const line = bySeries.get(row.series) ?? [];
    line.push({ x: xScale(row.xValue), y: yScale(row.y) });
    bySeries.set(row.series, line);
  }
  return [...bySeries.values()].map((line) =>
    line.sort((a, b) => a.x - b.x),
  );
};

type HighlightLabelDatum = {
  id: string;
  x: Date;
  y: number;
  text: string;
};

/**
 * The highlight label is positioned against the final plot bounds and the
 * resolved scales, so the collision pass never works from guessed margins.
 */
const highlightLabelMark = (
  rows: PreparedRow[],
  data: HighlightLabelDatum[],
  options: {
    id: string;
    fontSize: number;
    fontWeight: number;
    fill: string;
    haloColor: string;
  },
) =>
  createMark<HighlightLabelDatum, Date, number>(({ markIndex }) => {
    const id = options.id ?? `highlight-label-${markIndex}`;
    return {
      id,
      channels: {
        x: { scale: "x", values: data.map((datum) => datum.x) },
        y: { scale: "y", values: data.map((datum) => datum.y) },
      },
      render: ({ scales, chart }) => {
        // Collision logic works in plot space; the emitted nodes add the
        // resolved plot origin back.
        const toX = (value: Date) => scales.x.map(value) - chart.x;
        const toY = (value: number) => scales.y.map(value) - chart.y;
        const children = data.flatMap((datum) => {
          const x = toX(datum.x);
          const y = toY(datum.y);
          const onRight = x < chart.width / 2;
          // Same approximation as the legacy indicator: SVG text is not measured.
          const labelWidth = datum.text.length * options.fontSize * 0.6;
          const labelX0 = onRight
            ? x + HIGHLIGHT_LABEL_GAP
            : x - HIGHLIGHT_LABEL_GAP - labelWidth;
          const labelY = getHighlightLabelY({
            anchorY: y,
            labelX0,
            labelX1: labelX0 + labelWidth,
            labelHeight: options.fontSize * 1.2,
            lines: toPixelLines(rows, toX, toY),
            chartHeight: chart.height,
          });
          const label: SceneLabel = {
            kind: "label",
            key: `${id}:${datum.id}`,
            x:
              chart.x +
              (onRight ? x + HIGHLIGHT_LABEL_GAP : x - HIGHLIGHT_LABEL_GAP),
            y: chart.y + labelY,
            text: datum.text,
            anchor: onRight ? "start" : "end",
            baseline: "middle",
            fontSize: options.fontSize,
            fontWeight: options.fontWeight,
          };
          return haloLabelNodes(label, {
            fill: options.fill,
            haloColor: options.haloColor,
          });
        });
        return {
          nodes: [
            {
              kind: "group",
              key: id,
              className: "ts-chart__text",
              ariaHidden: true,
              children,
            },
          ],
        };
      },
    };
  });

/**
 * The y title is horizontal at the top-left, which TanStack's rotated y axis
 * label cannot express. It is scene-anchored and deliberately a custom mark so
 * it does not participate in automatic margin measurement.
 */
const chartTitleMark = (
  title: string,
  options: {
    id: string;
    fontSize: number;
    fill: string;
    haloColor: string;
    dy: number;
  },
) =>
  createMark<{ id: string; text: string }, ChartValue, ChartValue>(
    ({ markIndex }) => {
      const id = options.id ?? `chart-title-${markIndex}`;
      return {
        id,
        channels: {},
        render: ({ chart }) => {
          if (!title) return { nodes: [] };
          const label: SceneLabel = {
            kind: "label",
            key: `${id}:title`,
            x: 0,
            y: chart.y + options.dy,
            text: title,
            anchor: "start",
            baseline: "middle",
            fontSize: options.fontSize,
          };
          return {
            nodes: [
              {
                kind: "group",
                key: id,
                className: "ts-chart__text",
                ariaHidden: true,
                children: haloLabelNodes(label, {
                  fill: options.fill,
                  haloColor: options.haloColor,
                }),
              },
            ],
          };
        },
      };
    },
  );

export const TanStackLineChart = ({
  rows,
  ariaLabel,
  ariaDescription,
  xAxisLabel,
  yAxisLabel,
  yFormat,
  yTickFormat,
  xTickFormat,
  colorDomain,
  colorMapping,
  palette = "elcom2",
  aspectRatio = 0.2,
  minHeight = 0,
  mini = false,
  idPrefix,
  fillGaps = false,
  highlightX,
  showHighlight = false,
  showRuler = false,
  medianSeries,
  seriesLabel,
  tooltipType,
  interactive = true,
}: TanStackLineChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatDisplay = useFormatDisplayNumber();
  const formatShortDate = useFormatShortDateAuto();
  const formatFullDate = useFormatFullDateAuto();
  const formatY = yTickFormat ?? formatAxis;
  const formatValue = yFormat ?? formatDisplay;
  const formatX = xTickFormat ?? formatShortDate;
  const formatSeries = seriesLabel ?? identitySeries;

  const rightMargin = mini ? COMPACT_RIGHT_MARGIN : MARGINS.right;
  const height = getChartHeight({
    width,
    aspectRatio,
    minHeight,
    chrome: {
      horizontal: ESTIMATED_LEFT_MARGIN + rightMargin,
      vertical: MARGINS.top + MARGINS.bottom,
    },
  });

  const prepared = useMemo(
    () => prepareLineRows(rows, { fillGaps, medianSeries }),
    [rows, fillGaps, medianSeries],
  );

  const multipleTooltip =
    tooltipType == null
      ? prepared.hasMultipleSeries
      : tooltipType === "multiple";

  const colorScale = useMemo(
    () =>
      makeColorScale({
        domain: [
          ...new Set([
            ...colorDomain,
            ...rows.flatMap((row) => (row.colorLabel ? [row.colorLabel] : [])),
          ]),
        ],
        palette,
        overrides: colorMapping,
      }),
    [colorDomain, colorMapping, palette, rows],
  );

  // The first observation at each x, used to place the highlight.
  const pointsByX = useMemo(() => {
    const points = new Map<string, LineChartRow>();
    for (const row of rows) {
      if (row.y != null && !points.has(row.x)) points.set(row.x, row);
    }
    return points;
  }, [rows]);

  const highlight = useMemo((): LineHighlight | undefined => {
    if (!showHighlight && highlightX == null) return undefined;
    const targetX = pickNearestX(
      prepared.xValues.filter((x) => pointsByX.has(x)),
      highlightX,
    );
    const row = targetX ? pointsByX.get(targetX) : undefined;
    if (!row || row.y == null) return undefined;

    return {
      xValue: parseDate(row.x),
      y: row.y,
      yMin: prepared.yScale.domain()[0],
      label: `${formatDisplay(row.y)}${yAxisLabel ? ` ${yAxisLabel}` : ""}`,
    };
  }, [
    highlightX,
    showHighlight,
    prepared,
    pointsByX,
    formatDisplay,
    yAxisLabel,
  ]);

  const definition = useMemo(() => {
    const xScale = scaleTime().domain(prepared.xDomain);

    const lineMark = (id: string, source: PreparedRow[], dash?: string) =>
      lineY(source, {
        id,
        x: xKey,
        y: "y",
        z: "series",
        color: "colorLabel",
        key: lineKey,
        points: false,
        strokeWidth: LINE_WIDTH,
        strokeDasharray: dash,
        lineCap: "round",
        // The hand-built path set only linecap; keep SVG's miter joins.
        lineJoin: "miter",
      });

    // A switched-off highlight contributes no rows, and the marks below draw
    // nothing without rows.
    const highlightRuleRows = highlight
      ? [
          {
            id: "highlight-rule",
            x1: highlight.xValue,
            x2: highlight.xValue,
            y1: highlight.y,
            y2: highlight.yMin,
          },
        ]
      : [];
    const highlightDotRows = highlight
      ? [{ x: highlight.xValue, y: highlight.y }]
      : [];
    const highlightLabelRows: HighlightLabelDatum[] = highlight
      ? [
          {
            id: "highlight-label",
            x: highlight.xValue,
            y: highlight.y,
            text: highlight.label,
          },
        ]
      : [];
    const guideColor = theme.palette.secondary[300];

    return defineChart({
      // Marks render whatever rows they are given. Empty collections simply
      // draw nothing, so the mark list stays flat and readable.
      marks: [
        tagMark(lineMark("lines", prepared.mainRows)),
        tagMark(lineMark("median-line", prepared.medianRows, MEDIAN_DASH)),
        tagMark(
          dot(prepared.singlePointRows, {
            id: "single-points",
            x: xKey,
            y: "y",
            z: "series",
            color: "colorLabel",
            key: lineKey,
            r: SINGLE_POINT_RADIUS,
          }),
        ),
        decorative(
          tagMark(
            link(highlightRuleRows, {
              id: "highlight-rule",
              x1: "x1",
              x2: "x2",
              y1: "y1",
              y2: "y2",
              stroke: guideColor,
              strokeWidth: 1,
              strokeDasharray: "2 2",
              lineCap: "round",
            }),
          ),
        ),
        decorative(
          tagMark(
            dot(highlightDotRows, {
              id: "highlight-dot",
              x: "x",
              y: "y",
              r: HIGHLIGHT_DOT_RADIUS,
              fill: theme.annotationColor,
              stroke: theme.backgroundColor,
              strokeWidth: 2,
            }),
          ),
        ),
        decorative(
          tagMark(
            highlightLabelMark(prepared.complete, highlightLabelRows, {
              id: "highlight-label",
              fontSize: theme.annotationFontSize,
              fontWeight: 700,
              fill: theme.domainColor,
              haloColor: theme.backgroundColor,
            }),
          ),
        ),
        decorative(
          tagMark(
            chartTitleMark(yAxisLabel ?? "", {
              id: "y-axis-label",
              fontSize: theme.labelFontSize,
              fill: theme.axisLabelColor,
              haloColor: theme.backgroundColor,
              dy: TITLE_OFFSET_Y,
            }),
          ),
        ),
        ...(showRuler
          ? [
              tagMark(
                crosshair<Date, number>({
                  x: {
                    label: {
                      format: (value) => formatX(value),
                      fill: theme.domainColor,
                      fontSize: RULER_LABEL_FONT_SIZE,
                      fontWeight: 700,
                      offset: 6,
                    },
                    stroke: guideColor,
                    strokeOpacity: 1,
                    strokeWidth: 1,
                    strokeDasharray: "2 2",
                  },
                  y: false,
                }),
              ),
            ]
          : []),
        ...(interactive
          ? [
              whenFocused(
                tagMark(
                  dot(prepared.complete, {
                    id: "focus-dots",
                    x: xKey,
                    y: "y",
                    z: "series",
                    color: "colorLabel",
                    key: lineKey,
                    r: FOCUS_POINT_RADIUS,
                    stroke: theme.markBorderColor,
                    strokeWidth: 1,
                  }),
                ),
                { match: "x" },
              ),
            ]
          : []),
      ],
      scales: {
        x: {
          scale: xScale,
          axis: {
            label: xAxisLabel,
            line: { stroke: theme.axisLineColor, strokeOpacity: 1 },
            ticks: {
              // Candidate count is data granularity, not layout: never invent
              // ticks between observations (yearly data must not get months).
              count: Math.max(1, prepared.xValues.length),
              size: 4,
              padding: 0,
              line: { stroke: theme.gridColor, strokeWidth: 1 },
              format: (value) => formatX(value as Date),
            },
            // The hand-built axis places the x label baseline 15.5px below the
            // plot (4px tick + 3px padding + 0.71em). TanStack already adds
            // 0.8em for the text box, so add the remaining 2px.
            tickLabels: {
              fontSize: theme.labelFontSize,
              opacity: 1,
              dy: 2,
            },
          },
        },
        y: {
          scale: prepared.yScale,
          grid: {
            stroke: theme.gridColor,
            strokeOpacity: 1,
            strokeWidth: 1,
          },
          axis: {
            line: false,
            ticks: {
              size: 4,
              padding: 6,
              line: false,
              format: (value) => formatY(value),
            },
            tickLabels: { fontSize: theme.labelFontSize, opacity: 1 },
          },
        },
      },
      color: { scale: colorScale },
      // Omitted sides are measured by the solver; only the fixed chrome is
      // locked, so long y labels cannot clip.
      margin: { top: MARGINS.top, bottom: MARGINS.bottom, right: rightMargin },
      focus: "group-x",
      focusRing: false,
      keyboard: interactive,
      pointer: interactive,
      maxFocusDistance: interactive ? Number.POSITIVE_INFINITY : 0,
      tooltip: interactive
        ? {
            use: tooltip,
            className: CHART_TOOLTIP_CLASS,
            portal,
            placement: ["right", "left"],
            offset: 12,
            sticky: false,
            sort: "visual",
            // The hand-built chart anchored x to the datum and y to the
            // pointer only when more than one series was under the cursor.
            anchor: (points, context) => {
              const primary = points[0];
              if (!primary) return null;
              const x = context.scales.x.map(primary.xValue);
              const y =
                points.length > 1 && context.pointer
                  ? context.pointer.y
                  : context.scales.y.map(primary.yValue);
              return { x, y };
            },
            content: (points: readonly Point[]): ChartTooltipContent => {
              const sorted = [...points].sort(
                (a, b) => Number(b.yValue) - Number(a.yValue),
              );
              const primary = sorted[0];
              const primaryDatum = primary?.datum as LineChartRow | undefined;
              const title = primaryDatum
                ? formatFullDate(parseDate(primaryDatum.x))
                : String(primary?.xValue ?? "");
              const rows: TooltipRow[] = sorted.map((point) => {
                const datum = point.datum as LineChartRow;
                return {
                  label: formatSeries(datum.series),
                  value: `${formatValue(Number(point.yValue))}${
                    yAxisLabel ? ` ${yAxisLabel}` : ""
                  }`,
                  color: point.color,
                  symbol: multipleTooltip ? "line" : "square",
                };
              });
              return { title, rows };
            },
          }
        : false,
      theme: {
        foreground: theme.domainColor,
        muted: theme.labelColor,
        grid: theme.gridColor,
      },
    });
  }, [
    prepared,
    highlight,
    colorScale,
    xAxisLabel,
    yAxisLabel,
    formatX,
    formatY,
    formatValue,
    formatFullDate,
    formatSeries,
    multipleTooltip,
    showRuler,
    interactive,
    theme,
    rightMargin,
  ]);

  return (
    <div
      ref={ref}
      style={{
        position: "relative",
        width: "100%",
        fontFamily: theme.fontFamily,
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
          renderTooltipBody={({ content }) => {
            const contentRows = (
              typeof content === "string" ? [] : content.rows
            ) as TooltipRow[];
            const single =
              !prepared.hasMultipleSeries && contentRows.length === 1;
            return (
              <ChartTooltipCard
                title={typeof content === "string" ? undefined : content.title}
                titleColor={single ? contentRows[0]?.color : undefined}
                placementFromParent
                rows={
                  single
                    ? contentRows.map((row) => ({ ...row, color: undefined }))
                    : contentRows
                }
              />
            );
          }}
        />
      )}
    </div>
  );
};
