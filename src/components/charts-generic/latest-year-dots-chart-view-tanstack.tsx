import { t } from "@lingui/macro";
import { Box } from "@mui/material";
import { type ComponentProps, type ComponentType, useMemo } from "react";

import { ColorMapping } from "src/domain/color-mapping";
import { ComponentFieldsFragment, GenericObservation } from "src/domain/data";
import {
  getPalette,
  useFormatAxisNumber,
  useFormatDisplayNumber,
} from "src/domain/helpers";
import { peerGroupOperatorName } from "src/domain/sunshine";
import { useIsMobile } from "src/lib/use-mobile";
import { chartPalette, palette } from "src/themes/palette";

import { ChartColorMapping, getChartColorMapping } from "./chart-color-mapping";
import { LegendItem } from "./legends/color";
import { type DotsChartRow, TanStackDotsChart } from "./tanstack/dots-chart";

type LatestYearChartViewProps<T extends GenericObservation> = {
  observations: T[];
  medianValue?: number;
  id: string;
  operatorLabel: string;
  compareWith?: string[];
  colorMapping?: ColorMapping;
  entityField: string;
  xField: {
    componentIri: string;
    axisLabel: string;
  };
  yField: {
    componentIri: string;
    axisLabel?: string;
  };
  segmentField: {
    componentIri: string;
    palette: string;
  };
  tooltipField: {
    componentIri: string;
  };
  measures: ComponentFieldsFragment[];
  dimensions: ComponentFieldsFragment[];
  aspectRatio?: number;
  medianLegend: string;
  otherOperatorsLegend: string;
  /**
   * Renders the chart in compact mode with stacked rows.
   * If not provided, defaults to true on mobile viewports.
   */
  compact?: boolean;
  chart?: ComponentType<ComponentProps<typeof TanStackDotsChart>>;
};

const ChartLegend: React.FC<{
  chartColorMappings: ChartColorMapping;
  compareWith: string[] | undefined;
  medianLegend: string;
  medianValue?: number;
  operatorLabel: string;
  otherOperatorsLegend: string;
}> = ({
  chartColorMappings,
  compareWith,
  medianLegend,
  medianValue,
  operatorLabel,
  otherOperatorsLegend,
}) => (
  <Box
    display="flex"
    position="relative"
    justifyContent="flex-start"
    alignItems="flex-start"
    flexWrap="wrap"
    minHeight="20px"
    gap={1}
  >
    <LegendItem
      item={operatorLabel}
      color={chartPalette.categorical[0]}
      symbol={"circle"}
    />
    {medianValue != null ? (
      <LegendItem
        item={medianLegend}
        color={palette.monochrome[800]}
        symbol={"diamond"}
      />
    ) : null}
    {chartColorMappings.map((item) => {
      if (
        item.label === peerGroupOperatorName ||
        item.label === operatorLabel
      ) {
        return null;
      }
      return (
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
          symbol={"circle"}
        />
      );
    })}

    {compareWith?.includes("sunshine.select-all") && (
      <LegendItem
        item={otherOperatorsLegend}
        color={palette.monochrome[200]}
        symbol={"circle"}
      />
    )}
  </Box>
);

export const LatestYearDotsChartView = <T extends GenericObservation>(
  props: LatestYearChartViewProps<T>,
) => {
  const {
    observations,
    medianValue,
    id,
    operatorLabel,
    compareWith,
    colorMapping,
    entityField,
    xField,
    yField,
    segmentField,
    tooltipField,
    aspectRatio = 0.15,
    medianLegend,
    otherOperatorsLegend,
    compact: compactProp,
    chart: DotsChart = TanStackDotsChart,
  } = props;

  const isMobile = useIsMobile();
  const compact = compactProp ?? isMobile;
  const formatAxis = useFormatAxisNumber();
  const formatDisplay = useFormatDisplayNumber();

  // Create chart colour mappings - either use provided colorMapping or build default
  const chartColorMappings = useMemo(() => {
    const mappings = getChartColorMapping({
      colorMapping,
      operatorLabel,
      observations,
      entityField,
    });
    return [...new Map(mappings.map((item) => [item.label, item])).values()];
  }, [colorMapping, operatorLabel, observations, entityField]);

  const { rows, chartColorMapping, colorDomain } = useMemo(() => {
    const isSelected = (observation: GenericObservation) =>
      String(observation[entityField] ?? "") === String(id);
    // Like D3, the selected operator gets no palette color of its own.
    const domain = [
      ...new Set(
        observations
          .filter((observation) => !isSelected(observation))
          .map((observation) =>
            String(observation[segmentField.componentIri] ?? ""),
          ),
      ),
    ].filter(Boolean);

    const fallbackColors = getPalette(segmentField.palette);
    const mapped = Object.fromEntries(
      chartColorMappings.map((item) => [item.label, item.color]),
    );
    const colorMappingForChart = Object.fromEntries(
      domain.map((label, index) => [
        label,
        mapped[label] ?? fallbackColors[index % fallbackColors.length],
      ]),
    );

    const rows: DotsChartRow[] = observations.flatMap((observation, index) => {
      const x = Number(observation[xField.componentIri]);
      const series = String(observation[segmentField.componentIri] ?? "");
      if (!Number.isFinite(x) || !series) return [];
      return [
        {
          id: `${series}-${String(
            observation[tooltipField.componentIri] ?? index,
          )}-${String(observation[yField.componentIri] ?? index)}-${index}`,
          x,
          y: String(observation[yField.componentIri] ?? ""),
          series,
          seriesLabel: series,
          color: colorMappingForChart[series],
          tooltipLabel: String(observation[tooltipField.componentIri] ?? ""),
          highlighted: isSelected(observation),
        },
      ];
    });

    return {
      rows,
      chartColorMapping: colorMappingForChart,
      colorDomain: domain,
    };
  }, [
    observations,
    segmentField.componentIri,
    segmentField.palette,
    xField.componentIri,
    yField.componentIri,
    tooltipField.componentIri,
    entityField,
    id,
    chartColorMappings,
  ]);

  return (
    <Box>
      <ChartLegend
        chartColorMappings={chartColorMappings}
        compareWith={compareWith}
        medianLegend={medianLegend}
        medianValue={medianValue}
        operatorLabel={operatorLabel}
        otherOperatorsLegend={otherOperatorsLegend}
      />
      <DotsChart
        rows={rows}
        medianValue={medianValue}
        xAxisLabel={xField.axisLabel}
        yAxisLabel={yField.axisLabel}
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        colorDomain={colorDomain}
        colorMapping={chartColorMapping}
        palette={segmentField.palette}
        compact={compact}
        aspectRatio={aspectRatio}
        allOperatorsSelected={Boolean(
          compareWith?.includes("sunshine.select-all"),
        )}
        idPrefix={`latest-year-dots-${id}`}
        ariaLabel={t({
          id: "dots-chart.aria-label",
          message: `${operatorLabel} compared with other operators`,
        })}
        ariaDescription={t({
          id: "dots-chart.aria-description",
          message:
            "Each dot is an operator; the diamond marks the peer-group median. Use the pointer or keyboard to inspect a category.",
        })}
      />
    </Box>
  );
};
