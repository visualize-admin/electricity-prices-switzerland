import { PriceEvolutionLineCharts as PriceEvolutionLineChartsComponent } from "src/components/detail-page/price-evolution-line-chart";
import type { PriceComponent } from "src/domain/data";
import {
  priceEvolutionObservations,
  priceEvolutionSinglePoint,
} from "src/mocks/charts";

// The shared mock records the total price. Other price components have the
// same shape in production, so the story only renders the component it has.
const priceComponents: PriceComponent[] = ["total"];

export const PriceEvolutionLineCharts = () => (
  <PriceEvolutionLineChartsComponent
    observations={priceEvolutionObservations}
    entity="municipality"
    priceComponents={priceComponents}
  />
);

export const SinglePoint = () => (
  <PriceEvolutionLineChartsComponent
    observations={priceEvolutionSinglePoint}
    entity="municipality"
    priceComponents={priceComponents}
  />
);

export const MiniHighlight = () => (
  <PriceEvolutionLineChartsComponent
    observations={priceEvolutionObservations}
    entity="municipality"
    priceComponents={priceComponents}
    mini
    highlightYear={2027}
  />
);

const meta = {
  component: PriceEvolutionLineChartsComponent,
  title: "Charts/PriceEvolutionLineCharts",
};

export default meta;
