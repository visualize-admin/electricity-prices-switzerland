
import {
  type ChartRenderer,
  useResolvedChartRenderer,
} from "src/components/charts-generic/chart-renderer";

import {
  PriceComponentsBarChart as LegacyPriceComponentsBarChart,
  PriceComponentsCard as LegacyPriceComponentsCard,
} from "./price-components-bars-legacy";
import {
  PriceComponentsBarChart as TanStackPriceComponentsBarChart,
  PriceComponentsCard as TanStackPriceComponentsCard,
} from "./price-components-bars-tanstack";

import type { ComponentProps } from "react";

type RendererProp = { renderer?: ChartRenderer };

export const PriceComponentsBarChart = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyPriceComponentsBarChart> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPriceComponentsBarChart {...props} />
  ) : (
    <LegacyPriceComponentsBarChart {...props} />
  );
};

export const PriceComponentsCard = ({
  renderer,
  ...props
}: ComponentProps<typeof LegacyPriceComponentsCard> & RendererProp) => {
  const activeRenderer = useResolvedChartRenderer(renderer);
  return activeRenderer === "tanstack" ? (
    <TanStackPriceComponentsCard {...props} />
  ) : (
    <LegacyPriceComponentsCard {...props} />
  );
};
