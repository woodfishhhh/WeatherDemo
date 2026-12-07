import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useSettingsStore, type PlatformSettings } from "@/features/settings/stores/settings";
import { useWeatherDisplayPreferences } from "@/features/settings/composables/useWeatherDisplayPreferences";

export type SelectOption = {
  value: string;
  label: string;
  descriptionEn: string;
  descriptionZh: string;
};
export type SettingControlSpec = {
  id: string;
  group: "units" | "experience";
  label: string;
  descriptionEn: string;
  descriptionZh: string;
  testId: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
};

type ControlDef = {
  id: string;
  group: "units" | "experience";
  key: keyof PlatformSettings;
  label: string;
  en: string;
  zh: string;
  testId: string;
  options: Array<[string, string, string, string]>;
};

const DEFS: ControlDef[] = [
  {
    id: "temperature",
    group: "units",
    key: "temperatureUnit",
    label: "Temperature / 温度单位",
    en: "Celsius or Fahrenheit.",
    zh: "全局温度单位切换。",
    testId: "temperature-unit-toggle",
    options: [
      ["celsius", "°C / 摄氏", "Provider-native Celsius.", "保持原生摄氏度单位。"],
      ["fahrenheit", "°F / 华氏", "Convert temperatures to Fahrenheit.", "转换为华氏度展示。"],
    ],
  },
  {
    id: "wind",
    group: "units",
    key: "windUnit",
    label: "Wind Dynamics / 风速展示",
    en: "Wind scale, km/h, or mph.",
    zh: "风力等级或风速。",
    testId: "wind-unit-toggle",
    options: [
      ["scale", "Scale / 风级", "Compact Beaufort wind scale.", "紧凑风力等级。"],
      ["kph", "km/h / 公里时", "Measured speed in km/h.", "每小时公里风速。"],
      ["mph", "mph / 英里时", "Measured speed in mph.", "每小时英里风速。"],
    ],
  },
  {
    id: "pressure",
    group: "units",
    key: "pressureUnit",
    label: "Atmospheric Pressure / 气压制式",
    en: "hPa or inHg.",
    zh: "百帕或英寸汞。",
    testId: "pressure-unit-toggle",
    options: [
      ["hPa", "hPa / 百帕", "Standard hectopascals.", "标准百帕气压。"],
      ["inHg", "inHg / 英寸汞", "Inches of mercury.", "英寸汞气压。"],
    ],
  },
  {
    id: "visibility",
    group: "units",
    key: "visibilityUnit",
    label: "Visibility Range / 能见度单位",
    en: "km or mi.",
    zh: "公里或英里。",
    testId: "visibility-unit-toggle",
    options: [
      ["km", "km / 公里", "Distance in kilometers.", "公里能见度。"],
      ["mi", "mi / 英里", "Distance in miles.", "英里能见度。"],
    ],
  },
  {
    id: "timezone",
    group: "experience",
    key: "timezonePolicy",
    label: "Timezone Strategy / 时区策略",
    en: "City or device timezone.",
    zh: "城市或本机时区。",
    testId: "timezone-policy-toggle",
    options: [
      ["location", "Location / 城市", "Follow the city timezone.", "跟随当地城市时区。"],
      ["device", "Device / 设备", "Follow device timezone.", "跟随当前设备时区。"],
    ],
  },
  {
    id: "timeFormat",
    group: "experience",
    key: "timeFormat",
    label: "Clock Format / 腕表格式",
    en: "24h or 12h clock.",
    zh: "24 或 12 小时制。",
    testId: "time-format-toggle",
    options: [
      ["24h", "24h / 24小时", "Standard 24-hour clock.", "标准 24 小时制。"],
      ["12h", "12h / 12小时", "12-hour clock with AM/PM.", "12 小时制。"],
    ],
  },
  {
    id: "workspaceGroup",
    group: "experience",
    key: "workspaceDefaultGroup",
    label: "Workspace Entry / 工作台默认分组",
    en: "Default workspace lane.",
    zh: "工作台默认分组。",
    testId: "workspace-default-group-toggle",
    options: [
      ["all", "All / 全部", "Open on all saved cities.", "默认展示全部城市。"],
      ["favorites", "Favs / 关注", "Open on pinned favorites.", "默认展示特别关注。"],
      ["recent", "Recent / 最近", "Open on recently viewed cities.", "默认展示最近查看。"],
    ],
  },
  {
    id: "reducedMotion",
    group: "experience",
    key: "reducedMotion",
    label: "Motion & Animation / 动效偏好",
    en: "System, reduced, or full.",
    zh: "控制界面动效强度。",
    testId: "reduced-motion-toggle",
    options: [
      ["system", "System / 系统跟随", "Follow browser preference.", "跟随系统减弱动效偏好。"],
      ["on", "On / 减弱动效", "Always minimize optional motion.", "始终减弱可选动效。"],
      ["off", "Off / 完整体验", "Allow motion when browser permits.", "系统允许时启用完整动效。"],
    ],
  },
];

export const useSettingsDashboard = () => {
  const store = useSettingsStore();
  const fmt = useWeatherDisplayPreferences();
  const r = storeToRefs(store);

  const controls = computed<SettingControlSpec[]>(() =>
    DEFS.map((d) => ({
      id: d.id,
      group: d.group,
      label: d.label,
      descriptionEn: d.en,
      descriptionZh: d.zh,
      testId: d.testId,
      value:
        d.key === "reducedMotion"
          ? r.reducedMotion.value === true
            ? "on"
            : r.reducedMotion.value === false
              ? "off"
              : "system"
          : String(r[d.key].value),
      options: d.options.map(([value, label, descriptionEn, descriptionZh]) => ({
        value,
        label,
        descriptionEn,
        descriptionZh,
      })),
      onChange: (v: string) =>
        store.updateSettings(
          d.key === "reducedMotion"
            ? { reducedMotion: v === "system" ? null : v === "on" }
            : { [d.key]: v }
        ),
    }))
  );

  const previews = computed(() => [
    {
      label: "Preview Temp",
      testId: "settings-preview-temperature",
      value: fmt.formatTemperature("23"),
    },
    {
      label: "Preview Wind",
      testId: "settings-preview-wind",
      value: fmt.formatWind({ speed: "15", scale: "3" }),
    },
    {
      label: "Preview Press",
      testId: "settings-preview-pressure",
      value: fmt.formatPressure("1013"),
    },
    {
      label: "Preview Vis",
      testId: "settings-preview-visibility",
      value: fmt.formatVisibility("10"),
    },
    {
      label: "Preview Time",
      testId: "settings-preview-time",
      value: fmt.formatDateTime(
        "2026-03-14T18:00+08:00",
        { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" },
        "Asia/Shanghai"
      ),
      span2: true,
    },
  ]);

  const reducedMotionLabel = computed(() =>
    r.reducedMotion.value === true
      ? "Reduced motion is forced on top of the browser setting."
      : r.reducedMotion.value === false
        ? "Full motion is allowed unless the browser explicitly asks for reduced motion."
        : "Motion follows the browser preference by default."
  );

  return { controls, hasHydrated: r.hasHydrated, previews, reducedMotionLabel };
};
