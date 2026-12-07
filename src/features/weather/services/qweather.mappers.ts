import type {
  AirQualitySnapshot,
  BilingualText,
  CurrentConditions,
  DailyForecastPoint,
  HistoricalTrendPoint,
  HourlyForecastPoint,
  LocationRecord,
} from "@/features/weather/types";
import { QWeatherAdapterError, type QWeatherDataset } from "./qweather";

export type QWeatherLocation = {
  id?: string;
  name?: string;
  adm1?: string;
  adm2?: string;
  country?: string;
  countryCode?: string;
  tz?: string;
  lat?: string;
  lon?: string;
  adcode?: string;
};

const ICON_MAP = new Map<string, BilingualText>(
  (
    "100:Sunny:晴;101:Few Clouds:多云;102:Partly Cloudy:少云;103:Partly Cloudy:晴间多云;104:Overcast:阴;" +
    "150:Clear:晴;151:Few Clouds:多云;152:Partly Cloudy:少云;153:Partly Cloudy:晴间多云;154:Overcast:阴;" +
    "300:Shower Rain:阵雨;301:Strong Shower Rain:强阵雨;302:Thunder Shower:雷阵雨;303:Severe Thunderstorm:强雷阵雨;" +
    "304:Thunderstorm with Hail:雷阵雨伴冰雹;305:Light Rain:小雨;306:Moderate Rain:中雨;307:Heavy Rain:大雨;" +
    "308:Extreme Rain:极端降雨;309:Drizzle:毛毛雨;310:Storm:暴雨;311:Heavy Storm:大暴雨;312:Severe Storm:特大暴雨;" +
    "313:Freezing Rain:冻雨;314:Light to Moderate Rain:小到中雨;315:Moderate to Heavy Rain:中到大雨;" +
    "316:Heavy to Storm:大到暴雨;317:Storm to Heavy Storm:暴雨到大暴雨;318:Heavy to Severe Storm:大暴雨到特大暴雨;" +
    "399:Rain:雨;400:Light Snow:小雪;401:Moderate Snow:中雪;402:Heavy Snow:大雪;403:Blizzard:暴雪;404:Sleet:雨夹雪;" +
    "405:Rain and Snow:雨雪天气;406:Shower Snow:阵雨夹雪;407:Snow Flurry:阵雪;408:Moderate to Heavy Snow:中到大雪;" +
    "409:Heavy Snow to Blizzard:大到暴雪;410:Snow:雪;456:Shower Snow:阵雨夹雪;457:Snow Showers:阵雪;499:Snow:雪;" +
    "500:Mist:薄雾;501:Fog:雾;502:Haze:霾;503:Sand:扬沙;504:Dust:浮尘;507:Duststorm:沙尘暴;508:Sandstorm:强沙尘暴;" +
    "509:Dense Fog:浓雾;510:Strong Fog:强浓雾;511:Moderate Haze:中度霾;512:Heavy Haze:重度霾;513:Severe Haze:严重霾;" +
    "514:Dense Fog:大雾;515:Strong Dense Fog:特强浓雾;800:Hot:热;801:Cold:冷;802:Windy:风;803:Gale:大风;" +
    "804:Hurricane:飓风;805:Rain and Hail:雨夹冰雹;806:Hail:冰雹;807:Thunderstorm:雷暴;900:Unknown:未知;999:Unknown:未知"
  )
    .split(";")
    .map((e) => {
      const [c, en, zh] = e.split(":");
      return [c!, { en: en!, zh: zh! }];
    })
);

