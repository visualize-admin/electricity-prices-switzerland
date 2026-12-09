import { t } from "@lingui/macro";
import { useLingui } from "@lingui/react";
import { Box, Typography } from "@mui/material";
import { max } from "d3";
import { groupBy } from "lodash";
import React, { useState, useMemo } from "react";

import {
  AnnotationX,
  AnnotationXLabel,
} from "src/components/charts-generic/annotation/annotation-x";
import { AxisHeightCategories } from "src/components/charts-generic/axis/axis-height-categories";
import { AxisWidthLinear } from "src/components/charts-generic/axis/axis-width-linear";
import {
  BarRowLine,
  MedianVerticalLine,
} from "src/components/charts-generic/bars/bar-row-line";
import {
  BarsStacked,
  BarsStackedAxis,
} from "src/components/charts-generic/bars/bars-stacked";
import { StackedBarsChart } from "src/components/charts-generic/bars/bars-stacked-state";
import {
  ChartContainer,
  ChartSvg,
} from "src/components/charts-generic/containers";
import PlotArea from "src/components/charts-generic/dot-plot/plot-area";
import { Tooltip } from "src/components/charts-generic/interaction/tooltip";
import {
  PowerStabilityChartProps,
  PowerStabilityRow,
  PowerStabilitySortableType,
  SortOptions,
  InteractionStackedBars,
} from "src/components/power-stability-chart";
import { PERCENT, COUNT_PER_YEAR } from "src/domain/metrics";
import { peerGroupOperatorName } from "src/domain/sunshine";
import { useIsMobile } from "src/lib/use-mobile";
import { NonNullableProp } from "src/utils/non-nullable-prop";

export type PowerStabilityHorizontalStackedBarsProps = Omit<
  PowerStabilityChartProps,
  "viewBy" | "observations"
> & {
  observations: PowerStabilityRow[];
  compact?: boolean;
};

