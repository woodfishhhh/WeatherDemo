import { computed } from "vue";
import { storeToRefs } from "pinia";
import {
  useSettingsStore,
  type PressureUnit,
  type TemperatureUnit,
  type TimeFormat,
  type TimezonePolicy,
  type VisibilityUnit,
  type WindUnit,
} from "@/features/settings/stores/settings";

type WindDisplayInput = { speed?: string; scale?: string };

export const celsiusToFahrenheit = (celsius: number): number => (celsius * 9) / 5 + 32;
export const fahrenheitToCelsius = (fahrenheit: number): number => ((fahrenheit - 32) * 5) / 9;
export const roundTripCelsiusViaFahrenheit = (celsius: number): number =>
  Math.round(fahrenheitToCelsius(Math.round(celsiusToFahrenheit(celsius))));

export const resolveReducedMotionPreference = ({
  reducedMotion,
  systemPrefersReducedMotion,
}: {
  reducedMotion: boolean | null;
  systemPrefersReducedMotion: boolean;
}): boolean => systemPrefersReducedMotion || reducedMotion === true;

const parseNumeric = (value: string | undefined): number | null => {
  if (!value) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const formatTemperatureValue = (
  value: string | undefined,
  unit: TemperatureUnit
): string => {
  const parsed = parseNumeric(value);
  if (parsed === null) return "--";
  return unit === "fahrenheit"
    ? `${Math.round(celsiusToFahrenheit(parsed))}°F`
    : `${Math.round(parsed)}°C`;
};

export const formatWindValue = (input: WindDisplayInput, unit: WindUnit): string => {
  if (unit === "kph" || unit === "mph") {
    const speed = parseNumeric(input.speed);
    if (speed !== null) {
      return unit === "mph" ? `${Math.round(speed * 0.621371)} mph` : `${Math.round(speed)} km/h`;
    }
  }
  return input.scale ? `Scale ${input.scale}` : "--";
};

export const formatDateWithTimezonePolicy = (
  value: string | undefined,
  options: Intl.DateTimeFormatOptions,
  timezonePolicy: TimezonePolicy,
  timeFormat: TimeFormat,
  locationTimezone?: string
): string => {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat("zh-CN", {
    ...options,
    hour12: options.hour12 ?? timeFormat === "12h",
    timeZone: timezonePolicy === "location" ? locationTimezone : undefined,
  }).format(date);
};

export const formatPressureValue = (value: string | undefined, unit: PressureUnit): string => {
  const parsed = parseNumeric(value);
  if (parsed === null) return "--";
  return unit === "inHg" ? `${(parsed * 0.02953).toFixed(2)} inHg` : `${Math.round(parsed)} hPa`;
};

export const formatVisibilityValue = (value: string | undefined, unit: VisibilityUnit): string => {
  const parsed = parseNumeric(value);
  if (parsed === null) return "--";
  return unit === "mi" ? `${(parsed * 0.621371).toFixed(1)} mi` : `${Math.round(parsed)} km`;
};

export const useWeatherDisplayPreferences = () => {
  const settingsStore = useSettingsStore();
  const { temperatureUnit, timezonePolicy, windUnit, timeFormat, pressureUnit, visibilityUnit } =
    storeToRefs(settingsStore);

  return {
    temperatureUnit: computed(() => temperatureUnit.value),
    timezonePolicy: computed(() => timezonePolicy.value),
    windUnit: computed(() => windUnit.value),
    timeFormat: computed(() => timeFormat.value),
    pressureUnit: computed(() => pressureUnit.value),
    visibilityUnit: computed(() => visibilityUnit.value),
    formatTemperature: (value: string | undefined) =>
      formatTemperatureValue(value, temperatureUnit.value),
    formatWind: (input: WindDisplayInput) => formatWindValue(input, windUnit.value),
    formatPressure: (value: string | undefined) => formatPressureValue(value, pressureUnit.value),
    formatVisibility: (value: string | undefined) =>
      formatVisibilityValue(value, visibilityUnit.value),
    formatDateTime: (
      value: string | undefined,
      options: Intl.DateTimeFormatOptions,
      locationTimezone?: string
    ) =>
      formatDateWithTimezonePolicy(
        value,
        options,
        timezonePolicy.value,
        timeFormat.value,
        locationTimezone
      ),
  };
};
