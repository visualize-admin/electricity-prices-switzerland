/**
 * Position transforms run after the scales are resolved, because they work in
 * screen space: collision distances, radii and paddings are pixels. They are
 * deliberately separate from data transforms (bin, group, …), which stay in
 * data space.
 */
export type Positioned<D> = {
  datum: D;
  x: number;
  y: number;
  r: number;
};

export type BeeswarmTransform<D> = {
  type: "beeswarm";
  data: readonly D[];
  x: (datum: D) => number;
  r: (datum: D) => number;
  /** Packing order; use a stable order so points don't jump between renders. */
  order: (a: D, b: D) => number;
  padding?: number;
};

/**
 * Pushes markers up while they collide, keeping a fixed x. Used when markers
 * sit on top of a bar and stack upwards instead of swarming around an anchor.
 */
export type DodgeYTransform<D> = {
  type: "dodgeY";
  data: readonly D[];
  x: (datum: D) => number;
  /** Initial centre of the marker. */
  y: (datum: D) => number;
  r: (datum: D) => number;
  /** Vertical step between collision rows. Defaults to 1px. */
  step?: number;
  padding?: number;
};

export type PositionTransform<D> = BeeswarmTransform<D> | DodgeYTransform<D>;

export type PositionResult<D> = {
  points: Positioned<D>[];
  /** Extent below the anchor, used to reserve room for labels. */
  height: number;
};

const beeswarm = <D>({
  data,
  x,
  r,
  order,
  padding = 2,
}: BeeswarmTransform<D>): PositionResult<D> => {
  const points: Positioned<D>[] = [];
  [...data].sort(order).forEach((datum) => {
    const px = x(datum);
    const radius = r(datum);
    let y = radius;
    while (
      points.some(
        (point) =>
          Math.hypot(point.x - px, point.y - y) < point.r + radius + padding,
      )
    ) {
      y += 1;
    }
    points.push({ datum, x: px, y, r: radius });
  });
  return {
    points,
    height: Math.max(...points.map((point) => point.y + point.r), 0),
  };
};

const dodgeY = <D>({
  data,
  x,
  y,
  r,
  step = 1,
  padding = 2,
}: DodgeYTransform<D>): PositionResult<D> => {
  const points: Positioned<D>[] = [];
  data.forEach((datum) => {
    const px = x(datum);
    const radius = r(datum);
    let py = y(datum);
    while (
      points.some(
        (point) =>
          Math.hypot(point.x - px, point.y - py) < point.r + radius + padding,
      )
    ) {
      py -= step;
    }
    points.push({ datum, x: px, y: py, r: radius });
  });
  return {
    points,
    height: Math.max(...points.map((point) => point.y + point.r), 0),
  };
};

export const runPositionTransforms = <D>(
  transforms: readonly PositionTransform<D>[],
): PositionResult<D>[] =>
  transforms.map((transform) => {
    switch (transform.type) {
      case "beeswarm":
        return beeswarm(transform);
      case "dodgeY":
        return dodgeY(transform);
    }
  });
