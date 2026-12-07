import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { downloadPostcardPngMock, downloadPostcardSvgMock, loadCityWeatherMock } = vi.hoisted(
  () => ({
    downloadPostcardPngMock: vi.fn(),
    downloadPostcardSvgMock: vi.fn(),
    loadCityWeatherMock: vi.fn(),
  })
);

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { province: "北京市", city: "北京" }, query: { qid: "101010100" } }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/features/weather/utils/swissPostcard", async () => {
  const actual = await vi.importActual<typeof import("@/features/weather/utils/swissPostcard")>(
    "@/features/weather/utils/swissPostcard"
  );
  return {
    ...actual,
    downloadPostcardPng: downloadPostcardPngMock,
    downloadPostcardSvg: downloadPostcardSvgMock,
  };
});

vi.mock("@/features/weather/stores/weather", () => ({
  useWeatherStore: () => ({
    activeLocation: ref({
      id: "101010100",
      name: "北京",
      province: "北京市",
      latitude: "39.9042",
      longitude: "116.4074",
    }),
    activeCityWeather: ref({
      location: {
        id: "101010100",
        name: "北京/../test",
        province: "北京市",
        latitude: "39.9042",
        longitude: "116.4074",
      },
      current: {
        observationTime: "2026-03-14T12:00+08:00",
        temperature: "22",
        feelsLike: "21",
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
    }),
    activeCityStatus: ref("ready"),
    activeCityError: ref(""),
    loadCityWeather: loadCityWeatherMock,
  }),
}));

vi.mock("@/features/weather/services/qweather", () => ({
  getHistoricalTrends: vi.fn(async () => ({ status: "unavailable", data: null, reason: "" })),
}));

import { useCityWeatherView } from "@/features/weather/composables/useCityWeatherView";

describe("useCityWeatherView postcard export error handling", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    loadCityWeatherMock.mockResolvedValue(null);
  });

  it("catches PNG export errors cleanly and exposes a user-readable failure notice", async () => {
    downloadPostcardPngMock.mockRejectedValueOnce(new Error("Canvas render failed"));
    const view = useCityWeatherView();

    await expect(view.exportPostcard("png")).resolves.toBeUndefined();
    expect(view.exportNotice.value).toContain("导出失败");
    expect(downloadPostcardPngMock).toHaveBeenCalledWith(
      expect.any(String),
      "wthr-postcard-北京-test.png"
    );
  });
});
