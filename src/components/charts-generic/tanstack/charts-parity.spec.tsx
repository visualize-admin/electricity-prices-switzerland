// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import { TanStackGroupedBarsChart } from "./grouped-bars-chart";
import { TanStackHistogramChart } from "./histogram-chart";
import { TanStackRangeChart } from "./range-chart";

import type { ReactNode } from "react";

vi.mock("@lingui/macro", () => ({
  t: (d: { message?: string } | string) =>
    typeof d === "string" ? d : (d.message ?? ""),
  defineMessage: (d: object) => d,
  msg: (d: object) => d,
  Trans: ({ message, children }: { message?: string; children?: unknown }) =>
    message ?? children ?? null,
}));

vi.mock("@lingui/react", () => ({
  useLingui: () => ({
    i18n: {
      _: (d: { message?: string; id?: string } | string) =>
        typeof d === "string" ? d : (d.message ?? d.id ?? ""),
    },
  }),
}));

vi.stubGlobal(
  "ResizeObserver",
  class {
    constructor(private callback: ResizeObserverCallback) {}
    observe() {
      this.callback(
        [
          {
            contentBoxSize: [{ inlineSize: 800, blockSize: 400 }],
          } as unknown as ResizeObserverEntry,
        ],
        this as unknown as ResizeObserver,
      );
    }
    disconnect() {}
  },
);

afterEach(cleanup);

const renderChart = (chart: ReactNode) =>
  render(<ThemeProvider theme={theme}>{chart}</ThemeProvider>);

const texts = (container: Element) =>
  [...container.querySelectorAll("svg.ts-chart text")].map(
    (node) => node.textContent,
  );

describe("TanStack grouped bars parity", () => {
  it("uses the hand-built row heights, bar geometry, label and opacity", () => {
    const { container } = renderChart(
      <TanStackGroupedBarsChart
        rows={[
          {
            id: "active",
            label: "Aziende Industriali di Lugano (AIL) SA, 46 Municipalities",
            value: 24.29,
            colorLabel: "a",
            period: "2027",
            min: 16.15,
            max: 26.85,
            active: true,
          },
          {
            id: "compare",
            label: "Other operator",
            value: 20,
            colorLabel: "b",
            period: "2026",
          },
          {
            id: "expanded",
            label: "Paradiso",
            value: 20,
            colorLabel: "b",
            period: "2026",
            expanded: true,
          },
        ]}
        xAxisLabel="Rp./kWh"
        xFormat={(value) => value.toFixed(2)}
        colorDomain={["a", "b"]}
        opacityDomain={["2026", "2027"]}
        colorMapping={{ a: "#111111", b: "#222222" }}
        ariaLabel="Price components"
      />,
    );

    const svg = container.querySelector("svg.ts-chart") as SVGSVGElement;
    // 50px top + two 56px main rows with a 16px gap + one 14px expanded row
    // + 10px bottom.
    expect(svg.getAttribute("viewBox")).toBe("0 0 800 202");

    const bars = [...svg.querySelectorAll("rect")].map((rect) => ({
      y: Number(rect.getAttribute("y")),
      height: Number(rect.getAttribute("height")),
      opacity: rect.getAttribute("fill-opacity"),
    }));
    // The expanded row has no bar. Like D3, the active row comes first.
    expect(bars).toEqual([
      { y: 50, height: 24, opacity: "1" },
      { y: 122, height: 24, opacity: "0.8" },
    ]);

    const labels = texts(container);
    expect(labels).toContain("Paradiso");
    expect(
      labels.some((text) =>
        text?.includes(
          "Aziende Industriali di Lugano (AIL) SA, 46 Municipalities",
        ),
      ),
    ).toBe(true);
    expect(
      labels.filter((text) =>
        text?.includes("(min. 16.15 – max. 26.85, dynamic)"),
      ),
    ).toHaveLength(1);
    // The value + unit + dynamic range is bold, the row name is not.
    const bold = [...svg.querySelectorAll("text[font-weight='700']")].map(
      (node) => node.textContent,
    );
    expect(bold).toContain("24.29 Rp./kWh (min. 16.15 – max. 26.85, dynamic)");
  });
});

