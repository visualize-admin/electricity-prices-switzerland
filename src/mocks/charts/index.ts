/**
 * Shared Storybook and unit-test fixtures for the charts.
 *
 * These modules intentionally sit in one place so every chart story exercises
 * the same real-world rows (and the same missing/duplicate/outlier cases)
 * instead of duplicating ad-hoc arrays. Most rows were recorded from the local
 * GraphQL endpoint; the sunshine JSON files are the same fixtures used by the
 * application tests.
 */

export { data as cantonMedianObservations } from "src/mocks/graphql/canton-2/ObservationsWithAllPriceComponents";
export { data as operator31StandardPriceComponents } from "src/mocks/graphql/operator-31-standard/ObservationsWithAllPriceComponents";
export { data as operator31Vs814DynamicPriceComponents } from "src/mocks/graphql/operator-31-vs-814-dynamic/ObservationsWithAllPriceComponents";
export { data as priceDistribution2026GridUsage } from "src/mocks/graphql/price-distribution-2026-h4-gridusage/Observations";

export { data as priceDistribution2026Total } from "src/mocks/graphql/price-distribution-2026-h4-total/Observations";
export { data as priceDistribution2027Total } from "src/mocks/graphql/price-distribution-2027-h4-total/Observations";
export {
  priceEvolutionObservations,
  priceEvolutionSinglePoint,
} from "./price-evolution";

import costsAndTariffs from "src/mocks/sunshine-costsAndTariffs-426.json";
import operationalStandards from "src/mocks/sunshine-operationalStandards-426.json";
import compliance from "src/mocks/sunshine-operationalStandards-compliance-mock.json";
import serviceQuality from "src/mocks/sunshine-operationalStandards-serviceQuality-mock.json";
import powerStability from "src/mocks/sunshine-powerStability-426.json";

export {
  compliance,
  costsAndTariffs,
  operationalStandards,
  powerStability,
  serviceQuality,
};
