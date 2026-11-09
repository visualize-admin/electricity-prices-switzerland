import { Box, Typography, useTheme } from "@mui/material";
import {
  type ChartMark,
  type ChartScene,
  type ChartSvgRenderer,
  type ChartValue,
  createMark,
  type InitializedMark,
  type MarkRenderContext,
  type MarkResolvedLayoutContext,
  type MarkScene,
  renderChartSvg,
  type RenderChartSvgOptions,
  type ResolvedMarkLayout,
  type SceneLabel,
  type SceneNode,
} from "@tanstack/charts";
import { scaleOrdinal } from "d3";

import { TooltipPlacement } from "src/components/charts-generic/interaction/tooltip";
import { TooltipCard } from "src/components/charts-generic/interaction/tooltip-box";
import { LegendSymbol } from "src/components/charts-generic/legends/color";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { getPalette } from "src/domain/helpers";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { useResizeObserver } from "src/lib/use-resize-observer";

import type { ReactNode } from "react";

/**
 * Shared plumbing for the TanStack charts. Charts own scales, marks and
 * interaction; this module owns the app-specific presentation seam:
 * measured width, theme tokens and the MUI tooltip card.
 */
export const useChartFrame = () => {
  const [ref, width] = useResizeObserver<HTMLDivElement>();
  const theme = useChartTheme();
  return { ref, width: Math.max(0, width), theme };
};

/**
 * Height is a product decision, not something the chart can infer. `chrome`
 * reserves fixed vertical space (axis titles, tick labels) and fixed
 * horizontal space (margins) so the *plot* keeps its aspect ratio instead of
 * the whole surface: `height = (width - horizontal) * aspectRatio + vertical`.
 */
export const getChartHeight = ({
  width,
  aspectRatio,
  minHeight = 160,
  maxHeight,
  chrome,
}: {
  width: number;
  aspectRatio: number;
  minHeight?: number;
  maxHeight?: number;
  chrome?: { horizontal?: number; vertical?: number };
}) => {
  const naturalHeight =
    Math.max(1, width - (chrome?.horizontal ?? 0)) * aspectRatio +
    (chrome?.vertical ?? 0);
  return Math.min(
    maxHeight ?? Number.POSITIVE_INFINITY,
    Math.max(minHeight, naturalHeight),
  );
};

const markClassName = (id: string) =>
  `ts-chart__mark ts-chart__mark--${id.replaceAll(/[^a-zA-Z0-9_-]+/g, "-")}`;

const mergeClassName = (existing: string | undefined, className: string) =>
  existing?.split(/\s+/).includes(className)
    ? existing
    : [className, existing].filter(Boolean).join(" ");

const tagSceneNode = (node: SceneNode, className: string): SceneNode => {
  const tagged = {
    ...node,
    className: mergeClassName(node.className, className),
  };
  if (tagged.kind !== "group") return tagged;
  return {
    ...tagged,
    children: tagged.children.map((child) => tagSceneNode(child, className)),
  };
};

const tagScene = (
  scene: MarkScene<unknown, ChartValue, ChartValue>,
  className: string,
): MarkScene<unknown, ChartValue, ChartValue> => ({
  ...scene,
  nodes: scene.nodes.map((node) => tagSceneNode(node, className)),
});

const axisClassName = (key: string) => {
  const channel = key.startsWith("x-")
    ? "x"
    : key.startsWith("y-")
      ? "y"
      : undefined;
  if (!channel) return undefined;
  if (key.startsWith(`${channel}-tick-label:`)) {
    return `ts-chart__axis-tick ts-chart__axis-tick--${channel}`;
  }
  if (key.startsWith(`${channel}-tick-rule:`)) {
    return `ts-chart__axis-tick-rule ts-chart__axis-tick-rule--${channel}`;
  }
  if (key === `${channel}-label`) {
    return `ts-chart__axis-label ts-chart__axis-label--${channel}`;
  }
  if (key === `${channel}-axis`) {
    return `ts-chart__axis-line ts-chart__axis-line--${channel}`;
  }
  if (key.startsWith(`${channel}-grid:`)) {
    return `ts-chart__grid-line ts-chart__grid-line--${channel}`;
  }
  return undefined;
};

const tagAxisNode = (node: SceneNode): SceneNode => {
  const className = axisClassName(node.key);
  const tagged = className
    ? { ...node, className: mergeClassName(node.className, className) }
    : node;
  if (tagged.kind !== "group") return tagged;
  return { ...tagged, children: tagged.children.map(tagAxisNode) };
};

/**
 * Default SVG renderer with stable classes on generated axis nodes. Built-in
 * axes have no className option, so this is the only hook design review tools
 * get on tick labels and grid lines.
 */
