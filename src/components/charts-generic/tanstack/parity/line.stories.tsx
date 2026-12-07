import { Box, Typography } from "@mui/material";

import { ProgressOvertimeChart } from "src/components/charts-generic/progress-overtime-chart";
import { ProgressOvertimeChart as TanStackProgressOvertimeChart } from "src/components/charts-generic/progress-overtime-chart-tanstack";
import { FullTanStackLineChart } from "src/components/charts-generic/tanstack/full-tanstack/line-chart";
import { PriceEvolutionLineCharts } from "src/components/detail-page/price-evolution-line-chart";
import { PriceEvolutionLineCharts as TanStackPriceEvolutionLineCharts } from "src/components/detail-page/price-evolution-line-chart-tanstack";
import { DesignStory } from "src/components/storybook/base-style";
import type { GenericObservation, PriceComponent } from "src/domain/data";
import { getPalette } from "src/domain/helpers";
import {
  costsAndTariffs,
  powerStability,
  priceEvolutionObservations,
  priceEvolutionSinglePoint,
} from "src/mocks/charts";

import type { Meta } from "@storybook/react";
import type { ReactNode } from "react";

const PRICE_COMPONENTS: PriceComponent[] = ["total"];

const ChartColumn = ({
  label,
  testId,
  children,
}: {
  label: string;
  testId: string;
  children: ReactNode;
}) => (
  <Box data-testid={testId} sx={{ minWidth: 0 }}>
    <Typography
      variant="overline"
      display="block"
      color="text.secondary"
      lineHeight={2}
    >
      {label}
    </Typography>
    {children}
  </Box>
);

const LineParity = ({
  title,
  legacy,
  next,
  full,
  note,
}: {
  title: string;
  legacy: ReactNode;
  next: ReactNode;
  full?: ReactNode;
  note?: string;
}) => (
  <DesignStory
    title={title}
    reference="Charts/TanStack Parity/Line — hand-built D3 (left) vs TanStack scene (right)"
  >
    <Box
      display="grid"
      gridTemplateColumns="1fr 1fr"
      gap={8}
      alignItems="start"
    >
      <ChartColumn label="Original chart (D3)" testId="legacy-chart">
        {legacy}
      </ChartColumn>
      <ChartColumn label="New chart (TanStack)" testId="new-chart">
        {next}
      </ChartColumn>
      {full && (
        <ChartColumn label="Full TanStack way (demo)" testId="full-chart">
          {full}
        </ChartColumn>
      )}
    </Box>
    {note && (
      <Typography variant="caption" color="text.secondary">
        {note}
      </Typography>
    )}
  </DesignStory>
);

const PriceEvolutionParity = ({
  title,
  observations,
  mini,
  highlightYear,
  note,
}: {
  title: string;
  observations: GenericObservation[];
  mini?: boolean;
  highlightYear?: number;
  note?: string;
}) => (
  <LineParity
    title={title}
    note={note}
    legacy={
      <PriceEvolutionLineCharts
        observations={observations}
        entity="municipality"
        priceComponents={PRICE_COMPONENTS}
        mini={mini}
        highlightYear={highlightYear}
        renderer="legacy"
      />
    }
    next={
      <PriceEvolutionLineCharts
        observations={observations}
        entity="municipality"
        priceComponents={PRICE_COMPONENTS}
        mini={mini}
        highlightYear={highlightYear}
        renderer="tanstack"
      />
    }
    full={
      <TanStackPriceEvolutionLineCharts
        observations={observations}
        entity="municipality"
        priceComponents={PRICE_COMPONENTS}
        mini={mini}
        highlightYear={highlightYear}
        chart={FullTanStackLineChart}
      />
    }
  />
);

const progressPalette = getPalette("elcom2");

const operatorNames = (observations: GenericObservation[]) =>
  [
    ...new Set(observations.map((row) => String(row.operator_name ?? ""))),
  ].filter(Boolean);

const colorMappingFor = (observations: GenericObservation[]) =>
  Object.fromEntries(
    operatorNames(observations).map((name, index) => [
      name,
      progressPalette[index % progressPalette.length],
    ]),
  );

