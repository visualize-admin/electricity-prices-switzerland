import { groups, max, min } from "d3";

import { getPalette } from "src/domain/helpers";

export type PriceGroup = {
  key: string;
  value: number;
  operatorLabel: string;
  municipalityLabel: string;
  count: number;
};

export type PriceGroupsData = {
  groups: PriceGroup[];
  groupsByValue: PriceGroup[];
  color: (operator: string) => string;
  countDomain: [number, number];
};

// Municipalities of the given operators with the same price, like the labels of the real chart
export const makePriceGroups = (
  observations: {
    value?: number | null;
    operatorLabel?: string | null;
    municipalityLabel?: string | null;
  }[],
  operators: string[]
): PriceGroupsData => {
  const groupsList = operators.flatMap((operator) =>
    groups(
      observations.filter(
        (d) => d.operatorLabel === operator && d.value != null
      ),
      (d) => d.value
    ).map(([value, municipalities]) => ({
      key: `${operator}-${value}`,
      value: value as number,
      operatorLabel: operator,
      municipalityLabel: municipalities[0].municipalityLabel ?? "",
      count: municipalities.length,
    }))
  );
  const counts = groupsList.map((d) => d.count);
  const countDomain: [number, number] = [min(counts) ?? 1, max(counts) ?? 1];
  return {
    countDomain,
    groups: groupsList,
    groupsByValue: [...groupsList].sort((a, b) => a.value - b.value),
    color: (operator) => getPalette("elcom")[operators.indexOf(operator)],
  };
};
