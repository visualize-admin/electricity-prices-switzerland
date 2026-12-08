import { Box, Typography } from "@mui/material";
import {
  type ChartLayoutOptions,
  type ChartTooltipContent,
  type ChartValue,
  createMark,
  type MarkScene,
  type SceneLabel,
  type SceneNode,
} from "@tanstack/charts";

import { TooltipPlacement } from "src/components/charts-generic/interaction/tooltip";
import {
  mkTranslation,
  TooltipCard,
} from "src/components/charts-generic/interaction/tooltip-box";
import {
  LegendItem,
  LegendSymbol,
} from "src/components/charts-generic/legends/color";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { useResizeObserver } from "src/lib/use-resize-observer";

import type { ChartTooltipBodyRenderContext } from "@tanstack/charts/react/tooltip";

export const useChartFrame = () => {
  const [ref, width] = useResizeObserver<HTMLDivElement>();
  const theme = useChartTheme();
  return { ref, width: Math.max(0, width), theme };
};

/** First tick label starts at the tick, last one ends at it, as in D3. */
export const getTickAnchor = (
  index: number,
  count: number,
): "start" | "middle" | "end" =>
  index === 0 ? "start" : index === count - 1 ? "end" : "middle";

/** D3's tick count, not rounded: pass it to `scale.ticks()`, not `ticks.count`. */
export const getTickCount = (
  plotWidth: number,
  domain: [number, number],
  format: (value: number) => string,
) => {
  const maxLabelWidth = estimateTextWidth(format(domain[1]));
  return Math.min(10, plotWidth / (maxLabelWidth + 40));
};

/** Width of the longest category label plus a 10px gap, as in D3. */
export const getCategoryLabelWidth = (values: readonly string[]) =>
  values.length > 0
    ? Math.max(...values.map((value) => estimateTextWidth(value, 12))) + 10
    : 0;

/** Unlike ruleY, spans the whole chart including the margins. */
export const fullWidthRuleY = (
  data: readonly { id: string; y: ChartValue }[],
  options: {
    id: string;
    stroke: string;
    strokeOpacity?: number;
    strokeWidth?: number;
    /** Pixels to move the line down from the row's middle. */
    dy?: number;
  },
) =>
  createMark<{ id: string; y: ChartValue }, never, ChartValue>(() => {
    const id = options.id;
    return {
      id,
      channels: {
        y: { scale: "y", values: data.map((datum) => datum.y) },
      },
      render: ({ scales, surface }) => {
        const yScale = scales.y;
        return {
          nodes: [
            {
              kind: "group",
              key: id,
              className: "ts-chart__rule ts-chart__rule-y",
              ariaHidden: true,
              children: data.map((datum) => {
                const y = yScale.map(datum.y) + (options.dy ?? 0);
                return {
                  kind: "rule",
                  key: `${id}:${datum.id}`,
                  x1: 0,
                  x2: surface.width,
                  y1: y,
                  y2: y,
                  style: {
                    stroke: options.stroke,
                    strokeOpacity: options.strokeOpacity ?? 1,
                    strokeWidth: options.strokeWidth ?? 1,
                  },
                };
              }),
            },
          ],
        };
      },
    };
  });

type TextRun = { text: string; fontWeight?: number };

export type TextLine = {
  id: string;
  x: number;
  y: number;
  runs: TextRun[];
  fontSize: number;
  fill: string;
  anchor?: "start" | "end";
  /** Color of a 3px outline behind the text, like D3's annotation labels. */
  halo?: string;
};

let measureContext: CanvasRenderingContext2D | null | undefined;

// Advance width, spaces included: where SVG starts the next run. TanStack's
// own measureText only returns the painted glyph box.
const measureTextWidth = (
  layout: ChartLayoutOptions,
  text: string,
  fontSize: number,
  fontWeight = 400,
) => {
  measureContext ??=
    typeof CanvasRenderingContext2D === "undefined"
      ? null
      : document.createElement("canvas").getContext("2d");
  if (!measureContext) return estimateTextWidth(text, fontSize);
  measureContext.font = `${fontWeight} ${fontSize}px ${
    layout.typography?.fontFamily ?? "sans-serif"
  }`;
  return measureContext.measureText(text).width;
};

/**
 * Text lines that mix bold and regular runs, positioned in plot pixels with
 * an SVG text baseline. TanStack's text mark can't mix weights, so the runs
 * are placed one after the other by their advance width.
 */
