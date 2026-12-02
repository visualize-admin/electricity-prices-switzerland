
import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";

import { PriceDistributionHistograms as LegacyPriceDistributionHistograms } from "./price-distribution-histogram-legacy";
import { PriceDistributionHistograms as TanStackPriceDistributionHistograms } from "./price-distribution-histogram-tanstack";

import type { ComponentProps } from "react";

type RendererProp = { renderer?: ChartRenderer };

export const PriceDistributionHistograms = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyPriceDistributionHistograms> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPriceDistributionHistograms {...props} />
  ) : (
    <LegacyPriceDistributionHistograms {...props} />
  );
};
