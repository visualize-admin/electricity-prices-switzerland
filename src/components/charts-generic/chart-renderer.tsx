import { useFlag } from "src/utils/flags";

/**
 * The two production chart renderers.
 *
 * `legacy` is the existing hand-built D3 implementation. `tanstack` is the
 * scene-based implementation. The adapter keeps both alive during the
 * migration so the switch is a single flag and a bad chart can be reverted
 * without a deploy.
 */
export type ChartRenderer = "legacy" | "tanstack";

/** The renderer selected by the `tanstackCharts` flag. */
export const useChartRenderer = (): ChartRenderer =>
  useFlag("tanstackCharts") ? "tanstack" : "legacy";

/**
 * Resolve a renderer while allowing stories and tests to pin one explicitly.
 * The hook is always called so the override does not change hook order.
 */
export const useResolvedChartRenderer = (
  override?: ChartRenderer
): ChartRenderer => {
  const active = useChartRenderer();
  return override ?? active;
};
