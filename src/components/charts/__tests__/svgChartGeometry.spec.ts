import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buildSvgChartGeometry,
  computeNumericDomain,
  mapIndexToX,
  mapValueToY,
  type SvgBox,
} from "@/components/charts/svgChartGeometry";

const BOX: SvgBox = {
  width: 640,
  height: 240,
  padding: { top: 20, right: 18, bottom: 30, left: 42 },
};

describe("svgChartGeometry invariants", () => {
  it("handles empty, single-point, and zero-span constant series without NaN or division by zero", () => {
    const empty = buildSvgChartGeometry([], [{ label: "A", color: "#000", values: [] }], BOX);
    expect(empty.series[0]?.points).toEqual([]);
    expect(empty.series[0]?.path).toBe("");

    const single = buildSvgChartGeometry(
      ["08:00"],
      [{ label: "A", color: "#000", values: [21] }],
      BOX
    );
    const pt = single.series[0]?.points[0];
    expect(pt).toBeDefined();
    expect(Number.isFinite(pt!.x)).toBe(true);
    expect(Number.isFinite(pt!.y)).toBe(true);
    expect(pt!.x).toBeGreaterThanOrEqual(BOX.padding.left);
    expect(pt!.x).toBeLessThanOrEqual(BOX.width - BOX.padding.right);

    const constant = buildSvgChartGeometry(
      ["08:00", "09:00", "10:00"],
      [{ label: "Flat", color: "#000", values: [15, 15, 15] }],
      BOX
    );
    expect(constant.domain.zeroSpan).toBe(true);
    for (const p of constant.series[0]!.points) {
      expect(Number.isFinite(p.y)).toBe(true);
      expect(p.y).toBe(constant.series[0]!.points[0]!.y);
    }
    expect(constant.series[0]!.path).not.toContain("NaN");
  });

  it("property: all mapped coordinates are finite, bounded inside plot box, and strictly preserve order", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.double({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
            fc.constant(null)
          ),
          { minLength: 1, maxLength: 32 }
        ),
        (values) => {
          const labels = values.map((_, i) => `T${i}`);
          const geom = buildSvgChartGeometry(
            labels,
            [{ label: "S", color: "#111", area: true, values }],
            BOX
          );
          const s = geom.series[0]!;
          expect(s.path).not.toContain("NaN");
          expect(s.path).not.toContain("Infinity");
          expect(s.areaPath).not.toContain("NaN");

          for (let i = 0; i < s.points.length; i += 1) {
            const p = s.points[i]!;
            expect(Number.isFinite(p.x)).toBe(true);
            expect(Number.isFinite(p.y)).toBe(true);
            expect(p.x).toBeGreaterThanOrEqual(BOX.padding.left);
            expect(p.x).toBeLessThanOrEqual(BOX.width - BOX.padding.right);
            expect(p.y).toBeGreaterThanOrEqual(BOX.padding.top);
            expect(p.y).toBeLessThanOrEqual(BOX.height - BOX.padding.bottom);

            if (i > 0) {
              expect(p.x).toBeGreaterThanOrEqual(s.points[i - 1]!.x);
            }
          }
        }
      ),
      { numRuns: 250 }
    );
  });

  it("property: Y mapping is monotonically non-increasing in value (higher value -> smaller SVG Y)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -200, max: 200, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: -200, max: 200, noNaN: true, noDefaultInfinity: true }),
        (a, b) => {
          const low = Math.min(a, b);
          const high = Math.max(a, b);
          const domain = computeNumericDomain([low, high]);
          const yLow = mapValueToY(low, domain, BOX);
          const yHigh = mapValueToY(high, domain, BOX);
          expect(Number.isFinite(yLow)).toBe(true);
          expect(Number.isFinite(yHigh)).toBe(true);
          expect(yLow).toBeGreaterThanOrEqual(yHigh);
        }
      ),
      { numRuns: 300 }
    );
  });

  it("property: X mapping is monotonically non-decreasing in index", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 48 }),
        fc.integer({ min: 0, max: 47 }),
        fc.integer({ min: 0, max: 47 }),
        (total, i1, i2) => {
          const a = Math.min(i1, i2) % total;
          const b = Math.max(i1, i2) % total;
          if (a <= b) {
            expect(mapIndexToX(a, total, BOX)).toBeLessThanOrEqual(mapIndexToX(b, total, BOX));
          }
        }
      ),
      { numRuns: 300 }
    );
  });
});