export const textLines = (id: string, lines: readonly TextLine[]) =>
  createMark<never, ChartValue, ChartValue>(() => ({
    id,
    channels: {},
    render: ({ chart, layout }) => {
      const labels = lines.flatMap((line) => {
        const width =
          line.anchor === "end"
            ? line.runs.reduce(
                (sum, run) =>
                  sum +
                  measureTextWidth(
                    layout,
                    run.text,
                    line.fontSize,
                    run.fontWeight,
                  ),
                0,
              )
            : 0;
        let x = chart.x + line.x - width;
        return line.runs.flatMap((run, index) => {
          // SVG drops leading spaces, so skip them by moving x instead.
          const text = run.text.trimStart();
          x += measureTextWidth(
            layout,
            run.text.slice(0, run.text.length - text.length),
            line.fontSize,
            run.fontWeight,
          );
          if (!text) return [];
          const label = {
            line,
            node: {
              kind: "label",
              key: `${id}:${line.id}:${index}`,
              x,
              y: chart.y + line.y,
              text,
              anchor: "start",
              baseline: "auto",
              fontSize: line.fontSize,
              fontWeight: run.fontWeight ?? 400,
              ariaHidden: true,
            } satisfies Omit<SceneLabel, "style">,
          };
          x += measureTextWidth(layout, text, line.fontSize, run.fontWeight);
          return [label];
        });
      });
      // SVG text has no paint order here: outlines first, then all text.
      const halos: SceneLabel[] = labels.flatMap(({ line, node }) =>
        line.halo
          ? [
              {
                ...node,
                key: `${node.key}:halo`,
                style: {
                  fill: "none",
                  stroke: line.halo,
                  strokeWidth: 3,
                  lineJoin: "round",
                },
              },
            ]
          : [],
      );
      const texts: SceneLabel[] = labels.map(({ line, node }) => ({
        ...node,
        style: { fill: line.fill },
      }));
      return { nodes: [...halos, ...texts] };
    },
  }));

// The D3 annotation line ends 8px below the plot.
const MEDIAN_LINE_OVERHANG = 8;

type MedianAnnotationDatum = {
  id: string;
  prefix: string;
  suffix: string;
  value: number;
};

/** D3's median annotation: bold value, label, dashed line and arrow. */
export const medianAnnotation = (
  data: MedianAnnotationDatum[],
  options: {
    id: string;
    fontSize: number;
    fill: string;
    lineColor: string;
    underlineColor: string;
  },
) =>
  createMark<MedianAnnotationDatum, ChartValue, ChartValue>(() => {
    const id = options.id;
    return {
      id,
      channels: {},
      render: ({ scales, chart, layout }) => {
        const labels = data.flatMap((datum) => {
          const annotationX = 5;
          const annotationY = 8.5;
          const underlineY = annotationY + 4.5;
          const suffixX =
            annotationX +
            measureTextWidth(layout, `${datum.prefix} `, options.fontSize, 700);
          const base = {
            kind: "label" as const,
            y: annotationY,
            baseline: "auto" as const,
            fontSize: options.fontSize,
          };
          const runs = [
            {
              key: "prefix",
              x: annotationX,
              text: datum.prefix,
              fontWeight: 700,
            },
            {
              key: "suffix",
              x: suffixX,
              text: datum.suffix,
              fontWeight: 400,
            },
          ];
          const medianX = scales.x.map(datum.value);
          return [
            {
              kind: "rule" as const,
              key: `${id}:${datum.id}:underline`,
              x1: 0,
              x2: medianX,
              y1: underlineY,
              y2: underlineY,
              style: {
                stroke: options.underlineColor,
                strokeWidth: 1,
                strokeDasharray: "2 4",
              },
            },
            {
              kind: "rule" as const,
              key: `${id}:${datum.id}:connector`,
              x1: medianX,
              x2: medianX,
              y1: underlineY,
              y2: chart.y + chart.height + MEDIAN_LINE_OVERHANG,
              style: {
                stroke: options.lineColor,
                strokeWidth: 1,
              },
            },
            {
              kind: "area" as const,
              key: `${id}:${datum.id}:arrow`,
              points: [
                [medianX - 5, underlineY],
                [medianX + 5, underlineY],
                [medianX, underlineY + 7.5],
              ],
              style: { fill: options.fill },
            },
            ...runs.map((run) => ({
              ...base,
              key: `${id}:${datum.id}:${run.key}:halo`,
              x: run.x,
              text: run.text,
              fontWeight: run.fontWeight,
              style: {
                fill: "none",
                stroke: "#ffffff",
                strokeWidth: 3,
                lineJoin: "round" as const,
              },
            })),
            ...runs.map((run) => ({
              ...base,
              key: `${id}:${datum.id}:${run.key}:fill`,
              x: run.x,
              text: run.text,
              fontWeight: run.fontWeight,
              style: { fill: options.fill },
            })),
          ];
        });

        return {
          nodes: [
            {
              kind: "group",
              key: id,
              className: "ts-chart__annotation ts-chart__annotation--median",
              ariaHidden: true,
              children: labels,
            },
          ],
        } as MarkScene<MedianAnnotationDatum, ChartValue, ChartValue>;
      },
    };
  });

type AnnotationTriangleDatum = {
  id: string;
  x: number;
  /** Top edge of the downward-pointing triangle, in chart coordinates. */
  y: number;
  color?: string;
  width?: number;
  height?: number;
};

