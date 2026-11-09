import { median } from "d3";

import type { ColorMapping } from "src/domain/color-mapping";
import type {
  ComponentFieldsFragment,
  GenericObservation,
} from "src/domain/data";
import { peerGroupOperatorName } from "src/domain/sunshine";
import { costsAndTariffs, powerStability } from "src/mocks/charts";

const NETWORK_COST_YEAR = 2025;
const POWER_STABILITY_YEAR = 2024;

const networkCostRows = costsAndTariffs.networkCosts.yearlyData.filter(
  (row) => row.year === NETWORK_COST_YEAR,
);

export const latestYearNetworkCosts = networkCostRows;
export const latestYearNetworkCostsMedian =
  costsAndTariffs.networkCosts.peerGroupMedianRate ?? undefined;

/**
 * The compact story uses the two smaller network levels so the side-by-side
 * rows stay readable. Both charts receive exactly the same rows.
 */
export const compactNetworkCosts = networkCostRows.filter((row) =>
  ["NE6", "NE7"].includes(row.network_level),
);

const selectedNetworkCostRow = latestYearNetworkCosts[0];
const selectedCompactRow = compactNetworkCosts[0];

export const networkCostSelection = {
  id: String(selectedNetworkCostRow?.operator_id ?? ""),
  operatorLabel: selectedNetworkCostRow?.operator_name ?? "",
  medianValue: latestYearNetworkCostsMedian,
};

export const compactNetworkCostSelection = {
  id: String(selectedCompactRow?.operator_id ?? ""),
  operatorLabel: selectedCompactRow?.operator_name ?? "",
  medianValue: latestYearNetworkCostsMedian,
};

const stabilityRows = powerStability.saidi.yearlyData.filter(
  (row): row is typeof row & { total: number; unplanned: number } =>
    row.year === POWER_STABILITY_YEAR &&
    row.total != null &&
    row.unplanned != null,
);

const stabilityMedian = median(stabilityRows.map((row) => row.total)) ?? 0;

export type PowerStabilityFixtureRow = {
  year: number;
  operator_id: number;
  operator_name: string;
  total: number;
  unplanned: number;
  planned: number;
};

export const powerStabilityRows: PowerStabilityFixtureRow[] = [
  ...stabilityRows.map((row) => ({
    ...row,
    unplanned: row.unplanned,
    planned: row.total - row.unplanned,
  })),
  // The production chart reads the peer-group median from a dedicated row.
  // The shared fixture only has the operator rows, so derive the same row from
  // the fixture's 2024 median total (which equals `saidi.peerGroupTotal`).
  {
    year: POWER_STABILITY_YEAR,
    operator_id: -1,
    operator_name: peerGroupOperatorName,
    total: stabilityMedian,
    unplanned: 0,
    planned: stabilityMedian,
  },
];

const selectedStabilityRow = powerStabilityRows.find(
  (row) => row.operator_name !== peerGroupOperatorName,
);

export const powerStabilitySelection = {
  id: String(selectedStabilityRow?.operator_id ?? ""),
  operatorLabel: selectedStabilityRow?.operator_name ?? "",
  medianValue: stabilityMedian,
};

type DotsViewProps = {
  observations: GenericObservation[];
  medianValue?: number;
  id: string;
  operatorLabel: string;
  compareWith?: string[];
  colorMapping?: ColorMapping;
  compact?: boolean;
};

const baseDotsProps = ({
  observations,
  medianValue,
  id,
  operatorLabel,
  compareWith,
  colorMapping,
  compact,
}: DotsViewProps) => ({
  observations,
  medianValue,
  id,
  operatorLabel,
  compareWith,
  colorMapping,
  entityField: "operator_id",
  xField: {
    componentIri: "rate",
    axisLabel: "CHF / year",
  },
  yField: {
    componentIri: "network_level",
  },
  segmentField: {
    componentIri: "operator_name",
    palette: compareWith?.includes("sunshine.select-all")
      ? "elcom-categorical-3"
      : "elcom2",
  },
  tooltipField: {
    componentIri: "year",
  },
  measures: [
    {
      iri: "rate",
      label: "Rate",
      __typename: "Measure",
    },
  ] satisfies ComponentFieldsFragment[],
  dimensions: [
    {
      iri: "operator_name",
      label: "Operator",
      __typename: "NominalDimension",
    },
  ] satisfies ComponentFieldsFragment[],
  aspectRatio: 0.15,
  medianLegend: "Peer Group Median",
  otherOperatorsLegend: "Other operators",
  compact,
});

export const dotsLatestYearProps = baseDotsProps({
  observations: latestYearNetworkCosts,
  medianValue: networkCostSelection.medianValue,
  id: networkCostSelection.id,
  operatorLabel: networkCostSelection.operatorLabel,
  compact: false,
});

export const dotsAllOperatorsProps = baseDotsProps({
  observations: latestYearNetworkCosts,
  medianValue: networkCostSelection.medianValue,
  id: networkCostSelection.id,
  operatorLabel: networkCostSelection.operatorLabel,
  compareWith: ["sunshine.select-all"],
  compact: false,
});

export const dotsCompactHighlightedProps = baseDotsProps({
  observations: compactNetworkCosts,
  medianValue: compactNetworkCostSelection.medianValue,
  id: compactNetworkCostSelection.id,
  operatorLabel: compactNetworkCostSelection.operatorLabel,
  compact: true,
});
