import { PriceDistributionHistograms } from "src/components/detail-page/price-distribution-histogram";
import { data as observations } from "src/mocks/graphql/price-distribution-2026-h4-total/Observations";

import { ParityColumns, withRecordedData } from "./parity-columns";

import type { Meta } from "@storybook/react";

export const Operator = () => (
  <ParityColumns
    title="Price distribution — operator"
    reference="Charts/TanStack Parity/Histogram — D3 (left) vs TanStack (right)"
    legacy={
      <PriceDistributionHistograms
        id="36"
        entity="operator"
        renderer="legacy"
      />
    }
    next={
      <PriceDistributionHistograms
        id="36"
        entity="operator"
        renderer="tanstack"
      />
    }
  />
);
Operator.parameters = {
  nextjs: {
    router: {
      query: {
        period: "2026",
        category: "H4",
        product: "standard",
        priceComponent: "total",
      },
    },
  },
};

const meta = {
  title: "Charts/TanStack Parity/Histogram",
  parameters: { layout: "fullscreen" },
  decorators: [withRecordedData({ Observations: observations })],
} satisfies Meta;

export default meta;
