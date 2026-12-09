import { t } from "@lingui/macro";
import { bin, Bin, ScaleLinear } from "d3";

import { GenericObservation } from "src/domain/data";
import { mkNumber } from "src/domain/helpers";

export type BinType = "no-data" | "rest" | "normal";

export type BinMeta = {
  x0: number;
  x1: number;
  label: string;
  isNoData?: boolean;
  type: BinType;
};

export type HistogramBin = Bin<GenericObservation, number> & {
  label?: string;
  type?: BinType;
  metaIndex?: number;
};

export const computeBins = (
  data: GenericObservation[],
  getX: (d: GenericObservation) => number,
  groupedBy: number | undefined,
  minValue: number,
  maxValue: number,
  xScale: ScaleLinear<number, number>
): {
  bins: HistogramBin[];
  binMeta: BinMeta[];
} => {
  if (!groupedBy) {
    const bins = bin<GenericObservation, number>()
      .value(getX)
      .domain([mkNumber(minValue), mkNumber(maxValue)])
      .thresholds(xScale.ticks(25))(data)
      .map((b) =>
        Object.assign(b, { label: `${b.x0}-${b.x1}`, type: "normal" })
      );
    const binMeta = bins.map((b) => ({
      x0: b.x0!,
      x1: b.x1!,
      label: `${b.x0}-${b.x1}`,
      type: "normal",
    }));
    return { bins, binMeta } as {
      bins: HistogramBin[];
      binMeta: BinMeta[];
    };
  }

  const values = data
    .map(getX)
    .filter((v) => typeof v === "number" && !Number.isNaN(v));
  const nonZero = values.filter((v) => v > 0);
  const max = Math.max(...nonZero, groupedBy);

  const binMeta: BinMeta[] = [
    {
      x0: 0,
      x1: 0,
      label: t({ id: "histogram.noData", message: "No Data" }),
      isNoData: true,
      type: "no-data",
    },
    ...Array.from({ length: Math.ceil((max - 1 + 1) / groupedBy) }, (_, i) => {
      const start = 1 + i * groupedBy;
      const end = start + groupedBy - 1;
      const isLast = end >= max;
      return {
        x0: start,
        x1: isLast ? max : end,
        label: isLast ? `${start}+` : `${start}-${end}`,
        type: isLast ? "rest" : "normal",
      } as BinMeta;
    }),
  ];

  const bins = binMeta.map((meta, i) => {
    let arr: GenericObservation[] = [];
    if (meta.isNoData) {
      arr = data.filter((d) => getX(d) === 0);
    } else {
      arr = [];
    }
    const binArr = arr as HistogramBin;
    binArr.x0 = meta.x0;
    binArr.x1 = meta.x1;
    binArr.label = meta.label;
    binArr.type = meta.type;
    binArr.metaIndex = i;
    return binArr;
  });

  const binData: GenericObservation[][] = binMeta.map(() => []);
  data.forEach((d) => {
    const value = getX(d);
    const idx = binMeta.findIndex((b) => b.x0 <= value && value <= b.x1);
    if (idx !== -1) {
      binData[idx].push(d);
    }
  });
  binData.forEach((arr, i) => {
    bins[i].length = 0;
    arr.forEach((d) => bins[i].push(d));
  });

  return { bins, binMeta };
};
