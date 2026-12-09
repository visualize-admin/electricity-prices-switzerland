import { scaleLinear, scaleLog, scaleSqrt } from "d3";

import {
  AttrValue,
  ChartSpec,
  Encoder,
  InteractiveMark,
  LayerSpec,
  Mark,
  Scene,
  Scale,
  ScaleSpec,
} from "./types";

export const resolveScaleSpec = (spec: ScaleSpec): Scale => {
  const scale =
    spec.type === "sqrt"
      ? scaleSqrt()
      : spec.type === "log"
      ? scaleLog()
      : scaleLinear();
  scale.domain(spec.domain).range(spec.range);
  return (spec.nice ? scale.nice() : scale) as Scale;
};

/** Resolve every scale of a chart once, before position transforms run. */
export const resolveScales = (
  specs: ChartSpec["scales"]
): Record<string, Scale> =>
  Object.fromEntries(
    Object.entries(specs).map(([name, spec]) => [name, resolveScaleSpec(spec)])
  );

const resolveEncoder = <D>(
  datum: D,
  encoder: Encoder<D>,
  scales: Record<string, Scale>
): AttrValue => {
  if ("value" in encoder) return encoder.value;
  if ("fn" in encoder) return encoder.fn(datum);
  const raw = datum[encoder.field];
  if (raw == null) return null;
  if (!encoder.scale) {
    return typeof raw === "number" && encoder.offset
      ? raw + encoder.offset
      : (raw as AttrValue);
  }
  const scale = scales[encoder.scale];
  if (!scale) {
    throw new Error(`Unknown scale "${encoder.scale}"`);
  }
  return scale(Number(raw)) + (encoder.offset ?? 0);
};

const resolveMark = <D>(
  datum: D,
  layer: LayerSpec<D>,
  scales: Record<string, Scale>
): Mark => {
  const attrs: Record<string, AttrValue> = {};
  for (const [name, encoder] of Object.entries(layer.attrs)) {
    attrs[name] = resolveEncoder(datum, encoder, scales);
  }
  // Rectangles may be expressed as two corners; the renderer only needs the
  // resulting width/height, so resolve them here while the scales are at hand.
  if (layer.mark === "rect") {
    if (attrs.width == null && attrs.x2 != null) {
      attrs.width = Number(attrs.x2) - Number(attrs.x);
    }
    if (attrs.height == null && attrs.y2 != null) {
      attrs.height = Number(attrs.y2) - Number(attrs.y);
    }
    delete attrs.x2;
    delete attrs.y2;
  }
  const style: Record<string, AttrValue> = {};
  for (const [name, encoder] of Object.entries(layer.style ?? {})) {
    style[name] = resolveEncoder(datum, encoder, scales);
  }
  return {
    key: layer.key(datum),
    kind: layer.mark,
    attrs,
    ...(layer.style ? { style } : {}),
    ...(layer.interactive
      ? { datum: layer.datum ? layer.datum(datum) : datum }
      : {}),
  };
};

/**
 * Resolves a chart specification into a scene: concrete shapes in absolute SVG
 * coordinates. This is the only place where layout and scales meet aesthetics;
 * it does not touch the DOM.
 */
export const computeScene = (
  spec: ChartSpec,
  scales: Record<string, Scale> = resolveScales(spec.scales)
): Scene => {
  const xScale = scales.x;
  const yScale = scales.y;
  const xDomain =
    xScale && "domain" in xScale
      ? ([xScale.domain()[0], xScale.domain()[1]] as [number, number])
      : undefined;
  const yDomain =
    yScale && "domain" in yScale
      ? ([yScale.domain()[0], yScale.domain()[1]] as [number, number])
      : undefined;
  const layers = spec.layers.map((layer) => ({
    id: layer.id,
    marks: layer.data.map((datum) => resolveMark(datum, layer, scales)),
    visible: layer.visible ?? true,
    interactive: layer.interactive,
    area: layer.area,
  }));
  return {
    width: spec.width,
    height: spec.height,
    margins: spec.margins,
    chartWidth: spec.chartWidth,
    chartHeight: spec.chartHeight,
    layers: layers.filter((layer) => layer.visible),
    interaction: layers.flatMap((layer) =>
      layer.interactive === undefined || layer.marks.length === 0
        ? []
        : [
            {
              mode: layer.interactive,
              area: layer.area,
              marks: layer.marks as InteractiveMark[],
            },
          ]
    ),
    meta: { ...spec.meta, xDomain, yDomain },
  };
};
