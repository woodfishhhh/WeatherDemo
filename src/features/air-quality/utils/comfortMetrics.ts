import type { CityWeatherBundle } from "@/features/weather/types";
import { formatDaylightMinutes } from "@/features/weather/utils/weatherIntelligence";

export type ComfortMetric = {
  id: "feels-like" | "visibility" | "pressure" | "uv-index" | "daylight";
  label: string;
  value: string;
  detail: string;
  status: "available" | "unavailable";
};

const mk = (
  id: ComfortMetric["id"],
  label: string,
  val: string | undefined | null,
  okVal: string,
  okDetail: string,
  missDetail = okDetail
): ComfortMetric => {
  const ok = Boolean(val && val !== "--");
  return {
    id,
    label,
    value: ok ? okVal : "--",
    detail: ok ? okDetail : missDetail,
    status: ok ? "available" : "unavailable",
  };
};

export const buildComfortMetrics = (weather: CityWeatherBundle | null): ComfortMetric[] => {
  if (!weather?.current) return [];
  const { current, daily } = weather;
  const today = daily[0];
  const dl = formatDaylightMinutes(today?.sunrise, today?.sunset);
  return [
    mk(
      "feels-like",
      "Feels Like / 体感",
      current.feelsLike,
      `${current.feelsLike}°`,
      "Human-perceived temperature / 人体感知温度"
    ),
    mk(
      "visibility",
      "Visibility / 能见度",
      current.visibility,
      `${current.visibility} km`,
      "Surface visibility estimate / 地面能见度"
    ),
    mk(
      "pressure",
      "Pressure / 气压",
      current.pressure,
      `${current.pressure} hPa`,
      "Station pressure / 站点气压"
    ),
    mk(
      "uv-index",
      "UV Index / 紫外线",
      today?.uvIndex,
      today?.uvIndex ?? "--",
      "Daily ultraviolet exposure / 日间紫外线强度",
      "Unavailable in the current payload / 当前响应未提供"
    ),
    mk(
      "daylight",
      "Daylight / 日照时长",
      dl?.label,
      dl?.label ?? "--",
      `${today?.sunrise ?? "--"} - ${today?.sunset ?? "--"}`,
      "Sunrise or sunset unavailable / 缺少日出日落数据"
    ),
  ];
};