describe("TanStack range parity", () => {
  it("draws endpoint dots, cantonal median rules and annotation markers", () => {
    const { container } = renderChart(
      <TanStackRangeChart
        rows={[
          {
            id: "A",
            y: "A",
            min: 5,
            max: 15,
            median: 10,
            minLabel: "A-min",
            maxLabel: "A-max",
          },
          {
            id: "B",
            y: "B",
            min: 10,
            max: 20,
            median: 15,
            minLabel: "B-min",
            maxLabel: "B-max",
          },
        ]}
        annotations={[
          { id: "ann-a", y: "A", x: 5, label: "A" },
          { id: "ann-b", y: "B", x: 20, label: "B" },
        ]}
        medianValue={12}
        medianLabel="CH Median"
        xAxisLabel="Rp./kWh"
        xFormat={(value) => value.toFixed(2)}
        entity="municipality"
        ariaLabel="Range"
      />,
    );

    const svg = container.querySelector("svg.ts-chart") as SVGSVGElement;
    const circles = [...svg.querySelectorAll("circle")].map((circle) => ({
      r: Number(circle.getAttribute("r")),
      cy: Number(circle.getAttribute("cy")),
    }));
    // Two endpoint dots per row plus one 2.5px annotation dot per annotation.
    expect(circles.filter((circle) => circle.r === 8)).toHaveLength(4);
    expect(circles.filter((circle) => circle.r === 2.5)).toHaveLength(2);
    expect(circles.filter((circle) => circle.r === 8).map((c) => c.cy)).toEqual(
      [
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
      ],
    );

    // Two cantonal median rules and the Swiss median rule.
    const dashedLines = [...svg.querySelectorAll("line")].filter(
      (line) => line.getAttribute("stroke-dasharray") === "4 2",
    );
    expect(dashedLines).toHaveLength(3);

    const labels = texts(container);
    expect(labels).toContain("A");
    expect(labels).toContain("B");
    expect(labels).toContain("CH Median");
    expect(labels).toContain("12.00 Rp./kWh");
    // Annotation labels are left aligned above the plot, with the value bold.
    const bold = [...svg.querySelectorAll("text[font-weight='700']")].map(
      (node) => node.textContent,
    );
    expect(bold).toContain("5.00 Rp./kWh");
    expect(bold).toContain("20.00 Rp./kWh");
  });
});

describe("TanStack histogram parity", () => {
  it("draws bins with the D3 gaps and the min, max and median labels", () => {
    const { container } = renderChart(
      <TanStackHistogramChart
        values={[1, 2, 2, 3, 4, 5, 5, 5]}
        medianValue={3}
        medianLabel="CH Median"
        xUnit="Rp./kWh"
        yAxisLabel="Number of municipalities"
        xFormat={(value) => value.toFixed(2)}
        yFormat={(value) => String(value)}
        annotations={[{ id: "ann", value: 2, label: "A" }]}
        ariaLabel="Histogram"
      />,
    );

    const svg = container.querySelector("svg.ts-chart") as SVGSVGElement;
    expect(svg).toBeTruthy();

    const bars = [
      ...svg.querySelectorAll('rect[data-ts-key^="histogram-bars:"]'),
    ].map((bar) => ({
      x: Number(bar.getAttribute("x")),
      width: Number(bar.getAttribute("width")),
    }));
    expect(bars.length).toBeGreaterThan(1);
    // Like D3, a 1px gap on the left of each bin.
    const [first, second] = bars;
    expect(second.x - (first.x + first.width)).toBeCloseTo(1, 1);

    const labels = texts(container);
    expect(labels).toContain("Min");
    expect(labels).toContain("Max");
    expect(labels).toContain("CH Median");
    expect(labels).toContain("Number of municipalities");
    expect(labels).toContain("3.00 Rp./kWh");
    // Annotation labels use the same value + unit treatment as the D3 chart.
    expect(
      [...svg.querySelectorAll("text[font-weight='700']")].map(
        (node) => node.textContent,
      ),
    ).toContain("2.00 Rp./kWh");

    // The triangle sits on the annotation line.
    const annotationLine = svg.querySelector<SVGLineElement>(
      'line[data-ts-key*="histogram-annotation-line-ann"]',
    );
    const triangle = svg.querySelector<SVGPathElement>(
      'path[data-ts-key*="annotation-triangle"]',
    );
    const triangleY = Number(
      /^M[-\d.]+,([-\d.]+)/.exec(triangle?.getAttribute("d") ?? "")?.[1],
    );
    expect(triangleY).toBeCloseTo(
      Number(annotationLine?.getAttribute("y1")),
      5,
    );
  });

  it("keeps the y axis in percent when asked", () => {
    const { container } = renderChart(
      <TanStackHistogramChart
        values={[1, 2, 2, 3, 4]}
        yAxisLabel="Share of operators"
        yAsPercentage
        ariaLabel="Grouped histogram"
      />,
    );
    expect(texts(container)).toContain("20%");
  });
});
