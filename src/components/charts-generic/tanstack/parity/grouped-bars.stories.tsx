import { useState } from "react";

import { type ChartRenderer } from "src/components/charts-generic/chart-renderer";
import { PriceComponentsCard } from "src/components/detail-page/price-components-bars";
import { ObservationsWithAllPriceComponentsQuery } from "src/graphql/queries";
import { data as canton2 } from "src/mocks/graphql/canton-2/ObservationsWithAllPriceComponents";
import { data as operator31Standard } from "src/mocks/graphql/operator-31-standard/ObservationsWithAllPriceComponents";
import { data as operator31Vs814Dynamic } from "src/mocks/graphql/operator-31-vs-814-dynamic/ObservationsWithAllPriceComponents";

import { withUrqlClient } from "../../../../../.storybook/decorators";

import { ParityColumns } from "./parity-columns";

import type { Meta } from "@storybook/react";
import type { ComponentProps } from "react";

type CardProps = ComponentProps<typeof PriceComponentsCard>;

type CardSetup = {
  entity: "operator" | "canton";
  id: string;
  data: ObservationsWithAllPriceComponentsQuery;
  operator?: string[];
  category: CardProps["category"][number];
  product: CardProps["product"][number];
};

const Card = ({
  renderer,
  category,
  product,
  operator,
  ...setup
}: CardSetup & { renderer: ChartRenderer }) => {
  const [view, setView] = useState<"collapsed" | "expanded">("collapsed");
  return (
    <PriceComponentsCard
      {...setup}
      operator={operator}
      fetching={false}
      period={["2027"]}
      category={[category]}
      product={[product]}
      view={[view]}
      download={undefined}
      setView={setView}
      renderer={renderer}
    />
  );
};

const Parity = ({ title, ...setup }: CardSetup & { title: string }) => (
  <ParityColumns
    title={title}
    reference="Charts/TanStack Parity/Grouped bars — D3 (left) vs TanStack (right)"
    legacy={<Card {...setup} renderer="legacy" />}
    next={<Card {...setup} renderer="tanstack" />}
  />
);

export const Operator = () => (
  <Parity
    title="Price components — operator"
    entity="operator"
    id="31"
    data={operator31Standard}
    category="H4"
    product="standard"
  />
);

export const DynamicAndMissingOperator = () => (
  <Parity
    title="Price components — dynamic tariff and a compared operator without data"
    entity="operator"
    id="31"
    operator={["814"]}
    data={operator31Vs814Dynamic}
    category="H3"
    product="cheapest"
  />
);

export const CantonWithoutMeteringRate = () => (
  <Parity
    title="Price components — canton without metering rate"
    entity="canton"
    id="2"
    data={canton2}
    category="H3"
    product="cheapest"
  />
);

const meta = {
  title: "Charts/TanStack Parity/Grouped bars",
  parameters: { layout: "fullscreen" },
  decorators: [withUrqlClient],
} satisfies Meta;

export default meta;
