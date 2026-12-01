import { GetServerSideProps } from "next";
import { useMemo, useState } from "react";

import { EnergyPricesMap } from "src/components/energy-prices-map";
import {
  HighlightContext,
  HighlightValue,
} from "src/components/highlight-context";
import { MapProvider } from "src/components/map-context";
import { Entity, PriceComponent } from "src/domain/data";
import { getMapColorScale } from "src/domain/map-encodings";
import { useQueryStateEnergyPricesMap } from "src/domain/query-states";
import { PriceComponent as PriceComponentEnum } from "src/graphql/queries";
import { useEnrichedEnergyPricesData } from "src/hooks/use-enriched-energy-prices-data";
import { EMPTY_ARRAY } from "src/lib/empty-array";
import { defaultLocale } from "src/locales/config";

type Props = {
  locale: string;
};

export const getServerSideProps: GetServerSideProps<
  Props,
  { locale: string }
> = async ({ locale }) => {
  return {
    props: {
      locale: locale ?? defaultLocale,
    },
  };
};

// FIXME Support Sunshine indicators
const IndexPage = ({ locale }: Props) => {
  const [{ period, priceComponent, category, product }] =
    useQueryStateEnergyPricesMap();

  const enrichedEnergyPrices = useEnrichedEnergyPricesData({
    locale,
    priceComponent: priceComponent as PriceComponentEnum,
    filters: {
      period: [period],
      category: [category],
      product: [product],
    },
  });

  const observations = enrichedEnergyPrices.data?.observations ?? EMPTY_ARRAY;

  const swissMedianObservations =
    enrichedEnergyPrices.data?.swissMedianObservations ?? EMPTY_ARRAY;

  const medianValue = swissMedianObservations[0]?.value;

  const colorScale = useMemo(
    () =>
      getMapColorScale(
        "energyPrices",
        medianValue,
        observations.map((d) => d.value),
        period
      ),
    [medianValue, observations, period]
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const [highlightContext, setHighlightContext] = useState<HighlightValue>();
  const [entity, setEntity] = useState<Entity>("municipality");
  return (
    <MapProvider activeId={activeId} setActiveId={setActiveId} embed>
      <HighlightContext.Provider
        value={{
          value: highlightContext,
          setValue: setHighlightContext,
        }}
      >
        <EnergyPricesMap
          period={period}
          enrichedDataQuery={enrichedEnergyPrices}
          priceComponent={priceComponent as PriceComponent}
          colorScale={colorScale}
          entity={entity}
          setEntity={setEntity}
        />
      </HighlightContext.Provider>
    </MapProvider>
  );
};

export default IndexPage;
