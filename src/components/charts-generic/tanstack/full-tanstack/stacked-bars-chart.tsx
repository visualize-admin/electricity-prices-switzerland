/**
 * DEMO, Storybook only: the stacked bars chart the "full TanStack way".
 *
 * Same props and data handling as `../stacked-bars-chart.tsx`, but TanStack
 * defaults for the look: one chart also in compact mode, built-in row labels
 * (selected operator in bold) instead of text marks, a plain median rule and
 * label instead of the custom annotation, default bands, margins, ticks,
 * theme, tooltip and focus ring.
 */
import {
  barX,
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  ruleX,
  stack,
  text,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { useMemo } from "react";

import { getPalette, useFormatAxisNumber } from "src/domain/helpers";

import { useChartFrame } from "../chart-shared";

import type {
  StackedBarRow,
  TanStackStackedBarsChart,
} from "../stacked-bars-chart";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof TanStackStackedBarsChart>;
type Point = ChartPoint<unknown, number, string>;

const ROW_HEIGHT = { default: 34, compact: 26 };
const CHROME_HEIGHT = 80;

const rowKey = (row: StackedBarRow) => row.id;

export const FullTanStackStackedBarsChart = ({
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
  compact = false,
  idPrefix,
}: Props) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatX = xFormat ?? formatAxis;
  const tickFormat = xTickFormat ?? formatAxis;

  const yValues = useMemo(
    () => [...new Set(rows.map((row) => row.y))].filter(Boolean),
    [rows],
  );
  const height = Math.max(
    minHeight,
    yValues.length * (compact ? ROW_HEIGHT.compact : ROW_HEIGHT.default) +
      CHROME_HEIGHT,
  );

  const definition = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of rows) {
      totals.set(row.y, (totals.get(row.y) ?? 0) + row.x);
    }
    const validTotals = [...totals.values()].filter(Number.isFinite);
    const [domainMin, domainMax] = xDomain ?? [
      0,
      Math.max(1, validTotals.length > 0 ? Math.max(...validTotals) : 0),
    ];
    const xScale = scaleLinear()
      .domain(
        domainMax > domainMin
          ? [domainMin, domainMax]
          : [domainMin, domainMin + 1],
      )
      .nice();
    const paletteColors = getPalette(palette);
    const segmentOrder = new Map(
      colorDomain.map((segment, index) => [segment, index]),
    );
    const median =
      medianValue != null && Number.isFinite(medianValue)
        ? [
            {
              value: medianValue,
              y: yValues[0] ?? "",
              label: `${formatX(medianValue)}${xAxisLabel ? ` ${xAxisLabel}` : ""} ${medianLabel ?? ""}`,
            },
          ]
        : [];

    return defineChart({
      marks: [
        barX(rows, {
          id: "stacked-bars",
          x: "x",
          y: "y",
          z: "segment",
          color: "segment",
          key: rowKey,
          layout: stack({
            order:
              colorDomain.length > 0
                ? (colorDomain as [string, ...string[]])
                : "input",
          }),
        }),
        ...(median.length > 0
          ? [
              decorative(ruleX(median, { id: "median-rule", x: "value" })),
              ...(medianLabel && !compact
                ? [
                    decorative(
                      text(median, {
                        id: "median-label",
                        x: "value",
                        y: "y",
                        text: "label",
                        anchor: "start",
                        dx: 4,
                      }),
                    ),
                  ]
                : []),
            ]
          : []),
      ],
      scales: {
        x: {
          scale: xScale,
          grid: true,
          axis: {
            label: xAxisLabel,
            ticks: { format: (value) => tickFormat(value) },
          },
        },
        y: {
          scale: scaleBand<string>().domain(yValues).padding(0.3),
          axis: {
            label: compact ? undefined : yAxisLabel,
            tickLabels: {
              fontWeight: ({ value }) =>
                value === highlightCategory ? 700 : 400,
            },
          },
        },
      },
      color: {
        domain: colorDomain,
        range: colorDomain.map(
          (value, index) =>
            colorMapping?.[value] ??
            paletteColors[index % Math.max(1, paletteColors.length)],
        ),
      },
      focus: "group-y",
      keyboard: true,
      maxFocusDistance: Number.POSITIVE_INFINITY,
      svgAnimation: { duration: 300, respectReducedMotion: true },
      tooltip: {
        use: tooltip,
        portal,
        content: (points: readonly Point[], context): ChartTooltipContent => {
          const primary =
            (context.primaryPoint as Point | undefined) ?? points[0];
          return {
            title:
              (primary?.datum as StackedBarRow | undefined)?.tooltipLabel ??
              String(primary?.yValue ?? ""),
            rows: points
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
                  value: formatX(point.xValue),
                  color: point.color,
                };
              }),
          };
        },
      },
    });
  }, [
    rows,
    yValues,
    xDomain,
    palette,
    colorDomain,
    colorMapping,
    medianValue,
    medianLabel,
    highlightCategory,
    xAxisLabel,
    yAxisLabel,
    compact,
    formatX,
    tickFormat,
  ]);

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && (
        <Chart
          definition={definition}
          width={width}
          height={height}
          idPrefix={idPrefix ? `${idPrefix}-full` : undefined}
          ariaLabel={ariaLabel}
          ariaDescription={ariaDescription}
        />
      )}
    </div>
  );
};
