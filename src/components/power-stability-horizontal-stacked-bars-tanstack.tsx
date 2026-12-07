import { t } from "@lingui/macro";
import { useLingui } from "@lingui/react";
import { Box } from "@mui/material";
import { max } from "d3";
import {
  type ComponentProps,
  type ComponentType,
  useMemo,
  useState,
} from "react";

import { TanStackStackedBarsChart } from "src/components/charts-generic/tanstack/stacked-bars-chart";
import {
  PowerStabilityChartProps,
  PowerStabilityRow,
  PowerStabilitySortableType,
  SortOptions,
} from "src/components/power-stability-chart";
import {
  useFormatAxisNumber,
  useFormatDisplayNumber,
} from "src/domain/helpers";
import { COUNT_PER_YEAR, PERCENT } from "src/domain/metrics";
import { peerGroupOperatorName } from "src/domain/sunshine";
import { useIsMobile } from "src/lib/use-mobile";
import { NonNullableProp } from "src/utils/non-nullable-prop";

export const PowerStabilityHorizontalStackedBars = (
  props: Omit<PowerStabilityChartProps, "viewBy" | "observations"> & {
    observations: PowerStabilityRow[];
    compact?: boolean;
    chart?: ComponentType<ComponentProps<typeof TanStackStackedBarsChart>>;
  },
) => {
  const {
    observations: observationsWithNullValues,
    id,
    operatorLabel,
    overallOrRatio,
    compact: compactProp,
    chart: StackedBarsChart = TanStackStackedBarsChart,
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
        d.planned != null && d.unplanned != null,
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
        (d) => d.operator_id.toString() === id,
      );
      if (currentOperatorIndex > -1) {
        const [currentOperator] = sorted.splice(currentOperatorIndex, 1);
        sorted.unshift(currentOperator);
      }

      const withoutMedian = sorted.filter(
        (d) => d.operator_name !== peerGroupOperatorName,
      );
      const median = sorted.find(
        (d) => d.operator_name === peerGroupOperatorName,
      );

      return {
        sortedDataWithoutMedian: withoutMedian,
        medianPeerGroupObservation: median,
      };
    }, [dataWithRatioApplied, sortByItem, sortDirection, id]);

  const { i18n } = useLingui();
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();

  const xAxisUnit =
    overallOrRatio === "ratio" ? i18n._(PERCENT) : i18n._(COUNT_PER_YEAR);
  const plannedLabel = t({
    id: "power-stability-trend-chart.sortable-legend-item.planned",
    message: "Planned",
  });
  const unplannedLabel = t({
    id: "power-stability-trend-chart.sortable-legend-item.unplanned",
    message: "Unplanned",
  });

  const rows = useMemo(
    () =>
      sortedDataWithoutMedian.flatMap((row) => {
        const operator = String(row.operator_name);
        return [
          {
            id: `${operator}-planned`,
            y: operator,
            x: row.planned ?? 0,
            segment: "planned",
            seriesLabel: plannedLabel,
            tooltipLabel: operator,
          },
          {
            id: `${operator}-unplanned`,
            y: operator,
            x: row.unplanned ?? 0,
            segment: "unplanned",
            seriesLabel: unplannedLabel,
            tooltipLabel: operator,
          },
        ];
      }),
    [sortedDataWithoutMedian, plannedLabel, unplannedLabel],
  );

  return (
    <Box>
      <SortOptions
        sortByItem={sortByItem}
        sortDirection={sortDirection}
        overallOrRatio={overallOrRatio}
        handleSortByItem={handleSortByItem}
      />
      <StackedBarsChart
        rows={rows}
        xAxisLabel={xAxisUnit}
        xDomain={xDomain}
        xFormat={formatDisplay}
        xTickFormat={formatAxis}
        colorDomain={["planned", "unplanned"]}
        palette="elcom"
        medianValue={
          overallOrRatio === "ratio"
            ? undefined
            : medianPeerGroupObservation?.total
        }
        medianLabel={
          medianPeerGroupObservation
            ? t({
                id: "legend-item.total-peer-group-median",
                message: "Total (Peer Group Median)",
              })
            : undefined
        }
        highlightCategory={operatorLabel}
        compact={compact}
        idPrefix={`power-stability-stacked-${id}`}
        ariaLabel={t({
          id: "stacked-bars-chart.aria-label",
          message: `Planned and unplanned outage duration for ${operatorLabel}`,
        })}
        ariaDescription={t({
          id: "stacked-bars-chart.aria-description",
          message:
            "Each row is an operator. The stacked lengths show planned and unplanned duration; the line marks the peer-group median total.",
        })}
      />
    </Box>
  );
};
