import { describe, expect, it } from "vitest";

import { data } from "src/mocks/graphql/price-distribution-2027-h4-total/Observations";

import {
  computePriceDistributionChart,
  PriceDistributionCell,
  PriceDistributionTheme,
} from "./compute";

const theme: PriceDistributionTheme = {
  axisLabelColor: "#000",
  domainColor: "#000",
  gridColor: "#ccc",
  labelColor: "#000",
  labelFontSize: 10,
  fontFamily: "sans-serif",
  annotationColor: "#000",
  annotationLineColor: "#000",
};

const observations = (data.observations ?? []).map((d) => ({
  ...d,
  muniOperator: `${d.municipalityLabel}, ${d.operatorLabel}`,
}));

const layout = (xDomain?: [number, number]) =>
  computePriceDistributionChart({
    width: 800,
    observations,
    operators: ["BKW Energie AG", "EWS Energie AG"],
    medianValue: data.swissMedianObservations?.[0]?.value ?? undefined,
    xDomain,
    variant: { type: "partition" },
    aspectRatio: 0.3,
    minChartHeight: 250,
    unit: "Rp/kWh",
    yAxisLabel: "Number of municipalities",
    formatAxis: String,
    formatDisplay: String,
    theme,
  });

type Scene = ReturnType<typeof layout>["scene"];
type Bar = { x: number; y: number; width: number; height: number };

const marksOf = (scene: Scene, id: string) =>
  scene.layers.find((layer) => layer.id === id)?.marks ?? [];

// Bars are keyed by their price range, which does not change when zooming.
const barsOf = (scene: Scene) =>
  marksOf(scene, "bins").map((mark) => ({
    key: mark.key,
    rect: mark.attrs as unknown as Bar,
  }));

const cellsIn = (scene: Scene, bar: Bar) =>
  marksOf(scene, "partition").filter((mark) => {
    const x = Number(mark.attrs.x);
    return x >= bar.x - 0.01 && x <= bar.x + bar.width + 0.01;
  });

// Cells as fractions of their bar, so bars of different sizes compare.
const arrangementOf = (scene: Scene, bar: Bar, key: string) =>
  cellsIn(scene, bar).map((mark) => [
    key,
    Number(((Number(mark.attrs.x) - bar.x) / bar.width).toFixed(2)),
    Number(((Number(mark.attrs.y) - bar.y) / bar.height).toFixed(2)),
    Number((Number(mark.attrs.width) / bar.width).toFixed(2)),
    Number((Number(mark.attrs.height) / bar.height).toFixed(2)),
  ]);

const arrangement = (scene: Scene, keys: Set<string>) =>
  barsOf(scene)
    .filter(({ key }) => keys.has(key))
    .flatMap(({ key, rect }) => arrangementOf(scene, rect, key))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

// Cells of a bar in reading order (down, then across).
const inReadingOrder = (scene: Scene, bar: Bar) =>
  cellsIn(scene, bar)
    .sort(
      (a, b) =>
        Number(a.attrs.y) - Number(b.attrs.y) ||
        Number(a.attrs.x) - Number(b.attrs.x),
    )
    .map(
      (mark) =>
        (mark.datum as { kind: "cell"; cell: PriceDistributionCell }).cell,
    );

describe("partition inside the bars", () => {
  it("keeps the cells in place when zooming, stretching them with the bar", () => {
    const unzoomed = layout();
    const zoomed = layout([23.5, 29.5]);

    // Bins that are never clipped, so the drawn width only changes with the
    // x range and the bar is not cut off at the edges of the plot.
    const plotRight = unzoomed.scene.width - unzoomed.scene.margins.right;
    const bars = barsOf(unzoomed.scene).filter(
      ({ rect }) =>
        rect.height > 0 &&
        rect.x > unzoomed.scene.margins.left + 1 &&
        rect.x + rect.width < plotRight - 1,
    );
    expect(bars.length).toBeGreaterThan(1);

    const keys = new Set(bars.map((bar) => bar.key));
    const before = arrangement(unzoomed.scene, keys);
    const after = arrangement(zoomed.scene, keys);

    const shared = before.filter((cell) =>
      after.some((other) => other[0] === cell[0]),
    );
    expect(shared.length).toBeGreaterThan(5);
    expect(
      after.filter((cell) => before.some((other) => other[0] === cell[0])),
    ).toEqual(shared);

    // Cells stay inside the bar they partition, and together they make it.
    for (const { rect } of bars) {
      const cells = cellsIn(unzoomed.scene, rect);
      expect(cells.length).toBeGreaterThan(0);
      const covered = cells.reduce(
        (sum, mark) =>
          sum + Number(mark.attrs.width) * Number(mark.attrs.height),
        0,
      );
      expect(covered / (rect.width * rect.height)).toBeCloseTo(1, 2);
      for (const mark of cells) {
        expect(Number(mark.attrs.y)).toBeGreaterThanOrEqual(rect.y - 0.01);
        expect(Number(mark.attrs.y) + Number(mark.attrs.height)).toBeLessThanOrEqual(
          rect.y + rect.height + 0.01,
        );
      }
    }
  });

  it("orders the cells of a bar by price", () => {
    const scene = layout().scene;
    const tallest = barsOf(scene)
      .filter(({ rect }) => rect.height > 0)
      .reduce((a, b) => (b.rect.height > a.rect.height ? b : a));

    // Prices ascend across the whole bar, both operators included.
    const prices = inReadingOrder(scene, tallest.rect)
      .filter((cell) => cell.value !== undefined)
      .map((cell) => cell.value as number);

    expect(new Set(prices).size).toBeGreaterThan(5);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });
});
