import { Trans, t } from "@lingui/macro";
import { useLingui } from "@lingui/react";
import { Box, Typography } from "@mui/material";
import { ascending, groups, max, median, min } from "d3";
import { Fragment, memo, useEffect, useMemo, useState } from "react";

import { ButtonGroup } from "src/components/button-group";
import { TanStackRangeChart } from "src/components/charts-generic/tanstack/range-chart";
import { ColorLegend } from "src/components/color-legend";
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
import { LoadingSkeleton, NoDataHint } from "src/components/hint";
import { InfoDialogButton } from "src/components/info-dialog";
import { SortingOrder, SortingType } from "src/domain/config-types";
import {
  DetailPriceComponent,
  detailsPriceComponents,
  Entity,
  GenericObservation,
} from "src/domain/data";
import {
  useFormatAxisNumber,
  useFormatDisplayNumber,
} from "src/domain/helpers";
import { RP_PER_KWH } from "src/domain/metrics";
import { useQueryStateEnergyPricesDetails } from "src/domain/query-states";
import { getLocalizedLabel, TranslationKey } from "src/domain/translation";
import {
  ObservationKind,
  PriceComponent,
  useObservationsQuery,
} from "src/graphql/queries";
import { EMPTY_ARRAY } from "src/lib/empty-array";
import { useLocale } from "src/lib/use-locale";

import {
  OperatorsWithoutPricesHint,
  useOperatorsWithoutPrices,
} from "./operators-without-prices";

const DOWNLOAD_ID: Download = "comparison";

type SortingValue = "median-asc" | "median-desc" | "alpha-asc" | "alpha-desc";

const SORTING_VALUES: SortingValue[] = [
  "median-asc",
  "median-desc",
  "alpha-asc",
  "alpha-desc",
];

