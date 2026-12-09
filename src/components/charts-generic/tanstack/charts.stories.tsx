import { groups, max, median, min } from "d3";
import { useMemo } from "react";

import { DesignStory } from "src/components/storybook/base-style";
import {
  getPalette,
  useFormatAxisNumber,
  useFormatDisplayNumber,
} from "src/domain/helpers";
import {
  costsAndTariffs,
  operator31Vs814DynamicPriceComponents,
  powerStability,
  priceDistribution2026Total,
  priceEvolutionObservations,
  priceEvolutionSinglePoint,
} from "src/mocks/charts";

import { type DotsChartRow, TanStackDotsChart } from "./dots-chart";
import {
  type GroupedBarRow,
  TanStackGroupedBarsChart,
} from "./grouped-bars-chart";
import { TanStackHistogramChart } from "./histogram-chart";
import { type LineChartRow, TanStackLineChart } from "./line-chart";
import { type RangeChartRow, TanStackRangeChart } from "./range-chart";
import {
  type StackedBarRow,
  TanStackStackedBarsChart,
} from "./stacked-bars-chart";

import type { Meta } from "@storybook/react";
import type { ReactNode } from "react";

const Story = ({ title, children }: { title: string; children: ReactNode }) => (
  <DesignStory title={title} reference="TanStack Charts / shared mock data">
    {children}
  </DesignStory>
);

const lineRowsFromPriceEvolution = (): LineChartRow[] =>
  priceEvolutionObservations.map((observation, index) => {
    const series = observation.municipalityLabel
      ? `${observation.municipalityLabel}, ${observation.operatorLabel}`
      : String(observation.operatorLabel ?? "");
    const value = Number(observation.total);
    return {
      id: `${series}-${String(observation.period ?? index)}`,
      x: String(observation.period ?? ""),
      xLabel: String(observation.period ?? ""),
      y: observation.total != null && Number.isFinite(value) ? value : null,
      series,
      colorLabel: String(observation.municipalityLabel ?? series),
    };
  });

export const LineChart = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(lineRowsFromPriceEvolution, []);
  const colorDomain = [...new Set(rows.map((row) => row.colorLabel ?? ""))];
  const palette = getPalette("elcom");
  const colorMapping = Object.fromEntries(
    colorDomain.map((label, index) => [label, palette[index % palette.length]]),
  );

  return (
    <Story title="Line chart / multi-series with a missing year">
      <TanStackLineChart
        rows={rows}
        ariaLabel="Electricity prices for three municipalities"
        xAxisLabel="Year"
        yAxisLabel="Rp./kWh"
        yFormat={formatDisplay}
        yTickFormat={formatAxis}
        colorDomain={colorDomain}
        colorMapping={colorMapping}
        palette="elcom"
        idPrefix="story-line"
      />
    </Story>
  );
};

export const LineChartEmptyGap = () => {
  const formatDisplay = useFormatDisplayNumber();
  return (
    <Story title="Line chart / one point and an empty gap">
      <TanStackLineChart
        rows={priceEvolutionSinglePoint.map((observation, index) => ({
          id: `single-${index}`,
          x: String(observation.period ?? ""),
          xLabel: String(observation.period ?? ""),
          y: Number(observation.total),
          series: String(observation.municipalityLabel ?? "Municipality"),
          colorLabel: String(observation.municipalityLabel ?? "Municipality"),
        }))}
        ariaLabel="A single electricity price observation"
        yFormat={formatDisplay}
        yAxisLabel="Rp./kWh"
        colorDomain={["Zwischbergen"]}
        palette="elcom"
        mini
      />
    </Story>
  );
};

const dotsRows = (): DotsChartRow[] =>
  costsAndTariffs.networkCosts.yearlyData
    .filter((row) => row.year === 2025)
    .map((row, index) => ({
      id: `${row.operator_id}-${row.network_level}-${index}`,
      x: row.rate,
      y: row.network_level,
      series: row.operator_name,
      seriesLabel: row.operator_name,
      tooltipLabel: String(row.year),
    }));

