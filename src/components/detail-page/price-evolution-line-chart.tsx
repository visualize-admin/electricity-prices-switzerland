
import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";

import {
  PriceEvolution as LegacyPriceEvolution,
  PriceEvolutionCard as LegacyPriceEvolutionCard,
  PriceEvolutionLineCharts as LegacyPriceEvolutionLineCharts,
} from "./price-evolution-line-chart-legacy";
import {
  PriceEvolution as TanStackPriceEvolution,
  PriceEvolutionCard as TanStackPriceEvolutionCard,
  PriceEvolutionLineCharts as TanStackPriceEvolutionLineCharts,
} from "./price-evolution-line-chart-tanstack";

import type { ComponentProps } from "react";

type RendererProp = { renderer?: ChartRenderer };

export const PriceEvolutionCard = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyPriceEvolutionCard> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPriceEvolutionCard {...props} />
  ) : (
    <LegacyPriceEvolutionCard {...props} />
  );
};

export const PriceEvolution = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyPriceEvolution> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPriceEvolution {...props} />
  ) : (
    <LegacyPriceEvolution {...props} />
  );
};

export const PriceEvolutionLineCharts = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyPriceEvolutionLineCharts> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPriceEvolutionLineCharts {...props} />
  ) : (
    <LegacyPriceEvolutionLineCharts {...props} />
  );
};
