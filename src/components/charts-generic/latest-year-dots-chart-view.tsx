import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";
import type { GenericObservation } from "src/domain/data";

import {
  LatestYearDotsChartView as LegacyLatestYearDotsChartView,
  type LatestYearChartViewProps,
} from "./latest-year-dots-chart-view-legacy";
import { LatestYearDotsChartView as TanStackLatestYearDotsChartView } from "./latest-year-dots-chart-view-tanstack";

type RendererProp = { renderer?: ChartRenderer };

export type { LatestYearChartViewProps };

export const LatestYearDotsChartView = <T extends GenericObservation>({
  renderer,
  ...props
}: LatestYearChartViewProps<T> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackLatestYearDotsChartView {...props} />
  ) : (
    <LegacyLatestYearDotsChartView {...props} />
  );
};