const TEXT_FALLBACKS: ReadonlyArray<[RegExp, string]> = (
  "雷阵雨伴冰雹:Thunderstorm with Hail;强雷阵雨:Severe Thunderstorm;雷阵雨|雷暴:Thunder Shower;" +
  "特大暴雨:Severe Storm;大暴雨:Heavy Storm;暴雨:Storm;大雨:Heavy Rain;中雨:Moderate Rain;" +
  "小雨|阵雨|毛毛雨:Light Rain;冻雨:Freezing Rain;暴雪:Blizzard;大雪:Heavy Snow;中雪:Moderate Snow;" +
  "小雪|阵雪:Light Snow;雨夹雪|雨雪:Sleet;沙尘暴:Sandstorm;扬沙|浮尘:Dust;雾:Fog;霾:Haze;" +
  "多云|少云|晴间多云:Partly Cloudy;^阴$:Overcast;晴:Sunny;热:Hot;冷:Cold;飓风:Hurricane;风:Windy"
)
  .split(";")
  .map((e) => {
    const [pat, en] = e.split(":");
    return [new RegExp(pat!), en!];
  });

const str = (v?: string): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;
const bad = (dataset: QWeatherDataset, msg: string): never => {
  throw new QWeatherAdapterError(dataset, "invalid-payload", msg);
};

export const toBilingualWeatherText = (text?: string, icon?: string): BilingualText => {
  const cleaned = str(text) ?? "";
  const hit = icon ? ICON_MAP.get(icon) : undefined;
  if (hit) return { en: hit.en, zh: cleaned || hit.zh };
  if (!cleaned) return { en: "Unknown", zh: "未知" };
  const matched = TEXT_FALLBACKS.find(([re]) => re.test(cleaned));
  if (matched) return { en: matched[1], zh: cleaned };
  return Array.from(cleaned).every((ch) => ch.charCodeAt(0) <= 0x7f)
    ? { en: cleaned, zh: "天气" }
    : { en: "Weather", zh: cleaned };
};

export const normalizeLocation = (item?: QWeatherLocation | null): LocationRecord | null =>
  !item?.id || !item.name || !item.adm1 || !item.lat || !item.lon
    ? null
    : {
        id: item.id,
        name: item.name,
        province: item.adm1,
        district: item.adm2,
        country: item.country,
        countryCode: item.countryCode,
        latitude: item.lat,
        longitude: item.lon,
        timezone: item.tz,
        adcode: item.adcode,
      };

export const normalizeCurrent = (p?: Record<string, string>): CurrentConditions => {
  const temperature = str(p?.temp);
  const text = str(p?.text);
  const icon = str(p?.icon);
  if (!temperature || !text || !icon) {
    bad("current", "QWeather current weather payload is missing required fields.");
  }
  return {
    observationTime: p?.obsTime ?? "",
    temperature: temperature!,
    feelsLike: str(p?.feelsLike) ?? temperature!,
    text: text!,
    textBilingual: toBilingualWeatherText(text, icon),
    icon: icon!,
    humidity: str(p?.humidity) ?? "--",
    windDirection: str(p?.windDir) ?? "--",
    windScale: str(p?.windScale) ?? "--",
    windSpeed: str(p?.windSpeed) ?? "--",
    pressure: str(p?.pressure) ?? "--",
    visibility: str(p?.vis) ?? "--",
  };
};

export const normalizeHourly = (items?: Array<Record<string, string>>): HourlyForecastPoint[] => {
  if (!Array.isArray(items) || !items.length) {
    bad("hourly", "QWeather hourly forecast payload is missing hourly points.");
  }
  const rows = items!
    .filter((i) => Boolean(str(i?.fxTime) && str(i?.temp) && str(i?.text) && str(i?.icon)))
    .map((i) => ({
      time: i.fxTime!.trim(),
      temperature: i.temp!.trim(),
      text: i.text!.trim(),
      textBilingual: toBilingualWeatherText(i.text, i.icon),
      icon: i.icon!.trim(),
      pop: str(i.pop) ?? "0",
      windDirection: str(i.windDir) ?? "--",
      windScale: str(i.windScale) ?? "--",
    }));
  if (!rows.length) {
    bad("hourly", "QWeather hourly forecast payload does not contain usable forecast points.");
  }
  return rows;
};

