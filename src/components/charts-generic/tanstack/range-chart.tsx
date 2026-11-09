import { useTheme } from "@mui/material";
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  dot,
  link,
  rect,
  text,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { ascending, interpolateLab, max, scaleBand, scaleLinear } from "d3";
import { useMemo } from "react";

import { LEFT_MARGIN_OFFSET } from "src/components/charts-generic/constants";
import type { SortingOrder, SortingType } from "src/domain/config-types";
import { getAnnotationSpaces, useFormatAxisNumber } from "src/domain/helpers";
import { estimateTextWidth, wrapText } from "src/lib/estimate-text-width";
import { chartPalette } from "src/themes/palette";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  annotationTriangleMark,
  ChartTooltipCard,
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
  color?: string;
  seriesLabel?: string;
};

export type RangeChartAnnotation = {
  id: string;
  y: string;
  x: number;
  label: string;
  color?: string;
};

export type TanStackRangeChartProps = {
  rows: RangeChartRow[];
  annotations?: RangeChartAnnotation[];
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  xFormat?: (value: number) => string;
  xTickFormat?: (value: number) => string;
  colorDomain?: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  medianValue?: number;
  medianLabel?: string;
  entity?: "canton" | "municipality" | "operator";
  sortingType?: SortingType;
  sortingOrder?: SortingOrder;
  minHeight?: number;
  rowHeight?: number;
  idPrefix?: string;
};

/** The two dots of the hand-built range plot, plus their row geometry. */
const DOT_RADIUS = 8;
const OUTER_PADDING = 0.2;
const ROW_HEIGHT = DOT_RADIUS * 2 * (1 + OUTER_PADDING);
const ANNOTATION_FONT_SIZE = 12;
const ANNOTATION_LINE_HEIGHT = 18;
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
    const yBand = scaleBand<string>()
      .domain(yValues)
      .range([0, chartHeight])
      .paddingInner(0)
      .paddingOuter(OUTER_PADDING);
    const rowTops = new Map<string, number>();
    for (const row of orderedRows) {
      rowTops.set(row.y, yBand(row.y) ?? 0);
    }

    const xMax = Math.max(1, max(orderedRows, (row) => row.max) ?? 1);
    const xScale = scaleLinear().domain([0, xMax]).nice();
    xScale.range([0, chartWidth]);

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
    const colorScale = scaleLinear<string>()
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

    const rowLabels = orderedRows.map((row) => ({
      id: `label-${row.id}`,
      x: 0,
      y: (rowTops.get(row.y) ?? 0) + DOT_RADIUS,
      dx: -15,
      text: row.y,
    }));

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

    // Full-row interaction targets, drawn behind the marks. Like the D3
    // InteractionRows they span the label and right margins too.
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
          nbOfLines: spaces.nbOfLines,
        };
      });

    return {
      annotationSpace,
      chartWidth,
      chartHeight,
      yValues,
      rowTops,
      xScale,
      xMax,
      colorScale,
      colorDomain,
      left,
      right,
      top,
      bottom,
      rowLabels,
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
    const maxTickLabelWidth = estimateTextWidth(
      axisFormat(prepared.xScale.domain()[1]),
      theme.labelFontSize,
    );
    const tickCount = Math.max(
      1,
      Math.min(prepared.chartWidth / (maxTickLabelWidth + 40), 10),
    );
    const tickValues = prepared.xScale.ticks(tickCount);

    const annotationTextLines = prepared.sortedAnnotations.flatMap(
      (annotation) => {
        const y = annotation.labelY - prepared.top - 4; // label block sits above the plot
        const prefix = `${formatX(annotation.x)} ${unit}`;
        const lines = annotation.lines;
        return lines.flatMap((line, index) => {
          const lineY = y + index * ANNOTATION_LINE_HEIGHT;
          if (index === 0 && line.startsWith(prefix)) {
            const rest = line.slice(prefix.length);
            return [
              {
                id: `${annotation.id}-prefix`,
                x: 0,
                dx: -prepared.left + 5,
                y: lineY,
                text: prefix,
                bold: true,
              },
              ...(rest
                ? [
                    {
                      id: `${annotation.id}-rest`,
                      x: 0,
                      dx:
                        -prepared.left +
                        5 +
                        estimateTextWidth(prefix, ANNOTATION_FONT_SIZE),
                      y: lineY,
                      text: rest,
                      bold: false,
                    },
                  ]
                : []),
            ];
          }
          return [
            {
              id: `${annotation.id}-line-${index}`,
              x: 0,
              dx: -prepared.left + 5,
              y: lineY,
              text: line,
              bold: false,
            },
          ];
        });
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

    const labelMarks = [
      decorative(
        text(
          prepared.rowLabels.filter(
            (label) => !("bold" in label && label.bold),
          ),
          {
            id: "range-row-labels",
            key: (label) => label.id,
            x: "x",
            y: "y",
            dx: (label) => label.dx,
            text: "text",
            anchor: "end",
            fontSize: theme.labelFontSize,
            fill: theme.labelColor,
          },
        ),
      ),
      decorative(
        text(
          annotationTextLines.filter((line) => !line.bold),
          {
            id: "range-annotation-labels",
            key: (line) => line.id,
            x: "x",
            y: "y",
            dx: (line) => line.dx,
            text: "text",
            anchor: "start",
            fontSize: ANNOTATION_FONT_SIZE,
            fill: theme.annotationColor,
          },
        ),
      ),
      decorative(
        text(
          annotationTextLines.filter((line) => line.bold),
          {
            id: "range-annotation-label-values",
            key: (line) => line.id,
            x: "x",
            y: "y",
            dx: (line) => line.dx,
            text: "text",
            anchor: "start",
            fontSize: ANNOTATION_FONT_SIZE,
            fontWeight: 700,
            fill: theme.annotationColor,
          },
        ),
      ),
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
        ...annotationLineMarks,
        triangleMark,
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
        decorative(
          dot(
            prepared.sortedAnnotations.map((annotation) => ({
              id: `annotation-dot-${annotation.id}`,
              x: annotation.x,
              y: annotation.rowTop + DOT_RADIUS,
              colorValue: annotation.x,
            })),
            {
              id: "range-annotation-dots",
              x: "x",
              y: "y",
              color: "colorValue",
              key: "id",
              r: 2.5,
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
              anchor: ({ value }) =>
                value === tickValues[0]
                  ? "start"
                  : value === tickValues[tickValues.length - 1]
                    ? "end"
                    : "middle",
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
        offset: 0,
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
