/**
 * DEMO, Storybook only: the dots chart the "full TanStack way".
 *
 * Same props and data handling as `../dots-chart.tsx`, but TanStack defaults
 * for the look: one chart also in compact mode, built-in grid and axis labels
 * instead of full-width rules and the x-axis text mark, default margins,
 * ticks, theme, tooltip and focus ring. The median diamond stays a custom mark
 * because TanStack has no diamond shape.
 */
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  dot,
  link,
  whenFocused,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { useMemo } from "react";

import { getPalette, useFormatAxisNumber } from "src/domain/helpers";
import { chartPalette, palette as themePalette } from "src/themes/palette";

import { useChartFrame } from "../chart-shared";
import { diamond } from "../diamond";

import type { DotsChartRow, TanStackDotsChart } from "../dots-chart";
import type { ChartTooltipRow } from "@tanstack/charts";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof TanStackDotsChart>;
type Point = ChartPoint<unknown, number, string>;

const ROW_HEIGHT = { default: 60, compact: 40 };
const CHROME_HEIGHT = 70;

const key = (row: DotsChartRow) => row.id;

export const FullTanStackDotsChart = ({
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
  compact = false,
  allOperatorsSelected = false,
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
    compact ? 0 : minHeight,
    yValues.length * (compact ? ROW_HEIGHT.compact : ROW_HEIGHT.default) +
      CHROME_HEIGHT,
  );

  const definition = useMemo(() => {
    const xs = rows.map((row) => row.x).filter(Number.isFinite);
    if (medianValue != null && Number.isFinite(medianValue)) {
      xs.push(medianValue);
    }
    const xMin = xs.length > 0 ? Math.min(...xs) : 0;
    const xMax = xs.length > 0 ? Math.max(...xs) : 1;
    const xScale = scaleLinear()
      .domain(xMin === xMax ? [xMin - 1, xMax + 1] : [xMin, xMax])
      .nice();

    const paletteColors = getPalette(palette);
    const mutedDotColor = themePalette.monochrome[200];
    const baseRows = rows.filter((row) => !row.highlighted);
    const highlightedRows = rows.filter((row) => row.highlighted);
    const highlightedXByRow = new Map(
      highlightedRows.map((row) => [row.y, row.x]),
    );
    const connectorRows = allOperatorsSelected
      ? []
      : baseRows.filter((row) => highlightedXByRow.has(row.y));
    const medianRows =
      medianValue != null && Number.isFinite(medianValue)
        ? yValues.map((y) => ({ id: `median-${y}`, y, value: medianValue }))
        : [];

    return defineChart({
      marks: [
        whenFocused(
          link(connectorRows, {
            id: "connector",
            key,
            x1: "x",
            x2: (row) => highlightedXByRow.get(row.y) ?? row.x,
            y1: "y",
            y2: "y",
          }),
          { match: "key" },
        ),
        dot(baseRows, {
          id: "dots",
          x: "x",
          y: "y",
          z: "series",
          color: "series",
          key,
          r: 8,
          fill: allOperatorsSelected ? mutedDotColor : undefined,
          fillOpacity: 0.75,
        }),
        dot(highlightedRows, {
          id: "dots-highlighted",
          x: "x",
          y: "y",
          z: "series",
          color: "series",
          key,
          r: 8,
          fill: allOperatorsSelected
            ? mutedDotColor
            : chartPalette.categorical[0],
        }),
        ...(medianRows.length > 0
          ? [
              decorative(
                diamond(medianRows, {
                  x: (row) => row.value,
                  y: (row) => row.y,
                  key: (row) => row.id,
                  size: 8,
                  fill: themePalette.monochrome[800],
                  stroke: themePalette.background.paper,
                  strokeWidth: 1,
                }),
              ),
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
          scale: scaleBand<string>().domain(yValues).padding(0.2),
          grid: true,
          axis: { label: compact ? undefined : yAxisLabel },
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
      maxFocusDistance: 10,
      svgAnimation: { duration: 300, respectReducedMotion: true },
      tooltip: {
        use: tooltip,
        portal,
        content: (points: readonly Point[], context): ChartTooltipContent => {
          const primary =
            (context.primaryPoint as Point | undefined) ?? points[0];
          const highlightedPoint = points.find(
            (point) => (point.datum as DotsChartRow).highlighted,
          );
          const tooltipRows: ChartTooltipRow[] = [];
          const addRow = (point: Point | undefined, color?: string) => {
            if (!point) return;
            const datum = point.datum as DotsChartRow;
            const value = formatX(point.xValue);
            tooltipRows.push({
              label: datum.seriesLabel ?? datum.series,
              value: xAxisLabel ? `${value} ${xAxisLabel}` : value,
              color,
            });
          };
          if (highlightedPoint) {
            addRow(highlightedPoint, chartPalette.categorical[0]);
          }
          if (primary && primary.key !== highlightedPoint?.key) {
            addRow(primary, primary.color);
          }
          return {
            title:
              (primary?.datum as DotsChartRow | undefined)?.tooltipLabel ??
              String(primary?.yValue ?? ""),
            rows: tooltipRows,
          };
        },
      },
    });
  }, [
    rows,
    yValues,
    medianValue,
    palette,
    colorDomain,
    colorMapping,
    allOperatorsSelected,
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
