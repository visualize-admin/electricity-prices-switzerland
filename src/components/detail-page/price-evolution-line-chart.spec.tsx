// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import { PriceEvolutionLineCharts } from "./price-evolution-line-chart";

vi.mock("@lingui/macro", () => ({
  t: (d: { message?: string } | string) =>
    typeof d === "string" ? d : d.message ?? "",
  defineMessage: (d: object) => d,
  msg: (d: object) => d,
  Trans: ({ message, children }: { message?: string; children?: unknown }) =>
    message ?? children ?? null,
}));
vi.mock("@lingui/react", () => ({
  useLingui: () => ({
    i18n: {
      _: (d: { message?: string; id?: string } | string) =>
        typeof d === "string" ? d : d.message ?? d.id ?? "",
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
        this as unknown as ResizeObserver
      );
    }
    unobserve() {}
    disconnect() {}
  }
);

afterEach(cleanup);

const renderChart = (
  observations: Parameters<typeof PriceEvolutionLineCharts>[0]["observations"]
) =>
  render(
    <ThemeProvider theme={theme}>
      <PriceEvolutionLineCharts
        observations={observations}
        entity="municipality"
        priceComponents={["total"]}
        renderer="tanstack"
      />
    </ThemeProvider>
  );

describe("PriceEvolutionLineCharts", () => {
  it("keeps the elcom palette and per-municipality legend for multiple lines", async () => {
    const { priceEvolutionObservations } = await import("src/mocks/charts");
    const { container } = renderChart(priceEvolutionObservations);

    expect(screen.getByText("Morbio Inferiore")).toBeTruthy();
    expect(screen.getByText("Zürich")).toBeTruthy();
    expect(screen.getByText("Grancia")).toBeTruthy();

    const strokes = new Set(
      [...container.querySelectorAll("path.ts-chart__line, path")].map((path) =>
        path.getAttribute("stroke")
      )
    );
    // elcom palette = chartPalette.categorical.slice(1)
    expect(strokes).toContain("#909ECC");
    expect(strokes).toContain("#91C34A");
    expect(strokes).toContain("#FFD966");
  });

  it("uses the first category colour for a single line", async () => {
    const { priceEvolutionSinglePoint } = await import("src/mocks/charts");
    const { container } = renderChart(priceEvolutionSinglePoint);
    const point = container.querySelector(
      'circle[data-ts-key^="single-points"]'
    );
    expect(point?.getAttribute("fill")).toBe("#1f77b4");
    expect(point?.getAttribute("r")).toBe("2");
  });
});
