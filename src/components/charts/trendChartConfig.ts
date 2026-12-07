import type { HistoricalTrendPoint } from "@/features/weather/types";
import type { SvgSeriesInput } from "./svgChartGeometry";

export type TrendSeriesKey = "temperatureMax" | "temperatureMin" | "precipitation" | "windSpeed";

export type TrendSeriesDefinition = {
  key: TrendSeriesKey;
  label: string;
  color: string;
  dashed?: boolean;
};

export type TrendChartDataset = {
  label: string;
  data: Array<number | null>;
  borderColor: string;
  dashed: boolean;
};

export type TrendChartData = {
  labels: string[];
  datasets: TrendChartDataset[];
};

const toNumericValue = (value: string): number | null => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

export const buildTrendChartData = (
  points: HistoricalTrendPoint[],
  series: TrendSeriesDefinition[]
): TrendChartData => ({
  labels: points.map((point) => point.date),
  datasets: series.map((def, idx) => ({
    label: def.label,
    data: points.map((point) => toNumericValue(point[def.key])),
    borderColor: def.color,
    dashed: def.dashed ?? idx > 0,
  })),
});

export const toSvgTrendSeries = (
  points: HistoricalTrendPoint[],
  series: TrendSeriesDefinition[]
): { labels: string[]; series: SvgSeriesInput[] } => {
  const data = buildTrendChartData(points, series);
  return {
    labels: data.labels,
    series: data.datasets.map((ds, idx) => ({
      id: `trend-${idx}`,
      label: ds.label,
      color: ds.borderColor,
      dashed: ds.dashed,
      area: idx === 0,
      values: ds.data,
    })),
  };
};
