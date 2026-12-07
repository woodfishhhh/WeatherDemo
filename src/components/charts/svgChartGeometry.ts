export type SvgPadding = { top: number; right: number; bottom: number; left: number };
export type SvgBox = { width: number; height: number; padding: SvgPadding };
export type SvgSeriesInput = {
  id?: string;
  label: string;
  color: string;
  dashed?: boolean;
  area?: boolean;
  values: Array<number | null>;
};
export type SvgPoint = { index: number; x: number; y: number; value: number; label: string };
export type SvgRenderedSeries = {
  id: string;
  label: string;
  color: string;
  dashed: boolean;
  path: string;
  areaPath: string;
  points: SvgPoint[];
};
export type SvgAxisTick = { position: number; label: string };
export type SvgChartGeometry = {
  width: number;
  height: number;
  padding: SvgPadding;
  domain: { min: number; max: number; span: number; zeroSpan: boolean };
  yTicks: SvgAxisTick[];
  xTicks: SvgAxisTick[];
  series: SvgRenderedSeries[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export const computeNumericDomain = (values: Array<number | null>) => {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min)) return { min: 0, max: 0, span: 0, zeroSpan: true };
  const span = max - min;
  return { min, max, span, zeroSpan: span === 0 || !Number.isFinite(span) };
};

export const mapIndexToX = (index: number, total: number, box: SvgBox): number => {
  const w = Math.max(box.width - box.padding.left - box.padding.right, 1);
  if (total <= 1) return r2(box.padding.left + w / 2);
  return r2(box.padding.left + (Math.min(Math.max(index, 0), total - 1) / (total - 1)) * w);
};

export const mapValueToY = (
  value: number,
  domain: { min: number; max: number; span: number; zeroSpan: boolean },
  box: SvgBox
): number => {
  const h = Math.max(box.height - box.padding.top - box.padding.bottom, 1);
  if (!Number.isFinite(value) || domain.zeroSpan || domain.span <= 0) {
    return r2(box.padding.top + h / 2);
  }
  const ratio = Math.min(Math.max((value - domain.min) / domain.span, 0), 1);
  return r2(box.height - box.padding.bottom - ratio * h);
};

const segPath = (seg: SvgPoint[]) =>
  seg.map((pt, i) => `${i ? "L" : "M"} ${pt.x} ${pt.y}`).join(" ");

export const buildSvgChartGeometry = (
  labels: string[],
  seriesInputs: SvgSeriesInput[],
  box: SvgBox = { width: 640, height: 240, padding: { top: 20, right: 18, bottom: 32, left: 42 } },
  options: { yTickCount?: number; formatYTick?: (v: number) => string } = {}
): SvgChartGeometry => {
  const domain = computeNumericDomain(seriesInputs.flatMap((s) => s.values));
  const total = Math.max(labels.length, ...seriesInputs.map((s) => s.values.length), 0);
  const baseY = r2(box.height - box.padding.bottom);

  const series: SvgRenderedSeries[] = seriesInputs.map((input, idx) => {
    const points: SvgPoint[] = [];
    const segs: SvgPoint[][] = [];
    let cur: SvgPoint[] = [];
    for (let i = 0; i < total; i += 1) {
      const raw = input.values[i];
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        if (cur.length) {
          segs.push(cur);
          cur = [];
        }
        continue;
      }
      const pt: SvgPoint = {
        index: i,
        x: mapIndexToX(i, total, box),
        y: mapValueToY(raw, domain, box),
        value: raw,
        label: labels[i] ?? String(i),
      };
      points.push(pt);
      cur.push(pt);
    }
    if (cur.length) segs.push(cur);
    return {
      id: input.id ?? `series-${idx}`,
      label: input.label,
      color: input.color,
      dashed: Boolean(input.dashed),
      path: segs.map(segPath).join(" "),
      areaPath: input.area
        ? segs
            .filter((s) => s.length >= 2)
            .map((s) => `${segPath(s)} L ${s[s.length - 1]!.x} ${baseY} L ${s[0]!.x} ${baseY} Z`)
            .join(" ")
        : "",
      points,
    };
  });

  const yCount = Math.max(options.yTickCount ?? 4, 2);
  const fmtY =
    options.formatYTick ?? ((v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1)));
  const yTicks: SvgAxisTick[] = domain.zeroSpan
    ? [{ position: mapValueToY(domain.min, domain, box), label: fmtY(domain.min) }]
    : Array.from({ length: yCount }, (_, i) => {
        const v = domain.min + (domain.span * i) / (yCount - 1);
        return { position: mapValueToY(v, domain, box), label: fmtY(v) };
      });

  const maxX = Math.min(total, 6);
  const xTicks: SvgAxisTick[] =
    total === 0
      ? []
      : maxX === 1
        ? [{ position: mapIndexToX(0, total, box), label: labels[0] ?? "" }]
        : Array.from({ length: maxX }, (_, i) => {
            const index = Math.round((i * (total - 1)) / (maxX - 1));
            return { position: mapIndexToX(index, total, box), label: labels[index] ?? "" };
          });

  return {
    width: box.width,
    height: box.height,
    padding: box.padding,
    domain,
    yTicks,
    xTicks,
    series,
  };
};
