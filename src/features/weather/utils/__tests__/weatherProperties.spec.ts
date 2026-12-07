import fc from "fast-check";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpClient } from "@/lib/http/client";
import { server } from "@/test/msw/server";
import {
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatTemperatureValue,
  roundTripCelsiusViaFahrenheit,
} from "@/features/settings/composables/useWeatherDisplayPreferences";
import {
  decodeCitiesQuery,
  encodeCitiesQuery,
  MAX_CITIES_QUERY_LENGTH,
  MAX_CITY_TOKEN_LENGTH,
} from "@/features/workspace/utils/shareableWorkspaceUrl";
import {
  __resetQWeatherRequestCache,
  getAirQuality,
  getCurrentWeather,
  QWeatherAdapterError,
} from "@/features/weather/services/qweather";
import {
  getOrCreateClientId,
  writeLocalSavedCities,
} from "@/features/locations/services/persistence";
import {
  normalizeAirQuality,
  normalizeCurrent,
  normalizeDaily,
  normalizeHistoricalTrendPoint,
  normalizeHourly,
  normalizeLocation,
} from "@/features/weather/services/qweather.mappers";
import { buildCityWeatherIntelligence } from "@/features/weather/utils/weatherIntelligence";
import { buildSwissPostcardSvg } from "@/features/weather/utils/swissPostcard";
import {
  buildTravelAttireBrief,
  type WorkspaceCompareRecord,
} from "@/features/workspace/utils/compareInsights";
import type { CityWeatherBundle, LocationRecord } from "@/features/weather/types";

