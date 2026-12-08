import {
  type ChartPoint,
  type ChartTooltipContent,
  createMark,
  defineChart,
  dot,
  lineY,
  link,
  ruleX,
  type SceneLabel,
  whenFocused,
} from "@tanstack/charts";
import { crosshair } from "@tanstack/charts/crosshair";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { scaleTime } from "d3";
import { useCallback, useMemo } from "react";

import {
  getHighlightLabelY,
  pickHighlightDate,
} from "src/components/charts-generic/interaction/highlight-indicator";
import {
  getPalette,
  parseDate,
  useFormatAxisNumber,
  useFormatDisplayNumber,
  useFormatFullDateAuto,
  useFormatShortDateAuto,
} from "src/domain/helpers";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  getDomainFraction,
  renderChartTooltipBody,
  type SidedTooltipContent,
  type TooltipRow,
  useChartFrame,
} from "./chart-shared";

export type LineChartRow = {
  x: string;
  y: number | null;
  series: string;
  colorLabel?: string;
};

type TanStackLineChartProps = {
  rows: LineChartRow[];
  ariaLabel: string;
  ariaDescription?: string;
  yAxisLabel?: string;
  yTickFormat?: (value: number) => string;
  colorDomain: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  mini?: boolean;
  highlightX?: string;
  showHighlight?: boolean;
  showRuler?: boolean;
  medianSeries?: string;
  seriesLabel?: (series: string) => string;
  groupLabel?: (count: number) => string;
  tooltipType?: "single" | "multiple";
  interactive?: boolean;
};

type Row = LineChartRow & { xValue: Date; y: number };
type Point = ChartPoint<unknown, Date, number>;

// Chart height = plot width × ASPECT_RATIO + MARGIN_TOP + MARGIN_BOTTOM.
// The unit line ("ct./kWh") is HTML above the SVG and takes UNIT_HEIGHT of
// the top margin, so the plot starts at the same place with or without it.
const ASPECT_RATIO = 0.2;
const MARGIN_TOP = 50;
const MARGIN_BOTTOM = 40;
const MARGIN_RIGHT = { default: 40, mini: 12 };
// Guess for the price-label width, only to compute the height; TanStack measures the real one.
const LEFT_MARGIN_ESTIMATE = 40;

const UNIT_PADDING_TOP = 14;
const UNIT_LINE_HEIGHT = 18;
const UNIT_GAP = 8;
const UNIT_HEIGHT = UNIT_PADDING_TOP + UNIT_LINE_HEIGHT + UNIT_GAP;

const PX_PER_X_TICK = 90;
const MIN_X_TICKS = 2;
const PX_PER_Y_TICK = 50;
const MIN_Y_TICKS = 2;
const MAX_Y_TICKS = 4;
const FLAT_Y_MIN_TOP = 5;

const LINE_WIDTH = 2;
const MEDIAN_DASH = "10,5,3,5";
const HIGHLIGHT_DASH = "2 2";
const SINGLE_POINT_RADIUS = 2;
const FOCUS_POINT_RADIUS = 2.5;
const HIGHLIGHT_DOT_RADIUS = 5;
const HIGHLIGHT_LABEL_GAP = 10;
const RULER_LABEL_FONT_SIZE = 14;
const RULER_LABEL_OFFSET = 16;

const rowKey = (row: Row) => `${row.series}|${row.x}`;
const identity = (series: string) => series;

const groupPoints = (points: readonly Point[], enabled: boolean) => {
  if (!enabled) return points.map((point) => [point]);
  const groups = new Map<string, Point[]>();
  for (const point of points) {
    const row = point.datum as Row;
    const key = `${row.colorLabel ?? row.series}|${point.yValue}`;
    groups.set(key, [...(groups.get(key) ?? []), point]);
  }
  return [...groups.values()];
};

/**
 * Split rows into what each mark draws. `lineY` draws nothing for a series
 * with a single value, so those rows are drawn as dots instead.
 */
const prepareRows = (rows: LineChartRow[], medianSeries?: string) => {
  const validRows: Row[] = rows
    .filter((row): row is LineChartRow & { y: number } => row.y != null)
    .map((row) => ({ ...row, xValue: parseDate(row.x) }))
    .sort((a, b) => +a.xValue - +b.xValue);
  const count = new Map<string, number>();
  for (const row of validRows) {
    count.set(row.series, (count.get(row.series) ?? 0) + 1);
  }
  const lines = validRows.filter((row) => count.get(row.series)! > 1);
  return {
    xValues: [...new Set(validRows.map((row) => +row.xValue))].map(
      (time) => new Date(time),
    ),
    mainRows: lines.filter((row) => row.series !== medianSeries),
    medianRows: lines.filter((row) => row.series === medianSeries),
    singlePointRows: validRows.filter((row) => count.get(row.series) === 1),
    validRows,
  };
};

