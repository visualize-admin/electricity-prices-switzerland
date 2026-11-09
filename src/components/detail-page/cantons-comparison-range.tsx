
import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";

import { CantonsComparisonRangePlots as LegacyCantonsComparisonRangePlots } from "./cantons-comparison-range-legacy";
import { CantonsComparisonRangePlots as TanStackCantonsComparisonRangePlots } from "./cantons-comparison-range-tanstack";

import type { ComponentProps } from "react";

type RendererProp = { renderer?: ChartRenderer };

export const CantonsComparisonRangePlots = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyCantonsComparisonRangePlots> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackCantonsComparisonRangePlots {...props} />
  ) : (
    <LegacyCantonsComparisonRangePlots {...props} />
  );
};