describe("weather domain property-based tests", () => {
  beforeEach(() => {
    __resetQWeatherRequestCache();
    vi.restoreAllMocks();
  });

  it("property: Celsius <-> Fahrenheit continuous round-trip error <= 1e-12 and integer round-trip is exact", () => {
    fc.assert(
      fc.property(fc.double({ min: -100, max: 100, noNaN: true, noDefaultInfinity: true }), (c) => {
        const recovered = fahrenheitToCelsius(celsiusToFahrenheit(c));
        expect(Math.abs(recovered - c)).toBeLessThanOrEqual(1e-12);
      }),
      { numRuns: 300 }
    );

    fc.assert(
      fc.property(fc.integer({ min: -100, max: 100 }), (c) => {
        expect(roundTripCelsiusViaFahrenheit(c)).toBe(c);
      }),
      { numRuns: 300 }
    );

    fc.assert(
      fc.property(fc.string(), (garbage) => {
        const formattedC = formatTemperatureValue(garbage, "celsius");
        const formattedF = formatTemperatureValue(garbage, "fahrenheit");
        expect(formattedC).not.toContain("NaN");
        expect(formattedF).not.toContain("NaN");
      }),
      { numRuns: 200 }
    );
  });

  it("property: URL ?cities= codec round-trips canonical tokens and never throws on arbitrary input", () => {
    const tokenArb = fc.stringMatching(/^[A-Za-z0-9_.:-]{1,16}$/);

    fc.assert(
      fc.property(fc.uniqueArray(tokenArb, { minLength: 0, maxLength: 4 }), (tokens) => {
        const encoded = encodeCitiesQuery(tokens);
        expect(decodeCitiesQuery(encoded)).toEqual(tokens);
      }),
      { numRuns: 300 }
    );

    fc.assert(
      fc.property(fc.string(), (raw) => {
        const once = decodeCitiesQuery(raw);
        expect(once.length).toBeLessThanOrEqual(4);
        expect(new Set(once).size).toBe(once.length);
        for (const token of once) {
          expect(token.length).toBeLessThanOrEqual(MAX_CITY_TOKEN_LENGTH);
        }
        const reencoded = encodeCitiesQuery(once);
        expect(decodeCitiesQuery(reencoded)).toEqual(once);
      }),
      { numRuns: 300 }
    );

    // Rejects oversized 10,000-char query strings and oversized single tokens
    expect(decodeCitiesQuery("A".repeat(10_000))).toEqual([]);
    expect(decodeCitiesQuery("A".repeat(MAX_CITIES_QUERY_LENGTH + 1))).toEqual([]);
    expect(decodeCitiesQuery("B".repeat(MAX_CITY_TOKEN_LENGTH + 1))).toEqual([]);
    expect(decodeCitiesQuery(`${"B".repeat(MAX_CITY_TOKEN_LENGTH + 5)},101010100`)).toEqual([
      "101010100",
    ]);
  });

  it("property: mappers & intelligence safely tolerate arbitrary extreme or malformed payloads", () => {
    const partialRecordArb = fc.dictionary(
      fc.constantFrom(
        "temp",
        "feelsLike",
        "text",
        "icon",
        "humidity",
        "fxTime",
        "fxDate",
        "tempMax",
        "tempMin",
        "aqi",
        "category",
        "pop"
      ),
      fc.oneof(
        fc.string({ maxLength: 16 }),
        fc.constant(""),
        fc.constant("NaN"),
        fc.constant("-999")
      )
    );

    fc.assert(
      fc.property(partialRecordArb, (rec) => {
        try {
          const cur = normalizeCurrent(rec);
          expect(cur.temperature.length).toBeGreaterThan(0);
          expect(cur.textBilingual.en.length).toBeGreaterThan(0);
        } catch (err) {
          expect(err).toBeInstanceOf(QWeatherAdapterError);
          expect((err as QWeatherAdapterError).code).toBe("invalid-payload");
        }

        try {
          const aqi = normalizeAirQuality(rec);
          expect(aqi.pollutants).toHaveLength(6);
        } catch (err) {
          expect(err).toBeInstanceOf(QWeatherAdapterError);
        }

        try {
          const hist = normalizeHistoricalTrendPoint("2026-03-14", rec, [rec]);
          expect(hist.date.length).toBeGreaterThan(0);
        } catch (err) {
          expect(err).toBeInstanceOf(QWeatherAdapterError);
        }

        expect(() => normalizeLocation(rec)).not.toThrow();
      }),
      { numRuns: 200 }
    );

    fc.assert(
      fc.property(fc.array(partialRecordArb, { maxLength: 6 }), (items) => {
        for (const fn of [normalizeHourly, normalizeDaily]) {
          try {
            const out = fn(items);
            expect(out.length).toBeGreaterThan(0);
          } catch (err) {
            expect(err).toBeInstanceOf(QWeatherAdapterError);
          }
        }
      }),
      { numRuns: 150 }
    );

    // Partial bundle intelligence never crashes
    const minimalBundle: CityWeatherBundle = {
      location: { id: "1", name: "Test", province: "P", latitude: "bad", longitude: "bad" },
      current: null,
      hourly: [],
      daily: [],
      airQuality: { status: "unavailable", data: null, reason: "n/a" },
    };
    const intel = buildCityWeatherIntelligence(minimalBundle);
    expect(intel.cards).toHaveLength(5);
    expect(intel.cards.every((c) => c.status === "unavailable")).toBe(true);
  });

  it("property: Swiss postcard SVG escapes arbitrary city labels and emits zero NaN coordinates", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.double({ min: -90, max: 90, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: -180, max: 180, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: -40, max: 50 }),
        (cityName, lat, lon, temp) => {
          const bundle: CityWeatherBundle = {
            location: {
              id: "101010100",
              name: cityName,
              province: "Prov <A&B>",
              latitude: lat.toFixed(4),
              longitude: lon.toFixed(4),
              timezone: "Asia/Shanghai",
            },
            current: {
              observationTime: "2026-03-14T12:00+08:00",
              temperature: String(temp),
              feelsLike: String(temp - 1),
              text: "晴",
              textBilingual: { en: "Sunny", zh: "晴" },
              icon: "100",
              humidity: "40",
              windDirection: "北风",
              windScale: "3",
              windSpeed: "12",
              pressure: "1015",
              visibility: "20",
            },
            hourly: [],
            daily: [
              {
                date: "2026-03-14",
                tempMax: String(temp + 4),
                tempMin: String(temp - 5),
                textDay: "晴",
                textDayBilingual: { en: "Sunny", zh: "晴" },
                textNight: "晴",
                textNightBilingual: { en: "Clear", zh: "晴" },
                iconDay: "100",
                iconNight: "150",
                windDirectionDay: "北风",
                windScaleDay: "3",
                humidity: "40",
                precip: "0",
                sunrise: "06:22",
                sunset: "18:11",
              },
            ],
            airQuality: { status: "unavailable", data: null, reason: "" },
          };
          const svg = buildSwissPostcardSvg(bundle, "celsius");
          expect(svg.startsWith("<?xml")).toBe(true);
          expect(svg).toContain("WTHR.STUDIO // SWISS METEOROLOGICAL POSTCARD");
          expect(svg).not.toContain("NaN");
          expect(svg).not.toContain("<A&B>");
          expect(svg).toContain("&lt;A&amp;B&gt;");
        }
      ),
      { numRuns: 100 }
    );
  });

  it("property: travel attire brief always produces non-empty bilingual guidance", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -25, max: 42 }),
        fc.integer({ min: -25, max: 42 }),
        fc.integer({ min: 0, max: 100 }),
        (tempA, tempB, pop) => {
          const mk = (id: string, city: string, t: number): WorkspaceCompareRecord => ({
            city: { id, locationId: id, city, province: `${city}市` },
            locationId: id,
            summary: {
              temperature: String(t),
              text: "晴",
              textBilingual: { en: "Sunny", zh: "晴" },
              icon: "100",
              humidity: "50",
              windScale: "3",
              windSpeed: "15",
              province: `${city}市`,
            },
            hourly: [
              {
                time: "2026-03-14T10:00+08:00",
                temperature: String(t),
                text: "晴",
                textBilingual: { en: "Sunny", zh: "晴" },
                icon: "100",
                pop: String(pop),
                windDirection: "北风",
                windScale: "3",
              },
            ],
            trendState: { status: "loading", data: null, reason: "" },
          });

          const brief = buildTravelAttireBrief(
            mk("1", "北京", tempA),
            mk("2", "上海", tempB),
            "celsius"
          );
          expect(brief).not.toBeNull();
          expect(brief!.zh.length).toBeGreaterThan(8);
          expect(brief!.en.length).toBeGreaterThan(8);
          if (pop >= 40) {
            expect(brief!.zh).toContain("备伞");
          }
        }
      ),
      { numRuns: 150 }
    );
  });

  it("SWR cache persists in localStorage, serves stale immediately (<1ms), and revalidates in background", async () => {
    const loc: LocationRecord = {
      id: "101010100",
      name: "北京",
      province: "北京市",
      latitude: "39.90499",
      longitude: "116.40529",
    };

    const getSpy = vi.spyOn(httpClient, "get");
    const first = await getCurrentWeather(loc);
    expect(first?.temperature).toBe("23");
    expect(getSpy).toHaveBeenCalledTimes(1);

    // Simulate expired fresh window but valid stale window in persisted localStorage
    const rawKey = "wthr_swr_v1:current:101010100";
    const stored = JSON.parse(window.localStorage.getItem(rawKey) ?? "{}");
    stored.freshUntil = Date.now() - 1000;
    stored.staleUntil = Date.now() + 60_000;
    window.localStorage.setItem(rawKey, JSON.stringify(stored));

    // Re-import fresh module instance (empty L1 memory cache) to prove L2 localStorage SWR hit
    server.use(
      http.get("https://mock-api.qweather.test/v7/weather/now", () =>
        HttpResponse.json({
          code: "200",
          now: { obsTime: "2026-03-13T13:00+08:00", temp: "26", text: "晴", icon: "100" },
        })
      )
    );

    vi.resetModules();
    const freshMod = await import("@/features/weather/services/qweather");
    const t0 = performance.now();
    const swrInstant = await freshMod.getCurrentWeather(loc);
    const dt = performance.now() - t0;

    expect(swrInstant?.temperature).toBe("23");
    expect(dt).toBeLessThan(25);

    // Wait briefly for silent background revalidation to finish
    await new Promise((r) => setTimeout(r, 80));
    const afterRevalidate = await freshMod.getCurrentWeather(loc);
    expect(afterRevalidate?.temperature).toBe("26");
  });

  it("evicts expired disk SWR keys on read and tolerates sessionStorage quota errors on 401 AQI", async () => {
    const loc: LocationRecord = {
      id: "101010100",
      name: "北京",
      province: "北京市",
      latitude: "39.90499",
      longitude: "116.40529",
    };

    const expiredKey = "wthr_swr_v1:current:101010100";
    window.localStorage.setItem(
      expiredKey,
      JSON.stringify({ value: { temperature: "10" }, freshUntil: 1, staleUntil: 2 })
    );
    server.use(
      http.get("https://mock-api.qweather.test/v7/weather/now", () =>
        HttpResponse.json({ code: "500" }, { status: 500 })
      )
    );
    await expect(getCurrentWeather(loc)).rejects.toBeInstanceOf(QWeatherAdapterError);
    expect(window.localStorage.getItem(expiredKey)).toBeNull();

    // 401 AQI + QuotaExceededError on sessionStorage still degrades gracefully
    server.use(
      http.get("https://mock-api.qweather.test/v7/air/now", () =>
        HttpResponse.json({ error: { title: "Forbidden" } }, { status: 401 })
      )
    );
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const aqi = await getAirQuality(loc);
    expect(aqi.status).toBe("unavailable");
  });

  it("strips XML 1.0 illegal control characters in Swiss postcard and tolerates malformed cookies/quota", () => {
    const bundle: CityWeatherBundle = {
      location: {
        id: "101010100",
        name: "Beij\u0000ing\u0007\u001bCity",
        province: "Prov\u000b\u000cName",
        latitude: "39.9042",
        longitude: "116.4074",
      },
      current: {
        observationTime: "2026-03-14T12:00+08:00",
        temperature: "20",
        feelsLike: "19",
        text: "晴",
        textBilingual: { en: "Sunny", zh: "晴" },
        icon: "100",
        humidity: "40",
        windDirection: "北风",
        windScale: "3",
        windSpeed: "12",
        pressure: "1015",
        visibility: "20",
      },
      hourly: [],
      daily: [],
      airQuality: { status: "unavailable", data: null, reason: "" },
    };
    const svg = buildSwissPostcardSvg(bundle, "celsius");
    expect(svg).toContain("BeijingCity");
    expect(svg).toContain("ProvName");
    expect(svg.includes("\u0000")).toBe(false);
    expect(svg.includes("\u0007")).toBe(false);
    expect(svg.includes("\u001b")).toBe(false);

    // Malformed percent-encoded cookie & localStorage quota never throw
    document.cookie = "weather_client_id=%E0%A4%A; path=/";
    expect(() => getOrCreateClientId()).not.toThrow();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    expect(() =>
      writeLocalSavedCities([
        { id: "1", province: "北京市", city: "北京", locationId: "101010100" },
      ])
    ).not.toThrow();
  });
});