export const normalizeDaily = (items?: Array<Record<string, string>>): DailyForecastPoint[] => {
  if (!Array.isArray(items) || !items.length) {
    bad("daily", "QWeather daily forecast payload is missing forecast rows.");
  }
  const rows = items!
    .filter((i) => Boolean(str(i?.fxDate) && str(i?.tempMax) && str(i?.tempMin)))
    .map((i) => {
      const iconDay = str(i.iconDay) ?? "999";
      const iconNight = str(i.iconNight) ?? "999";
      return {
        date: i.fxDate!.trim(),
        tempMax: i.tempMax!.trim(),
        tempMin: i.tempMin!.trim(),
        textDay: str(i.textDay) ?? "--",
        textDayBilingual: toBilingualWeatherText(i.textDay, iconDay),
        textNight: str(i.textNight) ?? "--",
        textNightBilingual: toBilingualWeatherText(i.textNight, iconNight),
        iconDay,
        iconNight,
        windDirectionDay: str(i.windDirDay) ?? "--",
        windScaleDay: str(i.windScaleDay) ?? "--",
        humidity: str(i.humidity) ?? "--",
        precip: str(i.precip) ?? "0",
        sunrise: str(i.sunrise),
        sunset: str(i.sunset),
        uvIndex: str(i.uvIndex),
      };
    });
  if (!rows.length) {
    bad("daily", "QWeather daily forecast payload does not contain usable forecast rows.");
  }
  return rows;
};

export const normalizeAirQuality = (p?: Record<string, string>): AirQualitySnapshot => {
  const aqi = str(p?.aqi);
  const category = str(p?.category);
  if (!aqi || !category) {
    bad("air-quality", "QWeather air quality payload is missing required fields.");
  }
  const keys: Array<[string, string]> = [
    ["PM2.5", "pm2p5"],
    ["PM10", "pm10"],
    ["NO2", "no2"],
    ["SO2", "so2"],
    ["CO", "co"],
    ["O3", "o3"],
  ];
  return {
    aqi: aqi!,
    category: category!,
    primary: str(p?.primary) ?? "--",
    pollutants: keys.map(([label, key]) => ({ label, value: str(p?.[key]) ?? "--" })),
  };
};

const toNums = (items: Array<Record<string, string>>, key: string) =>
  items.map((i) => (str(i?.[key]) ? Number(str(i?.[key])) : Number.NaN)).filter(Number.isFinite);

const fmtNum = (val: number | undefined, digits = 0) =>
  val === undefined || !Number.isFinite(val)
    ? "--"
    : Number.isInteger(val)
      ? String(val)
      : val.toFixed(digits);

export const normalizeHistoricalTrendPoint = (
  fallbackDate: string,
  daily?: Record<string, string>,
  hourly: Array<Record<string, string>> = []
): HistoricalTrendPoint => {
  const temps = toNums(hourly, "temp");
  const hums = toNums(hourly, "humidity");
  const winds = toNums(hourly, "windSpeed");
  const precips = toNums(hourly, "precip");
  const icon = str(daily?.iconDay) ?? str(hourly[0]?.icon) ?? "999";
  const text = str(daily?.textDay) ?? str(hourly[0]?.text) ?? "--";
  const temperatureMax = str(daily?.tempMax) ?? (temps.length ? fmtNum(Math.max(...temps)) : "--");
  const temperatureMin = str(daily?.tempMin) ?? (temps.length ? fmtNum(Math.min(...temps)) : "--");
  if (temperatureMax === "--" || temperatureMin === "--") {
    bad("historical-trends", "QWeather historical weather payload is missing temperature data.");
  }
  return {
    date: str(daily?.fxDate) ?? fallbackDate,
    temperatureMax,
    temperatureMin,
    precipitation:
      str(daily?.precip) ??
      fmtNum(precips.length ? precips.reduce((a, b) => a + b, 0) : undefined, 1),
    humidity:
      str(daily?.humidity) ??
      fmtNum(hums.length ? hums.reduce((a, b) => a + b, 0) / hums.length : undefined),
    windSpeed:
      str(daily?.windSpeedDay) ??
      str(daily?.windSpeedMax) ??
      fmtNum(winds.length ? Math.max(...winds) : undefined),
    text,
    textBilingual: toBilingualWeatherText(text, icon),
    icon,
  };
};