export const DotsChart = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(dotsRows, []);
  const colorDomain = [...new Set(rows.map((row) => row.series))];

  return (
    <Story title="Dots / latest network costs">
      <TanStackDotsChart
        rows={rows}
        medianValue={
          costsAndTariffs.networkCosts.peerGroupMedianRate ?? undefined
        }
        xAxisLabel="CHF / year"
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        colorDomain={colorDomain}
        palette="elcom2"
        idPrefix="story-dots"
        ariaLabel="Network costs by operator and network level"
      />
    </Story>
  );
};

export const DotsChartCompact = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(dotsRows, []);
  const colorDomain = [...new Set(rows.map((row) => row.series))];

  return (
    <Story title="Dots / latest network costs, compact rows">
      <TanStackDotsChart
        rows={rows.map((row, index) => ({
          ...row,
          highlighted: index === 0,
        }))}
        medianValue={
          costsAndTariffs.networkCosts.peerGroupMedianRate ?? undefined
        }
        xAxisLabel="CHF / year"
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        colorDomain={colorDomain}
        palette="elcom2"
        compact
        idPrefix="story-dots-compact"
        ariaLabel="Network costs by operator and network level"
      />
    </Story>
  );
};

const stackedRows = (): StackedBarRow[] =>
  powerStability.saidi.yearlyData
    .filter((row) => row.year === 2025)
    .flatMap((row, index) => {
      const planned = Math.max(0, row.total - row.unplanned);
      return [
        {
          id: `${row.operator_id}-planned-${index}`,
          y: row.operator_name,
          x: planned,
          segment: "planned",
          seriesLabel: "Planned",
          tooltipLabel: row.operator_name,
        },
        {
          id: `${row.operator_id}-unplanned-${index}`,
          y: row.operator_name,
          x: row.unplanned,
          segment: "unplanned",
          seriesLabel: "Unplanned",
          tooltipLabel: row.operator_name,
        },
      ];
    });

export const StackedBars = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(stackedRows, []);
  const totals = rows.reduce<Record<string, number>>((byOperator, row) => {
    byOperator[row.y] = (byOperator[row.y] ?? 0) + row.x;
    return byOperator;
  }, {});
  const medianValue = median(Object.values(totals));
  const maxTotal = Math.max(1, ...Object.values(totals));

  return (
    <Story title="Stacked horizontal bars / outage duration">
      <TanStackStackedBarsChart
        rows={rows}
        xAxisLabel="Minutes lost per year"
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        xDomain={[0, maxTotal]}
        colorDomain={["planned", "unplanned"]}
        palette="elcom"
        medianValue={medianValue ?? undefined}
        medianLabel="Peer group median"
        idPrefix="story-stacked"
        ariaLabel="Planned and unplanned outage duration by operator"
      />
    </Story>
  );
};

const rangeRows = (): RangeChartRow[] => {
  const byCanton = groups(
    priceDistribution2026Total.observations ?? [],
    (row) => row.cantonLabel ?? "",
  );
  return byCanton.flatMap(([cantonLabel, rows]) => {
    const values = rows
      .map((row) => Number(row.value))
      .filter((value) => Number.isFinite(value));
    if (values.length === 0) return [];
    const minValue = min(values) ?? 0;
    const maxValue = max(values) ?? 0;
    const minRow = rows.find((row) => Number(row.value) === minValue);
    const maxRow = rows.find((row) => Number(row.value) === maxValue);
    return [
      {
        id: cantonLabel,
        y: cantonLabel,
        min: minValue,
        max: maxValue,
        minLabel: minRow?.municipalityLabel ?? cantonLabel,
        maxLabel: maxRow?.municipalityLabel ?? cantonLabel,
        median: median(values) ?? 0,
        seriesLabel: "value",
      },
    ];
  });
};

export const StackedBarsCompact = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(stackedRows, []);
  const totals = rows.reduce<Record<string, number>>((byOperator, row) => {
    byOperator[row.y] = (byOperator[row.y] ?? 0) + row.x;
    return byOperator;
  }, {});
  const medianValue = median(Object.values(totals));
  const maxTotal = Math.max(1, ...Object.values(totals));
  const highlightCategory = rows[0]?.y;

  return (
    <Story title="Stacked horizontal bars / compact operator rows">
      <TanStackStackedBarsChart
        rows={rows}
        xAxisLabel="Minutes lost per year"
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        xDomain={[0, maxTotal]}
        colorDomain={["planned", "unplanned"]}
        palette="elcom"
        medianValue={medianValue ?? undefined}
        highlightCategory={highlightCategory}
        compact
        idPrefix="story-stacked-compact"
        ariaLabel="Planned and unplanned outage duration by operator"
      />
    </Story>
  );
};

