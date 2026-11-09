import { type Theme } from "@mui/material";

/**
 * Class applied to the TanStack Charts tooltip host. The host is a native
 * `popover`, whose user-agent styles include `overflow: auto`; the card's
 * pointer triangle and shadow extend past the card box, which would otherwise
 * show scrollbars and clip the shadow.
 */
export const CHART_TOOLTIP_CLASS = "app-chart-tooltip";

/**
 * Card tokens shared by every chart tooltip. `TooltipBox` renders the
 * hand-built charts with them, and the TanStack Charts tooltip body reuses
 * them through `TooltipCard`, so both look identical.
 */
export const tooltipCardSx = (theme: Theme) => ({
  padding: theme.spacing(3, 4),
  borderRadius: 0.5,
  backgroundColor: theme.palette.background.paper,
  boxShadow: theme.shadows[4],
});
