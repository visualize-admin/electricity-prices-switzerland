import { t } from "@lingui/macro";
import { defineChart, rect } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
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
import { wrapText } from "src/lib/estimate-text-width";

import { type TextLine, textLines, useChartFrame } from "./chart-shared";

export type GroupedBarRow = {
  id: string;
  label: string;
  value: number;
  colorLabel: string;
  period?: string;
  min?: number | null;
  max?: number | null;
  active?: boolean;
  /** "Show individual municipalities": a label without a bar. */
  expanded?: boolean;
};

type TanStackGroupedBarsChartProps = {
  rows: GroupedBarRow[];
  title?: string;
  ariaLabel: string;
  ariaDescription?: string;
  xAxisLabel?: string;
  xFormat?: (value: number) => string;
  colorDomain: string[];
  opacityDomain?: string[];
  colorMapping?: Record<string, string>;
  palette?: string;
  /** One extent for all price components, so their bars share a scale. */
  xDomain?: [number, number];
  idPrefix?: string;
};

type PositionedRow = GroupedBarRow & { top: number; opacity: number };

const RIGHT_MARGIN = 40;
const TOP_MARGIN = 50;
const BOTTOM_MARGIN = 10;
const EXPANDED_ROW_HEIGHT = 14;
const ROW_GAP = 16;

const byOrder = (a: string | boolean, b: string | boolean) =>
  a < b ? -1 : a > b ? 1 : 0;

// The D3 order: selected operator first, then by name, newest period, value.
const compareRows = (a: GroupedBarRow, b: GroupedBarRow) =>
  byOrder(b.active === true, a.active === true) ||
  byOrder(a.colorLabel, b.colorLabel) ||
  byOrder(b.period ?? "", a.period ?? "") ||
  b.value - a.value;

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
  idPrefix,
}: TanStackGroupedBarsChartProps) => {
  const { ref, width, theme } = useChartFrame();
  const formatAxis = useFormatAxisNumber();
  const formatX = xFormat ?? formatAxis;
  const fontSize = theme.labelFontSize;
  const lineHeight = fontSize + 2;
  const chartWidth = Math.max(0, width - RIGHT_MARGIN);

  const layout = useMemo(() => {
    const periods = [...opacityDomain].sort((a, b) => byOrder(b, a));
    const opacities = getOpacityRanges(periods.length);
    const labelLines: TextLine[] = [];
    const positioned: PositionedRow[] = [];
    let cursor = TOP_MARGIN;

    [...rows].sort(compareRows).forEach((row, index) => {
      const isMainRow = !row.expanded;
      const dynamicText =
        isMainRow && row.min != null && row.max != null
          ? `(min. ${formatX(row.min)} – max. ${formatX(row.max)}, ${t({
              id: "dynamic.tariff",
              message: "dynamic",
            })})`
          : "";
      const prefix = isMainRow
        ? [formatX(row.value), xAxisLabel, dynamicText]
            .filter(Boolean)
            .join(" ")
        : "";
      const lead = isMainRow && periods.length > 1 ? `${row.period}: ` : "";
      const lines = wrapText(
        prefix ? `${lead}${prefix}, ${row.label}` : row.label,
        chartWidth,
        fontSize,
      );
      const extraLines = (lines.length - 1) * lineHeight;
      const top =
        cursor + (isMainRow && index !== 0 ? ROW_GAP : 0) + extraLines;
      const firstLineY = top - LABEL_PADDING + fontSize / 2 - extraLines;

      lines.forEach((line, lineIndex) => {
        const hasPrefix =
          lineIndex === 0 && prefix !== "" && line.startsWith(lead + prefix);
        labelLines.push({
          id: `${row.id}-${lineIndex}`,
          x: 0,
          y: firstLineY + lineIndex * lineHeight,
          fontSize,
          fill: "black",
          runs: hasPrefix
            ? [
                { text: lead },
                { text: prefix, fontWeight: 700 },
                { text: line.slice((lead + prefix).length) },
              ]
            : [{ text: line }],
        });
      });

      positioned.push({
        ...row,
        top,
        opacity: opacities[periods.indexOf(row.period ?? "")] ?? 1,
      });
      cursor =
        top +
        (isMainRow
          ? BAR_HEIGHT + BAR_PADDING + LABEL_PADDING
          : EXPANDED_ROW_HEIGHT);
    });

    return {
      labelLines,
      rows: positioned,
      height: cursor + BOTTOM_MARGIN,
    };
  }, [
    rows,
    opacityDomain,
    xAxisLabel,
    chartWidth,
    formatX,
    fontSize,
    lineHeight,
  ]);

  const definition = useMemo(() => {
    const xMax = Math.max(1, ...rows.map((row) => row.value));
    const paletteColors = getPalette(palette);
    const barsByOpacity = new Map<number, PositionedRow[]>();
    for (const row of layout.rows) {
      if (row.expanded) continue;
      barsByOpacity.set(row.opacity, [
        ...(barsByOpacity.get(row.opacity) ?? []),
        row,
      ]);
    }

    return defineChart({
      marks: [
        // TanStack has no per-row fill opacity, so each period is its own mark.
        ...[...barsByOpacity].map(([opacity, bars], index) =>
          rect(bars, {
            id: `grouped-bars-${index}`,
            x1: () => 0,
            x2: (row) => Math.max(0, row.value),
            y1: "top",
            y2: (row) => row.top + BAR_HEIGHT,
            color: "colorLabel",
            key: (row) => row.id,
            fillOpacity: opacity,
            stroke: theme.markBorderColor,
            strokeWidth: 1,
            inset: 0,
          }),
        ),
        decorative(
          textLines("grouped-bars-labels", [
            ...(title
              ? [
                  {
                    id: "title",
                    x: 0,
                    y: TOP_MARGIN - LABEL_PADDING - theme.axisLabelFontSize,
                    fontSize: theme.axisLabelFontSize,
                    fill: theme.axisLabelColor,
                    runs: [
                      { text: title, fontWeight: theme.axisLabelFontWeight },
                    ],
                  },
                ]
              : []),
            ...layout.labelLines,
          ]),
        ),
      ],
      scales: {
        x: {
          scale: scaleLinear()
            .domain(xDomain ?? [0, xMax])
            .nice(),
          axis: false,
          grid: false,
        },
        // Row positions are already in pixels, like the D3 layout.
        y: {
          scale: scaleLinear().domain([layout.height, 0]),
          axis: false,
          grid: false,
        },
      },
      color: {
        domain: colorDomain,
        range: colorDomain.map(
          (value, index) =>
            colorMapping?.[value] ??
            paletteColors[index % paletteColors.length],
        ),
      },
      margin: { left: 0, right: RIGHT_MARGIN, top: 0, bottom: 0 },
      guides: false,
      pointer: false,
      keyboard: false,
      svgAnimation: {
        duration: 300,
        easing: "ease-in-out",
        respectReducedMotion: true,
      },
    });
  }, [layout, rows, xDomain, colorDomain, colorMapping, palette, theme, title]);

  return (
    <div ref={ref} style={{ width: "100%", fontFamily: theme.fontFamily }}>
      {width > 1 && rows.length > 0 && (
        <Chart
          definition={definition}
          width={width}
          height={layout.height}
          idPrefix={idPrefix}
          ariaLabel={ariaLabel}
          ariaDescription={ariaDescription}
        />
      )}
    </div>
  );
};
