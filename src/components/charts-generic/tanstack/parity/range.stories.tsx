import { CantonsComparisonRangePlots } from "src/components/detail-page/cantons-comparison-range";
import { data as observations } from "src/mocks/graphql/price-distribution-2026-h4-total/Observations";

import { ParityColumns, withRecordedData } from "./parity-columns";

import type { Meta } from "@storybook/react";

const Parity = ({ title }: { title: string }) => (
  <ParityColumns
    title={title}
    reference="Charts/TanStack Parity/Range — D3 (left) vs TanStack (right)"
    legacy={
      <CantonsComparisonRangePlots
        id="36"
        entity="operator"
        renderer="legacy"
      />
    }
    next={
      <CantonsComparisonRangePlots
        id="36"
        entity="operator"
        renderer="tanstack"
      />
    }
  />
);

const query = (cantonsOrder: string) => ({
  period: "2026",
  category: "H4",
  product: "standard",
  priceComponent: "total",
  cantonsOrder,
});

export const OperatorByMedian = () => (
  <Parity title="Cantons comparison — operator, sorted by median" />
);
OperatorByMedian.parameters = {
  nextjs: { router: { query: query("median-asc") } },
};

export const OperatorByCanton = () => (
  <Parity title="Cantons comparison — operator, sorted alphabetically" />
);
OperatorByCanton.parameters = {
  nextjs: { router: { query: query("alpha-asc") } },
};

const meta = {
  title: "Charts/TanStack Parity/Range",
  parameters: { layout: "fullscreen" },
  decorators: [withRecordedData({ Observations: observations })],
} satisfies Meta;

export default meta;
