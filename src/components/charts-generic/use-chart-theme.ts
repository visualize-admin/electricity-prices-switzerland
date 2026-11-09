import { useMemo } from "react";

import { palette } from "src/themes/palette";
import { typography } from "src/themes/typography";

/**
 * Chart design tokens. Memoized so the returned object is stable: chart
 * definitions list the theme in their memo dependencies, and a new object on
 * every render would recompute them on every render.
 */
export const useChartTheme = () =>
  useMemo(() => {
    const labelColor = palette.secondary[600];
    const legendLabelColor = palette.secondary[700];
    const domainColor = palette.secondary[800];
    const gridColor = palette.monochrome[200];
    const gridTicksColor = palette.monochrome[500];
    const backgroundColor = palette.background.paper;
    // The hand-built axes used an ad-hoc `#ededed` baseline; monochrome 200 is
    // visually identical and keeps the axis on the design-system grey ramp.
    const axisLineColor = palette.monochrome[200];
    const axisLabelFontSize = 16;
    const axisLabelFontWeight = 700;
    const axisLabelColor = palette.secondary[800];
    const labelFontSize = 12;
    const fontFamily = typography.fontFamily as string;
    const annotationFontSize = 12;
    const annotationColor = palette.secondary[900];
    const annotationLineColor = palette.secondary[500];
    const annotationLabelUnderlineColor = palette.secondary[700];
    const markBorderColor = palette.secondary[100];

    return {
      axisLabelFontSize,
      axisLabelColor,
      axisLabelFontWeight,
      axisLineColor,
      backgroundColor,
      labelColor,
      labelFontSize,
      domainColor,
      gridColor,
      gridTicksColor,
      legendLabelColor,
      fontFamily,
      annotationFontSize,
      annotationColor,
      annotationLineColor,
      annotationLabelUnderlineColor,
      markBorderColor,
      palette,
    };
  }, []);
