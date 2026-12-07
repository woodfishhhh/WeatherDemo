import type {
  CityWeatherBundle,
  CityWeatherIntelligence,
  WeatherIntelligenceCard,
  WeatherIntelligenceCardId,
  WeatherIntelligenceSeverity,
} from "@/features/weather/types";

export const SEVERE_WEATHER_ICONS = new Set(
  "302,303,304,307,308,310,311,312,313,403,409,804,805,806,807".split(",")
);
export const MODERATE_WEATHER_ICONS = new Set(
  "300,301,305,306,309,314,315,400,401,404,405,406,407,456,457,500,501,502,509,511,512,802,803".split(
    ","
  )
);
export const SEVERE_WEATHER_PATTERN =
  /雷|暴雨|暴雪|冰雹|飓风|沙尘暴|storm|hail|hurricane|blizzard|sandstorm|thunder/i;
export const MODERATE_WEATHER_PATTERN = /雨|雪|雾|霾|风|rain|snow|fog|haze|wind/i;

export const toFiniteNumber = (value?: string): number | null => {
  if (!value || value === "--") return null;
  const parsed = Number.parseFloat(value.replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};

export const parseClockMinutes = (value?: string): number | null => {
  const m = value?.match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export const formatDaylightMinutes = (
  sunrise?: string,
  sunset?: string
): { total: number; label: string } | null => {
  const s = parseClockMinutes(sunrise);
  const e = parseClockMinutes(sunset);
  if (s === null || e === null || e <= s) return null;
  const total = e - s;
  return { total, label: `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m` };
};

const pick = (s: WeatherIntelligenceSeverity, low: string, mod: string, high: string) =>
  s === "high" ? high : s === "moderate" ? mod : low;

const card = (
  id: WeatherIntelligenceCardId,
  label: string,
  headline: string,
  summary: string,
  detail: string,
  severity: WeatherIntelligenceSeverity = "low",
  status: "available" | "unavailable" = "available"
): WeatherIntelligenceCard => ({ id, label, headline, summary, detail, severity, status });

const fallback = (id: WeatherIntelligenceCardId, label: string, detail: string) =>
  card(
    id,
    label,
    "Fallback / 已降级",
    "Signal unavailable in normalized payload. / 当前标准化数据未提供该信号。",
    detail,
    "low",
    "unavailable"
  );

const extremes = (vals: Array<number | null>) => {
  const nums = vals.filter((v): v is number => v !== null);
  return nums.length ? { min: Math.min(...nums), max: Math.max(...nums) } : null;
};

export const buildCityWeatherIntelligence = (
  weather: CityWeatherBundle | null
): CityWeatherIntelligence => {
  if (!weather) return { cards: [] };
  const { current, hourly, daily } = weather;
  const today = daily[0];

  const pop = extremes(hourly.map((p) => toFiniteNumber(p.pop)))?.max ?? null;
  const mm = toFiniteNumber(today?.precip);
  const precipSev: WeatherIntelligenceSeverity =
    (pop ?? 0) >= 70 || (mm ?? 0) >= 15
      ? "high"
      : (pop ?? 0) >= 40 || (mm ?? 0) >= 5
        ? "moderate"
        : "low";
  const precip =
    pop === null && mm === null
      ? fallback(
          "precipitation-risk",
          "Precipitation Risk / 降水风险",
          "Missing PoP and daily precip."
        )
      : card(
          "precipitation-risk",
          "Precipitation Risk / 降水风险",
          pop !== null ? `${Math.round(pop)}% peak chance` : `${(mm ?? 0).toFixed(1)} mm signal`,
          pick(
            precipSev,
            "Light precipitation signal. / 降水信号偏轻。",
            "Carry light rain gear. / 建议备轻便雨具。",
            "Wet weather likely outdoors. / 降水较强，注意出行。"
          ),
          [
            pop !== null ? `Peak PoP ${Math.round(pop)}%` : null,
            mm !== null ? `Daily precip ${mm.toFixed(1)} mm` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          precipSev
        );

  const hr = extremes(hourly.map((p) => toFiniteNumber(p.temperature)));
  const high = toFiniteNumber(today?.tempMax) ?? hr?.max ?? null;
  const low = toFiniteNumber(today?.tempMin) ?? hr?.min ?? null;
  const sw = high !== null && low !== null ? Math.max(high - low, 0) : null;
  const swingSev: WeatherIntelligenceSeverity =
    (sw ?? 0) >= 14 ? "high" : (sw ?? 0) >= 8 ? "moderate" : "low";
  const swing =
    sw === null
      ? fallback(
          "temperature-swing",
          "Temperature Swing / 温差波动",
          "Missing high/low temperature."
        )
      : card(
          "temperature-swing",
          "Temperature Swing / 温差波动",
          `${Math.round(sw)}° swing`,
          pick(
            swingSev,
            "Steady intraday temperatures. / 日内温度较平稳。",
            "Layering recommended. / 日内温差明显，建议叠穿。",
            "Sharp cool-to-warm swing. / 日内冷热切换明显。"
          ),
          `Low ${Math.round(low!)}° · High ${Math.round(high!)}°`,
          swingSev
        );

  const dl = formatDaylightMinutes(today?.sunrise, today?.sunset);
  const dlSev: WeatherIntelligenceSeverity = !dl
    ? "low"
    : dl.total < 600
      ? "high"
      : dl.total < 720
        ? "moderate"
        : "low";
  const daylight = !dl
    ? fallback("daylight-window", "Daylight Window / 日照窗口", "Sunrise or sunset unavailable.")
    : card(
        "daylight-window",
        "Daylight Window / 日照窗口",
        dl.label,
        pick(
          dlSev,
          "Broad daylight window. / 日照窗口较宽。",
          "Balanced daylight window. / 日照时长中等。",
          "Short daylight window today. / 今日日照偏短。"
        ),
        `${today?.sunrise ?? "--"} → ${today?.sunset ?? "--"}`,
        dlSev
      );

  const rules: Array<
    [number | null, (n: number) => string, (n: number) => boolean, (n: number) => boolean]
  > = current
    ? [
        [
          toFiniteNumber(current.feelsLike),
          (n) => `Feels like ${Math.round(n)}°`,
          (n) => n >= 32 || n <= 0,
          (n) => n >= 28 || n <= 5,
        ],
        [
          toFiniteNumber(current.humidity),
          (n) => `Humidity ${Math.round(n)}%`,
          (n) => n >= 85,
          (n) => n >= 70,
        ],
        [
          toFiniteNumber(current.windSpeed),
          (n) => `Wind ${Math.round(n)} km/h`,
          (n) => n >= 40,
          (n) => n >= 25,
        ],
        [
          toFiniteNumber(current.visibility),
          (n) => `Visibility ${Math.round(n)} km`,
          (n) => n <= 2,
          (n) => n <= 5,
        ],
        [
          toFiniteNumber(today?.uvIndex),
          (n) => `UV ${Math.round(n)}`,
          (n) => n >= 8,
          (n) => n >= 6,
        ],
      ]
    : [];
  const details: string[] = [];
  let score = 0;
  for (const [val, fmt, isHigh, isMod] of rules) {
    if (val === null) continue;
    details.push(fmt(val));
    score = Math.max(score, isHigh(val) ? 3 : isMod(val) ? 2 : 0);
  }
  const cSev: WeatherIntelligenceSeverity = score >= 3 ? "high" : score === 2 ? "moderate" : "low";
  const comfort = !details.length
    ? fallback("comfort-severity", "Comfort Severity / 体感压力", "Comfort fields missing.")
    : card(
        "comfort-severity",
        "Comfort Severity / 体感压力",
        pick(cSev, "Comfortable window", "Mixed comfort", "High strain"),
        pick(
          cSev,
          "Broadly manageable outdoors. / 当前体感较平稳。",
          "Noticeable secondary signals. / 户外体感有波动。",
          "Elevated outdoor strain. / 户外体感负担较高。"
        ),
        details.join(" · "),
        cSev
      );

  const texts = [current?.text, today?.textDay, today?.textNight].filter(Boolean).join(" ");
  const icons = [current?.icon, today?.iconDay, today?.iconNight].filter((v): v is string =>
    Boolean(v)
  );
  const ws = toFiniteNumber(current?.windScale ?? today?.windScaleDay);
  const spd = toFiniteNumber(current?.windSpeed);
  const wSev: WeatherIntelligenceSeverity =
    icons.some((i) => SEVERE_WEATHER_ICONS.has(i)) ||
    SEVERE_WEATHER_PATTERN.test(texts) ||
    (ws ?? 0) >= 6 ||
    (spd ?? 0) >= 40
      ? "high"
      : icons.some((i) => MODERATE_WEATHER_ICONS.has(i)) ||
          MODERATE_WEATHER_PATTERN.test(texts) ||
          (ws ?? 0) >= 5 ||
          (spd ?? 0) >= 25
        ? "moderate"
        : "low";
  const watch =
    !current && !today
      ? fallback("weather-watch", "Weather Watch / 天气关注", "No condition signal available.")
      : card(
          "weather-watch",
          "Weather Watch / 天气关注",
          pick(wSev, "Stable pattern", "Monitor conditions", "Watch active"),
          pick(
            wSev,
            "No strong hazard signal. / 无明显风险提示。",
            "Re-check before heading out. / 出门前值得再确认。",
            "Alert-style signal active. / 出现重点关注信号。"
          ),
          [
            current?.text ? `Current ${current.text}` : null,
            today?.textDay ? `Day ${today.textDay}` : null,
            ws !== null ? `Wind scale ${Math.round(ws)}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Normalized signal available",
          wSev
        );

  return { cards: [precip, swing, daylight, comfort, watch] };
};
