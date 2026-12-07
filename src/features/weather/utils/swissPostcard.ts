import type { CityWeatherBundle } from "@/features/weather/types";
import type { TemperatureUnit } from "@/features/settings/stores/settings";
import { formatTemperatureValue } from "@/features/settings/composables/useWeatherDisplayPreferences";
import {
  formatDaylightMinutes,
  parseClockMinutes,
} from "@/features/weather/utils/weatherIntelligence";

const stripInvalidXmlChars = (raw: string): string => {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const valid =
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd);
    if (valid) out += raw[i];
  }
  return out;
};

const escapeXml = (raw: string): string =>
  stripInvalidXmlChars(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatCoord = (raw: string | undefined, pos: string, neg: string): string => {
  const n = Number.parseFloat(raw ?? "");
  if (!Number.isFinite(n)) return "--";
  return `${Math.abs(n).toFixed(4)}° ${n >= 0 ? pos : neg}`;
};

const computeSolarProgress = (
  obsTime: string | undefined,
  sunrise: string | undefined,
  sunset: string | undefined
): number => {
  const sr = parseClockMinutes(sunrise);
  const ss = parseClockMinutes(sunset);
  const obsMatch = obsTime?.match(/T(\d{2}:\d{2})/);
  const obs = parseClockMinutes(obsMatch?.[1]);
  if (sr === null || ss === null || ss <= sr || obs === null) return 0.5;
  return Math.min(Math.max((obs - sr) / (ss - sr), 0), 1);
};

export const buildSwissPostcardSvg = (
  weather: CityWeatherBundle,
  unit: TemperatureUnit = "celsius"
): string => {
  const { location, current, daily } = weather;
  const today = daily[0];
  const temp = escapeXml(formatTemperatureValue(current?.temperature, unit));
  const feels = escapeXml(formatTemperatureValue(current?.feelsLike, unit));
  const city = escapeXml(location.name);
  const province = escapeXml(location.province);
  const coords = escapeXml(
    `${formatCoord(location.latitude, "N", "S")} · ${formatCoord(location.longitude, "E", "W")}`
  );
  const condEn = escapeXml((current?.textBilingual.en ?? "UNKNOWN").toUpperCase());
  const condZh = escapeXml(current?.textBilingual.zh ?? "未知");
  const humidity = escapeXml(`${current?.humidity ?? "--"}%`);
  const wind = escapeXml(
    current?.windSpeed && current.windSpeed !== "--"
      ? `${current.windSpeed} km/h`
      : `Scale ${current?.windScale ?? "--"}`
  );
  const sunrise = escapeXml(today?.sunrise ?? "06:00");
  const sunset = escapeXml(today?.sunset ?? "18:00");
  const daylight = escapeXml(formatDaylightMinutes(today?.sunrise, today?.sunset)?.label ?? "--");
  const obs = escapeXml((current?.observationTime ?? "").slice(0, 16).replace("T", " ") || "--");

  // Solar arc geometry (semicircle from x=680..1120, center=(900, 610), r=220)
  const cx = 900;
  const cy = 610;
  const r = 195;
  const progress = computeSolarProgress(current?.observationTime, today?.sunrise, today?.sunset);
  const angle = Math.PI * (1 - progress);
  const sunX = (cx + r * Math.cos(angle)).toFixed(1);
  const sunY = (cy - r * Math.sin(angle)).toFixed(1);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" role="img" aria-label="${city} Swiss Weather Postcard">
  <rect width="1200" height="800" fill="#F7F7F5" />
  <g stroke="#0A0A0A" stroke-opacity="0.1" stroke-width="1">
    <line x1="80" y1="60" x2="80" y2="740" />
    <line x1="620" y1="60" x2="620" y2="740" />
    <line x1="1120" y1="60" x2="1120" y2="740" />
    <line x1="80" y1="120" x2="1120" y2="120" />
    <line x1="80" y1="430" x2="1120" y2="430" />
    <line x1="80" y1="680" x2="1120" y2="680" />
  </g>
  <rect x="60" y="48" width="1080" height="704" fill="none" stroke="#0A0A0A" stroke-width="2" />

  <g font-family="Inter, Helvetica Neue, Arial, sans-serif" fill="#0A0A0A">
    <text x="88" y="96" font-size="13" font-weight="700" letter-spacing="4">WTHR.STUDIO // SWISS METEOROLOGICAL POSTCARD</text>
    <text x="1112" y="96" font-size="13" font-weight="600" letter-spacing="2" text-anchor="end">${coords}</text>

    <text x="88" y="182" font-size="14" font-weight="700" letter-spacing="3" fill="#555555">${province}</text>
    <text x="88" y="286" font-size="96" font-weight="700" letter-spacing="-3">${city}</text>
    <text x="88" y="346" font-size="18" font-weight="600" letter-spacing="5">${condEn} / ${condZh}</text>
    <text x="88" y="392" font-size="13" fill="#666666" letter-spacing="2">OBS ${obs} · TZ ${escapeXml(location.timezone ?? "--")}</text>

    <text x="1112" y="325" font-size="178" font-weight="300" letter-spacing="-8" text-anchor="end">${temp}</text>

    <g transform="translate(88, 476)">
      <text y="0" font-size="11" font-weight="700" letter-spacing="3" fill="#666666">FEELS LIKE / 体感</text>
      <text y="38" font-size="30" font-weight="500">${feels}</text>

      <text x="260" y="0" font-size="11" font-weight="700" letter-spacing="3" fill="#666666">HUMIDITY / 湿度</text>
      <text x="260" y="38" font-size="30" font-weight="500">${humidity}</text>

      <text y="114" font-size="11" font-weight="700" letter-spacing="3" fill="#666666">WIND / 风速</text>
      <text y="152" font-size="30" font-weight="500">${wind}</text>

      <text x="260" y="114" font-size="11" font-weight="700" letter-spacing="3" fill="#666666">DAYLIGHT / 日照</text>
      <text x="260" y="152" font-size="30" font-weight="500">${daylight}</text>
    </g>

    <g>
      <text x="652" y="476" font-size="11" font-weight="700" letter-spacing="3" fill="#666666">SOLAR ARC / 日出日落弧线</text>
      <line x1="670" y1="${cy}" x2="1130" y2="${cy}" stroke="#0A0A0A" stroke-opacity="0.24" stroke-width="1.5" />
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="#0A0A0A" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="6 6" />
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${sunX} ${sunY}" fill="none" stroke="#0A0A0A" stroke-width="2.5" />
      <circle cx="${sunX}" cy="${sunY}" r="9" fill="#0A0A0A" />
      <circle cx="${sunX}" cy="${sunY}" r="16" fill="none" stroke="#0A0A0A" stroke-opacity="0.35" stroke-width="1.5" />
      <text x="${cx - r}" y="${cy + 28}" font-size="13" font-weight="600" letter-spacing="1">↑ ${sunrise}</text>
      <text x="${cx + r}" y="${cy + 28}" font-size="13" font-weight="600" letter-spacing="1" text-anchor="end">↓ ${sunset}</text>
    </g>

    <text x="88" y="722" font-size="11" font-weight="600" letter-spacing="3" fill="#555555">GRID SYSTEM 12×8 · MONOCHROME EDITION</text>
    <text x="1112" y="722" font-size="11" font-weight="600" letter-spacing="3" fill="#555555" text-anchor="end">WOODFISH.STUDIO</text>
  </g>
</svg>`;
};

const triggerDownload = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadPostcardSvg = (svg: string, filename: string): void => {
  triggerDownload(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), filename);
};

export const downloadPostcardPng = async (svg: string, filename: string): Promise<void> => {
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to render SVG postcard to PNG."));
      image.src = svgUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1600;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("PNG encode failed."))),
        "image/png"
      );
    });
    triggerDownload(pngBlob, filename);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
};
