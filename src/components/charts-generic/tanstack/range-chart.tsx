import { useTheme } from "@mui/material";
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  dot,
  link,
  rect,
  text,
  whenFocused,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import {
  ascending,
  interpolateLab,
  max,
  scaleLinear as scaleLinearD3,
} from "d3";
import { useMemo } from "react";

import { LEFT_MARGIN_OFFSET } from "src/components/charts-generic/constants";
import {
  TOOLTIP_OFFSET,
  TRIANGLE_SIZE,
} from "src/components/charts-generic/interaction/tooltip";
import type { SortingOrder, SortingType } from "src/domain/config-types";
import { getAnnotationSpaces, useFormatAxisNumber } from "src/domain/helpers";
import { estimateTextWidth, wrapText } from "src/lib/estimate-text-width";
import { chartPalette } from "src/themes/palette";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  annotationTriangleMark,
  ChartTooltipCard,
  getTickAnchor,
  getTickCount,
  type TextLine,
  textLines,
  type TooltipRow,
  useChartFrame,
} from "./chart-shared";

export type RangeChartRow = {
  id: string;
  y: string;
  min: number;
  max: number;
  median?: number;
  minLabel?: string;
  maxLabel?: string;
};

type RangeChartAnnotation = {
  id: string;
  y: string;
  x: number;
  label: string;
};

type TanStackRangeChartProps = {
  rows: RangeChartRow[];
  annotations?: RangeChartAnnotation[];
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  xFormat?: (value: number) => string;
  xTickFormat?: (value: number) => string;
  medianValue?: number;
  medianLabel?: string;
  entity?: "canton" | "municipality" | "operator";
  sortingType?: SortingType;
  sortingOrder?: SortingOrder;
  idPrefix?: string;
};

const DOT_RADIUS = 8;
const OUTER_PADDING = 0.2;
const ROW_HEIGHT = DOT_RADIUS * 2 * (1 + OUTER_PADDING);
const ANNOTATION_FONT_SIZE = 12;
const ANNOTATION_LINE_HEIGHT = 18;
// From the middle of the line to the text baseline.
const ANNOTATION_BASELINE_SHIFT = 10;
const TRACK_SEGMENTS = 12;

type Point = ChartPoint<unknown, number, number>;

