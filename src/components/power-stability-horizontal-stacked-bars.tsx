import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";

import {
  PowerStabilityHorizontalStackedBars as LegacyPowerStabilityHorizontalStackedBars,
  type PowerStabilityHorizontalStackedBarsProps,
} from "./power-stability-horizontal-stacked-bars-legacy";
import { PowerStabilityHorizontalStackedBars as TanStackPowerStabilityHorizontalStackedBars } from "./power-stability-horizontal-stacked-bars-tanstack";

type RendererProp = { renderer?: ChartRenderer };

export type { PowerStabilityHorizontalStackedBarsProps };

export const PowerStabilityHorizontalStackedBars = ({
  renderer,
  ...props
}: PowerStabilityHorizontalStackedBarsProps & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPowerStabilityHorizontalStackedBars {...props} />
  ) : (
    <LegacyPowerStabilityHorizontalStackedBars {...props} />
  );
};
