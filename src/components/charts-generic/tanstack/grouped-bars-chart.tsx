import { t } from "@lingui/macro";
import {
  type ChartPoint,
  type ChartTooltipContent,
  defineChart,
  rect,
  text,
} from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { tooltip } from "@tanstack/charts/tooltip";
import { portal } from "@tanstack/charts/tooltip/portal";
import { ascending, descending, max, scaleLinear as scaleLinearD3 } from "d3";
import { useMemo } from "react";

import {
  BAR_HEIGHT,
  BAR_PADDING,
  LABEL_PADDING,
} from "src/components/charts-generic/constants";
import {
  getOpacityRanges,
  getPalette,
  useFormatAxisNumber,
} from "src/domain/helpers";
import { estimateTextWidth, wrapText } from "src/lib/estimate-text-width";
import { CHART_TOOLTIP_CLASS } from "src/themes/tooltip";

import { ChartTooltipCard, TooltipRow, useChartFrame } from "./chart-shared";

export type GroupedBarRow = {
  id: string;
  label: string;
  value: number;
  colorLabel: string;
  color?: string;
  period?: string;
  entityLabel?: string;
  min?: number | null;
  max?: number | null;
  active?: boolean;
  /** Expanded municipality rows are a single label with no bar. */
  expanded?: boolean;
};

export type TanStackGroupedBarsChartProps = {
  rows: GroupedBarRow[];
  /** The D3 chart drew the price-component title inside its top margin. */
  title?: string;
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  xFormat?: (value: number) => string;
  xTickFormat?: (value: number) => string;
  colorDomain: string[];
  opacityDomain?: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  /**
   * The hand-built card used one extent across all price components for every
   * panel. Pass it here to keep the bar geometry identical.
   */
  xDomain?: [number, number];
  minHeight?: number;
  rowHeight?: number;
  idPrefix?: string;
  /** The D3 price-component chart did not have a tooltip. */
  showTooltip?: boolean;
};

type Point = ChartPoint<GroupedBarRow, number, number>;

type LabelLine = {
  id: string;
  y: number;
  dx: number;
  text: string;
  bold?: boolean;
};

type PositionedRow = GroupedBarRow & {
  top: number;
  opacity: number;
};

const RIGHT_MARGIN = 40;
const TOP_MARGIN = 50;
const BOTTOM_MARGIN = 10;
const EXPANDED_HEIGHT = 14;

const rowKey = (row: GroupedBarRow) => row.id;

/**
 * Reproduces the layout of the hand-built grouped bars: labels (wrapped above
 * each bar) and 24px bars with the same row heights, spacing and sort order.
 */
