import { Box } from "@mui/material";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Provider } from "urql";
import { fromValue, never } from "wonka";

import {
  EnergyPricesMap,
  EnergyPricesMapProps,
} from "src/components/energy-prices-map";
import { Loading } from "src/components/hint";
import { MapProvider } from "src/components/map-context";
import SunshineMap from "src/components/sunshine-map";
import { useGeoData } from "src/data/geo";
import { ElectricityCategory, PriceComponent } from "src/domain/data";
import { useIndicatorValueFormatter } from "src/domain/helpers";
import { thresholdEncodings } from "src/domain/map-encodings";
import { QueryStateSunshineSaidiSaifiType } from "src/domain/query-states";
import { PaperSize } from "src/domain/screenshot";
import { NetworkLevel, SunshineIndicator } from "src/domain/sunshine";
import { SunshineDataIndicatorRow } from "src/graphql/queries";
import { PriceComponent as PriceComponentEnum } from "src/graphql/resolver-types";
import { useEnrichedEnergyPricesData } from "src/hooks/use-enriched-energy-prices-data";
import { useEnrichedSunshineData } from "src/hooks/use-enriched-sunshine-data";
import { useLocale } from "src/lib/use-locale";
import { data as municipalities } from "src/mocks/graphql/map-2026-h4-total/AllMunicipalities";
import { data as observations } from "src/mocks/graphql/map-2026-h4-total/Observations";
import { data as operatorMunicipalities } from "src/mocks/graphql/map-2026-saidi-total/OperatorMunicipalities";
import { data as sunshineData } from "src/mocks/graphql/map-2026-saidi-total/SunshineDataByIndicator";

import type { Decorator, Meta, StoryObj } from "@storybook/react";

type MapControls = NonNullable<EnergyPricesMapProps["controls"]>;

// Answers the map's queries with the story's recorded `data`
const withMockData: Decorator = (Story, { args }) => {
  const data = (args.data ?? {}) as Record<string, unknown>;
  const client = {
    executeQuery: ({ query }: $IntentionalAny) => {
      const name = query.definitions.find(
        (d: $IntentionalAny) => d.kind === "OperationDefinition"
      )?.name?.value;
      const response = name ? data[name] : undefined;
      return response
        ? fromValue({ data: response, fetching: false, error: undefined })
        : never;
    },
    executeMutation: () => never,
    executeSubscription: () => never,
  };
  return (
    <Provider value={client as $IntentionalAny}>
      <Story />
    </Provider>
  );
};

const MapScreenshot = ({
  paperSize,
  period,
  children,
}: {
  paperSize: PaperSize;
  period: string;
  children: (controls: MapControls) => ReactNode;
}) => {
  const controls: MapControls = useRef(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [image, setImage] = useState<string>();
  const geoData = useGeoData(period);
  const [refreshCount, setRefreshCount] = useState(0);
  const refreshTimeout = useRef<number | undefined>(undefined);

  // Redraw the screenshot after zooming or moving the map, like a new download
  const refreshSoon = () => {
    window.clearTimeout(refreshTimeout.current);
    refreshTimeout.current = window.setTimeout(
      () => setRefreshCount((n) => n + 1),
      500
    );
  };

  useEffect(() => {
    if (geoData.state !== "loaded") return;
    let cancelled = false;
    setImage(undefined);
    controls.current?.getImageData(paperSize).then((url) => {
      if (!cancelled) setImage(url);
    });
    return () => {
      cancelled = true;
    };
  }, [paperSize, geoData.state, refreshCount]);

  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image]
  );

  useEffect(() => () => window.clearTimeout(refreshTimeout.current), []);

  return (
    <MapProvider activeId={activeId} setActiveId={setActiveId}>
      <Box
        display="grid"
        gridTemplateColumns="2fr 3fr"
        gap={4}
        p={4}
        alignItems="start"
      >
        <Box
          position="relative"
          height="calc(100vh - 64px)"
          border={1}
          borderColor="divider"
          onPointerUp={refreshSoon}
        >
          {children(controls)}
        </Box>
        <Box border={1} borderColor="divider">
          {image ? (
            <img
              src={image}
              alt="Map screenshot"
              style={{ display: "block", width: "100%" }}
            />
          ) : (
            <Loading />
          )}
        </Box>
      </Box>
    </MapProvider>
  );
};

type EnergyPricesMapScreenshotProps = {
  paperSize: PaperSize;
  filters: {
    period: string;
    category: ElectricityCategory;
    product: string;
    priceComponent: PriceComponent;
  };
  data: Record<string, unknown>;
};

