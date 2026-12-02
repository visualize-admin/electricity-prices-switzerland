// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import { PriceDistributionMergedTanStack } from "./histogram.stories";

// @lingui/macro requires a Babel transform; return the message defaults instead.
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

// The card header fetches its own content and is not part of the chart.
vi.mock("src/components/info-dialog", () => ({
  InfoDialogButton: () => null,
}));
vi.mock("src/components/detail-page/download-image", () => ({
  DownloadImage: () => null,
}));

// jsdom has no layout: report a fixed width so the charts render.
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
    disconnect() {}
  }
);

const renderCard = () =>
  render(
    <ThemeProvider theme={theme}>
      <PriceDistributionMergedTanStack
        years={["2026", "2027"]}
        currentOperator="BKW Energie AG"
        compareWith={["EWS Energie AG"]}
      />
    </ThemeProvider>
  );

const charts = () =>
  [...document.querySelectorAll("svg.ts-chart")] as SVGSVGElement[];
const dotXs = (svg: SVGSVGElement) =>
  [...svg.querySelectorAll("circle")].map((circle) =>
    Number(circle.getAttribute("cx"))
  );

afterEach(cleanup);

describe("PriceDistributionMergedTanStack", () => {
  it("renders the composed views", () => {
    renderCard();

    // One composed chart per year.
    expect(charts()).toHaveLength(2);
    for (const chart of charts()) {
      expect(chart.querySelectorAll("rect").length).toBeGreaterThan(0);
      expect(chart.querySelectorAll("circle").length).toBeGreaterThan(0);
      expect(chart.querySelectorAll("text").length).toBeGreaterThan(0);
    }
  });

  it("zooms to the selected operators", () => {
    renderCard();

    fireEvent.click(
      screen.getByRole("button", { name: "Zoom to selected operators" })
    );

    expect(screen.getByRole("button", { name: "Show all" })).toBeTruthy();
    expect(screen.getByText(/^Zoomed: .* ct\.\/kWh$/)).toBeTruthy();
  });

  it("animates the zoom through the TanStack scene", async () => {
    renderCard();
    const before = Math.min(...dotXs(charts()[0]));

    fireEvent.click(
      screen.getByRole("button", { name: "Zoom to selected operators" })
    );

    const samples: number[] = [];
    for (let i = 0; i < 14; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      samples.push(Math.min(...dotXs(charts()[0])));
    }
    const after = samples[samples.length - 1];

    // The zoom spreads the same dots over a narrower domain.
    expect(after).toBeLessThan(before - 10);
    // At least one frame sits between the two end states.
    expect(samples.some((x) => x < before - 1 && x > after + 1)).toBe(true);
  });
});
