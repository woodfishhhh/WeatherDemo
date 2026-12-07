import type { SavedCity } from "@/features/locations/services/persistence";
import type {
  SavedCityWeatherSummary,
  WeatherIntelligenceSeverity,
} from "@/features/weather/types";
import { getSavedCityLocationId } from "@/features/weather/utils/savedCityLocation";
import {
  MODERATE_WEATHER_ICONS,
  MODERATE_WEATHER_PATTERN,
  SEVERE_WEATHER_ICONS,
  SEVERE_WEATHER_PATTERN,
  toFiniteNumber,
} from "@/features/weather/utils/weatherIntelligence";

export type HomeSavedCityIntelligence = {
  city: SavedCity;
  severity: WeatherIntelligenceSeverity;
  summaryEn: string;
  summaryZh: string;
  detail: string;
};
export type HomeComparePreset = {
  label: string;
  cityNames: string[];
  compareQuery: string;
  descriptionEn: string;
  descriptionZh: string;
};

const RISK_COPY: Record<WeatherIntelligenceSeverity, [string, string, string]> = {
  high: [
    "This saved city is carrying the sharpest weather signal in your list.",
    "这座已收藏城市目前承载着最强的一档天气信号。",
    "Reopen this city first for the clearest weather handoff.",
  ],
  moderate: [
    "This saved city deserves the first re-check before you jump back into the workspace.",
    "回到工作台前，建议先重新确认这座城市的天气变化。",
    "A few mixed weather signals stand out on this saved city.",
  ],
  low: [
    "Conditions look relatively calm, but this city still leads your saved-city watchlist.",
    "整体条件还算平稳，但它仍然是你收藏列表里最值得先看的城市。",
    "The current saved-city list is broadly stable.",
  ],
};

const scoreRisk = (s: SavedCityWeatherSummary) => {
  const p = toFiniteNumber(s.precipitation);
  const h = toFiniteNumber(s.humidity);
  const ws = toFiniteNumber(s.windSpeed);
  const wsc = toFiniteNumber(s.windScale);
  const t = toFiniteNumber(s.temperature);
  const score =
    ((p ?? 0) >= 5 ? 4 : (p ?? 0) >= 1 ? 2 : 0) +
    ((h ?? 0) >= 75 ? 2 : (h ?? 0) >= 60 ? 1 : 0) +
    ((ws ?? 0) >= 25 || (wsc ?? 0) >= 6 ? 2 : (ws ?? 0) >= 15 || (wsc ?? 0) >= 4 ? 1 : 0) +
    (t !== null ? (t >= 32 || t <= 0 ? 2 : t >= 28 || t <= 5 ? 1 : 0) : 0) +
    (SEVERE_WEATHER_ICONS.has(s.icon) || SEVERE_WEATHER_PATTERN.test(s.text)
      ? 3
      : MODERATE_WEATHER_ICONS.has(s.icon) || MODERATE_WEATHER_PATTERN.test(s.text)
        ? 1
        : 0);
  const severity: WeatherIntelligenceSeverity =
    score >= 7 ? "high" : score >= 4 ? "moderate" : "low";
  const detail = [
    p !== null ? `Precip ${p.toFixed(1)} mm` : null,
    h !== null ? `Humidity ${Math.round(h)}%` : null,
    ws !== null ? `Wind ${Math.round(ws)} km/h` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return { score, severity, detail };
};

export const buildHighestRiskSavedCity = (
  records: Array<{ city: SavedCity; summary: SavedCityWeatherSummary | null | undefined }>
): HomeSavedCityIntelligence | null => {
  const top = records
    .filter((r): r is { city: SavedCity; summary: SavedCityWeatherSummary } => Boolean(r.summary))
    .map((r) => ({ city: r.city, ...scoreRisk(r.summary) }))
    .sort((a, b) => b.score - a.score)[0];
  if (!top) return null;
  const [summaryEn, summaryZh, fallback] = RISK_COPY[top.severity];
  return {
    city: top.city,
    severity: top.severity,
    summaryEn,
    summaryZh,
    detail: top.detail || fallback,
  };
};

export const buildHomeComparePreset = (cities: SavedCity[]): HomeComparePreset | null => {
  if (cities.length < 2) return null;
  const cityNames = cities.map((c) => c.city);
  return {
    label: cityNames.join(" · "),
    cityNames,
    compareQuery: cities.map(getSavedCityLocationId).join(","),
    descriptionEn:
      "Reopen the persisted compare lane directly from home without rebuilding the selection.",
    descriptionZh: "不用重新挑选城市，直接从首页恢复上一次的对比集合。",
  };
};
