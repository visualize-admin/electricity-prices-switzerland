// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import {
  DotsChart,
  DotsChartCompact,
  GroupedBars,
  Histogram,
  LineChart,
  LineChartEmptyGap,
  RangeChart,
  StackedBars,
  StackedBarsCompact,
} from "./charts.stories";

import type { ReactElement } from "react";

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
    disconnect() {}
  },
);

afterEach(cleanup);

const stories = {
  LineChart,
  LineChartEmptyGap,
  DotsChart,
  DotsChartCompact,
  StackedBars,
  StackedBarsCompact,
  RangeChart,
  GroupedBars,
  Histogram,
};

const renderStory = (Story: () => ReactElement) =>
  render(
    <ThemeProvider theme={theme}>
      <Story />
    </ThemeProvider>,
  );

describe("TanStack chart stories", () => {
  it.each(Object.entries(stories))("%s renders a finite scene", (_, Story) => {
    const { container } = renderStory(Story);

    const charts = [...container.querySelectorAll("svg.ts-chart")];
    expect(charts.length).toBeGreaterThan(0);
    for (const chart of charts) {
      expect(chart.querySelectorAll("text").length).toBeGreaterThan(0);
      expect(chart.innerHTML).not.toMatch(/NaN|Infinity/);
    }
  });

  it("keeps the D3 dot geometry, median diamonds and category axis", () => {
    const { container } = renderStory(DotsChart);

    const circles = [
      ...container.querySelectorAll<SVGCircleElement>("svg.ts-chart circle"),
    ];
    expect(circles.length).toBeGreaterThan(0);
    for (const circle of circles) {
      expect(circle.getAttribute("r")).toBe("8");
      expect(circle.getAttribute("fill-opacity")).toBe("0.75");
    }

    expect(
      container.querySelectorAll(".ts-chart__diamond path").length,
    ).toBeGreaterThan(0);
    expect(
      container.querySelectorAll('[data-ts-key^="x-tick-label"]').length,
    ).toBeGreaterThan(0);
    expect(
      container.querySelectorAll('[data-ts-key^="y-tick-label"]').length,
    ).toBeGreaterThan(0);
  });

  it("highlights the current operator and keeps compact rows separate", () => {
    const { container } = renderStory(DotsChartCompact);

    const highlighted = [
      ...container.querySelectorAll<SVGCircleElement>(
        'circle[data-ts-key^="dots-highlighted"]',
      ),
    ];
    expect(highlighted.length).toBeGreaterThan(0);
    expect(highlighted[0].getAttribute("fill")).toBe("#4C60A5");
    expect(highlighted[0].getAttribute("fill-opacity")).toBe("1");

    // One chart per y category, each with its own baseline and x axis.
    expect(container.querySelectorAll("svg.ts-chart").length).toBeGreaterThan(
      1,
    );
    expect(
      container.querySelectorAll('[data-ts-key^="row-line"]').length,
    ).toBeGreaterThan(1);
  });

  it("keeps the stacked bar height, palette order and median annotation", () => {
    const { container } = renderStory(StackedBars);

    const bars = [
      ...container.querySelectorAll<SVGRectElement>(
        'rect[data-ts-key^="stacked-bars"]',
      ),
    ];
    expect(bars.length).toBeGreaterThanOrEqual(2);
    for (const bar of bars) {
      expect(bar.getAttribute("height")).toBe("18");
    }

    const fills = bars.map((bar) => bar.getAttribute("fill"));
    expect(fills[0]).toBe("#909ECC");
    expect(fills[1]).toBe("#91C34A");
    expect(
      container.querySelector(
        '[data-ts-key^="median-label"][data-ts-key$=":connector"]',
      ),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-ts-key^="median-label"]')?.textContent,
    ).toContain("Peer group median");
  });

  it("keeps the compact stacked row baseline and median line", () => {
    const { container } = renderStory(StackedBarsCompact);

    const bars = [
      ...container.querySelectorAll<SVGRectElement>(
        'rect[data-ts-key^="stacked-bars"]',
      ),
    ];
    expect(bars.length).toBeGreaterThanOrEqual(2);
    for (const bar of bars) {
      expect(bar.getAttribute("height")).toBe("18");
    }
    expect(container.querySelector('[data-ts-key^="row-line"]')).not.toBeNull();
    expect(
      container.querySelector('[data-ts-key^="median-rule"]'),
    ).not.toBeNull();
    expect(container.querySelectorAll("svg.ts-chart").length).toBe(1);
  });
});
