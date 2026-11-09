import { Box, Typography } from "@mui/material";
import { Theme, useTheme } from "@mui/material/styles";
import {
  ascending,
  interpolateHsl,
  max,
  min,
  scaleBand,
  scaleLinear,
} from "d3";
import { ReactNode, useCallback } from "react";

import { LEFT_MARGIN_OFFSET } from "src/components/charts-generic/constants";
import {
  BinMeta,
  computeBins,
  HistogramBin,
} from "src/components/charts-generic/histogram/compute-bins";
import { Tooltip } from "src/components/charts-generic/interaction/tooltip";
import { LegendSymbol } from "src/components/charts-generic/legends/color";
import {
  ChartContext,
  ChartProps,
  HistogramState,
} from "src/components/charts-generic/use-chart-state";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { InteractionProvider } from "src/components/charts-generic/use-interaction";
import { Observer, useWidth } from "src/components/charts-generic/use-width";
import { HistogramFields } from "src/domain/config-types";
import { GenericObservation } from "src/domain/data";
import {
  getAnnotationSpaces,
  getPalette,
  mkNumber,
  useFormatAxisNumber,
  useFormatDisplayNumber
} from "src/domain/helpers";
import { estimateTextWidth } from "src/lib/estimate-text-width";
import { chartPalette } from "src/themes/palette";

export type { BinMeta, BinType } from "src/components/charts-generic/histogram/compute-bins";

const useHistogramState = ({
  data,
  medianValue,
  fields,
  aspectRatio,
  groupedBy,
}: Pick<ChartProps, "data" | "measures" | "medianValue"> & {
  fields: HistogramFields;
  aspectRatio: number;
  groupedBy?: number;
}): HistogramState => {
  const width = useWidth();
  const formatDisplay = useFormatDisplayNumber();
  const formatAxis = useFormatAxisNumber();
  const { annotationFontSize } = useChartTheme();
  const theme = useTheme();

  const getX = useCallback(
    (d: GenericObservation) => d[fields.x.componentIri] as number,
    [fields.x.componentIri]
  );

  const totalCount = data.length;
  const getY = (d: GenericObservation[]) =>
    yAsPercentage ? ((d?.length ?? 0) / totalCount) * 100 : d?.length ?? 0;

  const getLabel = useCallback(
    (d: GenericObservation) => d[fields.label.componentIri] as string,
    [fields.label.componentIri]
  );
  const { annotation } = fields;

  const xAxisUnit = fields.x.axisUnit;
  const xAxisLabel = fields.x.axisLabel;
  const yAxisLabel = fields.y?.axisLabel;
  const yAsPercentage = fields.y?.asPercentage;

  const minValue = min(data, (d) => getX(d)) || 0;
  const maxValue = max(data, (d) => getX(d)) || 10000;
  const xDomain = [mkNumber(minValue), mkNumber(maxValue)];
  const xScale = scaleLinear().domain(xDomain).nice();

  const m = medianValue;
  const colorDomain = m
    ? [minValue, m - m * 0.1, m, m + m * 0.1, maxValue]
    : xScale.ticks(5);

  const colors = scaleLinear<string>()
    .domain(colorDomain)
    .range(chartPalette.diverging.GreenToOrange)
    .interpolate(interpolateHsl);

  const { bins, binMeta } = computeBins(
    data,
    getX,
    groupedBy,
    minValue,
    maxValue,
    xScale
  );

  let yDomainMax;
  if (yAsPercentage) {
    const maxPct = Math.max(
      ...bins.map((d) => ((d.length ?? 0) / totalCount) * 100)
    );
    yDomainMax = Math.ceil(maxPct / 5) * 5;
    // Optionally, always show up to 100%:
    // yDomainMax = 100;
  } else {
    yDomainMax = max(bins, (d) => d.length) || 100;
  }
  const yScale = scaleLinear().domain([0, yDomainMax]);

  // Dimensions
  const left = Math.max(
    estimateTextWidth(formatAxis(yScale.domain()[0])),
    estimateTextWidth(
      formatAxis(
        yScale.domain().length > 1 ? yScale.domain()[1] : yScale.domain()[0]
      )
    )
  );

  const baseMargins = {
    top: 0,
    right: 40,
    bottom: 100,
    left: left + LEFT_MARGIN_OFFSET,
  };

  const chartWidth = width - baseMargins.left - baseMargins.right;

  const annotationSpaces = annotation
    ? getAnnotationSpaces({
        annotation,
        getX,
        getLabel,
        format: formatDisplay,
        width,
        annotationFontSize,
      })
    : [{ height: 0, nbOfLines: 1 }];

  let bandScale: d3.ScaleBand<string> | undefined;
  let bandDomain: string[] = [];
  if (groupedBy && binMeta) {
    bandDomain = binMeta.map((b, i) => b.label ?? String(i));
    bandScale = scaleBand<string>()
      .domain(bandDomain)
      .range([baseMargins.left, chartWidth])
      .paddingInner(0.01)
      .paddingOuter(0.01);
  }

  const getAnnotationInfo = (d: HistogramBin) => {
    let xAnchor;
    const binIndex = d.metaIndex ?? 0;
    const meta: BinMeta =
      d.metaIndex !== undefined
        ? binMeta[d.metaIndex]
        : { x0: d.x0 ?? 0, x1: d.x1 ?? 0, label: "", type: "normal" };
    if (groupedBy && binMeta && bandScale) {
      xAnchor = (bandScale(meta.label) ?? 0) + bandScale.bandwidth() / 2;
    } else {
      xAnchor = xScale(((d.x1 ?? 0) + (d.x0 ?? 0)) / 2);
    }
    return {
      placement: { x: "center", y: "top" },
      xAnchor,
      yAnchor: yScale(getY(d)),
      xValue: "",
      tooltipContent: (
        <Box display="flex" flexDirection="column" gap="0.25rem">
          <Box alignItems="center" gap="0.375rem" display="flex">
            <LegendSymbol
              symbol="square"
              color={getBarColor({
                bin: d,
                meta: meta ?? { x0: 0, x1: 0, label: "", type: "normal" },
                fields,
                colors,
                theme,
                binIndex,
              })}
            />
            <Typography variant="caption" fontWeight={700}>
              {d.label || `${d.x0}-${d.x1}`}{" "}
              {d.type !== "no-data" ? xAxisUnit : ""}
            </Typography>
          </Box>
          <Typography variant="caption" lineHeight={1.5} display="block">
            {yAxisLabel}: {d.length}
          </Typography>
        </Box>
      ),
    };
  };

  const chartHeight = Math.max(chartWidth * aspectRatio, 250);

  xScale.range([0, chartWidth]);
  yScale.range([chartHeight, 0]);

  const annotations = annotation
    ?.sort((a, b) => ascending(getX(a), getX(b)))
    .map((datum, i) => {
      return {
        datum,
        x: xScale(getX(datum)),
        y: yScale(0),
        xLabel: xScale(getX(datum)),
        yLabel: annotationSpaces[i + 1].height - 20,
        nbOfLines: annotationSpaces[i + 1].nbOfLines,
        value: formatDisplay(getX(datum)),
        label: getLabel(datum),
        onTheLeft: !(xScale(getX(datum)) <= chartWidth / 2),
      };
    });

  const margins = {
    ...baseMargins,
    top: annotationSpaces[annotationSpaces.length - 1].height + 36,
  };

  const bounds = {
    width,
    height: chartHeight + margins.top + margins.bottom,
    margins,
    chartWidth,
    chartHeight,
  };
  return {
    bounds,
    data,
    medianValue,
    getX,
    xScale,
    getY,
    yScale,
    xAxisLabel: xAxisLabel || "",
    xAxisUnit,
    yAxisLabel: yAxisLabel || "",
    bins,
    colors,
    annotations,
    getAnnotationInfo: getAnnotationInfo as unknown as (
      d: GenericObservation
    ) => Tooltip,
    binMeta,
    fields,
    yAsPercentage,
    totalCount,
    groupedBy,
    bandScale,
  };
};

