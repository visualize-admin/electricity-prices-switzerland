import {
  type ChartMark,
  createMark,
  type SceneArea,
  type SceneGroup,
  type ScenePolygonRing,
} from "@tanstack/charts";

export type DiamondMarkOptions<TDatum> = {
  x: (datum: TDatum) => number;
  y: (datum: TDatum) => string;
  key: (datum: TDatum) => string;
  /** Side length of the rotated square in pixels, matching the legacy mark. */
  size?: number;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
};

/**
 * Draws the rotated-square median marker used by the old dot plot.
 *
 * TanStack has no built-in diamond mark, and a text glyph would not keep the
 * exact 8px geometry (including the white keyline). The mark emits closed
 * areas so it renders identically on the SVG and canvas hosts.
 */
export function diamond<TDatum>(
  rows: readonly TDatum[],
  options: DiamondMarkOptions<TDatum>,
): ChartMark<TDatum, number, string> {
  const { x, y, key, size = 8, fill, stroke, strokeWidth } = options;
  const xValues = rows.map(x);
  const yValues = rows.map(y);

  return createMark<TDatum, number, string>(({ markIndex }) => {
    const id = `diamond-${markIndex}`;

    return {
      id,
      channels: {
        x: { scale: "x", values: xValues },
        y: { scale: "y", values: yValues },
      },
      render: ({ scales }) => {
        const nodes: SceneArea[] = [];
        // A square of side `size` rotated by 45° reaches `size / √2` from its
        // centre along each cardinal axis.
        const radius = size / Math.SQRT2;

        rows.forEach((datum, datumIndex) => {
          const cx = scales.x.map(xValues[datumIndex]);
          const cy = scales.y.map(yValues[datumIndex]);
          if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;

          const ring: ScenePolygonRing = [
            [cx, cy - radius],
            [cx + radius, cy],
            [cx, cy + radius],
            [cx - radius, cy],
          ];

          nodes.push({
            kind: "area",
            key: `${id}:${key(datum)}`,
            points: ring,
            style: { fill, stroke, strokeWidth },
          });
        });

        const group: SceneGroup = {
          kind: "group",
          key: id,
          className: "ts-chart__diamond",
          ariaHidden: true,
          children: nodes,
        };

        return { nodes: [group] };
      },
    };
  });
}