/** TanStack has no triangle primitive. */
export const annotationTriangleMark = (
  data: AnnotationTriangleDatum[],
  yScaleId = "y",
) =>
  createMark<AnnotationTriangleDatum, number, number>(({ markIndex }) => {
    const id = `annotation-triangle-${markIndex}`;
    return {
      id,
      channels: {
        x: { scale: "x", values: data.map((datum) => datum.x) },
        y: { scale: yScaleId, values: data.map((datum) => datum.y) },
      },
      render: ({ scales }) => {
        // Keyed by scale id: the histogram uses `yPixel`, not `y`.
        const xScale = scales.x;
        const yScale = scales[yScaleId];
        return {
          nodes: [
            {
              kind: "group",
              key: id,
              ariaHidden: true,
              children: data.map((datum) => {
                const x = xScale.map(datum.x);
                const y = yScale.map(datum.y);
                const width = datum.width ?? 5;
                const height = datum.height ?? 7.5;
                return {
                  kind: "area",
                  key: `${id}-${datum.id}`,
                  points: [
                    [x - width, y],
                    [x + width, y],
                    [x, y + height],
                  ],
                  style: { fill: datum.color ?? "#000" },
                  ariaHidden: true,
                } as SceneNode;
              }),
            },
          ],
        };
      },
    };
  });

export type TooltipRow = {
  label: string;
  value: string;
  color?: string;
  symbol?: Parameters<typeof LegendSymbol>[0]["symbol"];
  active?: boolean;
};

type TooltipSide = TooltipPlacement["x"];

/** Tooltip content plus the side D3 would open the tooltip on. */
export type SidedTooltipContent = ChartTooltipContent & { side?: TooltipSide };

/**
 * D3's rule for points near the plot edges: in the left or right fifth the
 * tooltip opens away from the edge. `fraction` is the point's position in the
 * plot, from 0 (left) to 1 (right).
 */
export const getTooltipSide = (fraction: number): TooltipSide =>
  fraction < 0.2 ? "right" : fraction > 0.8 ? "left" : "center";

export const getDomainFraction = (
  value: number,
  [min, max]: readonly number[],
) => (max > min ? (value - min) / (max - min) : 0.5);

export const ChartTooltipCard = ({
  title,
  rows,
  placement = { x: "center", y: "top" },
  legendRows = false,
}: {
  title?: string;
  rows: readonly TooltipRow[];
  placement?: TooltipPlacement;
  legendRows?: boolean;
}) => {
  return (
    <TooltipCard placement={placement}>
      <Box display="flex" flexDirection="column" gap={0.25}>
        {title && (
          <Box alignItems="center" display="flex" gap="0.375rem">
            <Typography variant="caption" fontWeight={700} display="block">
              {title}
            </Typography>
          </Box>
        )}
        {legendRows &&
          rows.flatMap((row, index) =>
            row.color ? (
              <LegendItem
                key={`${index}-${row.color}-${row.label}`}
                item={row.value ? `${row.label}: ${row.value}` : row.label}
                color={row.color}
                symbol={row.symbol ?? "square"}
              />
            ) : (
              []
            ),
          )}
        {(legendRows ? rows.filter((row) => !row.color) : rows).map((row) => (
          <Box
            key={`${row.label}-${row.value ?? ""}`}
            alignItems="center"
            display="flex"
            gap="0.375rem"
          >
            {row.color && (
              <LegendSymbol color={row.color} symbol={row.symbol ?? "square"} />
            )}
            <Typography
              variant="caption"
              lineHeight={1.5}
              fontWeight={row.active ? 700 : undefined}
            >
              {row.label}
              {row.value ? `: ${row.value}` : ""}
            </Typography>
          </Box>
        ))}
      </Box>
    </TooltipCard>
  );
};

/**
 * TanStack can't pick the tooltip side per point. Charts pass the side in the
 * content, TanStack places an empty box at the anchor (`placement: "right",
 * offset: 0`), and the card moves itself from there like D3's tooltip.
 */
export const renderChartTooltipBody =
  ({ y = "top", maxWidth }: { y?: TooltipPlacement["y"]; maxWidth: number }) =>
  ({ content }: ChartTooltipBodyRenderContext) => {
    if (typeof content === "string") return null;
    const placement: TooltipPlacement = {
      x: (content as SidedTooltipContent).side ?? "center",
      y,
    };
    return (
      <Box sx={{ position: "relative", width: 0, height: 0 }}>
        <Box
          sx={{
            position: "absolute",
            width: "max-content",
            maxWidth,
            transform: mkTranslation(placement),
          }}
        >
          <ChartTooltipCard
            title={content.title}
            rows={content.rows as TooltipRow[]}
            placement={placement}
            legendRows
          />
        </Box>
      </Box>
    );
  };