const getYScale = (rows: Row[]) => {
  const ys = rows.map((row) => row.y);
  const [yMin, yMax] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [0, 0];
  return scaleLinear()
    .domain(
      yMin === yMax
        ? [0, Math.max(FLAT_Y_MIN_TOP, Math.ceil(yMax))]
        : [yMin, yMax],
    )
    .nice(MAX_Y_TICKS);
};

/**
 * Uses the first row at the year on purpose and shows nothing if it has no
 * value, the same rule as the legacy chart.
 */
const getHighlight = (
  rows: LineChartRow[],
  xValues: Date[],
  highlightX: string | undefined,
) => {
  const date = pickHighlightDate(
    xValues,
    highlightX ? parseDate(highlightX).getFullYear() : undefined,
  );
  const row = date
    ? rows.find((row) => +parseDate(row.x) === +date)
    : undefined;
  return date && row?.y != null ? [{ ...row, y: row.y, xValue: date }] : [];
};

const highlightLabel = (
  highlight: { xValue: Date; y: number; text: string },
  rows: Row[],
  style: { fontSize: number; fill: string; halo: string },
) =>
  createMark<never, Date, number>(() => ({
    id: "highlight-label",
    channels: {},
    render: ({ scales, chart }) => {
      const toPlot = (x: Date, y: number) => ({
        x: scales.x.map(x) - chart.x,
        y: scales.y.map(y) - chart.y,
      });
      const lines = new Map<string, { x: number; y: number }[]>();
      for (const row of rows) {
        const line = lines.get(row.series) ?? [];
        line.push(toPlot(row.xValue, row.y));
        lines.set(row.series, line);
      }

      const anchor = toPlot(highlight.xValue, highlight.y);
      const onRight = anchor.x < chart.width / 2;
      const width = highlight.text.length * style.fontSize * 0.6;
      const labelX = onRight
        ? anchor.x + HIGHLIGHT_LABEL_GAP
        : anchor.x - HIGHLIGHT_LABEL_GAP;
      const labelX0 = onRight ? labelX : labelX - width;
      const labelY = getHighlightLabelY({
        anchorY: anchor.y,
        labelX0,
        labelX1: labelX0 + width,
        labelHeight: style.fontSize * 1.2,
        lines: [...lines.values()],
        chartHeight: chart.height,
      });

      const label: Omit<SceneLabel, "key" | "style"> = {
        kind: "label",
        x: chart.x + labelX,
        y: chart.y + labelY,
        text: highlight.text,
        anchor: onRight ? "start" : "end",
        baseline: "middle",
        fontSize: style.fontSize,
        fontWeight: 700,
        ariaHidden: true,
        focusOpacity: ({ focus }) => (focus ? 0 : undefined),
      };
      return {
        nodes: [
          {
            ...label,
            key: "highlight-label:halo",
            style: {
              fill: "none",
              stroke: style.halo,
              strokeWidth: 3,
              lineJoin: "round",
            },
          },
          {
            ...label,
            key: "highlight-label:text",
            style: { fill: style.fill },
          },
        ],
      };
    },
  }));