const EnergyPricesMapScreenshot = ({
  paperSize,
  filters,
}: EnergyPricesMapScreenshotProps) => {
  const locale = useLocale();
  const enrichedDataQuery = useEnrichedEnergyPricesData({
    locale,
    priceComponent: filters.priceComponent as PriceComponentEnum,
    filters: {
      period: [filters.period],
      category: [filters.category],
      product: [filters.product],
    },
  });
  const enrichedData = enrichedDataQuery.data;

  const colorScale = useMemo(
    () =>
      thresholdEncodings
        .energyPrices(
          enrichedData?.swissMedianObservations[0]?.value,
          (enrichedData?.observations ?? [])
            .map((d) => d.value)
            .filter(
              (value): value is number => value !== undefined && value !== null
            ),
          +filters.period
        )
        .makeScale(),
    [enrichedData, filters.period]
  );

  return (
    <MapScreenshot paperSize={paperSize} period={filters.period}>
      {(controls) => (
        <EnergyPricesMap
          enrichedDataQuery={enrichedDataQuery}
          colorScale={colorScale}
          controls={controls}
          period={filters.period}
          priceComponent={filters.priceComponent}
          entity="municipality"
          setEntity={() => {}}
        />
      )}
    </MapScreenshot>
  );
};

type SunshineMapScreenshotProps = {
  paperSize: PaperSize;
  filters: {
    period: string;
    indicator: SunshineIndicator;
    saidiSaifiType: QueryStateSunshineSaidiSaifiType;
    networkLevel: NetworkLevel["id"];
    category: ElectricityCategory;
  };
  data: Record<string, unknown>;
};

const sunshineAccessor = (r: SunshineDataIndicatorRow) => r?.value ?? undefined;

const SunshineMapScreenshot = ({
  paperSize,
  filters,
}: SunshineMapScreenshotProps) => {
  const enrichedDataResult = useEnrichedSunshineData({ filter: filters });
  const enrichedData = enrichedDataResult.data;
  const valueFormatter = useIndicatorValueFormatter(filters.indicator);

  const colorScale = useMemo(
    () =>
      thresholdEncodings[filters.indicator](
        enrichedData?.median ?? undefined,
        (enrichedData?.observations ?? [])
          .map((d) => d.value)
          .filter(
            (value): value is number => value !== undefined && value !== null
          ),
        +filters.period
      ).makeScale(),
    [enrichedData, filters.indicator, filters.period]
  );

  return (
    <MapScreenshot paperSize={paperSize} period={filters.period}>
      {(controls) => (
        <SunshineMap
          enrichedDataResult={enrichedDataResult}
          colorScale={colorScale}
          accessor={sunshineAccessor}
          valueFormatter={valueFormatter}
          controls={controls}
          period={filters.period}
          indicator={filters.indicator}
          networkLevel={filters.networkLevel}
          saidiSaifiType={filters.saidiSaifiType}
        />
      )}
    </MapScreenshot>
  );
};

const meta: Meta = {
  title: "Components/MapScreenshot",
  decorators: [withMockData],
  argTypes: {
    paperSize: { control: "radio", options: ["small", "a4", "a3"] },
    filters: { table: { readonly: true } },
    data: { table: { disable: true } },
  },
};

export default meta;

const energyPricesH4Filters = {
  period: "2026",
  category: "H4" as const,
  product: "standard",
  priceComponent: "total" as const,
};

export const EnergyPricesH4: StoryObj<typeof EnergyPricesMapScreenshot> = {
  render: (args) => <EnergyPricesMapScreenshot {...args} />,
  args: {
    paperSize: "small",
    filters: energyPricesH4Filters,
    data: {
      Observations: observations,
      AllMunicipalities: municipalities,
    },
  },
  parameters: { nextjs: { router: { query: energyPricesH4Filters } } },
};

const sunshineSaidiFilters = {
  period: "2026",
  indicator: "saidi" as const,
  saidiSaifiType: "total" as const,
  networkLevel: "NE7" as const,
  category: "H4" as const,
};

export const SunshineSaidi: StoryObj<typeof SunshineMapScreenshot> = {
  render: (args) => <SunshineMapScreenshot {...args} />,
  args: {
    paperSize: "small",
    filters: sunshineSaidiFilters,
    data: {
      SunshineDataByIndicator: sunshineData,
      OperatorMunicipalities: operatorMunicipalities,
    },
  },
  parameters: {
    nextjs: {
      router: { query: { tab: "sunshine", ...sunshineSaidiFilters } },
    },
  },
};
