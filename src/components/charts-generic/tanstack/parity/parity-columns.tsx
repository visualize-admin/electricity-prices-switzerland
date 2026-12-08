import { Box, Typography } from "@mui/material";
import { Provider } from "urql";
import { fromValue, never } from "wonka";

import { DesignStory } from "src/components/storybook/base-style";

import type { Decorator } from "@storybook/react";
import type { ReactNode } from "react";

/** Answers queries with recorded data by operation name; others stay loading. */
export const withRecordedData =
  (data: Record<string, unknown>): Decorator =>
  (Story) => {
    const client = {
      executeQuery: ({ query }: $IntentionalAny) => {
        const name = query.definitions.find(
          (d: $IntentionalAny) => d.kind === "OperationDefinition",
        )?.name?.value;
        return name && data[name]
          ? fromValue({ data: data[name], fetching: false, error: undefined })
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

const Column = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <Box minWidth={0}>
    <Typography
      variant="caption"
      color="text.secondary"
      textTransform="uppercase"
      display="block"
      mb={2}
    >
      {label}
    </Typography>
    {children}
  </Box>
);

/** D3 on the left, TanStack on the right. */
export const ParityColumns = ({
  title,
  reference,
  legacy,
  next,
}: {
  title: string;
  reference: string;
  legacy: ReactNode;
  next: ReactNode;
}) => (
  <DesignStory title={title} reference={reference}>
    <Box
      display="grid"
      gridTemplateColumns="1fr 1fr"
      gap={8}
      alignItems="start"
    >
      <Column label="Original chart (D3)">{legacy}</Column>
      <Column label="New chart (TanStack)">{next}</Column>
    </Box>
  </DesignStory>
);
