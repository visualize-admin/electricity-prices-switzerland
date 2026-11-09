import {
  createMark,
  type ChartPoint,
  type SceneGroup,
  type SceneRect,
} from "@tanstack/charts";

export type TopAnchoredRectOptions<TDatum> = {
  key: (datum: TDatum) => string;
  x: (datum: TDatum) => number;
  x1: (datum: TDatum) => number;
  x2: (datum: TDatum) => number;
  y1: (datum: TDatum) => number;
  y2: (datum: TDatum) => number;
  fill: string;
  inset?: number;
};

/**
 * Paints the same rectangles as the built-in `rect` mark, but attaches the
 * interaction point to the **top edge** of the rectangle instead of its centre.
 *
 * The built-in mark hardcodes `y: top + height / 2` on its interaction point,
 * and the tooltip anchor can only read resolved scene pixels. Emitting the
 * point ourselves keeps the tooltip on the bar top without reconstructing the
 * y scale or layout in the chart component.
 */
export function topAnchoredRect<TDatum>(
  rows: readonly TDatum[],
  options: TopAnchoredRectOptions<TDatum>
) {
  const { key, x, x1, x2, y1, y2, fill, inset = 0.5 } = options;
  const x1Values = rows.map(x1);
  const x2Values = rows.map(x2);
  const y1Values = rows.map(y1);
  const y2Values = rows.map(y2);

  return createMark<TDatum, number, number>(({ markIndex }) => {
    const id = `top-anchored-rect-${markIndex}`;

    return {
      id,
      channels: {
        x: { scale: "x", values: [...x1Values, ...x2Values] },
        y: { scale: "y", values: [...y1Values, ...y2Values] },
      },
      render: ({ scales }) => {
        const rects: SceneRect[] = rows.map((datum, datumIndex) => {
          const pixelX1 = scales.x.map(x1Values[datumIndex]);
          const pixelX2 = scales.x.map(x2Values[datumIndex]);
          const pixelY1 = scales.y.map(y1Values[datumIndex]);
          const pixelY2 = scales.y.map(y2Values[datumIndex]);
          const left = Math.min(pixelX1, pixelX2);
          const top = Math.min(pixelY1, pixelY2);
          const width = Math.max(0, Math.abs(pixelX2 - pixelX1) - inset * 2);
          const height = Math.max(0, Math.abs(pixelY2 - pixelY1) - inset * 2);
          const nodeKey = `${id}:${key(datum)}`;

          const point: ChartPoint<TDatum, number, number> = {
            key: nodeKey,
            markId: id,
            group: null,
            groupLabel: id,
            datum,
            datumIndex,
            xValue: x(datum),
            yValue: y2Values[datumIndex],
            x1Value: x1Values[datumIndex],
            x2Value: x2Values[datumIndex],
            y1Value: y1Values[datumIndex],
            y2Value: y2Values[datumIndex],
            xInterval: "range",
            yInterval: "range",
            x: left + inset + width / 2,
            // Top edge instead of the painted geometry centre.
            y: top + inset,
            color: fill,
          };

          return {
            kind: "rect",
            key: nodeKey,
            x: left + inset,
            y: top + inset,
            width,
            height,
            inset,
            interaction: { point },
            style: { fill },
          };
        });

        const group: SceneGroup = {
          kind: "group",
          key: id,
          className: "ts-chart__rect",
          ariaHidden: true,
          children: rects,
        };

        return { nodes: [group] };
      },
    };
  });
}