export const TanStackLineChart = ({
  rows,
  ariaLabel,
  ariaDescription,
  yAxisLabel,
  yTickFormat,
  colorDomain,
  colorMapping,
  palette = "elcom2",
  mini = false,
  highlightX,
  showHighlight = false,
  showRuler = false,
  medianSeries,
  seriesLabel = identity,
  groupLabel,
  tooltipType = "multiple",
  interactive = true,
}: TanStackLineChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const defaultFormatAxis = useFormatAxisNumber();
  const formatAxis = yTickFormat ?? defaultFormatAxis;
  const formatValue = useFormatDisplayNumber();
  const formatYear = useFormatShortDateAuto();
  const formatDate = useFormatFullDateAuto();
  const unit = yAxisLabel ? ` ${yAxisLabel}` : "";

  const marginRight = mini ? MARGIN_RIGHT.mini : MARGIN_RIGHT.default;
  const unitHeight = yAxisLabel ? UNIT_HEIGHT : 0;
  const marginTop = MARGIN_TOP - unitHeight;
  const height =
    Math.max(1, width - LEFT_MARGIN_ESTIMATE - marginRight) * ASPECT_RATIO +
    MARGIN_TOP +
    MARGIN_BOTTOM -
    unitHeight;
  const plotHeight = height - marginTop - MARGIN_BOTTOM;
  const maxXTicks = Math.max(MIN_X_TICKS, Math.floor(width / PX_PER_X_TICK));
  const yTickCount = Math.max(
    Math.min(plotHeight / PX_PER_Y_TICK, MAX_Y_TICKS),
    MIN_Y_TICKS,
  );

  const isMultiSeries = tooltipType === "multiple";
  const mergeEqualRows = isMultiSeries && !!groupLabel;

  const tooltipContent = useCallback(
    (
      points: readonly Point[],
    ): ChartTooltipContent & { rows: TooltipRow[] } => ({
      title: points[0] ? formatDate(points[0].xValue) : undefined,
      rows: groupPoints(points, mergeEqualRows).map((group) => {
        const value = `${formatValue(group[0].yValue)}${unit}`;
        if (!isMultiSeries) return { label: value, value: "" };
        const label =
          group.length > 1 && groupLabel
            ? groupLabel(group.length)
            : seriesLabel((group[0].datum as Row).series);
        return { label, value, color: group[0].color, symbol: "line" };
      }),
    }),
    [
      formatDate,
      formatValue,
      seriesLabel,
      groupLabel,
      unit,
      isMultiSeries,
      mergeEqualRows,
    ],
  );

  const definition = useMemo(() => {
    const prepared = prepareRows(rows, medianSeries);
    const xDomain = [
      +prepared.xValues[0],
      +prepared.xValues[prepared.xValues.length - 1],
    ];
    const yScale = getYScale(prepared.validRows);
    const highlight = showHighlight
      ? getHighlight(rows, prepared.xValues, highlightX)
      : [];

    const paletteColors = getPalette(palette);
    const colorKeys = [
      ...new Set([...colorDomain, ...rows.flatMap((r) => r.colorLabel ?? [])]),
    ];

    const lineMark = (id: string, source: Row[], dash?: string) =>
      lineY(source, {
        id,
        x: "xValue",
        y: "y",
        z: "series",
        color: "colorLabel",
        key: rowKey,
        strokeWidth: LINE_WIDTH,
        strokeDasharray: dash,
        lineJoin: "miter",
      });

    // Marks are painted in this order, bottom to top.
    return defineChart({
      marks: [
        // The operators paint over the median, as in D3.
        lineMark("median-line", prepared.medianRows, MEDIAN_DASH),
        lineMark("lines", prepared.mainRows),
        dot(prepared.singlePointRows, {
          id: "single-points",
          x: "xValue",
          y: "y",
          z: "series",
          color: "colorLabel",
          key: rowKey,
          r: SINGLE_POINT_RADIUS,
        }),

        decorative(
          link(highlight, {
            id: "highlight-rule",
            x1: "xValue",
            x2: "xValue",
            y1: "y",
            y2: () => yScale.domain()[0],
            stroke: theme.palette.secondary[300],
            strokeWidth: 1,
            strokeDasharray: HIGHLIGHT_DASH,
            lineCap: "butt",
          }),
        ),
        decorative(
          dot(highlight, {
            id: "highlight-dot",
            x: "xValue",
            y: "y",
            r: HIGHLIGHT_DOT_RADIUS,
            fill: theme.annotationColor,
            stroke: theme.backgroundColor,
            strokeWidth: 2,
          }),
        ),
        ...highlight.map((row) =>
          highlightLabel(
            {
              xValue: row.xValue,
              y: row.y,
              text: `${formatValue(row.y)}${unit}`,
            },
            prepared.validRows,
            {
              fontSize: theme.annotationFontSize,
              fill: theme.domainColor,
              halo: theme.backgroundColor,
            },
          ),
        ),

        // Hover line as a normal mark, so the hover dots below paint on top
        // of it. The crosshair can only paint above or below all marks.
        ...(showRuler
          ? [
              whenFocused(
                ruleX(
                  prepared.xValues.map((xValue) => ({
                    id: String(+xValue),
                    xValue,
                  })),
                  {
                    id: "ruler",
                    x: "xValue",
                    stroke: theme.domainColor,
                    strokeOpacity: 1,
                    strokeWidth: 1,
                  },
                ),
                { match: "x" },
              ),
            ]
          : []),
        whenFocused(
          dot(prepared.validRows, {
            id: "focus-dots",
            x: "xValue",
            y: "y",
            z: "series",
            color: "colorLabel",
            key: rowKey,
            r: FOCUS_POINT_RADIUS,
            stroke: theme.markBorderColor,
            strokeWidth: 1,
          }),
          { match: "x" },
        ),
        ...(showRuler
          ? [
              // Only the year label; the line is the "ruler" mark above.
              crosshair<Date, number>({
                x: {
                  label: {
                    format: formatYear,
                    fontSize: RULER_LABEL_FONT_SIZE,
                    fontWeight: 700,
                    offset: RULER_LABEL_OFFSET,
                  },
                  strokeOpacity: 0,
                },
                y: false,
              }),
            ]
          : []),
      ],
      scales: {
        x: {
          scale: scaleTime,
          axis: {
            line: { stroke: theme.axisLineColor, strokeOpacity: 1 },
            ticks: {
              ...(prepared.xValues.length <= maxXTicks
                ? { values: prepared.xValues }
                : { count: maxXTicks }),
              size: 4,
              line: { stroke: theme.gridColor, strokeOpacity: 1 },
              format: (value) => formatYear(value as Date),
            },
            tickLabels: {
              fontSize: theme.labelFontSize,
              // Hide the axis year under the bold ruler year.
              opacity: ({ value, focus }) =>
                showRuler && focus && +focus.primary.xValue === +value ? 0 : 1,
            },
          },
        },
        y: {
          scale: yScale,
          grid: true,
          axis: {
            line: false,
            ticks: {
              values: yScale.ticks(yTickCount),
              line: false,
              format: (value) => formatAxis(value),
            },
            tickLabels: { fontSize: theme.labelFontSize, opacity: 1 },
          },
        },
      },
      color: {
        domain: colorKeys,
        range: colorKeys.map(
          (key, i) =>
            colorMapping?.[key] ?? paletteColors[i % paletteColors.length],
        ),
      },
      margin: { top: marginTop, right: marginRight, bottom: MARGIN_BOTTOM },
      focus: interactive ? "group-x" : false,
      keyboard: interactive,
      maxFocusDistance: Number.POSITIVE_INFINITY,
      // The focus dots above replace the built-in ring.
      focusRing: false,
      svgAnimation: {
        duration: 300,
        easing: "ease-in-out",
        respectReducedMotion: true,
      },
      tooltip: interactive
        ? {
            use: tooltip,
            portal,
            // Keeps the card arrow and shadow from being clipped.
            className: CHART_TOOLTIP_CLASS,
            anchor: (points, { pointer }) => {
              const first = points[0];
              if (!first) return null;
              const followMouse =
                pointer && groupPoints(points, mergeEqualRows).length > 1;
              return { x: first.x, y: followMouse ? pointer.y : first.y };
            },
            sticky: false,
            placement: "right",
            offset: 0,
            sort: "visual",
            content: (points: readonly Point[]): SidedTooltipContent => ({
              ...tooltipContent(points),
              // D3 opened the tooltip to the left in the right half of the plot.
              side:
                points[0] && getDomainFraction(+points[0].xValue, xDomain) < 0.5
                  ? "right"
                  : "left",
            }),
          }
        : false,
      theme: {
        foreground: theme.domainColor,
        muted: theme.labelColor,
        // TanStack draws the grid at low opacity, so it needs a dark color.
        grid: theme.domainColor,
      },
    });
  }, [
    rows,
    medianSeries,
    palette,
    colorDomain,
    colorMapping,
    highlightX,
    showHighlight,
    showRuler,
    interactive,
    theme,
    marginTop,
    marginRight,
    unit,
    maxXTicks,
    yTickCount,
    mergeEqualRows,
    formatAxis,
    formatValue,
    formatYear,
    tooltipContent,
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
      {yAxisLabel && (
        <div
          style={{
            fontSize: theme.labelFontSize,
            lineHeight: `${UNIT_LINE_HEIGHT}px`,
            color: theme.axisLabelColor,
            // Padding, not margin: a margin would merge with the legend's.
            paddingTop: UNIT_PADDING_TOP,
            marginBottom: UNIT_GAP,
          }}
        >
          {yAxisLabel}
        </div>
      )}
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={height}
          ariaLabel={ariaLabel}
          ariaDescription={ariaDescription}
          // Dragging a finger moves the hover line; vertical page scroll
          // still works.
          style={{ touchAction: "pan-y" }}
          renderTooltipBody={renderChartTooltipBody({
            y: "middle",
            maxWidth: width,
          })}
        />
      )}
    </div>
  );
};
