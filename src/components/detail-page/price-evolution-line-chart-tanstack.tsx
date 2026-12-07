import { Trans, t } from "@lingui/macro";
import { useLingui } from "@lingui/react";
import { Box } from "@mui/material";
import { sortBy } from "lodash";
import { type ComponentProps, type ComponentType, memo, useMemo } from "react";

import { ButtonGroup } from "src/components/button-group";
import { LegendItem } from "src/components/charts-generic/legends/color";
import { TanStackLineChart } from "src/components/charts-generic/tanstack/line-chart";
import { Combobox } from "src/components/combobox";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  SectionProps,
} from "src/components/detail-page/card";
import {
  Download,
  DownloadImage,
} from "src/components/detail-page/download-image";
import { FilterSetDescription } from "src/components/detail-page/filter-set-description";
import { WithClassName } from "src/components/detail-page/with-classname";
import { Loading, LoadingSkeleton, NoDataHint } from "src/components/hint";
import { InfoDialogButton } from "src/components/info-dialog";
import {
  DetailPriceComponent,
  detailsPriceComponents,
  Entity,
  GenericObservation,
  PriceComponent,
} from "src/domain/data";
import { getPalette } from "src/domain/helpers";
import { getPriceComponentUnit } from "src/domain/metrics";
import { useQueryStateEnergyPricesDetails } from "src/domain/query-states";
import { getLocalizedLabel, TranslationKey } from "src/domain/translation";
import {
  ObservationKind,
  PriceComponent as PriceComponentEnum,
  useObservationsWithAllPriceComponentsQuery,
  usePriceEvolutionObservationsQuery,
  usePriceEvolutionOperatorMeanObservationsQuery,
} from "src/graphql/queries";
import { EMPTY_ARRAY } from "src/lib/empty-array";
import { useLocale } from "src/lib/use-locale";

const DOWNLOAD_ID: Download = "evolution";

type LineChartOverride = {
  chart?: ComponentType<ComponentProps<typeof TanStackLineChart>>;
};

export const PriceEvolutionCard = ({ id, entity }: SectionProps) => {
  const [{ category, product, period, priceComponent }, setQueryState] =
    useQueryStateEnergyPricesDetails();

  const filters = {
    period: period[0],
    category: category[0],
    product: product[0],
  };

  return (
    <Card downloadId={DOWNLOAD_ID}>
      <CardHeader
        trailingContent={
          <>
            <InfoDialogButton
              iconOnly
              iconSize={24}
              type="outline"
              slug="help-price-components"
              label={t({
                id: "detail.card.title.prices.evolution",
              })}
            />
            <DownloadImage
              iconOnly
              iconSize={24}
              elementId={DOWNLOAD_ID}
              fileName={DOWNLOAD_ID}
              downloadType={DOWNLOAD_ID}
            />
          </>
        }
      >
        <CardTitle>
          <Trans id="detail.card.title.prices.evolution">
            Tariff development
          </Trans>
        </CardTitle>
        <CardDescription>
          <FilterSetDescription filters={filters} hideYear />
        </CardDescription>
      </CardHeader>
      <Box display={["none", "none", "block"]}>
        <ButtonGroup<DetailPriceComponent>
          id="evolutionPriceComponent"
          options={detailsPriceComponents.map((value) => ({
            value,
            label: getLocalizedLabel({ id: value }),
            content: getLocalizedLabel({
              id: `price-components.${value}-content` as TranslationKey,
            }),
          }))}
          value={priceComponent[0]}
          setValue={(pc) => setQueryState({ priceComponent: [pc] })}
          fitLabelToContent
        />
      </Box>
      <Box display={["block", "block", "none"]}>
        <Combobox
          id="evolutionPriceComponent-select"
          label={t({
            id: "selector.priceComponents",
            message: "Price components",
          })}
          items={detailsPriceComponents}
          getItemLabel={(id) => getLocalizedLabel({ id })}
          selectedItem={priceComponent[0]}
          setSelectedItem={(pc) => setQueryState({ priceComponent: [pc] })}
          showLabel={false}
        />
      </Box>
      <PriceEvolution
        entity={entity}
        priceComponents={[priceComponent[0]]}
        id={id}
      />
      {/*FIXME: placeholder values */}
      {/* <CardFooter date="March 7, 2024, 1:28 PM" source="Lindas" /> */}
    </Card>
  );
};