export const TanStackRangeChart = ({
  rows,
  annotations = [],
  ariaLabel,
  ariaDescription,
  xAxisLabel,
  xFormat,
  xTickFormat,
  medianValue,
  medianLabel,
  entity = "municipality",
  sortingType = "byMeasure",
  sortingOrder = "asc",
  idPrefix,
}: TanStackRangeChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const muiTheme = useTheme();
  const formatAxis = useFormatAxisNumber();
  const formatX = xFormat ?? formatAxis;
  const unit = xAxisLabel ?? "";

  const prepared = useMemo(() => {
    const orderedRows = [...rows].sort((a, b) => {
      if (sortingType === "byDimensionLabel") {
        return sortingOrder === "asc"
          ? ascending(a.y, b.y)
          : ascending(b.y, a.y);
      }
      return sortingOrder === "asc"
        ? (a.median ?? 0) - (b.median ?? 0)
        : (b.median ?? 0) - (a.median ?? 0);
    });
    const yValues = [...new Set(orderedRows.map((row) => row.y))];
    const longest = yValues.reduce(
      (current, label) => Math.max(current, estimateTextWidth(label, 13)),
      0,
    );
    const left = longest + LEFT_MARGIN_OFFSET;
    const right = 20;
    const chartWidth = Math.max(0, width - left - right);
    const chartHeight = yValues.length * ROW_HEIGHT;
    const yBand = scaleBand<string>(yValues, [0, chartHeight])
      .paddingInner(0)
      .paddingOuter(OUTER_PADDING);
    const rowTops = new Map<string, number>();
    for (const row of orderedRows) {
      rowTops.set(row.y, yBand(row.y) ?? 0);
    }

    const xMax = Math.max(1, max(orderedRows, (row) => row.max) ?? 1);
    const xScale = scaleLinear([0, xMax], [0, chartWidth]).nice();

    const colorDomain =
      medianValue != null
        ? [
            0,
            medianValue - medianValue * 0.1,
            medianValue,
            medianValue + medianValue * 0.1,
            xMax,
          ]
        : xScale.ticks(5);
    const colorScale = scaleLinearD3<string>()
      .domain(colorDomain)
      .range(chartPalette.diverging.GreenToOrange)
      .interpolate(interpolateLab);

    const annotationSpaces = getAnnotationSpaces({
      annotation: annotations as unknown as {
        [x: string]: string | number | boolean;
      }[],
      getX: (datum) => Number(datum.x),
      getLabel: (datum) => String(datum.label ?? ""),
      format: formatX,
      width,
      annotationFontSize: ANNOTATION_FONT_SIZE,
    });
    const annotationSpace =
      annotationSpaces[annotationSpaces.length - 1].height || 0;
    const top = annotationSpace + 40;
    const bottom = 50;

    const trackSegments = orderedRows.flatMap((row) => {
      const rowTop = rowTops.get(row.y) ?? 0;
      const span = row.max - row.min;
      if (!(span > 0)) return [];
      return Array.from({ length: TRACK_SEGMENTS }, (_, index) => {
        const x1 = row.min + (span * index) / TRACK_SEGMENTS;
        const x2 = row.min + (span * (index + 1)) / TRACK_SEGMENTS;
        return {
          id: `track-${row.id}-${index}`,
          x1,
          x2,
          y1: rowTop,
          y2: rowTop + DOT_RADIUS * 2,
          colorValue: (x1 + x2) / 2,
        };
      });
    });

    const endpoints = orderedRows.flatMap((row) => {
      const rowTop = rowTops.get(row.y) ?? 0;
      return [
        {
          id: `min-${row.id}`,
          x: row.min,
          y: rowTop + DOT_RADIUS,
          colorValue: row.min,
        },
        {
          id: `max-${row.id}`,
          x: row.max,
          y: rowTop + DOT_RADIUS,
          colorValue: row.max,
        },
      ];
    });

    const medianRules = orderedRows.flatMap((row) =>
      row.median == null
        ? []
        : [
            {
              id: `median-${row.id}`,
              x1: row.median,
              x2: row.median,
              y1: rowTops.get(row.y) ?? 0,
              y2: (rowTops.get(row.y) ?? 0) + DOT_RADIUS * 2,
            },
          ],
    );

    // Like D3, the hover rows span the margins too.
    const hitX1 = xScale.invert(-left);
    const hitX2 = xScale.invert(chartWidth + right);
    const rowHits = orderedRows.map((row) => ({
      ...row,
      id: `hit-${row.id}`,
      x1: hitX1,
      x2: hitX2,
      y1: rowTops.get(row.y) ?? 0,
      y2: (rowTops.get(row.y) ?? 0) + DOT_RADIUS * 2,
    }));

    const sortedAnnotations = [...annotations]
      .filter((annotation) => rowTops.has(annotation.y))
      .sort((a, b) => ascending(a.x, b.x))
      .map((annotation, index) => {
        const spaces = annotationSpaces[index + 1] ?? {
          height: annotationSpace,
          nbOfLines: 1,
        };
        const labelY = spaces.height - 20;
        const lineY = labelY + ANNOTATION_FONT_SIZE * spaces.nbOfLines;
        const rowTop = rowTops.get(annotation.y) ?? 0;
        const full = `${formatX(annotation.x)} ${unit} ${annotation.label}`;
        const lines = wrapText(full, width, ANNOTATION_FONT_SIZE);
        return {
          ...annotation,
          labelY,
          lineY,
          rowTop,
          lines,
        };
      });

    return {
      chartWidth,
      chartHeight,
      yValues,
      rowTops,
      xScale,
      colorScale,
      colorDomain,
      left,
      right,
      top,
      bottom,
      trackSegments,
      endpoints,
      medianRules,
      rowHits,
      sortedAnnotations,
    };
  }, [
    rows,
    annotations,
    width,
    medianValue,
    formatX,
    unit,
    sortingType,
    sortingOrder,
  ]);

  const definition = useMemo(() => {
    const yScale = scaleLinear().domain([prepared.chartHeight, 0]);
    const primaryLight = muiTheme.palette.primary.light;

    const firstRowTop = prepared.rowTops.get(prepared.yValues[0] ?? "") ?? 0;
    const axisFormat = xTickFormat ?? formatX;
    const tickValues = prepared.xScale.ticks(
      getTickCount(
        prepared.chartWidth,
        prepared.xScale.domain() as [number, number],
        axisFormat,
      ),
    );

    const annotationTextLines: TextLine[] = prepared.sortedAnnotations.flatMap(
      (annotation) => {
        const prefix = `${formatX(annotation.x)} ${unit}`;
        return annotation.lines.map((line, index) => ({
          id: `${annotation.id}-${index}`,
          x: 5 - prepared.left,
          y:
            annotation.labelY -
            prepared.top -
            4 +
            index * ANNOTATION_LINE_HEIGHT +
            ANNOTATION_BASELINE_SHIFT,
          fontSize: ANNOTATION_FONT_SIZE,
          fill: theme.annotationColor,
          halo: theme.backgroundColor,
          runs:
            index === 0 && line.startsWith(prefix)
              ? [
                  { text: prefix, fontWeight: 700 },
                  { text: line.slice(prefix.length) },
                ]
              : [{ text: line }],
        }));
      },
    );

    const annotationLineMarks = prepared.sortedAnnotations.flatMap(
      (annotation) => [
        decorative(
          link([annotation], {
            id: `annotation-line-${annotation.id}`,
            key: (datum) => datum.id,
            x1: () => annotation.x,
            x2: () => annotation.x,
            y1: () => annotation.lineY - prepared.top,
            y2: () => annotation.rowTop + DOT_RADIUS,
            stroke: theme.annotationLineColor,
            strokeWidth: 1,
          }),
        ),
        decorative(
          link([annotation], {
            id: `annotation-underline-${annotation.id}`,
            key: (datum) => datum.id,
            x1: () => prepared.xScale.invert(-prepared.left),
            x2: () => annotation.x,
            y1: () => annotation.lineY - prepared.top + 0.5,
            y2: () => annotation.lineY - prepared.top + 0.5,
            stroke: theme.annotationLabelUnderlineColor,
            strokeDasharray: "2 4",
            strokeWidth: 1,
          }),
        ),
      ],
    );

    // Built from the hit rows, so `match: "key"` finds the hovered row.
    const rowLabel = (id: string, fill: string) =>
      text(prepared.rowHits, {
        id,
        key: (row) => row.id,
        x: () => 0,
        y: (row) => row.y1 + DOT_RADIUS,
        dx: -15,
        text: (row) => row.y,
        anchor: "end",
        fontSize: theme.labelFontSize,
        fill,
      });
    const labelMarks = [
      decorative(rowLabel("range-row-labels", theme.labelColor)),
      // Like D3, the hovered canton's name turns black.
      whenFocused(rowLabel("range-row-labels-focused", "black"), {
        match: "key",
      }),
    ];

    const triangleMark = annotationTriangleMark(
      prepared.sortedAnnotations.map((annotation) => ({
        id: annotation.id,
        x: annotation.x,
        y: annotation.lineY - prepared.top,
        color: theme.annotationColor,
      })),
    );

    return defineChart({
      marks: [
        decorative(
          rect(prepared.trackSegments, {
            id: "range-track",
            x1: "x1",
            x2: "x2",
            y1: "y1",
            y2: "y2",
            color: "colorValue",
            key: (segment) => segment.id,
            fillOpacity: 0.3,
            inset: 0,
          }),
        ),
        decorative(
          link(prepared.medianRules, {
            id: "range-median-rules",
            x1: "x1",
            x2: "x2",
            y1: "y1",
            y2: "y2",
            key: (rule) => rule.id,
            stroke: theme.domainColor,
            strokeDasharray: "4 2",
            strokeWidth: 1,
          }),
        ),
        ...(medianValue != null && Number.isFinite(medianValue)
          ? [
              decorative(
                link(
                  [
                    {
                      id: "ch-median",
                      x1: medianValue,
                      x2: medianValue,
                      y1: firstRowTop,
                      y2: prepared.chartHeight + 10,
                    },
                  ],
                  {
                    id: "ch-median-line",
                    key: "id",
                    x1: "x1",
                    x2: "x2",
                    y1: "y1",
                    y2: "y2",
                    stroke: theme.domainColor,
                    strokeDasharray: "4 2",
                    strokeWidth: 1,
                  },
                ),
              ),
            ]
          : []),
        rect(prepared.rowHits, {
          id: "range-row-hit",
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          key: (row) => row.id,
          fill: "transparent",
          fillOpacity: 0,
          inset: 0,
          states: [
            {
              when: { focus: "primary" },
              style: {
                fill: primaryLight,
                fillOpacity: 0.3,
              },
            },
          ],
        }),
        ...labelMarks,
        decorative(
          dot(prepared.endpoints, {
            id: "range-endpoints",
            x: "x",
            y: "y",
            color: "colorValue",
            key: "id",
            r: DOT_RADIUS,
          }),
        ),
        // Like D3, the annotation lines run over the range dots.
        ...annotationLineMarks,
        triangleMark,
        decorative(
          dot(
            prepared.sortedAnnotations.map((annotation) => ({
              id: `annotation-dot-${annotation.id}`,
              x: annotation.x,
              y: annotation.rowTop + DOT_RADIUS,
            })),
            {
              id: "range-annotation-dots",
              x: "x",
              y: "y",
              key: "id",
              r: 2.5,
              fill: theme.annotationColor,
            },
          ),
        ),
        ...(medianValue != null && Number.isFinite(medianValue)
          ? [
              decorative(
                text(
                  [
                    {
                      id: "ch-median-value",
                      x: medianValue,
                      y: prepared.chartHeight + 16,
                      text: `${formatX(medianValue)} ${unit}`,
                    },
                  ],
                  {
                    id: "ch-median-value-label",
                    key: "id",
                    x: "x",
                    y: "y",
                    text: "text",
                    anchor: "middle",
                    fontSize: theme.labelFontSize,
                    fill: theme.domainColor,
                  },
                ),
              ),
              ...(medianLabel
                ? [
                    decorative(
                      text(
                        [
                          {
                            id: "ch-median-name",
                            x: medianValue,
                            y: prepared.chartHeight + 34.8,
                            text: medianLabel,
                          },
                        ],
                        {
                          id: "ch-median-name-label",
                          key: "id",
                          x: "x",
                          y: "y",
                          text: "text",
                          anchor: "middle",
                          fontSize: theme.labelFontSize,
                          fill: theme.labelColor,
                        },
                      ),
                    ),
                  ]
                : []),
            ]
          : []),
        // Like D3's HTML labels, the annotation text sits above the lines.
        decorative(textLines("range-annotation-labels", annotationTextLines)),
      ],
      scales: {
        x: {
          scale: prepared.xScale,
          nice: false,
          side: "top",
          grid: {
            stroke: theme.gridColor,
            strokeOpacity: 1,
            strokeWidth: 1,
          },
          axis: {
            line: false,
            ticks: {
              values: tickValues,
              size: 0,
              padding: 6,
              format: (value) => axisFormat(value),
            },
            tickLabels: {
              fontSize: theme.labelFontSize,
              opacity: 1,
              anchor: ({ index }) => getTickAnchor(index, tickValues.length),
            },
          },
        },
        y: {
          scale: yScale,
          axis: false,
          grid: false,
        },
      },
      color: {
        domain: prepared.colorDomain,
        scale: prepared.colorScale,
      },
      margin: {
        top: prepared.top,
        right: prepared.right,
        bottom: prepared.bottom,
        left: prepared.left,
      },
      focus: "nearest",
      focusRing: false,
      keyboard: true,
      maxFocusDistance: 48,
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
        // Room for the card's arrow, like D3's tooltip.
        offset: TRIANGLE_SIZE + TOOLTIP_OFFSET,
        anchor: (points, context) => {
          const point = points[0];
          if (!point) return null;
          const datum = point.datum as RangeChartRow;
          return {
            x: context.scales.x.map(datum.max) + 10,
            y: context.scales.y.map(
              (prepared.rowTops.get(datum.y) ?? 0) + DOT_RADIUS,
            ),
          };
        },
        content: (points: readonly Point[]): ChartTooltipContent => {
          const point = points[0];
          if (!point) return { rows: [] };
          const datum = point.datum as RangeChartRow;
          if (entity === "canton") {
            return {
              title: datum.y,
              rows: [
                {
                  label: datum.y,
                  value: `${formatX(datum.min)}${unit ? ` ${unit}` : ""}`,
                },
              ],
            };
          }
          return {
            title: datum.y,
            rows: [
              {
                label: datum.minLabel ?? datum.y,
                value: `${formatX(datum.min)}${unit ? ` ${unit}` : ""}`,
                color: prepared.colorScale(datum.min),
              },
              {
                label: datum.maxLabel ?? datum.y,
                value: `${formatX(datum.max)}${unit ? ` ${unit}` : ""}`,
                color: prepared.colorScale(datum.max),
              },
            ],
          };
        },
      },
      theme: {
        foreground: theme.domainColor,
        muted: theme.labelColor,
        grid: theme.gridColor,
      },
    });
  }, [
    prepared,
    medianValue,
    medianLabel,
    entity,
    formatX,
    theme,
    muiTheme,
    unit,
    xTickFormat,
  ]);

  const height = prepared.top + prepared.chartHeight + prepared.bottom;

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && rows.length > 0 && (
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
              placement={{ x: "right", y: "middle" }}
            />
          )}
        />
      )}
    </div>
  );
};