export const PowerStabilityHorizontalStackedBars = (
  props: PowerStabilityHorizontalStackedBarsProps
) => {
  const {
    observations: observationsWithNullValues,
    id,
    operatorLabel,
    overallOrRatio,
    compact: compactProp,
  } = props;

  const isMobile = useIsMobile();
  const compact = compactProp ?? isMobile;
  const [sortByItem, setSortByItem] =
    useState<PowerStabilitySortableType>("planned");

  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  const handleSortByItem = (item: PowerStabilitySortableType) => {
    if (sortByItem === item) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortByItem(item);
      setSortDirection("asc");
    }
  };

  const { dataWithRatioApplied, xDomain } = useMemo(() => {
    const observations = observationsWithNullValues.filter(
      (d): d is NonNullableProp<typeof d, "planned" | "unplanned"> =>
        d.planned != null && d.unplanned != null
    );
    const data = observations.map((d) => {
      const unplanned = d.unplanned ?? 0;
      const total = d.planned + unplanned;
      if (overallOrRatio === "ratio" && total > 0) {
        // Derive planned from the unplanned share so the stacked values add up
        // to exactly 100. Computing both shares separately can yield
        // 100.00000000000001, which the axis' .nice() then rounds up to 110.
        const unplannedRatio = (unplanned / total) * 100;
        return {
          ...d,
          planned: 100 - unplannedRatio,
          unplanned: unplannedRatio,
          total,
        };
      }
      return {
        ...d,
        total,
      };
    });

    const maxVal = max(data, (d) => d.planned + (d.unplanned ?? 0)) ?? 0;
    const domain: [number, number] =
      overallOrRatio === "ratio" ? [0, 100] : [0, maxVal];

    return {
      dataWithRatioApplied: data,
      xDomain: domain,
      maxValue: maxVal,
    };
  }, [observationsWithNullValues, overallOrRatio]);

  const { sortedDataWithoutMedian, medianPeerGroupObservation } =
    useMemo(() => {
      const sorted = [...dataWithRatioApplied].sort((a, b) => {
        if (a.operator_id.toString() === id) return -1;
        if (b.operator_id.toString() === id) return 1;

        const aUnplanned = a.unplanned ?? 0;
        const bUnplanned = b.unplanned ?? 0;

        switch (sortByItem) {
          case "operator":
            return a.operator_name.localeCompare(b.operator_name);
          case "planned":
            return b.planned - a.planned;
          case "unplanned":
            return bUnplanned - aUnplanned;
          case "total":
            return b.planned + bUnplanned - (a.planned + aUnplanned);
          default:
            return 0;
        }
      });

      if (sortDirection === "asc") {
        sorted.reverse();
      }

      // Move current operator to the top
      const currentOperatorIndex = sorted.findIndex(
        (d) => d.operator_id.toString() === id
      );
      if (currentOperatorIndex > -1) {
        const [currentOperator] = sorted.splice(currentOperatorIndex, 1);
        sorted.unshift(currentOperator);
      }

      const withoutMedian = sorted.filter(
        (d) => d.operator_name !== peerGroupOperatorName
      );
      const median = sorted.find(
        (d) => d.operator_name === peerGroupOperatorName
      );

      return {
        sortedDataWithoutMedian: withoutMedian,
        medianPeerGroupObservation: median,
      };
    }, [dataWithRatioApplied, sortByItem, sortDirection, id]);

  // Group data by operator name for compact view
  const { dataByOperator, operatorsSorted } = useMemo(() => {
    if (!compact) return { dataByOperator: {}, operatorsSorted: [] };

    const grouped = groupBy(sortedDataWithoutMedian, (d) => d.operator_name);
    const sorted = sortedDataWithoutMedian.map((d) => d.operator_name);
    // Remove duplicates while preserving order
    const uniqueSorted = [...new Set(sorted)];

    return { dataByOperator: grouped, operatorsSorted: uniqueSorted };
  }, [compact, sortedDataWithoutMedian]);
  const barAreaHeight = 46;
  const axisHeight = 32;
  const rowHeight = barAreaHeight + axisHeight;

  const { i18n } = useLingui();

  const xAxisUnit =
    overallOrRatio === "ratio" ? i18n._(PERCENT) : i18n._(COUNT_PER_YEAR);

  return (
    <StackedBarsChart
      data={sortedDataWithoutMedian}
      fields={{
        x: {
          componentIri: ["planned", "unplanned"],
          axisUnit: xAxisUnit,
          axisLabel: xAxisUnit,
        },
        domain: xDomain,
        annotation: medianPeerGroupObservation
          ? [
              {
                value: medianPeerGroupObservation.total,
                avgLabel: t({
                  id: "legend-item.total-peer-group-median",
                  message: "Total (Peer Group Median)",
                }),
              },
            ]
          : [],
        y: {
          componentIri: "operator_name",
        },
        label: { componentIri: "avgLabel" },
        segment: {
          palette: "elcom",
          type: "stacked",
          componentIri: "unplanned",
        },
        style: {
          colorDomain: ["planned", "unplanned"],
          opacityDomain: [],
          colorAcc: "operator",
          opacityAcc: "year",
          highlightValue: id,
        },
      }}
      measures={[
        {
          iri: "planned",
          label: t({
            id: "power-stability-trend-chart.sortable-legend-item.planned",
            message: "Planned",
          }),
          __typename: "Measure",
        },
        {
          iri: "unplanned",
          label: t({
            id: "power-stability-trend-chart.sortable-legend-item.unplanned",
            message: "Unplanned",
          }),
          __typename: "Measure",
        },
      ]}
      dimensions={[
        {
          iri: "operator_name",
          label: "Operator",
          __typename: "NominalDimension",
        },
      ]}
      isMobile={compact}
    >
      <SortOptions
        sortByItem={sortByItem}
        sortDirection={sortDirection}
        overallOrRatio={overallOrRatio}
        handleSortByItem={handleSortByItem}
      />
      {compact ? (
        <Box position="relative" mt={overallOrRatio === "ratio" ? 2 : undefined}>
          {overallOrRatio !== "ratio" && (
            <AnnotationXLabel symbol="line" position="static" />
          )}
          {operatorsSorted.map((operatorName) => {
            const rowData = dataByOperator[operatorName];
            const medianTotal = medianPeerGroupObservation?.total;
            const isHighlighted = operatorName === operatorLabel;

            return (
              <Box position="relative" key={operatorName}>
                <Box position="relative" top={24}>
                  <Tooltip type="multiple" forceYAnchor id={operatorName} />
                </Box>

                <Box display="flex" justifyContent="space-between" gap={2}>
                  <Typography
                    variant="caption"
                    pl={1}
                    sx={{
                      fontWeight: isHighlighted ? "bold" : "normal",
                    }}
                  >
                    {operatorName}
                  </Typography>
                  <Typography variant="caption" flexShrink={0}>
                    {xAxisUnit}
                  </Typography>
                </Box>
                <ChartSvg height={rowHeight} style={{ position: "static" }}>
                  <AxisWidthLinear format="number" hideLabel />
                  <PlotArea>
                    <BarRowLine />
                    <BarsStacked data={rowData} />
                    {medianTotal !== undefined &&
                      overallOrRatio !== "ratio" && (
                        <MedianVerticalLine value={medianTotal} />
                      )}
                    <InteractionStackedBars id={operatorName} data={rowData} />
                  </PlotArea>
                </ChartSvg>
              </Box>
            );
          })}
        </Box>
      ) : (
        <ChartContainer>
          <ChartSvg>
            <AxisWidthLinear />
            <AxisHeightCategories
              hideXAxis
              highlightedCategory={operatorLabel}
            />
            <PlotArea>
              <BarsStacked />
              <InteractionStackedBars />
            </PlotArea>
            {overallOrRatio !== "ratio" && <AnnotationX />}
            <BarsStackedAxis />
          </ChartSvg>
          <Tooltip type="multiple" />
          {overallOrRatio !== "ratio" && <AnnotationXLabel />}
        </ChartContainer>
      )}
    </StackedBarsChart>
  );
};
