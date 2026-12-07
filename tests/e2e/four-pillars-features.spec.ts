import { expect, test, type Page } from "@playwright/test";

const installSharedMocks = async (page: Page) => {
  await page.route("**/geo/v2/city/lookup**", async (route) => {
    const url = new URL(route.request().url());
    const loc = url.searchParams.get("location") ?? "101010100";
    const map: Record<
      string,
      { id: string; name: string; adm1: string; lat: string; lon: string }
    > = {
      "101010100": {
        id: "101010100",
        name: "北京",
        adm1: "北京市",
        lat: "39.90499",
        lon: "116.40529",
      },
      "101020100": {
        id: "101020100",
        name: "上海",
        adm1: "上海市",
        lat: "31.23037",
        lon: "121.47370",
      },
      "101280101": {
        id: "101280101",
        name: "广州",
        adm1: "广东省",
        lat: "23.12908",
        lon: "113.26436",
      },
    };
    const item = map[loc] ?? map["101010100"]!;
    await route.fulfill({
      json: {
        code: "200",
        location: [
          { ...item, adm2: item.name, country: "中国", countryCode: "CN", tz: "Asia/Shanghai" },
        ],
      },
    });
  });

  await page.route("**/v7/weather/now**", async (route) => {
    const loc = new URL(route.request().url()).searchParams.get("location") ?? "101010100";
    const isSh = loc === "101020100";
    await route.fulfill({
      json: {
        code: "200",
        now: {
          obsTime: "2026-03-14T11:30+08:00",
          temp: isSh ? "16" : "23",
          feelsLike: isSh ? "15" : "22",
          text: isSh ? "小雨" : "晴",
          icon: isSh ? "305" : "100",
          humidity: isSh ? "72" : "30",
          windDir: "北风",
          windScale: "3",
          windSpeed: isSh ? "24" : "12",
          pressure: "1014",
          vis: "18",
        },
      },
    });
  });

  await page.route("**/v7/weather/24h**", async (route) => {
    const loc = new URL(route.request().url()).searchParams.get("location") ?? "101010100";
    const isSh = loc === "101020100";
    await route.fulfill({
      json: {
        code: "200",
        hourly: Array.from({ length: 12 }, (_, idx) => ({
          fxTime: `2026-03-14T${String(8 + idx).padStart(2, "0")}:00+08:00`,
          temp: String((isSh ? 14 : 21) + Math.round(Math.sin(idx / 3) * 3)),
          text: isSh ? "小雨" : "晴",
          icon: isSh ? "305" : "100",
          pop: String(isSh ? 30 + idx * 4 : idx * 2),
          windDir: "北风",
          windScale: "3",
        })),
      },
    });
  });

  await page.route("**/v7/weather/7d**", async (route) => {
    await route.fulfill({
      json: {
        code: "200",
        daily: [
          {
            fxDate: "2026-03-14",
            tempMax: "24",
            tempMin: "13",
            textDay: "晴",
            textNight: "多云",
            iconDay: "100",
            iconNight: "101",
            windDirDay: "北风",
            windScaleDay: "3",
            humidity: "35",
            precip: "0.4",
            sunrise: "06:22",
            sunset: "18:11",
            uvIndex: "5",
          },
        ],
      },
    });
  });

  await page.route("**/v7/historical/weather**", async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date") ?? "20260314";
    const fxDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    await route.fulfill({
      json: {
        code: "200",
        weatherDaily: {
          fxDate,
          tempMax: "24",
          tempMin: "14",
          humidity: "45",
          precip: "0.4",
          textDay: "晴",
          iconDay: "100",
          windSpeedDay: "12",
        },
        weatherHourly: [],
      },
    });
  });

  await page.route("**/v7/air/now**", async (route) => {
    await route.fulfill({
      json: {
        code: "200",
        now: {
          aqi: "38",
          category: "优",
          primary: "PM2.5",
          pm2p5: "11",
          pm10: "20",
          no2: "8",
          so2: "3",
          co: "0.4",
          o3: "48",
        },
      },
    });
  });
};

