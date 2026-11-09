import { Trans, t } from "@lingui/macro";
import { useLingui } from "@lingui/react";
import {
  Box,
  Button,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { median as d3Median, max, min } from "d3";
import { Fragment, useMemo, useState } from "react";

import { ButtonGroup } from "src/components/button-group";
import {
  makePriceGroups,
  PriceGroupsData,
} from "src/components/charts-generic/histogram/price-groups";
import { Combobox } from "src/components/combobox";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "src/components/detail-page/card";
import { DownloadImage } from "src/components/detail-page/download-image";
import { FilterSetDescription } from "src/components/detail-page/filter-set-description";
import { InfoDialogButton } from "src/components/info-dialog";
import type { GenericObservation } from "src/domain/data";
import { RP_PER_KWH } from "src/domain/metrics";
import { getLocalizedLabel, TranslationKey } from "src/domain/translation";
import type { ObservationsQuery } from "src/graphql/queries";
import { data as distribution2026Charge } from "src/mocks/graphql/price-distribution-2026-h4-charge/Observations";
import { data as distribution2026Energy } from "src/mocks/graphql/price-distribution-2026-h4-energy/Observations";
import { data as distribution2026Gridusage } from "src/mocks/graphql/price-distribution-2026-h4-gridusage/Observations";
import { data as distribution2026Meteringrate } from "src/mocks/graphql/price-distribution-2026-h4-meteringrate/Observations";
import { data as distribution2026Total } from "src/mocks/graphql/price-distribution-2026-h4-total/Observations";
import { data as distribution2027Charge } from "src/mocks/graphql/price-distribution-2027-h4-charge/Observations";
import { data as distribution2027Energy } from "src/mocks/graphql/price-distribution-2027-h4-energy/Observations";
import { data as distribution2027Gridusage } from "src/mocks/graphql/price-distribution-2027-h4-gridusage/Observations";
import { data as distribution2027Meteringrate } from "src/mocks/graphql/price-distribution-2027-h4-meteringrate/Observations";
import { data as distribution2027Total } from "src/mocks/graphql/price-distribution-2027-h4-total/Observations";
import operationalStandards from "src/mocks/sunshine-operationalStandards-426.json";
import serviceQualityMock from "src/mocks/sunshine-operationalStandards-serviceQuality-mock.json";
import { palette as themePalette } from "src/themes/palette";

import { withUrqlClient } from "../../../../.storybook/decorators";
import { AnnotationX, AnnotationXLabel } from "../annotation/annotation-x";
import { AxisHeightLinear } from "../axis/axis-height-linear";
import {
  AxisWidthHistogram,
  AxisWidthHistogramDomain,
} from "../axis/axis-width-histogram";
import { ChartContainer, ChartSvg } from "../containers";
import { Tooltip } from "../interaction/tooltip";
import { LegendItem } from "../legends/color";
import { InteractionHistogram } from "../overlay/interaction-histogram";
import { makeDotRadius } from "../price-distribution/compute";
import { PriceDistributionTanStackChart } from "../price-distribution/tanstack-chart";

import { HistogramColumns } from "./histogram";
import { HistogramMinMaxValues } from "./histogram-min-max-values";
import { Histogram as HistogramComponent } from "./histogram-state";
import { HistogramMedian } from "./median";
import { mockData } from "./mock";

import type { Meta, StoryObj } from "@storybook/react";

type RecordedDataset = {
  data: GenericObservation[];
  medianValue: number;
};

const toHistogramData = (query: ObservationsQuery): GenericObservation[] =>
  (query.observations ?? []).map((observation) => ({
    ...observation,
    muniOperator:
      observation.__typename === "OperatorObservation"
        ? `${observation.municipalityLabel}, ${observation.operatorLabel}`
        : String(
            (observation as { cantonLabel?: string }).cantonLabel ?? ""
          ),
  })) as GenericObservation[];

const recordedDataset = (query: ObservationsQuery): RecordedDataset => ({
  data: toHistogramData(query),
  medianValue: query.swissMedianObservations?.[0]?.value ?? 0,
});

const MOCK_DATASETS = {
  synthetic: {
    data: mockData as GenericObservation[],
    medianValue: 20,
  },
  "2026 charge": recordedDataset(distribution2026Charge),
  "2026 energy": recordedDataset(distribution2026Energy),
  "2026 grid usage": recordedDataset(distribution2026Gridusage),
  "2026 metering rate": recordedDataset(distribution2026Meteringrate),
  "2026 total": recordedDataset(distribution2026Total),
  "2027 charge": recordedDataset(distribution2027Charge),
  "2027 energy": recordedDataset(distribution2027Energy),
  "2027 grid usage": recordedDataset(distribution2027Gridusage),
  "2027 metering rate": recordedDataset(distribution2027Meteringrate),
  "2027 total": recordedDataset(distribution2027Total),
} satisfies Record<string, RecordedDataset>;

type DatasetName = keyof typeof MOCK_DATASETS;

type HistogramStoryArgs = { dataset: DatasetName };

const HistogramStory = ({ dataset }: HistogramStoryArgs) => {
  const { i18n } = useLingui();
  const { data, medianValue } = MOCK_DATASETS[dataset];

  return (
    <Box width="100%" maxWidth="800px" m={5}>
      <HistogramComponent
        data={data}
        medianValue={medianValue}
        aspectRatio={0.3}
        fields={{
          x: {
            componentIri: "value",
            axisLabel: "Price",
            axisUnit: i18n._(RP_PER_KWH),
          },
          y: {
            axisLabel: "Number of municipalities",
          },
          label: {
            componentIri: "muniOperator",
          },
          annotation: data.slice(0, 3) as Record<
            string,
            string | number | boolean
          >[],
        }}
        measures={[
          {
            iri: "value",
            label: "Price value",
            __typename: "Measure",
          },
        ]}
      >
        <ChartContainer>
          <ChartSvg>
            <AxisHeightLinear />
            <HistogramMinMaxValues />
            <AnnotationX />
            <HistogramColumns />
            <HistogramMedian label="CH Median" />
            <AxisWidthHistogramDomain />
            <InteractionHistogram />
          </ChartSvg>
          <Tooltip type="single" />
          <AnnotationXLabel />
        </ChartContainer>
      </HistogramComponent>
    </Box>
  );
};

const meta = {
  title: "Charts/Histogram",
  component: HistogramStory,
  argTypes: {
    dataset: {
      control: "select",
      options: Object.keys(MOCK_DATASETS) as DatasetName[],
    },
  },
  args: {
    dataset: "2026 total",
  },
} satisfies Meta<typeof HistogramStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Histogram: Story = {};

export const GroupedHistogram = () => {
  const operatorId =
    operationalStandards.serviceQuality.operatorsNotificationPeriodDays[0]
      .operatorId;
  const operatorLabel = `Operator ${operatorId}`;
  const median = d3Median(serviceQualityMock, (d: { days: number }) => d.days);
  return (
    <Box width="100%" maxWidth="800px" m={5} position="relative">
      <HistogramComponent
        data={serviceQualityMock}
        medianValue={median}
        aspectRatio={0.3}
        groupedBy={5}
        fields={{
          x: { componentIri: "days", axisLabel: "Days", axisUnit: "Days" },
          y: { axisLabel: "Share of operators", asPercentage: true },
          label: { componentIri: "label" },
          style: {
            palette: "elcom-categorical-2",
          },
          annotation: [
            {
              label: operatorLabel,
              days:
                serviceQualityMock.find(
                  (o: { operatorId: string }) => o.operatorId === operatorId
                )?.days ?? 0,
            },
          ],
        }}
        measures={[
          {
            iri: "days",
            label: "Notification period (days)",
            __typename: "Measure",
          },
        ]}
      >
        <ChartContainer>
          <ChartSvg>
            <AxisHeightLinear percentage />
            <HistogramColumns />
            <AnnotationX />
            <HistogramMedian label="CH Median" />
            <AxisWidthHistogram />
            <InteractionHistogram />
          </ChartSvg>
          <AnnotationXLabel />
        </ChartContainer>
        <Tooltip type="single" />
      </HistogramComponent>
    </Box>
  );
};

const ZOOM_PADDING = 0.5;

// Price range around the selected operators, rounded to half a cent, or
// undefined when none of them has a price in the given periods.
const operatorZoomRange = (
  periods: DistributionYear[],
  priceComponent: CardPriceComponent,
  operators: string[]
): [number, number] | undefined => {
  const values = periods.flatMap((p) =>
    (distributionData[p][priceComponent].observations ?? [])
      .filter((d) => d.operatorLabel && operators.includes(d.operatorLabel))
      .map((d) => d.value as number)
  );
  if (values.length === 0) return undefined;
  return [
    Math.floor(((min(values) ?? 0) - ZOOM_PADDING) * 2) / 2,
    Math.ceil(((max(values) ?? 0) + ZOOM_PADDING) * 2) / 2,
  ];
};

const distributionData = {
  "2026": {
    total: distribution2026Total,
    gridusage: distribution2026Gridusage,
    meteringrate: distribution2026Meteringrate,
    energy: distribution2026Energy,
    charge: distribution2026Charge,
  },
  "2027": {
    total: distribution2027Total,
    gridusage: distribution2027Gridusage,
    meteringrate: distribution2027Meteringrate,
    energy: distribution2027Energy,
    charge: distribution2027Charge,
  },
};
type DistributionYear = keyof typeof distributionData;
const CARD_PRICE_COMPONENTS = [
  "total",
  "gridusage",
  "meteringrate",
  "energy",
  "charge",
] as const;
type CardPriceComponent = (typeof CARD_PRICE_COMPONENTS)[number];

const CARD_OPERATORS = [
  "BKW Energie AG",
  "Primeo Netz AG",
  "Romande Energie SA",
  "Groupe E SA",
  "Elektrizitätswerke des Kantons Zürich (EKZ)",
  "EWS Energie AG",
  "Azienda Multiservizi Bellinzona (AMB)",
];

// Dot sizes for the smallest, a middle and the largest number of municipalities
const DotSizeLegend = ({
  priceGroupsData,
  dotSize,
  radiusRange,
}: {
  priceGroupsData: PriceGroupsData;
  dotSize: "sqrt" | "log";
  radiusRange?: [number, number];
}) => {
  const [low, high] = priceGroupsData.countDomain;
  const counts = [...new Set([low, Math.round(Math.sqrt(low * high)), high])];
  const radius = makeDotRadius(
    priceGroupsData.countDomain,
    dotSize,
    radiusRange,
  );
  return (
    <Box display="flex" alignItems="center" gap={3}>
      {counts.map((count) => (
        <Box key={count} display="flex" alignItems="center" gap={1}>
          <svg width={radius(count) * 2 + 2} height={radius(count) * 2 + 2}>
            <circle
              cx={radius(count) + 1}
              cy={radius(count) + 1}
              r={radius(count)}
              fill="none"
              stroke={themePalette.monochrome[500]}
            />
          </svg>
          <Typography variant="caption">{count}</Typography>
        </Box>
      ))}
      <Typography variant="caption">municipalities</Typography>
    </Box>
  );
};
// The same merged card, with the chart expressed as a TanStack Charts
// definition instead of the hand-built scene.
const PriceDistributionMergedTanStackYear = ({
  year,
  priceComponent,
  operators,
  zoomRange,
}: {
  year: DistributionYear;
  priceComponent: CardPriceComponent;
  operators: string[];
  zoomRange?: [number, number];
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const response = distributionData[year][priceComponent];
  const observations = useMemo(
    () =>
      (response.observations ?? []).map((d) => ({
        ...d,
        muniOperator: `${d.municipalityLabel}, ${d.operatorLabel}`,
      })),
    [response],
  );
  const medianValue = response.swissMedianObservations?.[0]?.value;
  const priceGroupsData = useMemo(
    () => makePriceGroups(observations, operators),
    [observations, operators],
  );
  return (
    <Box position="relative">
      <Box
        position="relative"
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        flexWrap="wrap"
        gap={3}
        mt={-3}
        mb={5}
      >
        <Box display="flex" flexWrap="wrap" gap={1}>
          <LegendItem
            item="All Swiss municipalities"
            color={themePalette.monochrome[200]}
            symbol="square"
          />
          {operators.map((operator) => (
            <LegendItem
              key={operator}
              item={operator}
              color={priceGroupsData.color(operator)}
              symbol="square"
            />
          ))}
        </Box>
        <Box
          position={{ xxs: "static", md: "absolute" }}
          right={0}
          top="50%"
          mt={{ xxs: 2, md: 0 }}
          sx={{ transform: { md: "translateY(-50%)" } }}
        >
          <DotSizeLegend
            priceGroupsData={priceGroupsData}
            dotSize="sqrt"
            radiusRange={isMobile ? [3, 12] : undefined}
          />
        </Box>
      </Box>
      <PriceDistributionTanStackChart
        observations={observations}
        operators={operators}
        medianValue={medianValue ?? undefined}
        xDomain={zoomRange}
        showPriceBands
        idPrefix={`price-distribution-${year}-${priceComponent}-tanstack`}
        radiusRange={isMobile ? [3, 12] : undefined}
      />
    </Box>
  );
};

export const PriceDistributionMergedTanStack = ({
  years,
  currentOperator,
  compareWith,
}: {
  years: DistributionYear[];
  currentOperator: string;
  compareWith: string[];
}) => {
  const [priceComponent, setPriceComponent] =
    useState<CardPriceComponent>("total");
  const [zoomed, setZoomed] = useState(false);
  const sortedPeriods = [...(years ?? [])].sort();
  const operators = useMemo(
    () => [
      currentOperator,
      ...(compareWith ?? []).filter((operator) => operator !== currentOperator),
    ],
    [currentOperator, compareWith],
  );
  const zoomRange = operatorZoomRange(sortedPeriods, priceComponent, operators);
  const isZoomed = zoomed && zoomRange !== undefined;
  const getItemLabel = (id: TranslationKey) => getLocalizedLabel({ id });
  const filters = {
    period: sortedPeriods[0],
    category: "H4" as const,
    product: "standard" as const,
    priceComponent,
  };

  return (
    <Box maxWidth="1000px" m={5} mb={30}>
      <Card downloadId="distribution">
        <CardHeader
          trailingContent={
            <>
              <InfoDialogButton
                iconOnly
                iconSize={24}
                type="outline"
                slug="help-price-components"
                label={t({
                  id: "detail.card.title.prices.distribution",
                })}
              />
              <DownloadImage
                iconOnly
                iconSize={24}
                elementId="distribution"
                fileName="distribution"
                downloadType="distribution"
              />
            </>
          }
        >
          <CardTitle>
            <Trans id="detail.card.title.prices.distribution">
              Price distribution in Switzerland
            </Trans>
          </CardTitle>
          <CardDescription>
            <FilterSetDescription
              filters={filters}
              hideYear={sortedPeriods.length > 1}
            />
          </CardDescription>
        </CardHeader>
        <Box display={["none", "none", "block"]}>
          <ButtonGroup<CardPriceComponent>
            id="priceComponents"
            options={CARD_PRICE_COMPONENTS.map((pc) => ({
              value: pc,
              label: getLocalizedLabel({ id: pc }),
              content: getLocalizedLabel({
                id: `price-components.${pc}-content` as TranslationKey,
              }),
            }))}
            value={priceComponent}
            setValue={setPriceComponent}
            fitLabelToContent
          />
        </Box>
        <Box display={["block", "block", "none"]}>
          <Combobox
            id="priceComponents-histogram"
            label={t({
              id: "selector.priceComponents",
              message: "Price components",
            })}
            items={[...CARD_PRICE_COMPONENTS]}
            getItemLabel={getItemLabel}
            selectedItem={priceComponent}
            setSelectedItem={setPriceComponent}
            showLabel={false}
          />
        </Box>
        <Box display="flex" alignItems="center" gap={2} mb={2}>
          <Button
            size="sm"
            variant="outlined"
            onClick={() => setZoomed((z) => !z)}
          >
            {isZoomed ? "Show all" : "Zoom to selected operators"}
          </Button>
          <Typography variant="caption">
            {isZoomed && zoomRange
              ? `Zoomed: ${zoomRange[0]}–${zoomRange[1]} ct./kWh`
              : "Shows the prices of the selected operators in more detail"}
          </Typography>
        </Box>
        {sortedPeriods.map((p) => (
          <Fragment key={p}>
            {sortedPeriods.length > 1 && (
              <Typography variant="subtitle2" key={p}>
                <Trans id="detail.card.subtitle.year" values={{ period: p }}>
                  Year: {p}
                </Trans>
              </Typography>
            )}
            <PriceDistributionMergedTanStackYear
              year={p}
              priceComponent={priceComponent}
              operators={operators}
              zoomRange={isZoomed ? zoomRange : undefined}
            />
          </Fragment>
        ))}
      </Card>
    </Box>
  );
};

PriceDistributionMergedTanStack.args = {
  years: ["2026", "2027"],
  currentOperator: "BKW Energie AG",
  compareWith: ["EWS Energie AG"],
};
PriceDistributionMergedTanStack.decorators = [withUrqlClient];
PriceDistributionMergedTanStack.argTypes = {
  years: { control: "check", options: ["2026", "2027"] },
  currentOperator: { control: "select", options: CARD_OPERATORS },
  compareWith: { control: "check", options: CARD_OPERATORS },
};
