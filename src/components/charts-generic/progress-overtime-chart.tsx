import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";
import type { GenericObservation } from "src/domain/data";

import {
  ProgressOvertimeChart as LegacyProgressOvertimeChart,
  type ProgressOvertimeChartProps,
} from "./progress-overtime-chart-legacy";
import { ProgressOvertimeChart as TanStackProgressOvertimeChart } from "./progress-overtime-chart-tanstack";

type RendererProp = { renderer?: ChartRenderer };

export type { ProgressOvertimeChartProps };

export const ProgressOvertimeChart = <T extends GenericObservation>({
  renderer,
  ...props
}: ProgressOvertimeChartProps<T> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackProgressOvertimeChart {...props} />
  ) : (
    <LegacyProgressOvertimeChart {...props} />
  );
};