const ProgressOvertimeParity = ({
  title,
  observations,
  operatorLabel,
  yField = "rate",
  yAxisLabel = "Rp./kWh",
  mini,
  note,
}: {
  title: string;
  observations: GenericObservation[];
  operatorLabel: string;
  yField?: string;
  yAxisLabel?: string;
  mini?: boolean;
  note?: string;
}) => {
  const operatorsNames = new Set(operatorNames(observations));
  const colorMapping = colorMappingFor(observations);

  return (
    <LineParity
      title={title}
      note={note}
      legacy={
        <ProgressOvertimeChart
          observations={observations}
          operatorLabel={operatorLabel}
          operatorsNames={operatorsNames}
          compareWith={[]}
          colorMapping={colorMapping}
          mini={mini}
          xField="year"
          yField={yField}
          yAxisLabel={yAxisLabel}
          entityField="operator_id"
          renderer="legacy"
        />
      }
      next={
        <ProgressOvertimeChart
          observations={observations}
          operatorLabel={operatorLabel}
          operatorsNames={operatorsNames}
          compareWith={[]}
          colorMapping={colorMapping}
          mini={mini}
          xField="year"
          yField={yField}
          yAxisLabel={yAxisLabel}
          entityField="operator_id"
          renderer="tanstack"
        />
      }
      full={
        <TanStackProgressOvertimeChart
          observations={observations}
          operatorLabel={operatorLabel}
          operatorsNames={operatorsNames}
          compareWith={[]}
          colorMapping={colorMapping}
          mini={mini}
          xField="year"
          yField={yField}
          yAxisLabel={yAxisLabel}
          entityField="operator_id"
          chart={FullTanStackLineChart}
        />
      }
    />
  );
};

// -- Price evolution --------------------------------------------------------

export const PriceEvolutionMultiSeries = () => (
  <PriceEvolutionParity
    title="Price evolution — multi-series with a missing year"
    observations={priceEvolutionObservations}
    note="Zürich has no 2020 observation. Both charts connect the surrounding observations without introducing a gap."
  />
);

export const PriceEvolutionSinglePoint = () => (
  <PriceEvolutionParity
    title="Price evolution — single point"
    observations={priceEvolutionSinglePoint}
    note="The shared fixture contains one observation; both charts should render a dot without a line."
  />
);

export const PriceEvolutionMiniHighlight = () => (
  <PriceEvolutionParity
    title="Price evolution — mini with highlighted year"
    observations={priceEvolutionObservations}
    mini
    highlightYear={2027}
    note="Compact chart with the highlighted-year rule, dot and value label."
  />
);

// -- Progress overtime ------------------------------------------------------

const networkCostRows = costsAndTariffs.networkCosts.yearlyData;
const progressOperators = [
  "Fluxonomy Energy",
  "Zephyrion Grid",
  "BlueNova Energy",
  "Fluxwave Energy",
  "Enerlytix Corp",
  "EcoVerra Solutions",
];
const progressObservations = networkCostRows.filter((row) =>
  progressOperators.includes(row.operator_name),
);
const progressSinglePoint = networkCostRows.slice(0, 1);

const stabilityObservations = powerStability.saidi.yearlyData;

export const ProgressOvertimeMultiSeries = () => (
  <ProgressOvertimeParity
    title="Progress overtime — multi-series"
    observations={progressObservations}
    operatorLabel="Fluxonomy Energy"
    note="Six operators from the shared network-costs fixture (2024 and 2025)."
  />
);

export const ProgressOvertimeSinglePoint = () => (
  <ProgressOvertimeParity
    title="Progress overtime — single point"
    observations={progressSinglePoint}
    operatorLabel="Zephyrion Grid"
    note="A single shared row; both charts should draw a dot instead of a line."
  />
);

export const ProgressOvertimeMini = () => (
  <ProgressOvertimeParity
    title="Progress overtime — mini"
    observations={progressObservations}
    operatorLabel="Fluxonomy Energy"
    mini
    note="Compact mode hides the legend and keeps the compact margins."
  />
);

export const ProgressOvertimePowerStability = () => (
  <ProgressOvertimeParity
    title="Progress overtime — power stability fixture"
    observations={stabilityObservations}
    operatorLabel="Fluxonomy Energy"
    yField="total"
    yAxisLabel="SAIDI"
    note="The shared SAIDI fixture is unbalanced: most operators only have 2024, so a missing year must not become NaN."
  />
);

const meta = {
  title: "Charts/TanStack Parity/Line",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
