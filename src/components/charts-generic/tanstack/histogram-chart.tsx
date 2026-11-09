import { t } from "@lingui/macro";
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  link,
  rect,
  text,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import {
  ascending,
  bin as d3Bin,
  interpolateHsl,
  max,
  min,
  scaleLinear as scaleLinearD3,
} from "d3";
import { useMemo } from "react";

import { LEFT_MARGIN_OFFSET } from "src/components/charts-generic/constants";
import {
  getAnnotationSpaces,
  useFormatAxisNumber,
  useFormatDisplayNumber,
} from "src/domain/helpers";
import { estimateTextWidth, wrapText } from "src/lib/estimate-text-width";
import { chartPalette } from "src/themes/palette";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import {
  annotationTriangleMark,
  ChartTooltipCard,
  type TooltipRow,
  useChartFrame,
} from "./chart-shared";

export type HistogramAnnotation = {
  id: string;
  value: number;
  label: string;
  color?: string;
};

export type TanStackHistogramChartProps = {
  values: number[];
  ariaLabel: string;
  ariaDescription?: string;
  binCount?: number;
  medianValue?: number;
  medianLabel?: string;
  xAxisLabel?: string;
  xUnit?: string;
  yAxisLabel?: string;
  yAsPercentage?: boolean;
  xFormat?: (value: number) => string;
  yFormat?: (value: number) => string;
  annotations?: HistogramAnnotation[];
  aspectRatio?: number;
  minChartHeight?: number;
  minHeight?: number;
  idPrefix?: string;
};

type BinDatum = {
  id: string;
  x1: number;
  x2: number;
  count: number;
  label: string;
  colorValue: number;
};

type Point = ChartPoint<unknown, number, number>;

const ANNOTATION_FONT_SIZE = 12;
const ANNOTATION_LINE_HEIGHT = 18;
const TICK_MIN_HEIGHT = 50;

const binKey = (bin: BinDatum) => bin.id;