export const TanStackGroupedBarsChart = ({
  rows,
  title,
  ariaLabel,
  ariaDescription,
  xAxisLabel,
  xFormat,
  colorDomain,
  opacityDomain = [],
  colorMapping,
  palette = "elcom",
  xDomain,
  minHeight = 0,
  idPrefix,
  showTooltip = false,
}: TanStackGroupedBarsChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatX = xFormat ?? formatAxis;
  const labelFontSize = theme.labelFontSize;
  const labelLineHeight = labelFontSize + 2;
  const chartWidth = Math.max(0, width - RIGHT_MARGIN);
  const barFullHeight = BAR_HEIGHT + BAR_PADDING + LABEL_PADDING;

  const prepared = useMemo(() => {
    // The hand-built chart sorts the data, then reverses the labelled rows so
    // the first sorted row paints at the bottom.
    const sorted = [...rows].sort(
      (a, b) =>
        ascending(b.active === true, a.active === true) ||
        ascending(a.colorLabel, b.colorLabel) ||
        descending(a.period ?? "", b.period ?? "") ||
        descending(a.value, b.value),
    );
    const displayRows = sorted.slice().reverse();

    const opacityDomainSorted = [...opacityDomain].sort((a, b) =>
      descending(a, b),
    );
    const opacityScale = (period: string | undefined) => {
      const index = opacityDomainSorted.indexOf(period ?? "");
      if (index < 0) return 1;
      const ranges = getOpacityRanges(opacityDomainSorted.length);
      return ranges[index] ?? 1;
    };

    const wrapWidth = Math.max(0, chartWidth);
    const labelLines: LabelLine[] = [];
    const positioned: PositionedRow[] = [];
    let cursor = 0;

    displayRows.forEach((row, index) => {
      const expanded = row.expanded ?? row.id.includes("expanded");
      const isMainRow = !expanded;
      const dynamicText =
        isMainRow && row.min != null
          ? `(${formatX(row.min)} - ${formatX(row.max as number)}, ${t({
              id: "dynamic.tariff",
              message: "dynamic",
            })})`
          : "";
      const prefix = isMainRow
        ? [formatX(row.value), xAxisLabel, dynamicText]
            .filter((value) => value != null && value !== "")
            .join(" ")
        : "";
      const lead =
        isMainRow && opacityDomainSorted.length > 1
          ? `${row.period ?? ""}: `
          : "";
      const full = prefix ? `${lead}${prefix}, ${row.label}` : row.label;
      const lines = wrapText(full, wrapWidth, labelFontSize);
      const height = isMainRow ? barFullHeight : EXPANDED_HEIGHT;
      const marginTop =
        (isMainRow && index !== 0 ? 16 : 0) +
        Math.max(0, lines.length - 1) * labelLineHeight;
      const top = cursor + marginTop;
      const extra = Math.max(0, lines.length - 1) * labelLineHeight;

      lines.forEach((line, lineIndex) => {
        const lineY =
          TOP_MARGIN + top - LABEL_PADDING + labelFontSize / 2 - extra;
        const y = lineIndex === 0 ? lineY : lineY + lineIndex * labelLineHeight;
        const startsWithPrefix =
          lineIndex === 0 &&
          prefix !== "" &&
          line.startsWith(`${lead}${prefix}`);

        if (startsWithPrefix) {
          let dx = 0;
          if (lead !== "") {
            labelLines.push({
              id: `${row.id}-lead`,
              y,
              dx,
              text: lead,
            });
            dx += estimateTextWidth(lead, labelFontSize);
          }
          labelLines.push({
            id: `${row.id}-prefix`,
            y,
            dx,
            text: prefix,
            bold: true,
          });
          const rest = line.slice((lead + prefix).length);
          if (rest !== "") {
            labelLines.push({
              id: `${row.id}-rest-${lineIndex}`,
              y,
              dx: dx + estimateTextWidth(prefix, labelFontSize),
              text: rest,
            });
          }
        } else {
          labelLines.push({
            id: `${row.id}-line-${lineIndex}`,
            y,
            dx: 0,
            text: line,
          });
        }
      });

      positioned.push({
        ...row,
        expanded,
        top: TOP_MARGIN + top,
        opacity: isMainRow ? opacityScale(row.period) : 1,
      });
      cursor = top + height;
    });

    const chartHeight = Math.max(
      minHeight,
      TOP_MARGIN + cursor + BOTTOM_MARGIN,
    );
    const xMax = Math.max(1, max(rows, (row) => row.value) ?? 1);
    const resolvedXDomain: [number, number] = xDomain ?? [0, xMax];

    return {
      labelLines,
      rows: positioned,
      chartHeight,
      xDomain: resolvedXDomain,
    };
  }, [
    rows,
    opacityDomain,
    xAxisLabel,
    chartWidth,
    formatX,
    labelFontSize,
    labelLineHeight,
    barFullHeight,
    minHeight,
    xDomain,
  ]);

  const definition = useMemo(() => {
    const xScale = scaleLinearD3().domain(prepared.xDomain).nice();
    // An identity y scale: row tops are already in pixels, like the D3 layout.
    const yScale = scaleLinearD3().domain([prepared.chartHeight, 0]);
    const paletteColors = getPalette(palette);
    const colors = colorDomain.map(
      (value, index) =>
        colorMapping?.[value] ??
        paletteColors[index % Math.max(1, paletteColors.length)],
    );

    const barsByOpacity = new Map<number, PositionedRow[]>();
    for (const row of prepared.rows) {
      if (row.expanded) continue;
      const key = row.opacity;
      const bucket = barsByOpacity.get(key);
      if (bucket) bucket.push(row);
      else barsByOpacity.set(key, [row]);
    }

    const barMarks = [...barsByOpacity.entries()].map(
      ([opacity, bucket], index) =>
        rect(bucket, {
          id: `grouped-bars-${index}`,
          x1: () => 0,
          x2: (row: PositionedRow) => Math.max(0, row.value),
          y1: "top",
          y2: (row: PositionedRow) => row.top + BAR_HEIGHT,
          color: "colorLabel",
          key: rowKey,
          fillOpacity: opacity,
          stroke: theme.markBorderColor,
          strokeWidth: 1,
          inset: 0,
        }),
    );

    const normalLines = prepared.labelLines.filter(
      (line) => !("bold" in line && line.bold),
    );
    const boldLines = prepared.labelLines.filter(
      (line) => "bold" in line && line.bold,
    );

    const titleMark =
      title == null
        ? []
        : [
            decorative(
              text([{ id: "chart-title", x: 0, y: 12, text: title }], {
                id: "grouped-bars-title",
                key: "id",
                x: "x",
                y: "y",
                text: "text",
                anchor: "start",
                fontSize: theme.axisLabelFontSize,
                fontWeight: theme.axisLabelFontWeight,
                fill: theme.axisLabelColor,
              }),
            ),
          ];

    return defineChart({
      marks: [
        ...titleMark,
        ...barMarks,
        decorative(
          text(normalLines, {
            id: "row-label-lines",
            key: (line) => line.id,
            x: () => 0,
            y: "y",
            dx: (line) => line.dx,
            text: "text",
            anchor: "start",
            fontSize: labelFontSize,
            fill: "black",
          }),
        ),
        decorative(
          text(boldLines, {
            id: "row-label-prefix",
            key: (line) => line.id,
            x: () => 0,
            y: "y",
            dx: (line) => line.dx,
            text: "text",
            anchor: "start",
            fontSize: labelFontSize,
            fontWeight: 700,
            fill: "black",
          }),
        ),
      ],
      scales: {
        x: {
          scale: xScale,
          axis: false,
          grid: false,
        },
        y: {
          scale: yScale,
          axis: false,
          grid: false,
        },
      },
      color: {
        domain: colorDomain,
        range: colors,
      },
      margin: {
        left: 0,
        right: RIGHT_MARGIN,
        top: 0,
        bottom: 0,
      },
      guides: false,
      ...(showTooltip
        ? {
            focus: "group-y" as const,
            keyboard: true,
            maxFocusDistance: 48,
            tooltip: {
              use: tooltip,
              className: CHART_TOOLTIP_CLASS,
              portal,
              placement: "top" as const,
              content: (points: readonly Point[]): ChartTooltipContent => {
                const primary = points[0];
                if (!primary) return { rows: [] };
                const datum = primary.datum;
                const range =
                  datum.min != null && datum.max != null
                    ? ` (${formatX(datum.min)}–${formatX(datum.max)}, dynamic)`
                    : "";
                const tooltipRows: TooltipRow[] = [
                  {
                    label: datum.entityLabel ?? datum.label,
                    value: `${formatX(datum.value)}${range}`,
                    color: primary.color,
                    symbol: "square",
                  },
                ];
                return {
                  title: datum.label,
                  rows: tooltipRows,
                };
              },
            },
          }
        : { pointer: false, keyboard: false }),
      svgAnimation: {
        duration: 300,
        easing: "ease-in-out",
        respectReducedMotion: true,
      },
      theme: {
        foreground: theme.domainColor,
        muted: theme.labelColor,
        grid: theme.gridColor,
      },
    });
  }, [
    prepared,
    colorDomain,
    colorMapping,
    palette,
    theme,
    labelFontSize,
    formatX,
    showTooltip,
    title,
  ]);

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && rows.length > 0 && (
        <Chart
          definition={definition}
          width={width}
          height={prepared.chartHeight}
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