const HistogramProvider = ({
  data,
  medianValue,
  fields,
  measures,
  children,
  aspectRatio,
  groupedBy,
}: Pick<ChartProps, "data" | "measures" | "medianValue"> & {
  children: ReactNode;
  fields: HistogramFields;
  aspectRatio: number;
  groupedBy?: number;
}) => {
  const state = useHistogramState({
    data,
    medianValue,
    fields,
    measures,
    aspectRatio,
    groupedBy,
  });
  return (
    <ChartContext.Provider value={state}>{children}</ChartContext.Provider>
  );
};

export const Histogram = ({
  data,
  medianValue,
  fields,
  measures,
  children,
  aspectRatio,
  groupedBy,
}: Pick<ChartProps, "data" | "measures" | "medianValue"> & {
  children: ReactNode;
  fields: HistogramFields;
  aspectRatio: number;
  groupedBy?: number;
}) => {
  return (
    <Observer>
      <InteractionProvider>
        <HistogramProvider
          data={data}
          medianValue={medianValue}
          fields={fields}
          measures={measures}
          aspectRatio={aspectRatio}
          groupedBy={groupedBy}
        >
          {children}
        </HistogramProvider>
      </InteractionProvider>
    </Observer>
  );
};

export const getBarColor = ({
  bin,
  meta,
  fields,
  colors,
  theme,
  binIndex,
}: {
  bin: GenericObservation[];
  meta: BinMeta;
  fields: HistogramFields;
  colors: d3.ScaleLinear<string, string> | undefined;
  theme: Theme;
  binIndex: number;
}): string => {
  if (fields?.style?.colorAcc) {
    const d = bin[0];
    if (d?.[fields.style.colorAcc]) {
      return d[fields.style.colorAcc] as string;
    }
  }
  if (fields?.style?.palette) {
    const palette = getPalette(fields.style.palette);
    if (palette && palette.length > 0) {
      return palette[binIndex % palette.length];
    }
  }
  if (bin.length > 0)
    return colors
      ? colors((meta.x0 + meta.x1) / 2)
      : theme.palette.primary.main;
  return "transparent";
};