export const RangeChart = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(rangeRows, []);
  const medianValue =
    priceDistribution2026Total.swissMedianObservations?.[0]?.value ?? undefined;
  const annotations = useMemo(
    () =>
      rows
        .filter((row) => ["Zurich", "Ticino", "Bern"].includes(row.y))
        .map((row) => ({
          id: row.id,
          y: row.y,
          x: row.min,
          label: row.y,
        })),
    [rows],
  );

  return (
    <Story title="Range / canton price spread">
      <TanStackRangeChart
        rows={rows}
        annotations={annotations}
        medianValue={medianValue}
        medianLabel="CH median"
        xAxisLabel="Rp./kWh"
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        colorDomain={["value"]}
        palette="elcom"
        sortingType="byMeasure"
        sortingOrder="asc"
        idPrefix="story-range"
        ariaLabel="Price spread by canton"
      />
    </Story>
  );
};

const groupedRows = (): GroupedBarRow[] => {
  const observations = operator31Vs814DynamicPriceComponents.observations ?? [];
  const operators = [...new Set(observations.map((row) => row.operator))];
  const palette = getPalette("elcom");
  const mapping = Object.fromEntries(
    operators.map((operator, index) => [
      operator,
      palette[index % palette.length],
    ]),
  );
  return observations
    .filter((row) => row.total != null)
    .slice(0, 10)
    .map((row, index) => {
      const value = Number(row.total);
      const minValue =
        row.lowestrate != null && row.gridusage != null
          ? value - row.gridusage + row.lowestrate
          : null;
      const maxValue =
        row.highestrate != null && row.gridusage != null
          ? value - row.gridusage + row.highestrate
          : null;
      return {
        id: `${row.operator}-${row.municipality}-${index}`,
        label: `${row.operatorLabel}, ${row.municipalityLabel}`,
        value,
        colorLabel: row.operator,
        color: mapping[row.operator],
        min: minValue,
        max: maxValue,
        entityLabel: row.operatorLabel ?? row.municipalityLabel ?? "",
      };
    });
};

export const GroupedBars = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const rows = useMemo(groupedRows, []);
  const colorDomain = [...new Set(rows.map((row) => row.colorLabel))];
  const palette = getPalette("elcom");
  const colorMapping = Object.fromEntries(
    colorDomain.map((label, index) => [label, palette[index % palette.length]]),
  );

  return (
    <Story title="Grouped bars / price components with dynamic ranges">
      <TanStackGroupedBarsChart
        rows={rows}
        title="Total price"
        xAxisLabel="Rp./kWh"
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        colorDomain={colorDomain}
        colorMapping={colorMapping}
        palette="elcom"
        idPrefix="story-grouped"
        ariaLabel="Price components per municipality"
      />
    </Story>
  );
};

const histogramValues = () =>
  (priceDistribution2026Total.observations ?? [])
    .map((row) => Number(row.value))
    .filter((value) => Number.isFinite(value));

export const Histogram = () => {
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const values = useMemo(histogramValues, []);
  const medianValue =
    priceDistribution2026Total.swissMedianObservations?.[0]?.value ?? undefined;

  return (
    <Story title="Histogram / price distribution">
      <TanStackHistogramChart
        values={values}
        medianValue={medianValue}
        medianLabel="CH median"
        xUnit="Rp./kWh"
        yAxisLabel="Number of municipalities"
        xFormat={formatDisplay}
        yFormat={formatAxis}
        annotations={[
          {
            id: "annotation-zurich",
            value: 27.2,
            label: "Zurich, Elektrizitätswerk der Stadt Zürich",
          },
          {
            id: "annotation-bern",
            value: 31.4,
            label: "Bern, Energie Wasser Bern",
          },
        ]}
        idPrefix="story-histogram"
        ariaLabel="Distribution of electricity prices in Switzerland"
      />
    </Story>
  );
};

const meta: Meta = {
  title: "Charts/TanStack",
};

export default meta;
