import type { SavedCity } from "@/features/locations/services/persistence";
import type { TemperatureUnit } from "@/features/settings/stores/settings";
import type {
  HistoricalTrendPoint,
  HourlyForecastPoint,
  SavedCityWeatherSummary,
} from "@/features/weather/types";
import { toFiniteNumber } from "@/features/weather/utils/weatherIntelligence";

export type CompareItem = { id: string; label: string; value: string; detail: string };
export type CompareTrendPanelState =
  | { status: "loading"; data: null; reason: string }
  | { status: "available"; data: HistoricalTrendPoint[] }
  | { status: "unavailable"; data: null; reason: string };
export type WorkspaceCompareRecord = {
  city: SavedCity;
  locationId: string;
  summary: SavedCityWeatherSummary | null | undefined;
  hourly: HourlyForecastPoint[];
  trendState: CompareTrendPanelState;
};
export type WorkspaceTrendInsight = {
  locationId: string;
  headline: string;
  summary: string;
  detail: string;
  status: "available" | "loading" | "unavailable";
};
export type TravelAttireBrief = { tempGapLabel: string; zh: string; en: string };

const fmtNum = (value: number, unit: string) =>
  `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)} ${unit}`;

export const formatTempDelta = (c: number, unit: TemperatureUnit) =>
  `${Math.round(unit === "fahrenheit" ? (c * 9) / 5 : c)}°${unit === "fahrenheit" ? "F" : "C"}`;

const rangeOf = (vals: Array<number | null>) => {
  const n = vals.filter((v): v is number => v !== null);
  return n.length >= 2 ? { min: Math.min(...n), max: Math.max(...n) } : null;
};

const pickMax = (
  records: WorkspaceCompareRecord[],
  get: (r: WorkspaceCompareRecord) => number | null
) =>
  records
    .filter((r) => get(r) !== null)
    .sort((a, b) => (get(b) ?? -Infinity) - (get(a) ?? -Infinity))[0];

export const buildCompareMetrics = (
  records: WorkspaceCompareRecord[],
  formatTemp: (v: string | undefined) => string,
  formatWind: (input: { scale?: string; speed?: string }) => string
): CompareItem[] => {
  if (!records.length) return [];
  const loaded = records.filter((r) => r.summary);
  const specs: Array<
    [
      string,
      string,
      (r: WorkspaceCompareRecord) => number | null,
      (r: WorkspaceCompareRecord) => string,
      (r: WorkspaceCompareRecord) => string,
      string,
    ]
  > = [
    [
      "warmest",
      "Warmest City / 当前最暖",
      (r) => toFiniteNumber(r.summary?.temperature),
      (r) => formatTemp(r.summary?.temperature),
      (r) => `${r.summary?.textBilingual.en} · ${r.city.province}`,
      "Weather summaries are still loading.",
    ],
    [
      "humidity",
      "Highest Humidity / 最高湿度",
      (r) => toFiniteNumber(r.summary?.humidity),
      (r) => `${r.summary?.humidity}%`,
      (r) => `Wind ${formatWind({ scale: r.summary?.windScale })} · ${r.city.province}`,
      "Humidity signals unavailable.",
    ],
    [
      "windiest",
      "Windiest City / 风力最强",
      (r) => toFiniteNumber(r.summary?.windSpeed),
      (r) => fmtNum(toFiniteNumber(r.summary?.windSpeed) ?? 0, "km/h"),
      (r) => `${r.summary?.textBilingual.en} · ${r.city.province}`,
      "Wind-speed signals unavailable.",
    ],
    [
      "precipitation-risk",
      "Highest Precipitation Risk / 最高降水风险",
      (r) => toFiniteNumber(r.summary?.precipitation),
      (r) => fmtNum(toFiniteNumber(r.summary?.precipitation) ?? 0, "mm"),
      (r) => `${r.summary?.textBilingual.en} · ${r.city.province}`,
      "Daily precipitation signals unavailable.",
    ],
  ];
  return specs.map(([id, label, get, fmtVal, fmtDetail, empty]) => {
    const top = pickMax(loaded, get);
    return {
      id,
      label,
      value: top ? `${top.city.city} ${fmtVal(top)}` : "--",
      detail: top ? fmtDetail(top) : empty,
    };
  });
};

export const buildCompareDeltas = (
  records: WorkspaceCompareRecord[],
  unit: TemperatureUnit
): CompareItem[] => {
  const loaded = records.filter((r) => r.summary);
  if (loaded.length < 2) return [];
  const specs: Array<
    [
      string,
      string,
      (r: WorkspaceCompareRecord) => string | undefined,
      (d: number) => string,
      string,
    ]
  > = [
    [
      "temperature-delta",
      "Temperature Delta / 温度差",
      (r) => r.summary?.temperature,
      (d) => formatTempDelta(d, unit),
      "Current temperature spread across the active compare set.",
    ],
    [
      "humidity-delta",
      "Humidity Delta / 湿度差",
      (r) => r.summary?.humidity,
      (d) => `${Math.round(d)}%`,
      "Relative humidity distance between driest and most humid city.",
    ],
    [
      "wind-delta",
      "Wind Delta / 风速差",
      (r) => r.summary?.windSpeed,
      (d) => fmtNum(d, "km/h"),
      "Current wind-speed spread across the active compare set.",
    ],
    [
      "precipitation-delta",
      "Precipitation Delta / 降水差",
      (r) => r.summary?.precipitation,
      (d) => fmtNum(d, "mm"),
      "Daily precipitation spread for the active compare set.",
    ],
  ];
  return specs.map(([id, label, get, fmt, detail]) => {
    const r = rangeOf(loaded.map((rec) => toFiniteNumber(get(rec))));
    return { id, label, value: r ? fmt(r.max - r.min) : "--", detail };
  });
};

