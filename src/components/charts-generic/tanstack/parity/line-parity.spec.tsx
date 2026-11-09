// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { theme } from "src/themes/elcom";

import {
  PriceEvolutionMiniHighlight,
  PriceEvolutionMultiSeries,
  PriceEvolutionSinglePoint,
  ProgressOvertimeMini,
  ProgressOvertimeMultiSeries,
  ProgressOvertimePowerStability,
  ProgressOvertimeSinglePoint,
} from "./line.stories";

import type { ComponentType } from "react";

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

beforeAll(() => {
  // The legacy D3 chart measures tick labels with a canvas. jsdom has no
  // canvas context, so provide the two methods the measurement path uses.
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: () => ({
      font: "",
      measureText: (text: string) => ({ width: text.length * 7 }),
    }),
  });
});

afterEach(cleanup);

const renderStory = (Story: ComponentType) =>
  render(
    <ThemeProvider theme={theme}>
      <Story />
    </ThemeProvider>,
  );

const expectRenderedSvg = (
  container: Element,
  testId: string,
  implementation: "legacy" | "tanstack",
) => {
  const panel = container.querySelector(`[data-testid="${testId}"]`);
  expect(panel, `missing ${testId} panel`).toBeTruthy();

  const svg = panel?.querySelector("svg");
  expect(svg, `missing SVG in ${testId} panel`).toBeTruthy();

  // Guard against a copy/paste regression where both columns render the same
  // implementation: the TanStack scene marks its root SVG, the D3 chart does not.
  expect(svg?.classList.contains("ts-chart")).toBe(
    implementation === "tanstack",
  );

  // Axes and grid lines always exist, so require a mark that only the data can
  // draw: a stroked line path or a point dot.
  expect(
    svg?.querySelector("circle, path[fill='none']"),
    `no data mark in ${testId}`,
  ).toBeTruthy();

  const markup = svg?.outerHTML ?? "";
  expect(markup).not.toContain("NaN");
  expect(markup).not.toContain("Infinity");
};

const stories: Array<[string, ComponentType]> = [
  ["PriceEvolutionMultiSeries", PriceEvolutionMultiSeries],
  ["PriceEvolutionSinglePoint", PriceEvolutionSinglePoint],
  ["PriceEvolutionMiniHighlight", PriceEvolutionMiniHighlight],
  ["ProgressOvertimeMultiSeries", ProgressOvertimeMultiSeries],
  ["ProgressOvertimeSinglePoint", ProgressOvertimeSinglePoint],
  ["ProgressOvertimeMini", ProgressOvertimeMini],
  ["ProgressOvertimePowerStability", ProgressOvertimePowerStability],
];

describe("line chart parity stories", () => {
  it.each(stories)("%s renders the old and new SVG", (_name, Story) => {
    const { container } = renderStory(Story);
    expectRenderedSvg(container, "legacy-chart", "legacy");
    expectRenderedSvg(container, "new-chart", "tanstack");
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(2);
  });
});
