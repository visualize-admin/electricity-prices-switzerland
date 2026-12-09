// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import {
  DotsAllOperatorsSelected,
  DotsHighlightedCompact,
  DotsLatestYearNetworkCosts,
  StackedBarsCompact,
  StackedBarsOverall,
  StackedBarsRatio,
} from "./dots-stacked.stories";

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

// The pre-conversion D3 chart measures its y-axis labels with a canvas.
// jsdom has no 2D context, so provide the small surface `getTextWidth` uses.
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
  font: "",
  measureText: (text: string) => ({ width: text.length * 7 }),
} as unknown as CanvasRenderingContext2D);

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

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as typeof window.matchMedia;
}

afterEach(cleanup);

const renderStory = (Story: () => ReactElement) =>
  render(
    <ThemeProvider theme={theme}>
      <Story />
    </ThemeProvider>,
  );

const getPanel = (container: Element, testId: string) => {
  const panel = container.querySelector<HTMLElement>(
    `[data-testid="${testId}"]`,
  );
  expect(panel, `missing panel ${testId}`).toBeTruthy();
  return panel as HTMLElement;
};

const assertRendered = ({
  container,
  slug,
  markSelector,
}: {
  container: Element;
  slug: string;
  markSelector: string;
}) => {
  for (const kind of ["legacy", "tanstack"] as const) {
    const panel = getPanel(container, `${slug}-${kind}`);
    const svgs = [...panel.querySelectorAll("svg")];
    expect(
      svgs.length,
      `${slug} ${kind} did not render an svg`,
    ).toBeGreaterThan(0);

    // Legends use small SVG icons; pick the chart SVG that actually has marks.
    const chartSvg = svgs.find(
      (svg) => svg.querySelectorAll(markSelector).length > 0,
    );
    expect(
      chartSvg,
      `${slug} ${kind} did not render chart marks (${markSelector})`,
    ).toBeTruthy();
    expect(chartSvg!.querySelectorAll("text").length).toBeGreaterThan(0);
    expect(chartSvg!.innerHTML).not.toMatch(/NaN|Infinity/);
    // Legend and captions live outside the svg but inside the panel.
    expect(panel.innerHTML).not.toMatch(/NaN|Infinity/);
  }
};

const dotStories = [
  ["DotsLatestYearNetworkCosts", DotsLatestYearNetworkCosts, "dots-latest"],
  ["DotsAllOperatorsSelected", DotsAllOperatorsSelected, "dots-all"],
  ["DotsHighlightedCompact", DotsHighlightedCompact, "dots-compact"],
] as const;

const stackedStories = [
  ["StackedBarsOverall", StackedBarsOverall, "stacked-overall"],
  ["StackedBarsRatio", StackedBarsRatio, "stacked-ratio"],
  ["StackedBarsCompact", StackedBarsCompact, "stacked-compact"],
] as const;

describe("dots and stacked bars parity stories", () => {
  it.each(
    dotStories,
  )("%s renders the original and TanStack dot SVGs from the shared fixture", (_storyName, Story, slug) => {
    const { container } = renderStory(Story);

    assertRendered({ container, slug, markSelector: "circle" });

    const legacy = getPanel(container, `${slug}-legacy`);
    const tanstack = getPanel(container, `${slug}-tanstack`);
    expect(legacy.textContent).toContain("Peer Group Median");
    expect(tanstack.textContent).toContain("Peer Group Median");

    if (slug === "dots-compact") {
      expect(tanstack.textContent).toContain("CHF / year");
    }
  });

  it("draws the category grid across the full chart width", () => {
    const { container } = renderStory(DotsLatestYearNetworkCosts);
    const tanstack = getPanel(container, "dots-latest-tanstack");
    const grid = tanstack.querySelector(".ts-chart__mark--category-grid");
    expect(grid).toBeTruthy();
    const rules = [...(grid?.querySelectorAll("line") ?? [])];
    expect(rules.some((line) => line.getAttribute("x1") === "0")).toBe(true);
    expect(rules.some((line) => line.getAttribute("x2") === "800")).toBe(true);
  });

  it.each(
    stackedStories,
  )("%s renders the original and TanStack stacked-bar SVGs from the shared fixture", (_storyName, Story, slug) => {
    const { container } = renderStory(Story);

    assertRendered({ container, slug, markSelector: "rect" });

    const legacy = getPanel(container, `${slug}-legacy`);
    const tanstack = getPanel(container, `${slug}-tanstack`);
    expect(legacy.textContent).toContain("Fluxonomy Energy");
    expect(tanstack.textContent).toContain("Fluxonomy Energy");

    if (slug === "stacked-compact") {
      expect(tanstack.textContent).toContain("Count/year");
    }
    if (slug === "stacked-overall") {
      const annotation = tanstack.querySelector(
        ".ts-chart__mark--median-label",
      );
      expect(annotation).toBeTruthy();
      expect(
        annotation?.querySelector('text[font-weight="700"]')?.textContent,
      ).toBe("22.65 Count/year");
      expect(
        annotation?.querySelector('text[font-weight="400"]')?.textContent,
      ).toBe("Total (Peer Group Median)");
      expect(annotation?.querySelector("path")).toBeTruthy();
      expect(
        annotation?.querySelector('line[stroke-dasharray="2 4"]'),
      ).toBeTruthy();
      expect(
        annotation?.querySelector(
          'line.ts-chart__mark[stroke-width="1"]:not([stroke-dasharray])',
        ),
      ).toBeTruthy();
    }
  });
});
