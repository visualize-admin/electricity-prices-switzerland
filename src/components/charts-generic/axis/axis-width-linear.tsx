import { axisBottom, axisTop, NumberValue, select, Selection } from "d3";
import { useEffect, useRef } from "react";

import {
  RangePlotState,
  DotPlotState,
  useChartState,
} from "src/components/charts-generic/use-chart-state";
import { useChartTheme } from "src/components/charts-generic/use-chart-theme";
import { useFormatAxisNumber } from "src/domain/helpers";
import { estimateTextWidth } from "src/lib/estimate-text-width";

type AxisWidthLinearProps = {
  format?: "number" | "currency";
  hideLabel?: boolean;
};

export const AxisWidthLinear = ({ hideLabel }: AxisWidthLinearProps = {}) => {
  const formatAxis = useFormatAxisNumber();
  const {
    xScale,
    bounds,
    xAxisLabel,
    axisPlacement = "top",
  } = useChartState() as DotPlotState | RangePlotState;
  const { chartWidth, chartHeight, margins } = bounds;
  const { labelColor, labelFontSize, gridColor, fontFamily } = useChartTheme();
  const xAxisRef = useRef<SVGGElement>(null);

  const formatValue = (d: NumberValue, _i: number) => formatAxis(Number(d));
  // `margins.annotations` is annotation bookkeeping (the stacked-bar state
  // reuses it to place the median guide), not extra plot area. Including it
  // here made the vertical grid lines twice as tall as the chart and overflow
  // into the following content.
  const plotHeight = chartHeight;

  const mkAxis = (g: Selection<SVGGElement, unknown, null, undefined>) => {
    const maxLabelLength = estimateTextWidth(
      formatValue(xScale.domain()[1], 0)
    );
    const ticks = Math.min(bounds.chartWidth / (maxLabelLength + 40), 10);
    const tickValues = xScale.ticks(ticks);

    const axisGenerator = axisPlacement === "top" ? axisTop : axisBottom;

    g.call(
      axisGenerator(xScale)
        .tickValues(tickValues)
        .tickSizeInner(axisPlacement === "top" ? -plotHeight : plotHeight * 0.5)
        .tickSizeOuter(axisPlacement === "top" ? -plotHeight : plotHeight * 0.5)
        .tickFormat(formatValue)
        .tickPadding(axisPlacement === "bottom" ? 24 : 6)
    );

    g.selectAll(".tick line")
      .attr("stroke", gridColor)
      .attr("stroke-width", axisPlacement === "bottom" ? 0 : 1);
    g.selectAll(".tick text")
      .attr("font-size", labelFontSize)
      .attr("font-family", fontFamily)
      .attr("fill", labelColor)
      .attr("x", 0)
      .attr("text-anchor", (d, i) => {
        if (i === 0) return "start";
        if (i === tickValues.length - 1) return "end";
        return "middle";
      });

    g.select("path.domain").remove();
  };

  useEffect(() => {
    const g = select(xAxisRef.current);
    mkAxis(g as Selection<SVGGElement, unknown, null, undefined>);
  });

  return (
    <>
      <g transform={`translate(${margins.left}, ${margins.top})`}>
        {xAxisLabel && !hideLabel && (
          <text
            x={chartWidth + margins.right}
            y={0}
            dy={-labelFontSize * 2}
            fontSize={labelFontSize}
            textAnchor="end"
          >
            {xAxisLabel}
          </text>
        )}
      </g>
      <g
        ref={xAxisRef}
        key="x-axis-linear"
        transform={`translate(${margins.left}, ${margins.top})`}
      />
    </>
  );
};