test("shareable ?cities= URL hydrates cold-start dual-city 24h overlay, travel brief, and SWR reload", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await installSharedMocks(page);
  await page.goto("/workspace?cities=101010100,101020100", { waitUntil: "domcontentloaded" });

  await expect(page.getByTestId("dual-city-hourly-overlay")).toBeVisible();
  await expect(page.getByTestId("dual-city-hourly-overlay")).toContainText("北京");
  await expect(page.getByTestId("dual-city-hourly-overlay")).toContainText("上海");

  // Solid + dashed SVG curves present
  const overlaySvg = page.locator('[data-testid="dual-city-hourly-overlay"] svg');
  await expect(overlaySvg).toBeVisible();
  await expect(overlaySvg.locator("path[stroke-dasharray]")).toHaveCount(1);

  // Switch between TEMP and POP mode & inspect tooltip
  await page.getByTestId("dual-chart-mode-pop").click();
  await overlaySvg.hover({ position: { x: 180, y: 100 } });
  await expect(page.getByTestId("dual-chart-tooltip")).toBeVisible();
  await expect(page.getByTestId("dual-chart-tooltip")).toContainText("%");

  // Travel attire brief reflects 7°C gap & high PoP umbrella warning
  await expect(page.getByTestId("travel-attire-brief")).toContainText("上海较北京低 7°C");
  await expect(page.getByTestId("travel-attire-brief")).toContainText("备伞");

  // Share button works
  await page.getByTestId("workspace-share-url-button").click();
  await expect(page.getByTestId("workspace-share-url-button")).toContainText("已复制链接");

  expect(consoleErrors).toEqual([]);
});

test("city detail renders Swiss grid weather postcard and exports both SVG and PNG locally", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await installSharedMocks(page);
  await page.goto("/weather/%E5%8C%97%E4%BA%AC%E5%B8%82/%E5%8C%97%E4%BA%AC?qid=101010100", {
    waitUntil: "domcontentloaded",
  });

  await expect(page.getByTestId("city-current-panel")).toBeVisible();
  await page.getByTestId("postcard-preview-toggle").click();

  const preview = page.getByTestId("postcard-preview-card");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("WTHR.STUDIO // SWISS METEOROLOGICAL POSTCARD");
  await expect(preview).toContainText("39.9050° N");
  await expect(preview).toContainText("06:22");
  await expect(preview).toContainText("18:11");

  // Responsive SVG preview stays within its container bounds without horizontal clipping
  const previewBox = await preview.boundingBox();
  const svgBox = await preview.locator("svg").boundingBox();
  expect(previewBox).not.toBeNull();
  expect(svgBox).not.toBeNull();
  expect(svgBox!.width).toBeLessThanOrEqual(previewBox!.width);

  const [svgDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("postcard-export-svg").click(),
  ]);
  expect(svgDownload.suggestedFilename()).toMatch(/\.svg$/);

  const [pngDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("postcard-export-png").click(),
  ]);
  expect(pngDownload.suggestedFilename()).toMatch(/\.png$/);

  expect(consoleErrors).toEqual([]);
});

test("opening ?cities= with unsaved cities preserves existing saved cities and renders shared comparison", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.addInitScript(() => {
    window.localStorage.setItem(
      "savedCities",
      JSON.stringify({
        version: 2,
        cities: [
          {
            id: "beijing",
            province: "北京市",
            city: "北京",
            locationId: "101010100",
            latitude: "39.90499",
            longitude: "116.40529",
          },
        ],
      })
    );
  });

  await installSharedMocks(page);
  await page.goto("/workspace?cities=101020100,101280101", { waitUntil: "domcontentloaded" });

  await expect(page.getByTestId("dual-city-hourly-overlay")).toBeVisible();
  await expect(page.getByTestId("dual-city-hourly-overlay")).toContainText("上海");
  await expect(page.getByTestId("dual-city-hourly-overlay")).toContainText("广州");
  await expect(page).toHaveURL(/cities=101020100,101280101/);

  // Existing saved city list remains intact and is not overwritten by shared URL cities
  await expect(page.getByTestId("workspace-city-card")).toHaveCount(1);
  await expect(page.getByTestId("workspace-city-card").first()).toContainText("北京");

  expect(consoleErrors).toEqual([]);
});
