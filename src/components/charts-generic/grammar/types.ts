import type { ScaleLinear, ScaleLogarithmic, ScalePower } from "d3";

export type AttrValue = string | number | null | undefined;

export type Margins = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type MarkKind = "rect" | "circle" | "line" | "text" | "path";

export type Rect = { x: number; y: number; width: number; height: number };

export type InteractionMode = "contains" | "nearest";

/** A resolved shape: rendering only has to set these attributes. */
export type Mark = {
  key: string;
  kind: MarkKind;
  attrs: Record<string, AttrValue>;
  style?: Record<string, AttrValue>;
  /** Event payload for interactive marks. */
  datum?: unknown;
};

export type InteractiveMark = Mark & { datum: unknown };

export type Layer = {
  id: string;
  marks: Mark[];
  visible: boolean;
  interactive?: InteractionMode;
  /** Limit nearest-point hits to this area. */
  area?: Rect;
};

export type InteractionGroup = {
  mode: InteractionMode;
  area?: Rect;
  marks: InteractiveMark[];
};

export type Scene = {
  width: number;
  height: number;
  margins: Margins;
  chartWidth: number;
  chartHeight: number;
  layers: Layer[];
  /** Hit targets in painter's order; the last matching group wins. */
  interaction: InteractionGroup[];
  /** Domains of the resolved scales, used to decide whether to animate. */
  meta: {
    xDomain?: [number, number];
    yDomain?: [number, number];
  };
};

export type Scale =
  | ScaleLinear<number, number>
  | ScalePower<number, number>
  | ScaleLogarithmic<number, number>;

export type ScaleSpec = {
  type: "linear" | "sqrt" | "log";
  domain: [number, number];
  range: [number, number];
  nice?: boolean;
};

/**
 * An aesthetic mapping. Values are read from a datum, optionally through a
 * scale, or computed with an escape hatch for things like formatted labels.
 */
export type Encoder<D> =
  | { field: keyof D & string; scale?: string; offset?: number }
  | { value: AttrValue }
  | { fn: (d: D) => AttrValue };

export type LayerSpec<D = Record<string, unknown>> = {
  id: string;
  mark: MarkKind;
  key: (d: D) => string;
  data: D[];
  attrs: Record<string, Encoder<D>>;
  style?: Record<string, Encoder<D>>;
  /** Resolves the event payload for the marks of this layer. */
  datum?: (d: D) => unknown;
  /** Hit-testing for the marks of this layer. */
  interactive?: InteractionMode;
  /** Defaults to true; false resolves the marks for interaction only. */
  visible?: boolean;
  /** Limit nearest-point hits to this area. */
  area?: Rect;
};

export type ChartSpec = {
  width: number;
  height: number;
  margins: Margins;
  chartWidth: number;
  chartHeight: number;
  scales: Record<string, ScaleSpec>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- layers hold heterogeneous datum types
  layers: LayerSpec<any>[];
  meta: Scene["meta"];
};
