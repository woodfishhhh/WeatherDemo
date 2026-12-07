import { reactive, shallowRef, toRefs } from "vue";
import { defineStore } from "pinia";

export type TemperatureUnit = "celsius" | "fahrenheit";
export type WindUnit = "scale" | "kph" | "mph";
export type TimezonePolicy = "location" | "device";
export type WorkspaceDefaultGroup = "all" | "favorites" | "recent";
export type TimeFormat = "24h" | "12h";
export type PressureUnit = "hPa" | "inHg";
export type VisibilityUnit = "km" | "mi";

export type PlatformSettings = {
  temperatureUnit: TemperatureUnit;
  windUnit: WindUnit;
  timezonePolicy: TimezonePolicy;
  reducedMotion: boolean | null;
  workspaceDefaultGroup: WorkspaceDefaultGroup;
  timeFormat: TimeFormat;
  pressureUnit: PressureUnit;
  visibilityUnit: VisibilityUnit;
};

const STORAGE_KEY = "weather-platform-settings";
const DEFAULTS: PlatformSettings = {
  temperatureUnit: "celsius",
  windUnit: "scale",
  timezonePolicy: "location",
  reducedMotion: null,
  workspaceDefaultGroup: "all",
  timeFormat: "24h",
  pressureUnit: "hPa",
  visibilityUnit: "km",
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], fb: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fb;

const normalize = (input: unknown): PlatformSettings => {
  if (!input || typeof input !== "object") return DEFAULTS;
  const r = input as Partial<PlatformSettings>;
  return {
    temperatureUnit: pick(r.temperatureUnit, ["celsius", "fahrenheit"], DEFAULTS.temperatureUnit),
    windUnit: pick(r.windUnit, ["scale", "kph", "mph"], DEFAULTS.windUnit),
    timezonePolicy: pick(r.timezonePolicy, ["location", "device"], DEFAULTS.timezonePolicy),
    reducedMotion: typeof r.reducedMotion === "boolean" ? r.reducedMotion : null,
    workspaceDefaultGroup: pick(
      r.workspaceDefaultGroup,
      ["all", "favorites", "recent"],
      DEFAULTS.workspaceDefaultGroup
    ),
    timeFormat: pick(r.timeFormat, ["24h", "12h"], DEFAULTS.timeFormat),
    pressureUnit: pick(r.pressureUnit, ["hPa", "inHg"], DEFAULTS.pressureUnit),
    visibilityUnit: pick(r.visibilityUnit, ["km", "mi"], DEFAULTS.visibilityUnit),
  };
};

export const useSettingsStore = defineStore("settings", () => {
  const state = reactive<PlatformSettings>({ ...DEFAULTS });
  const hasHydrated = shallowRef(false);

  const snapshot = (): PlatformSettings => ({ ...state });
  const apply = (next: PlatformSettings) => Object.assign(state, next);

  const hydrate = (): PlatformSettings => {
    if (hasHydrated.value || typeof window === "undefined") return snapshot();
    hasHydrated.value = true;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      apply(DEFAULTS);
      return snapshot();
    }
    try {
      apply(normalize(JSON.parse(raw)));
    } catch {
      apply(DEFAULTS);
    }
    return snapshot();
  };

  const updateSettings = (patch: Partial<PlatformSettings>): PlatformSettings => {
    const next = normalize({ ...state, ...patch });
    apply(next);
    if (typeof window !== "undefined")
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  };

  return { ...toRefs(state), hasHydrated, hydrate, updateSettings, snapshot };
});