export const renderChartSvgTagged: ChartSvgRenderer = (
  scene: ChartScene,
  options: RenderChartSvgOptions,
) =>
  renderChartSvg(
    { ...scene, nodes: scene.nodes.map(tagAxisNode) },
    options,
  );

/**
 * Adds a stable class to every scene node emitted by a mark, named after the
 * mark id (e.g. `ts-chart__mark--median-label`). The class is the hook design
 * review tools and tests use to point at a specific mark instead of an
 * anonymous `<g>`/`<text>` in the SVG.
 */
export const tagMark = <
  TDatum,
  TX extends ChartValue,
  TY extends ChartValue,
  TXScale extends ChartValue,
  TYScale extends ChartValue,
  TXScaleId extends string,
  TYScaleId extends string,
>(
  mark: ChartMark<TDatum, TX, TY, TXScale, TYScale, TXScaleId, TYScaleId>,
): ChartMark<TDatum, TX, TY, TXScale, TYScale, TXScaleId, TYScaleId> => ({
  ...mark,
  initialize: (context) => {
    const initialized = mark.initialize(context) as
      | InitializedMark<TDatum, TX, TY>
      | (Omit<InitializedMark<TDatum, TX, TY>, "render"> & {
          render?: undefined;
          resolveLayout: (
            layoutContext: Parameters<
              NonNullable<InitializedMark<TDatum, TX, TY>["resolveLayout"]>
            >[0],
          ) => ResolvedMarkLayout<TDatum, TX, TY>;
        });
    const className = markClassName(initialized.id);

    if (initialized.render) {
      const render = initialized.render;
      return {
        ...initialized,
        render: (renderContext: MarkRenderContext) =>
          tagScene(
            render(renderContext) as MarkScene<unknown, ChartValue, ChartValue>,
            className,
          ),
      } as InitializedMark<TDatum, TX, TY>;
    }

    const resolveLayout = initialized.resolveLayout;
    return {
      ...initialized,
      resolveLayout: (layoutContext: MarkResolvedLayoutContext) => {
        const layout = resolveLayout(layoutContext);
        return layout.render
          ? {
              ...layout,
              render: (renderContext: MarkRenderContext) =>
                tagScene(
                  layout.render(
                    renderContext,
                  ) as MarkScene<unknown, ChartValue, ChartValue>,
                  className,
                ),
            }
          : layout;
      },
    } as unknown as InitializedMark<TDatum, TX, TY>;
  },
});

/** A horizontal guide that spans the whole chart surface, not just the plot. */
export const fullWidthRuleY = (
  data: readonly { id: string; y: ChartValue }[],
  options: {
    id: string;
    stroke: string;
    strokeOpacity?: number;
    strokeWidth?: number;
  },
) =>
  createMark<{ id: string; y: ChartValue }, never, ChartValue>(
    ({ markIndex }) => {
      const id = options.id ?? `full-width-rule-y-${markIndex}`;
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
                  const y = yScale.map(datum.y);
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
    },
  );

/**
 * Text with a white halo behind it, matching the hand-built annotation labels
 * (`paint-order: stroke fill`). TanStack labels have no stroke channel, so the
 * halo is painted by a second label underneath the filled text.
 */
export const haloLabelNodes = (
  label: SceneLabel,
  options: { fill: string; haloColor?: string; haloWidth?: number },
): SceneNode[] => [
  {
    ...label,
    key: `${label.key}:halo`,
    style: {
      fill: "none",
      stroke: options.haloColor ?? "#ffffff",
      strokeWidth: options.haloWidth ?? 3,
      lineJoin: "round" as const,
    },
  },
  {
    ...label,
    key: `${label.key}:fill`,
    style: { fill: options.fill },
  },
];

export type MedianAnnotationDatum = {
  id: string;
  /** Bold value and unit, matching the hand-built annotation label. */
  prefix: string;
  /** Normal-weight explanation after the value. */
  suffix: string;
  value: number;
};

/**
 * The hand-built median annotation is not plain text: a bold value/unit is
 * followed by a normal-weight label, with a dashed underline and a downward
 * arrow over the median rule. TanStack's text mark cannot mix weights in one
 * label, so this custom mark paints the two runs and the annotation chrome.
 */
