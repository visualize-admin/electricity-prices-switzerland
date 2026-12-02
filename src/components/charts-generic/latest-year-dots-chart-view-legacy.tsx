import { t } from "@lingui/macro";
import { Box, Typography } from "@mui/material";
import { groupBy } from "lodash";
import { useMemo } from "react";
import React from "react";

import { DotRowLine } from "src/components/charts-generic/dot-plot/dot-row-line";
import PlotArea from "src/components/charts-generic/dot-plot/plot-area";
import { ColorMapping } from "src/domain/color-mapping";
import { ComponentFieldsFragment, GenericObservation } from "src/domain/data";
import { peerGroupOperatorName } from "src/domain/sunshine";
import { useIsMobile } from "src/lib/use-mobile";
import { chartPalette, palette } from "src/themes/palette";

import { AxisHeightCategories } from "./axis/axis-height-categories";
import { AxisWidthLinear } from "./axis/axis-width-linear";
import { ChartColorMapping, getChartColorMapping } from "./chart-color-mapping";
import { ChartContainer, ChartSvg } from "./containers";
import { DotPlot } from "./dot-plot/dot-plot-state";
import { Dots } from "./dot-plot/dots";
import { DotPlotMedian } from "./dot-plot/median";
import { Tooltip } from "./interaction/tooltip";
import { LegendItem } from "./legends/color";
import { InteractionDotted } from "./overlay/interaction-dotted";

export type LatestYearChartViewProps<T extends GenericObservation> = {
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
    {medianValue ? (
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
  props: LatestYearChartViewProps<T>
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
    measures,
    dimensions,
    aspectRatio = 0.15,
    medianLegend,
    otherOperatorsLegend,
    compact: compactProp,
  } = props;

  const isMobile = useIsMobile();
  const compact = compactProp ?? isMobile;

  // Create chart color mappings - either use provided colorMapping or build default
  const chartColorMappings = useMemo(() => {
    return getChartColorMapping({
      colorMapping,
      operatorLabel,
      observations,
      entityField,
    });
  }, [colorMapping, operatorLabel, observations, entityField]);

  // Group data by y-value for compact view
  const { dataByYValue, yValuesSorted } = useMemo(() => {
    if (!compact) return { dataByYValue: {}, yValuesSorted: [] };
    const yFieldKey = yField.componentIri;
    const grouped = groupBy(observations, (d) => d[yFieldKey] as string);
    const sorted = [
      ...new Set(observations.map((d) => d[yFieldKey] as string)),
    ];
    return { dataByYValue: grouped, yValuesSorted: sorted };
  }, [compact, observations, yField.componentIri]);

  const dotAreaHeight = 60;
  const axisHeight = 20;
  const rowHeight = dotAreaHeight + axisHeight;

  return (
    <DotPlot
      medianValue={medianValue}
      data={observations}
      fields={{
        x: xField,
        y: yField,
        segment: segmentField,
        style: {
          entity: entityField,
          colorMapping: colorMapping,
          colorAcc: "operator_name",
          highlightValue: id,
        },
        tooltip: tooltipField,
      }}
      measures={measures}
      dimensions={dimensions}
      aspectRatio={aspectRatio}
      isMobile={compact}
    >
      <ChartLegend
        chartColorMappings={chartColorMappings}
        compareWith={compareWith}
        medianLegend={medianLegend}
        medianValue={medianValue}
        operatorLabel={operatorLabel}
        otherOperatorsLegend={otherOperatorsLegend}
      />
      {compact ? (
        <Box position="relative" mt={2}>
          {yValuesSorted.map((yValue, i) => (
            <Box position="relative" key={i}>
              <Box position="relative" top={16}>
                <Tooltip type="multiple" forceYAnchor id={yValue} />
              </Box>

              <Typography variant="caption" fontWeight="bold" pl={1}>
                {yValue}
              </Typography>
              <ChartSvg height={rowHeight} style={{ position: "static" }}>
                <AxisWidthLinear format="number" />
                <PlotArea>
                  <DotRowLine />
                  <Dots data={dataByYValue[yValue]} compareWith={compareWith} />
                  <InteractionDotted id={yValue} data={dataByYValue[yValue]} />
                </PlotArea>
              </ChartSvg>
            </Box>
          ))}
        </Box>
      ) : (
        <ChartContainer>
          <ChartSvg>
            <AxisWidthLinear format="number" />
            <AxisHeightCategories />
            <PlotArea>
              <Dots compareWith={compareWith} />
              <InteractionDotted />
              <DotPlotMedian />
            </PlotArea>
          </ChartSvg>
          <Tooltip type="multiple" forceYAnchor />
        </ChartContainer>
      )}
    </DotPlot>
  );
};
