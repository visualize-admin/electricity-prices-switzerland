import { Box, Typography } from "@mui/material";

import { LatestYearDotsChartView } from "src/components/charts-generic/latest-year-dots-chart-view";
import { LatestYearDotsChartView as TanStackLatestYearDotsChartView } from "src/components/charts-generic/latest-year-dots-chart-view-tanstack";
import { FullTanStackDotsChart } from "src/components/charts-generic/tanstack/full-tanstack/dots-chart";
import { FullTanStackStackedBarsChart } from "src/components/charts-generic/tanstack/full-tanstack/stacked-bars-chart";
import { PowerStabilityHorizontalStackedBars } from "src/components/power-stability-horizontal-stacked-bars";
import { PowerStabilityHorizontalStackedBars as TanStackPowerStabilityHorizontalStackedBars } from "src/components/power-stability-horizontal-stacked-bars-tanstack";
import {
  DesignSection,
  DesignStory,
} from "src/components/storybook/base-style";

import {
  dotsAllOperatorsProps,
  dotsCompactHighlightedProps,
  dotsLatestYearProps,
  powerStabilityRows,
  powerStabilitySelection,
} from "./dots-stacked-fixtures";

import type { Meta } from "@storybook/react";
import type { ReactNode } from "react";

const Story = ({ title, children }: { title: string; children: ReactNode }) => (
  <DesignStory
    title={title}
    reference="Charts / TanStack parity / shared mock fixtures"
  >
    {children}
  </DesignStory>
);

const ParityPanel = ({
  title,
  testId,
  children,
}: {
  title: string;
  testId: string;
  children: ReactNode;
}) => (
  <Box
    data-testid={testId}
    sx={{
      minWidth: 0,
      border: "1px solid",
      borderColor: "monochrome.200",
      borderRadius: 2,
      p: 4,
    }}
  >
    <Typography variant="h4" fontWeight={700} mb={4}>
      {title}
    </Typography>
    {children}
  </Box>
);

const Parity = ({
  slug,
  title,
  legacy,
  next,
  full,
}: {
  slug: string;
  title: string;
  legacy: ReactNode;
  next: ReactNode;
  full?: ReactNode;
}) => (
  <DesignSection title={title}>
    <Box
      display="grid"
      gridTemplateColumns={{ xs: "1fr", xl: "1fr 1fr" }}
      gap={4}
      alignItems="start"
    >
      <ParityPanel title="Original D3" testId={`${slug}-legacy`}>
        {legacy}
      </ParityPanel>
      <ParityPanel title="TanStack Charts" testId={`${slug}-tanstack`}>
        {next}
      </ParityPanel>
      {full && (
        <ParityPanel
          title="Full TanStack way (demo)"
          testId={`${slug}-full-tanstack`}
        >
          {full}
        </ParityPanel>
      )}
    </Box>
  </DesignSection>
);

export const DotsLatestYearNetworkCosts = () => (
  <Story title="Dots / latest-year network costs">
    <Parity
      slug="dots-latest"
      title="Latest-year network costs, 2025 (selected operator highlighted)"
      legacy={<LatestYearDotsChartView {...dotsLatestYearProps} renderer="legacy" />}
      next={<LatestYearDotsChartView {...dotsLatestYearProps} renderer="tanstack" />}
      full={<TanStackLatestYearDotsChartView {...dotsLatestYearProps} chart={FullTanStackDotsChart} />}
    />
  </Story>
);

export const DotsAllOperatorsSelected = () => (
  <Story title="Dots / all operators selected">
    <Parity
      slug="dots-all"
      title="Latest-year network costs with all operators selected"
      legacy={<LatestYearDotsChartView {...dotsAllOperatorsProps} renderer="legacy" />}
      next={<LatestYearDotsChartView {...dotsAllOperatorsProps} renderer="tanstack" />}
      full={<TanStackLatestYearDotsChartView {...dotsAllOperatorsProps} chart={FullTanStackDotsChart} />}
    />
  </Story>
);

export const DotsHighlightedCompact = () => (
  <Story title="Dots / highlighted compact rows">
    <Parity
      slug="dots-compact"
      title="Latest-year network costs, compact rows (NE6 and NE7)"
      legacy={<LatestYearDotsChartView {...dotsCompactHighlightedProps} renderer="legacy" />}
      next={<LatestYearDotsChartView {...dotsCompactHighlightedProps} renderer="tanstack" />}
      full={<TanStackLatestYearDotsChartView {...dotsCompactHighlightedProps} chart={FullTanStackDotsChart} />}
    />
  </Story>
);

const StackedParity = ({
  slug,
  title,
  overallOrRatio,
  compact = false,
}: {
  slug: string;
  title: string;
  overallOrRatio: "overall" | "ratio";
  compact?: boolean;
}) => {
  const props = {
    observations: powerStabilityRows,
    id: powerStabilitySelection.id,
    operatorLabel: powerStabilitySelection.operatorLabel,
    overallOrRatio,
    compact,
  };

  return (
    <Parity
      slug={slug}
      title={title}
      legacy={<PowerStabilityHorizontalStackedBars {...props} renderer="legacy" />}
      next={<PowerStabilityHorizontalStackedBars {...props} renderer="tanstack" />}
      full={<TanStackPowerStabilityHorizontalStackedBars {...props} chart={FullTanStackStackedBarsChart} />}
    />
  );
};

export const StackedBarsOverall = () => (
  <Story title="Stacked horizontal bars / outage duration and peer-group median">
    <StackedParity
      slug="stacked-overall"
      title="Power stability, 2024 overall minutes with the peer-group median"
      overallOrRatio="overall"
    />
  </Story>
);

export const StackedBarsRatio = () => (
  <Story title="Stacked horizontal bars / planned versus unplanned ratio">
    <StackedParity
      slug="stacked-ratio"
      title="Power stability, 2024 planned versus unplanned ratio"
      overallOrRatio="ratio"
    />
  </Story>
);

export const StackedBarsCompact = () => (
  <Story title="Stacked horizontal bars / compact rows">
    <StackedParity
      slug="stacked-compact"
      title="Power stability, 2024 compact operator rows"
      overallOrRatio="overall"
      compact
    />
  </Story>
);

const meta: Meta = {
  title: "Charts/TanStack Parity/Dots and stacked bars",
};

export default meta;