export const medianAnnotation = (
  data: MedianAnnotationDatum[],
  options: {
    id: string;
    fontSize: number;
    fill: string;
    lineColor: string;
    underlineColor: string;
    haloColor?: string;
    haloWidth?: number;
  },
) =>
  createMark<MedianAnnotationDatum, ChartValue, ChartValue>(({ markIndex }) => {
    const id = options.id ?? `median-annotation-${markIndex}`;
    return {
      id,
      channels: {},
      render: ({ scales, chart }) => {
        const labels = data.flatMap((datum) => {
          const annotationX = 5;
          const annotationY = 8.5;
          const underlineY = annotationY + 4.5;
          const suffixX =
            annotationX +
            estimateTextWidth(datum.prefix, options.fontSize) +
            estimateTextWidth(" ", options.fontSize);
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
              y2: chart.y,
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
                stroke: options.haloColor ?? "#ffffff",
                strokeWidth: options.haloWidth ?? 3,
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

/** Stable color scale shared by marks, legends and tooltip rows. */
export const makeColorScale = ({
  domain,
  palette,
  overrides,
}: {
  domain: readonly string[];
  palette: string;
  overrides?: Record<string, string>;
}) => {
  const colors = getPalette(palette);
  return scaleOrdinal<string, string>()
    .domain([...domain])
    .range([
      ...domain.map(
        (value, index) =>
          overrides?.[value] ?? colors[index % Math.max(1, colors.length)],
      ),
    ]);
};

export type AnnotationTriangleDatum = {
  id: string;
  x: number;
  /** Top edge of the downward-pointing triangle, in chart coordinates. */
  y: number;
  color?: string;
  width?: number;
  height?: number;
};

/**
 * The hand-built annotation markers end in a small downward triangle. TanStack
 * has no triangle primitive, so this emits the same closed area path.
 */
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
        // `scales` is keyed by scale id, not by channel. Histograms bind the
        // annotation to the pixel scale (`yPixel`), so reading `scales.y`
        // would map through the count domain and place the triangle far
        // outside the chart.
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

export const ChartTooltipCard = ({
  title,
  titleColor,
  rows,
  placement = { x: "center", y: "top" },
  placementFromParent = false,
  footer,
}: {
  title?: string;
  /** Optional series swatch rendered next to the title (single-series tooltip). */
  titleColor?: string;
  rows: readonly TooltipRow[];
  placement?: TooltipPlacement;
  /**
   * Follow the placement chosen by the TanStack tooltip (`data-placement` on
   * its portal element) instead of the fixed card placement. Used by the line
   * charts, whose tooltip flips between the right and left side of the point.
   */
  placementFromParent?: boolean;
  footer?: ReactNode;
}) => {
  const paper = useTheme().palette.background.paper;
  return (
    <TooltipCard
      placement={placementFromParent ? { x: "center", y: "middle" } : placement}
      sx={
        placementFromParent
          ? {
              // The card placement above deliberately draws no triangle; the
              // TanStack tooltip owns the final side, so mirror its arrow.
              "&::before": { borderWidth: 0 },
              '[data-placement="right"] &::before': {
                left: "-8px",
                right: "unset",
                bottom: "unset",
                top: "calc(50% - 8px)",
                borderWidth: "8px 8px 8px 0",
                borderTopColor: "transparent",
                borderRightColor: paper,
                borderBottomColor: "transparent",
                borderLeftColor: "transparent",
              },
              '[data-placement="left"] &::before': {
                left: "100%",
                right: "unset",
                bottom: "unset",
                top: "calc(50% - 8px)",
                borderWidth: "8px 0 8px 8px",
                borderTopColor: "transparent",
                borderRightColor: "transparent",
                borderBottomColor: "transparent",
                borderLeftColor: paper,
              },
              '[data-placement="top"] &::before': {
                left: "calc(50% - 8px)",
                right: "unset",
                bottom: "-8px",
                top: "unset",
                borderWidth: "8px 8px 0 8px",
                borderTopColor: paper,
                borderRightColor: "transparent",
                borderBottomColor: "transparent",
                borderLeftColor: "transparent",
              },
              '[data-placement="bottom"] &::before': {
                left: "calc(50% - 8px)",
                right: "unset",
                bottom: "unset",
                top: "-8px",
                borderWidth: "0 8px 8px 8px",
                borderTopColor: "transparent",
                borderRightColor: "transparent",
                borderBottomColor: paper,
                borderLeftColor: "transparent",
              },
            }
          : undefined
      }
    >
      <Box display="flex" flexDirection="column" gap={0.25}>
        {title && (
          <Box alignItems="center" display="flex" gap="0.375rem">
            {titleColor && <LegendSymbol color={titleColor} symbol="square" />}
            <Typography variant="caption" fontWeight={700} display="block">
              {title}
            </Typography>
          </Box>
        )}
        {rows.map((row) => (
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
        {footer}
      </Box>
    </TooltipCard>
  );
};
