import { t } from "@lingui/macro";
import { Box } from "@mui/material";
import { sortBy } from "lodash";
import { useCallback, useMemo } from "react";

import { getChartColorMapping } from "src/components/charts-generic/chart-color-mapping";
import { NoDataHint } from "src/components/hint";
import type { GenericObservation } from "src/domain/data";
import { useFormatAxisNumber } from "src/domain/helpers";
import { peerGroupOperatorName } from "src/domain/sunshine";
import { palette as themePalette } from "src/themes/palette";

import { LegendItem } from "./legends/color";
import { type LineChartRow, TanStackLineChart } from "./tanstack/line-chart";

interface ProgressOvertimeChartProps<
  T extends GenericObservation = GenericObservation,
> {
  observations: T[];
  operatorLabel: string;
  operatorsNames: Set<string>;
  compareWith: string[];
  colorMapping?: Record<string, string>;
  mini?: boolean;
  // Field configuration
  xField: string;
  yField: string;
  yAxisLabel?: string;
  /** Defaults to axis number formatting from useFormatAxisNumber */
  yAxisFormat?: (d: number, i: number) => string;
  entityField?: string;
}

const asFiniteNumber = (value: unknown): number | null => {
  const number = Number(value);
  return value != null && Number.isFinite(number) ? number : null;
};

export const ProgressOvertimeChart = <T extends GenericObservation>(
  props: ProgressOvertimeChartProps<T>,
) => {
  const {
    observations,
    operatorLabel,
    operatorsNames,
    compareWith = [],
    colorMapping,
    mini = false,
    xField,
    yField,
    yAxisLabel,
    yAxisFormat,
    entityField = "operator_id",
  } = props;

  const formatAxis = useFormatAxisNumber();

  const hasNotSelectedAll = !compareWith.includes("sunshine.select-all");
  const showInteractions = hasNotSelectedAll;

  const shouldShowOtherOperatorsLegend = compareWith.includes(
    "sunshine.select-all",
  );

  // Keep the hand-built palette selection: an explicit color mapping only
  // replaces the per-operator colours, it does not switch to monochrome.
  const palette = colorMapping
    ? "elcom2"
    : shouldShowOtherOperatorsLegend
      ? "monochrome"
      : "elcom2";

  const sortedObservations = useMemo(() => {
    return sortBy(observations, [
      (d) => (d.operator_name === operatorLabel ? 1 : 0),
    ]).filter((d) => d[entityField] !== operatorLabel);
  }, [observations, entityField, operatorLabel]);

  // Create chart colour mappings - either use provided colorMapping or build
  // the default operator + peer-group palette assignment.
  const chartColorMappings = useMemo(() => {
    const mappings = getChartColorMapping({
      colorMapping,
      operatorLabel,
      observations,
      entityField,
    });
    return [...new Map(mappings.map((item) => [item.label, item])).values()];
  }, [colorMapping, operatorLabel, observations, entityField]);

  const rows = useMemo<LineChartRow[]>(
    () =>
      sortedObservations
        .map((observation) => {
          const series = String(observation.operator_name ?? "");
          return {
            x: String(observation[xField] ?? ""),
            y: asFiniteNumber(observation[yField]),
            series,
            colorLabel: series,
          };
        })
        .filter((row) => row.series !== "" && row.x !== ""),
    [sortedObservations, xField, yField],
  );

  const colorDomain = useMemo(
    () => [
      ...new Set([
        // Same order as D3, so unmapped operators get the same palette color.
        ...operatorsNames,
        ...chartColorMappings.map((item) => item.label),
        ...rows.map((row) => row.series),
      ]),
    ],
    [chartColorMappings, operatorsNames, rows],
  );

  const chartColorMapping = useMemo(
    () =>
      Object.fromEntries(
        chartColorMappings.map((item) => [item.label, item.color]),
      ),
    [chartColorMappings],
  );

  // Stable functions so the chart is not rebuilt on every render.
  const yTickFormat = useMemo(
    () => (yAxisFormat ? (value: number) => yAxisFormat(value, 0) : formatAxis),
    [yAxisFormat, formatAxis],
  );
  const seriesLabel = useCallback(
    (series: string) =>
      series === peerGroupOperatorName
        ? t({
            id: "legend-item.peer-group-median",
            message: "Peer Group Median",
          })
        : series,
    [],
  );

  const chartTitle =
    yAxisLabel ?? t({ id: "line-chart.observations", message: "Observations" });

  if (observations.length === 0) {
    return <NoDataHint />;
  }

  return (
    <Box>
      {!mini && (
        <Box
          display="flex"
          position="relative"
          justifyContent="flex-start"
          alignItems="flex-start"
          flexWrap="wrap"
          minHeight="20px"
          gap={2}
        >
          {chartColorMappings.map((item) => (
            <LegendItem
              key={item.label}
              item={
                item.label === peerGroupOperatorName
                  ? t({
                      id: "legend-item.peer-group-median",
                      message: "Peer Group Median",
                    })
                  : item.label
              }
              color={item.color}
              symbol={
                item.label === peerGroupOperatorName ? "dash-dot-line" : "line"
              }
            />
          ))}
          {shouldShowOtherOperatorsLegend && (
            <LegendItem
              item={t({
                id: "progress-overtime-chart.legend-item.other-operators",
                message: "Other operators",
              })}
              color={themePalette.monochrome[200]}
              symbol={"line"}
            />
          )}
        </Box>
      )}

      <TanStackLineChart
        rows={rows}
        ariaLabel={t({
          id: "line-chart.aria-label",
          message: `${chartTitle} over time`,
        })}
        ariaDescription={
          showInteractions
            ? t({
                id: "line-chart.aria-description.progress-overtime",
                message:
                  "Use the pointer or keyboard to inspect the value for each operator and year.",
              })
            : t({
                id: "line-chart.aria-description.progress-overtime-static",
                message: "Comparison of the selected operators over time.",
              })
        }
        yAxisLabel={yAxisLabel}
        yTickFormat={yTickFormat}
        colorDomain={colorDomain}
        colorMapping={chartColorMapping}
        palette={palette}
        mini={mini}
        medianSeries={peerGroupOperatorName}
        tooltipType="multiple"
        seriesLabel={seriesLabel}
        showRuler
        interactive={showInteractions}
      />
    </Box>
  );
};