export const buildCompareTrendInsights = (
  records: WorkspaceCompareRecord[],
  unit: TemperatureUnit
): WorkspaceTrendInsight[] =>
  records.slice(0, 2).map((record) => {
    const st = record.trendState;
    if (st.status === "loading") {
      return {
        locationId: record.locationId,
        headline: "Trend loading",
        summary: "Historical quick insight is hydrating for this compare city.",
        detail: "Trend data is still loading.",
        status: "loading",
      };
    }
    if (st.status !== "available" || !st.data.length) {
      return {
        locationId: record.locationId,
        headline: "Trend unavailable",
        summary: "Historical quick insight is unavailable for this compare city.",
        detail: st.status === "unavailable" ? st.reason : "Trend data unavailable.",
        status: "unavailable",
      };
    }
    const pts = st.data;
    const tRange = rangeOf(
      pts.flatMap((p) => [toFiniteNumber(p.temperatureMax), toFiniteNumber(p.temperatureMin)])
    );
    const maxOf = (fn: (p: HistoricalTrendPoint) => string) => {
      const nums = pts.map((p) => toFiniteNumber(fn(p))).filter((v): v is number => v !== null);
      return nums.length ? Math.max(...nums) : null;
    };
    const wMax = maxOf((p) => p.windSpeed);
    const pMax = maxOf((p) => p.precipitation);
    return {
      locationId: record.locationId,
      headline: tRange
        ? `${formatTempDelta(tRange.max - tRange.min, unit)} swing`
        : "Trend snapshot",
      summary: `Peak wind ${wMax !== null ? fmtNum(wMax, "km/h") : "--"} · peak precip ${pMax !== null ? fmtNum(pMax, "mm") : "--"}`,
      detail: `Five-day trend read for ${record.city.city}.`,
      status: "available",
    };
  });

export const buildTravelAttireBrief = (
  a: WorkspaceCompareRecord | undefined,
  b: WorkspaceCompareRecord | undefined,
  unit: TemperatureUnit
): TravelAttireBrief | null => {
  if (!a || !b) return null;
  const tA = toFiniteNumber(a.summary?.temperature) ?? toFiniteNumber(a.hourly[0]?.temperature);
  const tB = toFiniteNumber(b.summary?.temperature) ?? toFiniteNumber(b.hourly[0]?.temperature);
  if (tA === null || tB === null) return null;
  const diff = tB - tA;
  const abs = Math.abs(diff);
  const delta = formatTempDelta(abs, unit);
  const maxPop = Math.max(
    0,
    ...[...a.hourly, ...b.hourly]
      .map((p) => toFiniteNumber(p.pop))
      .filter((v): v is number => v !== null)
  );
  const maxWind = Math.max(
    toFiniteNumber(a.summary?.windSpeed) ?? 0,
    toFiniteNumber(b.summary?.windSpeed) ?? 0
  );
  const cooler = diff < 0 ? b.city.city : a.city.city;
  const warmer = diff < 0 ? a.city.city : b.city.city;

  const layerZh =
    abs >= 8
      ? `温差显著，前往${cooler}需备厚外套或叠穿保暖层`
      : abs >= 4
        ? `建议采用可脱穿叠层，${cooler}一侧加一件轻外套`
        : "两城体感接近，按日常单层穿搭即可";
  const rainZh = maxPop >= 40 ? `，24h 峰值降水概率 ${Math.round(maxPop)}%，随身备伞` : "";
  const windZh = maxWind >= 22 ? "并注意防风" : "";
  const layerEn =
    abs >= 8
      ? `Pack an insulated outer layer for ${cooler}`
      : abs >= 4
        ? `Bring a light mid-layer when heading to ${cooler}`
        : "Similar thermal profile; standard single-layer attire works";
  const rainEn = maxPop >= 40 ? ` and carry an umbrella (${Math.round(maxPop)}% peak PoP)` : "";
  const windEn = maxWind >= 22 ? " with wind protection" : "";

  return {
    tempGapLabel: abs < 1 ? "Δ 0°" : `Δ ${delta}`,
    zh:
      abs < 1
        ? `${a.city.city}与${b.city.city}气温基本持平，${layerZh}${rainZh}${windZh}。`
        : `${cooler}较${warmer}低 ${delta}，${layerZh}${rainZh}${windZh}。`,
    en:
      abs < 1
        ? `${a.city.city} and ${b.city.city} are nearly even. ${layerEn}${rainEn}${windEn}.`
        : `${cooler} runs ${delta} cooler than ${warmer}. ${layerEn}${rainEn}${windEn}.`,
  };
};