export const PriceEvolution = ({
  id,
  entity,
  priceComponents,
  mini,
  highlightYear,
}: SectionProps & {
  priceComponents: PriceComponent[];
  mini?: boolean;
  highlightYear?: number;
}) => {
  const locale = useLocale();
  const [{ category, municipality, operator, canton, product }] =
    useQueryStateEnergyPricesDetails();

  const comparisonIds =
    entity === "municipality"
      ? municipality
      : entity === "operator"
        ? operator
        : canton;

  const entityIds = comparisonIds?.some((m) => m !== "")
    ? [...comparisonIds, id]
    : [id];

  const observationKind =
    entity === "canton" ? ObservationKind.Canton : ObservationKind.Municipality;
  const priceComponent = priceComponents[0] ?? "total";
  const filters = {
    [entity]: entityIds,
    category,
    product,
  };

  const [allQuery] = useObservationsWithAllPriceComponentsQuery({
    variables: {
      locale,
      filters,
      observationKind,
    },
    pause: mini,
  });
  const [slimQuery] = usePriceEvolutionObservationsQuery({
    variables: {
      locale,
      priceComponent: priceComponent as PriceComponentEnum,
      filters,
      observationKind,
    },
    pause: !mini || entity === "operator",
  });
  // One line per operator instead of one per municipality it serves
  const [operatorMeanQuery] = usePriceEvolutionOperatorMeanObservationsQuery({
    variables: {
      locale,
      priceComponent: priceComponent as PriceComponentEnum,
      filters,
    },
    pause: !mini || entity !== "operator",
  });

  // The only query not paused above
  const relevantQuery = !mini
    ? allQuery
    : entity === "operator"
      ? operatorMeanQuery
      : slimQuery;
  const { fetching, data: relevantData } = relevantQuery;
  const observations = useMemo(() => {
    if (fetching || !relevantData) {
      return EMPTY_ARRAY;
    }
    const relevantObservations: GenericObservation[] = [
      ...(relevantData.observations ?? EMPTY_ARRAY),
      ...(("cantonMedianObservations" in relevantData &&
        relevantData.cantonMedianObservations) ||
        EMPTY_ARRAY),
    ];
    // Mini queries fetch a single price component as `value`
    if (mini) {
      return relevantObservations.map((obs) => ({
        ...obs,
        [priceComponent]: obs.value,
      }));
    }
    if (entity !== "operator") {
      return relevantObservations;
    }
    const colorOrder = [id, ...(comparisonIds ?? [])];
    const operatorIndex = Object.fromEntries(
      colorOrder.map((operatorId, i) => [operatorId, i]),
    );
    return sortBy(
      relevantObservations,
      (obs) => operatorIndex[String(obs.operator)] ?? colorOrder.length,
    );
  }, [fetching, relevantData, mini, priceComponent, entity, id, comparisonIds]);

  return fetching ? (
    mini ? (
      <Box minHeight={166}>
        <Loading delayMs={0} />
      </Box>
    ) : (
      <LoadingSkeleton height={166} />
    )
  ) : observations.length === 0 ? (
    <NoDataHint />
  ) : (
    <div className={DOWNLOAD_ID}>
      <WithClassName downloadId={DOWNLOAD_ID} isFetching={fetching}>
        <PriceEvolutionLineCharts
          observations={observations}
          entity={entity}
          priceComponents={priceComponents}
          mini={mini}
          highlightYear={highlightYear}
        />
      </WithClassName>
    </div>
  );
};

