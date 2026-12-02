// @vitest-environment jsdom
import { ThemeProvider } from "@mui/material";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { peerGroupOperatorName } from "src/domain/sunshine";
import { theme } from "src/themes/elcom";

import { ProgressOvertimeChart } from "./progress-overtime-chart";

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

const observations = [
  {
    operator_id: "42",
    operator_name: "My operator",
    year: "2021",
    rate: 10,
  },
  {
    operator_id: "42",
    operator_name: "My operator",
    year: "2022",
    rate: 11,
  },
  {
    operator_id: "7",
    operator_name: "Other operator",
    year: "2021",
    rate: 20,
  },
  {
    operator_id: "7",
    operator_name: "Other operator",
    year: "2022",
    rate: 21,
  },
  {
    operator_id: "999",
    operator_name: peerGroupOperatorName,
    year: "2021",
    rate: 15,
  },
  {
    operator_id: "999",
    operator_name: peerGroupOperatorName,
    year: "2022",
    rate: 16,
  },
];

const operatorsNames = new Set([
  "My operator",
  peerGroupOperatorName,
  "Other operator",
]);

const renderChart = (compareWith: string[] = [], mini = false) =>
  render(
    <ThemeProvider theme={theme}>
      <ProgressOvertimeChart
        observations={observations}
        operatorLabel="My operator"
        operatorsNames={operatorsNames}
        compareWith={compareWith}
        xField="year"
        yField="rate"
        entityField="operator_id"
        mini={mini}
        renderer="tanstack"
      />
    </ThemeProvider>
  );

describe("ProgressOvertimeChart", () => {
  it("draws the peer-group median with the dash-dot pattern", () => {
    const { container } = renderChart();
    const median = container.querySelector('path[stroke-dasharray="10,5,3,5"]');
    expect(median).toBeTruthy();
  });

  it("renders the median and other-operator legend entries", () => {
    const { getByText } = renderChart(["sunshine.select-all"]);
    expect(getByText("Peer Group Median")).toBeTruthy();
    expect(getByText("Other operators")).toBeTruthy();
  });

  it("uses the translated peer-group name in the tooltip", () => {
    const { container } = renderChart();
    const chart = container.querySelector("svg.ts-chart")!;
    fireEvent.focus(chart);
    fireEvent.keyDown(chart, { key: "ArrowRight" });

    const tooltip = document.querySelector(".ts-chart-tooltip");
    expect(tooltip?.textContent).toContain("Peer Group Median: 16.00");
  });

  it("hides the legend in mini mode", () => {
    const { queryByText } = renderChart([], true);
    expect(queryByText("Peer Group Median")).toBeNull();
  });
});
