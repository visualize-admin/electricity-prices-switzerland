// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import { type LineChartRow, TanStackLineChart } from "./line-chart";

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
            contentRect: { width: 800, height: 400 },
            contentBoxSize: [{ inlineSize: 800, blockSize: 400 }],
          } as unknown as ResizeObserverEntry,
        ],
        this as unknown as ResizeObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  },
);

afterEach(cleanup);

const rows: LineChartRow[] = [
  { x: "2020", y: 10, series: "Alpha", colorLabel: "Alpha" },
  { x: "2021", y: 12, series: "Alpha", colorLabel: "Alpha" },
  { x: "2023", y: 14, series: "Alpha", colorLabel: "Alpha" },
  { x: "2020", y: 20, series: "Beta", colorLabel: "Beta" },
  { x: "2021", y: 22, series: "Beta", colorLabel: "Beta" },
  { x: "2022", y: 24, series: "Beta", colorLabel: "Beta" },
  { x: "2023", y: 26, series: "Beta", colorLabel: "Beta" },
  { x: "2021", y: 5, series: "Gamma", colorLabel: "Gamma" },
];

const renderChart = (
  props: Partial<Parameters<typeof TanStackLineChart>[0]> = {},
) =>
  render(
    <ThemeProvider theme={theme}>
      <TanStackLineChart
        rows={rows}
        ariaLabel="Test lines"
        yAxisLabel="Rp./kWh"
        colorDomain={["Alpha", "Beta", "Gamma"]}
        colorMapping={{
          Alpha: "#111111",
          Beta: "#222222",
          Gamma: "#333333",
        }}
        {...props}
      />
    </ThemeProvider>,
  );

describe("TanStackLineChart", () => {
  it("draws paths with the configured colours and connects missing years", () => {
    const { container } = renderChart();
    const svg = container.querySelector("svg.ts-chart")!;
    const paths = [...svg.querySelectorAll("path")];

    // Alpha has no 2022 observation. Like the hand-built chart, the line
    // connects 2021 to 2023 instead of introducing a visual gap.
    const alpha = paths.filter(
      (path) => path.getAttribute("stroke") === "#111111",
    );
    expect(alpha).toHaveLength(1);
    expect(alpha[0].getAttribute("d")?.match(/M/g)).toHaveLength(1);
    expect(
      alpha.every((path) => path.getAttribute("stroke-width") === "2"),
    ).toBe(true);

    // Beta has a value for every year and is therefore one path.
    const beta = paths.filter(
      (path) => path.getAttribute("stroke") === "#222222",
    );
    expect(beta).toHaveLength(1);
    expect(beta[0].getAttribute("d")?.match(/M/g)).toHaveLength(1);
  });

  it("names its marks so they can be found in the SVG", () => {
    const { container } = renderChart();
    const svg = container.querySelector("svg.ts-chart")!;
    expect(svg.querySelector('[data-ts-key^="lines"]')).toBeTruthy();
    expect(svg.querySelector('[data-ts-key^="single-points"]')).toBeTruthy();
    expect(svg.querySelector('[data-ts-key^="x-tick-label"]')).toBeTruthy();
    expect(svg.querySelector('[data-ts-key^="y-tick-label"]')).toBeTruthy();
  });

  it("shows the unit above the chart, outside the SVG", () => {
    const { container } = renderChart();
    const svg = container.querySelector("svg.ts-chart")!;
    const unit = [...container.querySelectorAll("div")].find(
      (node) => node.textContent === "Rp./kWh",
    );
    expect(unit).toBeTruthy();
    expect(svg.textContent).not.toContain("Rp./kWh");
  });

  it("only ticks on observation years instead of inventing months", () => {
    const { container } = renderChart();
    const svg = container.querySelector("svg.ts-chart")!;
    const ticks = [
      ...svg.querySelectorAll('text[data-ts-key^="x-tick-label"]'),
    ].map((node) => node.textContent ?? "");
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks.every((tick) => /^\d{4}$/.test(tick))).toBe(true);
  });

  it("draws single-point series as a small dot", () => {
    const { container } = renderChart();
    const point = container.querySelector(
      'circle[data-ts-key^="single-points"]',
    );
    expect(point?.getAttribute("r")).toBe("2");
    expect(point?.getAttribute("fill")).toBe("#333333");
  });

  it("shows line-topped tooltip rows in descending value order", () => {
    const { container } = renderChart();
    const chart = container.querySelector("svg.ts-chart")!;
    fireEvent.focus(chart);
    fireEvent.keyDown(chart, { key: "ArrowRight" });

    const tooltip = document.querySelector(".ts-chart-tooltip");
    expect(tooltip?.getAttribute("aria-label")).toContain("2021");
    expect(tooltip?.textContent).toContain("Beta: 22.00 Rp./kWh");
    expect(tooltip?.textContent?.indexOf("Beta")).toBeLessThan(
      tooltip?.textContent?.indexOf("Alpha") ?? -1,
    );
    expect(tooltip?.textContent?.indexOf("Alpha")).toBeLessThan(
      tooltip?.textContent?.indexOf("Gamma") ?? -1,
    );
  });

  it("marks the highlighted year in mini charts", () => {
    const { container } = renderChart({
      mini: true,
      highlightX: "2023",
      showHighlight: true,
    });
    const svg = container.querySelector("svg.ts-chart")!;
    expect(svg.querySelector('[stroke-dasharray="2 2"]')).toBeTruthy();
    expect(
      svg.querySelector('circle[data-ts-key^="highlight-dot"]'),
    ).toBeTruthy();
    expect(
      svg.querySelector('text[data-ts-key^="highlight-label"]')?.textContent,
    ).toBe("14.00 Rp./kWh");
  });
});
