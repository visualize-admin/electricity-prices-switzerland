/**
 * Shared Storybook and unit-test fixtures for the charts.
 *
 * These modules intentionally sit in one place so every chart story exercises
 * the same real-world rows (and the same missing/duplicate/outlier cases)
 * instead of duplicating ad-hoc arrays. Most rows were recorded from the local
 * GraphQL endpoint; the sunshine JSON files are the same fixtures used by the
 * application tests.
 */

export { data as operator31Vs814DynamicPriceComponents } from "src/mocks/graphql/operator-31-vs-814-dynamic/ObservationsWithAllPriceComponents";

export { data as priceDistribution2026Total } from "src/mocks/graphql/price-distribution-2026-h4-total/Observations";
export {
  priceEvolutionObservations,
  priceEvolutionSinglePoint,
} from "./price-evolution";

import costsAndTariffs from "src/mocks/sunshine-costsAndTariffs-426.json";
import powerStability from "src/mocks/sunshine-powerStability-426.json";

export { costsAndTariffs, powerStability };
