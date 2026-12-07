/**
 * DEMO, Storybook only: the line chart the "full TanStack way".
 *
 * Same props and data handling as `../line-chart.tsx`, but TanStack defaults
 * for the look: built-in axis label instead of the unit line, default margins,
 * tick sizes, crosshair, focus ring, theme and tooltip. Only kept what the
 * data needs (single values as dots, flat axis from 0, one tick per year,
 * dashed median line, highlighted year).
 */
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  dot,
  lineY,
  link,
  text,
} from "@tanstack/charts";
import { crosshair } from "@tanstack/charts/crosshair";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { scaleTime } from "d3";
import { useMemo } from "react";

import { pickHighlightDate } from "src/components/charts-generic/interaction/highlight-indicator";
import {
  getPalette,
  parseDate,
  useFormatAxisNumber,
  useFormatDisplayNumber,
  useFormatFullDateAuto,
  useFormatShortDateAuto,
} from "src/domain/helpers";

import { getChartHeight, useChartFrame } from "../chart-shared";

import type { LineChartRow, TanStackLineChart } from "../line-chart";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof TanStackLineChart>;
type Row = LineChartRow & { xValue: Date; y: number };
type Point = ChartPoint<unknown, Date, number>;

const ASPECT_RATIO = 0.2;
const MEDIAN_DASH = "10,5,3,5";
const PX_PER_X_TICK = 90;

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
    .domain(yMin === yMax ? [0, Math.max(5, Math.ceil(yMax))] : [yMin, yMax])
    .nice();
};

export const FullTanStackLineChart = ({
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
}: Props) => {
  const { ref, width, theme } = useChartFrame();
  const defaultFormatAxis = useFormatAxisNumber();
  const formatAxis = yTickFormat ?? defaultFormatAxis;
  const formatValue = useFormatDisplayNumber();
  const formatYear = useFormatShortDateAuto();
  const formatDate = useFormatFullDateAuto();
  const unit = yAxisLabel ? ` ${yAxisLabel}` : "";
  const height = getChartHeight({
    width,
    aspectRatio: ASPECT_RATIO,
    minHeight: mini ? 120 : 160,
  });
  const maxXTicks = Math.max(2, Math.floor(width / PX_PER_X_TICK));

  const definition = useMemo(() => {
    const prepared = prepareRows(rows, medianSeries);
    const yScale = getYScale(prepared.validRows);
    const isMultiSeries = tooltipType === "multiple";
    const mergeEqualRows = isMultiSeries && !!groupLabel;

    const date = showHighlight
      ? pickHighlightDate(
          prepared.xValues,
          highlightX ? parseDate(highlightX).getFullYear() : undefined,
        )
      : undefined;
    const highlightRow = date
      ? rows.find((row) => +parseDate(row.x) === +date)
      : undefined;
    const highlight =
      date && highlightRow?.y != null
        ? [{ ...highlightRow, y: highlightRow.y, xValue: date }]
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
        strokeDasharray: dash,
      });

    return defineChart({
      marks: [
        lineMark("lines", prepared.mainRows),
        lineMark("median-line", prepared.medianRows, MEDIAN_DASH),
        dot(prepared.singlePointRows, {
          id: "single-points",
          x: "xValue",
          y: "y",
          z: "series",
          color: "colorLabel",
          key: rowKey,
        }),
        decorative(
          link(highlight, {
            id: "highlight-rule",
            x1: "xValue",
            x2: "xValue",
            y1: "y",
            y2: () => yScale.domain()[0],
            strokeDasharray: "2 2",
          }),
        ),
        decorative(
          dot(highlight, { id: "highlight-dot", x: "xValue", y: "y", r: 5 }),
        ),
        decorative(
          text(highlight, {
            id: "highlight-label",
            x: "xValue",
            y: "y",
            text: (row) => `${formatValue(row.y)}${unit}`,
            anchor: "end",
            dx: -10,
          }),
        ),
        ...(showRuler ? [crosshair<Date, number>({ y: false })] : []),
      ],
      scales: {
        x: {
          scale: scaleTime,
          axis: {
            ticks: {
              ...(prepared.xValues.length <= maxXTicks
                ? { values: prepared.xValues }
                : { count: maxXTicks }),
              format: (value) => formatYear(value as Date),
            },
          },
        },
        y: {
          scale: yScale,
          grid: true,
          axis: {
            label: yAxisLabel,
            ticks: { format: (value) => formatAxis(value) },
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
      focus: interactive ? "group-x" : false,
      keyboard: interactive,
      maxFocusDistance: Number.POSITIVE_INFINITY,
      svgAnimation: { duration: 300, respectReducedMotion: true },
      tooltip: interactive
        ? {
            use: tooltip,
            portal,
            sort: "visual",
            content: (points: readonly Point[]): ChartTooltipContent => ({
              title: points[0] ? formatDate(points[0].xValue) : undefined,
              rows: groupPoints(points, mergeEqualRows).map((group) => {
                const value = `${formatValue(group[0].yValue)}${unit}`;
                if (!isMultiSeries) return { label: value, value: "" };
                const label =
                  group.length > 1 && groupLabel
                    ? groupLabel(group.length)
                    : seriesLabel((group[0].datum as Row).series);
                return { label, value, color: group[0].color };
              }),
            }),
          }
        : false,
    });
  }, [
    rows,
    medianSeries,
    tooltipType,
    groupLabel,
    showHighlight,
    highlightX,
    palette,
    colorDomain,
    colorMapping,
    showRuler,
    maxXTicks,
    yAxisLabel,
    interactive,
    unit,
    formatAxis,
    formatValue,
    formatYear,
    formatDate,
    seriesLabel,
  ]);

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={height}
          ariaLabel={ariaLabel}
          ariaDescription={ariaDescription}
          style={{ touchAction: "pan-y" }}
        />
      )}
    </div>
  );
};