export const TanStackHistogramChart = ({
  values,
  ariaLabel,
  ariaDescription,
  medianValue,
  medianLabel,
  xAxisLabel,
  xUnit,
  yAxisLabel,
  yAsPercentage = false,
  xFormat,
  yFormat,
  annotations = [],
  aspectRatio = 0.3,
  minChartHeight = 250,
  idPrefix,
}: TanStackHistogramChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatDisplay = useFormatDisplayNumber();
  const formatX = xFormat ?? formatDisplay;
  const formatY = yFormat ?? formatAxis;
  const unit = xUnit ?? "";

  const prepared = useMemo(() => {
    const finite = values.filter((value) => Number.isFinite(value));
    const minValue = finite.length > 0 ? (min(finite) ?? 0) : 0;
    const maxValue = finite.length > 0 ? (max(finite) ?? 1) : 1;
    const domain: [number, number] =
      minValue === maxValue ? [0, Math.max(1, maxValue)] : [minValue, maxValue];

    const xScale = scaleLinearD3().domain(domain).nice();
    const totalCount = finite.length;
    const bins = d3Bin<number, number>()
      .value((value) => value)
      .domain(domain)
      .thresholds(xScale.ticks(25))(finite);

    const maxCount = max(bins, (bin) => bin.length) ?? 1;
    const maxPct = totalCount > 0 ? ((maxCount ?? 0) / totalCount) * 100 : 0;
    const yMax = yAsPercentage
      ? Math.max(5, Math.ceil(maxPct / 5) * 5)
      : Math.max(1, maxCount);

    const data: BinDatum[] = bins.flatMap((bin, index) => {
      if (bin.x0 == null || bin.x1 == null) return [];
      return [
        {
          id: `bin-${index}-${bin.x0}`,
          x1: bin.x0,
          x2: bin.x1,
          count: yAsPercentage
            ? totalCount > 0
              ? (bin.length / totalCount) * 100
              : 0
            : bin.length,
          label: `${bin.x0}-${bin.x1}`,
          colorValue: bin.x0 + (bin.x1 - bin.x0) / 2,
        },
      ];
    });

    const left = Math.max(
      estimateTextWidth(formatAxis(0), ANNOTATION_FONT_SIZE),
      estimateTextWidth(formatAxis(yMax), ANNOTATION_FONT_SIZE),
    );
    const chartWidth = Math.max(0, width - (left + LEFT_MARGIN_OFFSET) - 40);
    const chartHeight = Math.max(chartWidth * aspectRatio, minChartHeight);
    // The chart library overwrites the range, but the 1px bar insets below are
    // computed in data space from the same pixel range.
    xScale.range([0, chartWidth]);

    const colorDomain =
      medianValue != null
        ? [
            minValue,
            medianValue - medianValue * 0.1,
            medianValue,
            medianValue + medianValue * 0.1,
            maxValue,
          ]
        : xScale.ticks(5);
    const colorScale = scaleLinearD3<string>()
      .domain(colorDomain)
      .range(chartPalette.diverging.GreenToOrange)
      .interpolate(interpolateHsl);

    const annotationSpaces = getAnnotationSpaces({
      annotation: annotations as unknown as {
        [x: string]: string | number | boolean;
      }[],
      getX: (datum) => Number(datum.value),
      getLabel: (datum) => String(datum.label ?? ""),
      format: formatX,
      width,
      annotationFontSize: ANNOTATION_FONT_SIZE,
    });
    const annotationSpace =
      annotationSpaces[annotationSpaces.length - 1].height || 0;
    const top = annotationSpace + 36;
    const bottom = 100;

    const marginLeft = left + LEFT_MARGIN_OFFSET;
    const pixelInset = (value: number) => xScale.invert(xScale(value) + 1);
    const pixelInsetEnd = (value: number) => xScale.invert(xScale(value) - 1);
    const bars = data.map((datum) => ({
      ...datum,
      barX1: pixelInset(datum.x1),
      barX2: pixelInsetEnd(datum.x2),
    }));
    // The D3 interaction layer used a full-height invisible rectangle per bin
    // so the tooltip also appears when the pointer is above the bar.
    const hitBars = bars.map((bar) => ({
      ...bar,
      x1: bar.x1,
      x2: bar.x2,
      y1: 0,
      y2: chartHeight,
    }));

    const sortedAnnotations = [...annotations]
      .filter((annotation) => Number.isFinite(annotation.value))
      .sort((a, b) => ascending(a.value, b.value))
      .map((annotation, index) => {
        const spaces = annotationSpaces[index + 1] ?? {
          height: annotationSpace,
          nbOfLines: 1,
        };
        const labelY = spaces.height - 20;
        const lineYGlobal = labelY + ANNOTATION_FONT_SIZE * spaces.nbOfLines;
        const full = `${formatX(annotation.value)} ${unit} ${annotation.label}`;
        const lines = wrapText(full, width, ANNOTATION_FONT_SIZE);
        return {
          ...annotation,
          labelY,
          lineY: lineYGlobal - top,
          lines,
          nbOfLines: spaces.nbOfLines,
        };
      });

    const annotationTextLines = sortedAnnotations.flatMap((annotation) => {
      const prefix = `${formatX(annotation.value)} ${unit}`;
      return annotation.lines.flatMap((line, index) => {
        const y = annotation.labelY - top - 4 + index * ANNOTATION_LINE_HEIGHT;
        if (index === 0 && line.startsWith(prefix)) {
          const rest = line.slice(prefix.length);
          return [
            {
              id: `${annotation.id}-prefix`,
              x: xScale.domain()[0],
              dx: 5 - marginLeft,
              y,
              text: prefix,
              bold: true,
            },
            ...(rest
              ? [
                  {
                    id: `${annotation.id}-rest`,
                    x: xScale.domain()[0],
                    dx:
                      5 -
                      marginLeft +
                      estimateTextWidth(prefix, ANNOTATION_FONT_SIZE),
                    y,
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
            x: xScale.domain()[0],
            dx: 5 - marginLeft,
            y,
            text: line,
            bold: false,
          },
        ];
      });
    });

    return {
      finite,
      domain,
      xScale,
      bins: data,
      bars,
      hitBars,
      yMax,
      totalCount,
      left: marginLeft,
      chartWidth,
      chartHeight,
      top,
      bottom,
      colorDomain,
      colorScale,
      annotationSpace,
      sortedAnnotations,
      annotationTextLines,
    };
  }, [
    values,
    yAsPercentage,
    aspectRatio,
    minChartHeight,
    width,
    medianValue,
    annotations,
    unit,
    formatAxis,
    formatX,
  ]);

  const definition = useMemo(() => {
    const yScale = scaleLinearD3().domain([0, prepared.yMax]);
    // Pixel-positioned marks (labels, rules, annotations) are outside the
    // count domain, so they use an identity y scale instead.
    const yPixelScale = scaleLinearD3().domain([prepared.chartHeight, 0]);
    const yTickCount = Math.max(
      Math.min(Math.round(prepared.chartHeight / TICK_MIN_HEIGHT), 4),
      2,
    );
    const yTickFormat = (value: number) =>
      yAsPercentage ? `${value}%` : formatY(value);
    // The D3 chart put the median block at the bottom of the 100px label area
    // (50% of it), below the min/max labels (10% of it).
    const minMaxLabelY = prepared.chartHeight + 16;
    const medianLabelY = prepared.chartHeight + 56;
    const medianLineY = prepared.chartHeight + 50;
    const minX = prepared.domain[0];
    const maxX = prepared.domain[1];
    const minLabel = t({ id: "histogram.min", message: "Min" });
    const maxLabel = t({ id: "histogram.max", message: "Max" });

    return defineChart({
      marks: [
        ...(medianValue != null && Number.isFinite(medianValue)
          ? [
              decorative(
                text(
                  [
                    {
                      id: "median-value",
                      x: medianValue,
                      y: medianLabelY,
                      text: `${formatX(medianValue)} ${unit}`,
                    },
                  ],
                  {
                    id: "histogram-median-value",
                    key: "id",
                    x: "x",
                    y: "y",
                    yScale: "yPixel",
                    text: "text",
                    anchor: "middle",
                    fontSize: theme.labelFontSize,
                    fontWeight: 700,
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
                            id: "median-name",
                            x: medianValue,
                            y: medianLabelY + 16.8,
                            text: medianLabel,
                          },
                        ],
                        {
                          id: "histogram-median-name",
                          key: "id",
                          x: "x",
                          y: "y",
                          yScale: "yPixel",
                          text: "text",
                          anchor: "middle",
                          fontSize: theme.labelFontSize,
                          fontWeight: 700,
                          fill: theme.labelColor,
                        },
                      ),
                    ),
                  ]
                : []),
            ]
          : []),
        decorative(
          text(
            [
              {
                id: "min-value",
                x: minX,
                y: minMaxLabelY,
                text: `${formatX(minX)} ${unit}`,
              },
            ],
            {
              id: "histogram-min-value",
              key: "id",
              x: "x",
              y: "y",
              yScale: "yPixel",
              text: "text",
              anchor: "start",
              fontSize: theme.labelFontSize,
              fill: theme.domainColor,
            },
          ),
        ),
        decorative(
          text(
            [
              {
                id: "min-label",
                x: minX,
                y: minMaxLabelY + 18.8,
                text: minLabel,
              },
            ],
            {
              id: "histogram-min-label",
              key: "id",
              x: "x",
              y: "y",
              yScale: "yPixel",
              text: "text",
              anchor: "start",
              fontSize: theme.labelFontSize,
              fill: theme.labelColor,
            },
          ),
        ),
        decorative(
          text(
            [
              {
                id: "max-value",
                x: maxX,
                y: minMaxLabelY,
                text: `${formatX(maxX)} ${unit}`,
              },
            ],
            {
              id: "histogram-max-value",
              key: "id",
              x: "x",
              y: "y",
              yScale: "yPixel",
              text: "text",
              anchor: "end",
              fontSize: theme.labelFontSize,
              fill: theme.domainColor,
            },
          ),
        ),
        decorative(
          text(
            [
              {
                id: "max-label",
                x: maxX,
                y: minMaxLabelY + 18.8,
                text: maxLabel,
              },
            ],
            {
              id: "histogram-max-label",
              key: "id",
              x: "x",
              y: "y",
              yScale: "yPixel",
              text: "text",
              anchor: "end",
              fontSize: theme.labelFontSize,
              fill: theme.labelColor,
            },
          ),
        ),
        ...prepared.annotationTextLines
          .filter((line) => !line.bold)
          .map((line) =>
            decorative(
              text([line], {
                id: `histogram-annotation-${line.id}`,
                key: "id",
                x: "x",
                y: "y",
                yScale: "yPixel",
                dx: (line) => line.dx,
                text: "text",
                anchor: "start",
                fontSize: ANNOTATION_FONT_SIZE,
                fill: theme.annotationColor,
              }),
            ),
          ),
        ...prepared.annotationTextLines
          .filter((line) => line.bold)
          .map((line) =>
            decorative(
              text([line], {
                id: `histogram-annotation-bold-${line.id}`,
                key: "id",
                x: "x",
                y: "y",
                yScale: "yPixel",
                dx: (line) => line.dx,
                text: "text",
                anchor: "start",
                fontSize: ANNOTATION_FONT_SIZE,
                fontWeight: 700,
                fill: theme.annotationColor,
              }),
            ),
          ),
        ...prepared.sortedAnnotations.map((annotation) =>
          decorative(
            link([annotation], {
              id: `histogram-annotation-line-${annotation.id}`,
              key: (datum) => datum.id,
              x1: () => annotation.value,
              x2: () => annotation.value,
              y1: () => annotation.lineY,
              y2: () => prepared.chartHeight,
              yScale: "yPixel",
              stroke: theme.annotationLineColor,
              strokeWidth: 1,
            }),
          ),
        ),
        ...prepared.sortedAnnotations.map((annotation) =>
          decorative(
            link([annotation], {
              id: `histogram-annotation-underline-${annotation.id}`,
              key: (datum) => datum.id,
              x1: () => prepared.xScale.invert(-prepared.left),
              x2: () => annotation.value,
              y1: () => annotation.lineY + 0.5,
              y2: () => annotation.lineY + 0.5,
              yScale: "yPixel",
              stroke: theme.annotationLabelUnderlineColor,
              strokeDasharray: "2 4",
              strokeWidth: 1,
            }),
          ),
        ),
        annotationTriangleMark(
          prepared.sortedAnnotations.map((annotation) => ({
            id: annotation.id,
            x: annotation.value,
            y: annotation.lineY,
            color: theme.annotationColor,
          })),
          "yPixel",
        ),
        decorative(
          rect(prepared.bars, {
            id: "histogram-bars",
            x1: "barX1",
            x2: "barX2",
            y1: () => 0,
            y2: "count",
            color: "colorValue",
            key: binKey,
            inset: 0,
          }),
        ),
        // The dashed median rule must paint over the bars, as it did in the
        // hand-built chart.
        ...(medianValue != null && Number.isFinite(medianValue)
          ? [
              decorative(
                link(
                  [
                    {
                      id: "median-rule",
                      x1: medianValue,
                      x2: medianValue,
                      y1: medianLineY,
                      y2: 0,
                    },
                  ],
                  {
                    id: "histogram-median-rule",
                    key: "id",
                    x1: "x1",
                    x2: "x2",
                    y1: "y1",
                    y2: "y2",
                    yScale: "yPixel",
                    stroke: theme.domainColor,
                    strokeDasharray: "4 2",
                    strokeWidth: 1,
                  },
                ),
              ),
            ]
          : []),
        rect(prepared.hitBars, {
          id: "histogram-hit",
          x1: "x1",
          x2: "x2",
          y1: "y1",
          y2: "y2",
          yScale: "yPixel",
          key: (bin) => `hit-${bin.id}`,
          fill: "transparent",
          fillOpacity: 0,
          inset: 0,
        }),
        decorative(
          text(
            [
              {
                id: "y-axis-label",
                x: prepared.xScale.domain()[0],
                y: 0,
                text: yAxisLabel ?? "",
              },
            ],
            {
              id: "histogram-y-axis-label",
              key: "id",
              x: "x",
              y: "y",
              yScale: "yPixel",
              dx: -prepared.left,
              dy: -24,
              text: "text",
              anchor: "start",
              fontSize: theme.labelFontSize,
              fill: theme.axisLabelColor,
            },
          ),
        ),
      ],
      scales: {
        x: {
          scale: prepared.xScale,
          nice: false,
          axis: {
            line: { stroke: theme.domainColor, strokeOpacity: 1 },
            ticks: false,
            label: xAxisLabel
              ? {
                  text: xAxisLabel,
                  fontSize: theme.labelFontSize,
                  fill: theme.labelColor,
                }
              : undefined,
          },
        },
        yPixel: {
          scale: yPixelScale,
          channel: "y",
          axis: false,
          grid: false,
        },
        y: {
          scale: yScale,
          nice: false,
          grid: {
            stroke: theme.gridColor,
            strokeOpacity: 1,
            strokeWidth: 1,
          },
          axis: {
            line: false,
            ticks: {
              count: yTickCount,
              format: yTickFormat,
              size: 0,
              padding: 6,
            },
            tickLabels: {
              fontSize: theme.labelFontSize,
              opacity: 1,
            },
          },
        },
      },
      color: {
        domain: prepared.colorDomain,
        scale: prepared.colorScale,
      },
      margin: {
        top: prepared.top,
        right: 40,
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
        placement: "top",
        anchor: (points, context) => {
          const point = points[0];
          if (!point) return null;
          const datum = point.datum as BinDatum;
          return {
            x: context.scales.x.map((datum.x1 + datum.x2) / 2),
            y: context.scales.y.map(datum.count),
          };
        },
        content: (points: readonly Point[]): ChartTooltipContent => {
          const point = points[0];
          if (!point) return { rows: [] };
          const datum = point.datum as BinDatum;
          return {
            rows: [
              {
                label: `${datum.label}${unit ? ` ${unit}` : ""}`,
                value: "",
                color: prepared.colorScale(datum.colorValue),
                active: true,
              },
              {
                label: `${yAxisLabel ?? ""}: ${
                  yAsPercentage
                    ? `${datum.count.toFixed(1)}%`
                    : String(datum.count)
                }`,
                value: "",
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
    xAxisLabel,
    yAxisLabel,
    yAsPercentage,
    unit,
    formatX,
    formatY,
    theme,
  ]);

  const height = prepared.top + prepared.chartHeight + prepared.bottom;

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && prepared.bins.length > 0 && (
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
            />
          )}
        />
      )}
    </div>
  );
};