export const PriceEvolutionLineCharts = memo(
  ({
    observations,
    entity,
    priceComponents,
    mini,
    highlightYear,
    chart,
  }: Pick<SectionProps, "entity"> &
    LineChartOverride & {
      priceComponents: PriceComponent[];
      observations: GenericObservation[];
      mini?: boolean;
      highlightYear?: number;
    }) => {
    return (
      <Box display={"flex"} flexDirection="column" gap={6.5}>
        {priceComponents.map((pc, i) => {
          return (
            <PriceEvolutionLineChart
              key={i}
              i={i}
              pc={pc}
              entity={entity}
              observations={observations}
              mini={mini}
              highlightYear={highlightYear}
              chart={chart}
            />
          );
        })}
      </Box>
    );
  },
);

const PriceEvolutionLineChart = (
  props: LineChartOverride & {
    pc: PriceComponent;
    i: number;
    observations: GenericObservation[];
    entity: Entity;
    mini?: boolean;
    highlightYear?: number;
  },
) => {
  const {
    pc,
    entity,
    i,
    observations,
    mini,
    highlightYear,
    chart: LineChart = TanStackLineChart,
  } = props;
  const { i18n } = useLingui();

  // Memoized so the chart is not rebuilt on every render.
  const { rows, colorDomain, colorMapping, hasMultipleLines } = useMemo(() => {
    const prepared = observations.map((obs) => {
      const uniqueId =
        obs.__typename === "OperatorObservation" ||
        obs.__typename === "OperatorMeanObservation"
          ? obs.municipalityLabel
            ? `${obs.municipalityLabel}, ${obs.operatorLabel}`
            : String(obs.operatorLabel ?? "")
          : String(obs.cantonLabel ?? "");
      const value = Number(obs[pc]);
      return {
        x: String(obs.period ?? ""),
        y: obs[pc] != null && Number.isFinite(value) ? value : null,
        series: uniqueId,
        colorLabel: String(obs[`${entity}Label`] ?? uniqueId),
      };
    });

    const colorDomain = [...new Set(prepared.map((row) => row.colorLabel))];

    const hasMultipleLines =
      new Set(prepared.map((row) => row.series)).size > 1;

    // The hand-built chart only uses the elcom palette when it draws a segment
    // legend (i.e. more than one line). A single line falls back to the first
    // d3 category colour.
    const paletteName = hasMultipleLines ? "elcom" : "category10";
    const paletteColors = getPalette(paletteName);
    const colorMapping = Object.fromEntries(
      colorDomain.map((label, index) => [
        label,
        paletteColors[index % paletteColors.length],
      ]),
    );
    return { rows: prepared, colorDomain, colorMapping, hasMultipleLines };
  }, [observations, pc, entity]);

  const chartTitle = getLocalizedLabel({ id: pc });

  // D3 merges tooltip rows with the same color and value into "N …".
  const groupLabel = useMemo(() => {
    const id =
      entity === "canton"
        ? "cantons"
        : entity === "operator"
          ? "municipalities"
          : "operators";
    return (count: number) => `${count} ${getLocalizedLabel({ id })}`;
  }, [entity]);

  return (
    <Box>
      <Box fontSize="1rem" fontWeight="bold">
        {chartTitle}
      </Box>
      {i === 0 && hasMultipleLines && (
        <Box
          display="flex"
          position="relative"
          justifyContent="flex-start"
          alignItems="flex-start"
          flexWrap="wrap"
          minHeight="20px"
          mb={6}
        >
          {colorDomain.map((label) => (
            <LegendItem
              key={label}
              item={label}
              color={colorMapping[label]}
              symbol="line"
            />
          ))}
        </Box>
      )}
      <LineChart
        rows={rows}
        mini={mini}
        ariaLabel={t({
          id: "line-chart.aria-label",
          message: `${chartTitle} over time`,
        })}
        ariaDescription={t({
          id: "line-chart.aria-description.price-evolution",
          message:
            "Use the pointer or keyboard to inspect the values for each municipality and year.",
        })}
        yAxisLabel={i18n._(getPriceComponentUnit(pc))}
        colorDomain={colorDomain}
        colorMapping={colorMapping}
        tooltipType={hasMultipleLines ? "multiple" : "single"}
        highlightX={highlightYear != null ? String(highlightYear) : undefined}
        showHighlight={mini}
        showRuler={hasMultipleLines}
        groupLabel={groupLabel}
      />
    </Box>
  );
};