export const CantonsComparisonRangePlots = ({ id, entity }: SectionProps) => {
  const [
    {
      period,
      municipality,
      operator,
      canton,
      priceComponent,
      download,
      cantonsOrder,
      category,
      product,
    },
    setQueryState,
  ] = useQueryStateEnergyPricesDetails();

  const [sortingType, setSortingType] = useState<SortingType>("byMeasure");
  const [sortingOrder, setSortingOrder] = useState<SortingOrder>("asc");
  useEffect(() => {
    if (cantonsOrder[0] === "median-asc") {
      setSortingType("byMeasure");
      setSortingOrder("asc");
    } else if (cantonsOrder[0] === "median-desc") {
      setSortingType("byMeasure");
      setSortingOrder("desc");
    } else if (cantonsOrder[0] === "alpha-asc") {
      setSortingType("byDimensionLabel");
      setSortingOrder("asc");
    } else if (cantonsOrder[0] === "alpha-desc") {
      setSortingType("byDimensionLabel");
      setSortingOrder("desc");
    } else {
      setSortingType("byMeasure");
      setSortingOrder("asc");
    }
  }, [cantonsOrder]);

  const getItemLabel = (id: TranslationKey) => getLocalizedLabel({ id });

  const comparisonIds =
    entity === "municipality"
      ? municipality
      : entity === "operator"
        ? operator
        : canton;

  const annotationIds = comparisonIds?.some((m) => m !== "")
    ? [...comparisonIds, id]
    : [id];

  const sortedPeriods = [...period].sort();

  const { operatorIds, operatorNames } = useOperatorsWithoutPrices({
    id,
    entity,
  });

  const filters = {
    period: period[0],
    category: category[0],
    product: product[0],
    priceComponent: priceComponent[0],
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
              slug="help-canton-comparison"
              label={t({
                id: "detail.card.title.cantons.comparison",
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
          <Trans id="detail.card.title.cantons.comparison">
            Canton comparison
          </Trans>
        </CardTitle>
        <CardDescription>
          <FilterSetDescription
            filters={filters}
            hideYear={sortedPeriods.length > 1}
          />
        </CardDescription>
      </CardHeader>
      {!download && (
        <>
          <Box display={["none", "none", "block"]}>
            <ButtonGroup<DetailPriceComponent>
              id="priceComponents"
              options={[
                {
                  value: "total",
                  label: getLocalizedLabel({ id: "total" }),
                  content: getLocalizedLabel({
                    id: "price-components.total-content",
                  }),
                },
                {
                  value: "gridusage",
                  label: getLocalizedLabel({ id: "gridusage" }),
                  content: getLocalizedLabel({
                    id: "price-components.gridusage-content",
                  }),
                },
                {
                  value: "meteringrate",
                  label: getLocalizedLabel({ id: "meteringrate" }),
                  content: getLocalizedLabel({
                    id: "price-components.meteringrate-content",
                  }),
                },
                {
                  value: "energy",
                  label: getLocalizedLabel({ id: "energy" }),
                  content: getLocalizedLabel({
                    id: "price-components.energy-content",
                  }),
                },
                {
                  value: "charge",
                  label: getLocalizedLabel({ id: "charge" }),
                  content: getLocalizedLabel({
                    id: "price-components.charge-content",
                  }),
                },
              ]}
              value={priceComponent[0]}
              setValue={(pc) => setQueryState({ priceComponent: [pc] })}
              fitLabelToContent
            />
          </Box>
          <Box display={["block", "block", "none"]}>
            <Combobox
              id="priceComponents-cantons-comparison"
              label={t({
                id: "selector.priceComponents",
                message: "Price components",
              })}
              items={detailsPriceComponents}
              getItemLabel={getItemLabel}
              selectedItem={priceComponent[0]}
              setSelectedItem={(pc) => setQueryState({ priceComponent: [pc] })}
              showLabel={false}
            />
          </Box>
          <Box
            display="flex"
            flexDirection={["column", "row", "row"]}
            justifyContent="space-between"
            gap={[4, 0, 0]}
            mt={4}
            mb={[1, 0, 0]}
          >
            <Box maxWidth="20rem" width="100%">
              <Combobox
                label={t({
                  id: "rangeplot.select.order.hint",
                  message: "Sort by",
                })}
                id={"rangeplot-sorting-select"}
                items={SORTING_VALUES}
                getItemLabel={getItemLabel}
                selectedItem={cantonsOrder[0]}
                setSelectedItem={(co) => setQueryState({ cantonsOrder: [co] })}
                showLabel={true}
              />
            </Box>
            <ColorLegend />
          </Box>
        </>
      )}
      <OperatorsWithoutPricesHint
        operatorIds={operatorIds}
        operatorNames={operatorNames}
      />
      {sortedPeriods.map((p) => (
        <Fragment key={p}>
          {sortedPeriods.length > 1 && (
            <Typography variant="subtitle2">
              <Trans id="detail.card.subtitle.year" values={{ period: p }}>
                Year: {p}
              </Trans>
            </Typography>
          )}
          <CantonsComparisonRangePlot
            year={p}
            priceComponent={priceComponent[0] as PriceComponent}
            category={category}
            product={product}
            annotationIds={annotationIds}
            entity={entity}
            sortingType={sortingType}
            sortingOrder={sortingOrder}
          />
        </Fragment>
      ))}
      {/*FIXME: placeholder values */}
      {/* <CardFooter date="March 7, 2024, 1:28 PM" source="Lindas" /> */}
    </Card>
  );
};

const CantonsComparisonRangePlot = memo(
  ({
    annotationIds,
    year,
    priceComponent,
    entity,
    sortingType,
    sortingOrder,
    category,
    product,
  }: {
    annotationIds: string[];
    year: string;
    priceComponent: PriceComponent;
    entity: Entity;
    sortingType: SortingType;
    sortingOrder: SortingOrder;
    category: string[];
    product: string[];
  }) => {
    const locale = useLocale();
    const { i18n } = useLingui();
    const formatAxis = useFormatAxisNumber();
    const formatDisplay = useFormatDisplayNumber();

    const [observationsQuery] = useObservationsQuery({
      variables: {
        locale,
        priceComponent,
        filters: {
          period: [year],
          category,
          product,
        },
        observationKind:
          entity === "canton"
            ? ObservationKind.Canton
            : ObservationKind.Municipality,
      },
    });

    const operatorObservations = observationsQuery.fetching
      ? EMPTY_ARRAY
      : (observationsQuery.data?.observations ?? EMPTY_ARRAY);
    const cantonObservations = observationsQuery.fetching
      ? EMPTY_ARRAY
      : (observationsQuery.data?.cantonMedianObservations ?? EMPTY_ARRAY);
    const swissObservations = observationsQuery.fetching
      ? EMPTY_ARRAY
      : (observationsQuery.data?.swissMedianObservations ?? EMPTY_ARRAY);

    const medianValue = swissObservations[0]?.value;

    const observations = useMemo(
      () => [...operatorObservations, ...cantonObservations],
      [operatorObservations, cantonObservations],
    );

    const unit = i18n._(RP_PER_KWH);
    const annotations =
      annotationIds &&
      observations
        .filter((obs) => annotationIds.includes((obs as $FixMe)[entity]))
        .map((obs) => ({
          muniOperator:
            obs.__typename === "OperatorObservation"
              ? `${obs.municipalityLabel}, ${obs.operatorLabel}`
              : obs.cantonLabel,
          ...obs,
        }));

    // To avoid too many annotations, we group entities by value
    // when more than one entity has the same value.
    const groupedAnnotations = groups(
      annotations,
      (d) => (d as GenericObservation)[entity],
      (d) => d.value,
    ).flatMap((ent: $FixMe) =>
      ent[1].flatMap((d: $FixMe) => {
        return d[1].length === 1
          ? // If only one entity has this value, we show the full name
            { ...d[1][0] }
          : {
              value: d[0],
              cantonLabel: d[1][0].cantonLabel,
              // Made up label with the number of entities
              muniOperator: `${d[1][0][`${entity}Label`]}, ${
                d[1].length
              } ${getLocalizedLabel({
                id: entity === "operator" ? "municipalities" : "operators",
              })}`,
            };
      }),
    );

    const rangeRows = useMemo(() => {
      const getRowLabel = (row: GenericObservation) =>
        String(entity === "canton" ? row.cantonLabel : row.municipalityLabel);
      const grouped = groups(observations, (observation) =>
        String(observation.cantonLabel ?? ""),
      )
        .map(([cantonLabel, rows]) => {
          const values = rows
            .map((row) => Number(row.value))
            .filter((value) => Number.isFinite(value));
          if (values.length === 0) return null;
          const rowMin = min(values) ?? 0;
          const rowMax = max(values) ?? rowMin;
          const minObservation = rows.find(
            (row) => Number(row.value) === rowMin,
          );
          const maxObservation = rows.find(
            (row) => Number(row.value) === rowMax,
          );
          return {
            id: cantonLabel,
            y: cantonLabel,
            min: rowMin,
            max: rowMax,
            minLabel: minObservation
              ? getRowLabel(minObservation)
              : cantonLabel,
            maxLabel: maxObservation
              ? getRowLabel(maxObservation)
              : cantonLabel,
            median: median(values) ?? rowMin,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      return grouped.sort((a, b) => {
        if (sortingType === "byDimensionLabel") {
          return sortingOrder === "asc"
            ? ascending(a.y, b.y)
            : ascending(b.y, a.y);
        }
        return sortingOrder === "asc"
          ? (a.median ?? 0) - (b.median ?? 0)
          : (b.median ?? 0) - (a.median ?? 0);
      });
    }, [observations, sortingType, sortingOrder, entity]);

    const rangeAnnotations = groupedAnnotations
      .filter((annotation) => Number.isFinite(Number(annotation.value)))
      .map((annotation, index) => ({
        id: `annotation-${index}`,
        y: String(annotation.cantonLabel ?? ""),
        x: Number(annotation.value),
        label: String(annotation.muniOperator ?? ""),
      }));

    return (
      <>
        {observationsQuery.fetching ? (
          <LoadingSkeleton height={630} />
        ) : observations.length === 0 ? (
          <NoDataHint />
        ) : (
          <WithClassName
            downloadId={DOWNLOAD_ID}
            isFetching={observationsQuery.fetching}
          >
            <TanStackRangeChart
              rows={rangeRows}
              annotations={rangeAnnotations}
              medianValue={medianValue}
              medianLabel="CH Median"
              xAxisLabel={unit}
              xFormat={formatDisplay}
              xTickFormat={formatAxis}
              entity={entity}
              sortingType={sortingType}
              sortingOrder={sortingOrder}
              idPrefix={`canton-comparison-${year}`}
              ariaLabel={t({
                id: "detail.card.title.cantons.comparison",
                message: "Canton comparison",
              })}
            />
          </WithClassName>
        )}
      </>
    );
  },
);
