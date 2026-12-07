import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { normalizeSavedCities, type SavedCity } from "@/features/locations/services/persistence";
import {
  areEquivalentInBatch,
  dedupeSavedCities,
  isSameSavedCity,
  mergeSavedCityRecords,
} from "@/features/locations/utils/locationKeys";

const counterexampleA: SavedCity = {
  id: "rec-a",
  province: "北京市",
  city: "北京",
  locationId: "1",
  latitude: "39.90",
  longitude: "116.40",
};

const counterexampleB: SavedCity = {
  id: "rec-b",
  province: "北京",
  city: "北京市",
  latitude: "39.90",
  longitude: "116.40",
  adcode: "110100",
};

const counterexampleC: SavedCity = {
  id: "rec-c",
  province: "北京直辖市",
  city: "朝阳区",
  adcode: "110100",
  locationId: "2",
};

const savedCityArb: fc.Arbitrary<SavedCity> = fc.record({
  id: fc.constantFrom("id-1", "id-2", "id-3", "id-4"),
  province: fc.constantFrom("北京市", "上海市", "广东省"),
  city: fc.constantFrom("北京", "北京市", "上海", "广州"),
  locationId: fc.option(fc.constantFrom("101010100", "101020100", "101280101"), {
    nil: undefined,
  }),
  adcode: fc.option(fc.constantFrom("110100", "310100", "440100"), { nil: undefined }),
  latitude: fc.option(fc.constantFrom("39.90", "31.23", "23.13"), { nil: undefined }),
  longitude: fc.option(fc.constantFrom("116.40", "121.47", "113.26"), { nil: undefined }),
  timezone: fc.option(fc.constantFrom("Asia/Shanghai", "UTC"), { nil: undefined }),
  country: fc.option(fc.constantFrom("中国"), { nil: undefined }),
  countryCode: fc.option(fc.constantFrom("CN"), { nil: undefined }),
});

// Conflict-free domain records where each real city owns disjoint identity tokens
// but individual records may omit any subset of optional fields.
const CITY_TEMPLATES = [
  {
    id: "bj-1",
    province: "北京市",
    city: "北京",
    locationId: "101010100",
    adcode: "110100",
    latitude: "39.90",
    longitude: "116.40",
    timezone: "Asia/Shanghai",
    country: "中国",
    countryCode: "CN",
  },
  {
    id: "sh-1",
    province: "上海市",
    city: "上海",
    locationId: "101020100",
    adcode: "310100",
    latitude: "31.23",
    longitude: "121.47",
    timezone: "Asia/Shanghai",
    country: "中国",
    countryCode: "CN",
  },
  {
    id: "gz-1",
    province: "广东省",
    city: "广州",
    locationId: "101280101",
    adcode: "440100",
    latitude: "23.13",
    longitude: "113.26",
    timezone: "Asia/Shanghai",
    country: "中国",
    countryCode: "CN",
  },
] as const;

const conflictFreeCityArb: fc.Arbitrary<SavedCity> = fc
  .tuple(fc.constantFrom(...CITY_TEMPLATES), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean())
  .map(([tpl, hasLoc, hasAdcode, hasCoords, hasTz]) => ({
    id: tpl.id,
    province: tpl.province,
    city: tpl.city,
    locationId: hasLoc ? tpl.locationId : undefined,
    adcode: hasAdcode ? tpl.adcode : undefined,
    latitude: hasCoords ? tpl.latitude : undefined,
    longitude: hasCoords ? tpl.longitude : undefined,
    timezone: hasTz ? tpl.timezone : undefined,
    country: tpl.country,
    countryCode: tpl.countryCode,
  }));

describe("locationKeys equivalence & deduplication invariants", () => {
  it("counterexample regression: isSameSavedCity satisfies transitivity", () => {
    const ab = isSameSavedCity(counterexampleA, counterexampleB);
    const bc = isSameSavedCity(counterexampleB, counterexampleC);
    const ac = isSameSavedCity(counterexampleA, counterexampleC);

    if (ab && bc) {
      expect(ac).toBe(true);
    }
  });

  it("counterexample regression: normalizeSavedCities is permutation-invariant across all 6 permutations of bridge triple", () => {
    const perms: SavedCity[][] = [
      [counterexampleA, counterexampleB, counterexampleC],
      [counterexampleA, counterexampleC, counterexampleB],
      [counterexampleB, counterexampleA, counterexampleC],
      [counterexampleB, counterexampleC, counterexampleA],
      [counterexampleC, counterexampleA, counterexampleB],
      [counterexampleC, counterexampleB, counterexampleA],
    ];
    const baseline = normalizeSavedCities(perms[0]!);
    expect(baseline).toHaveLength(1);
    for (const perm of perms.slice(1)) {
      expect(normalizeSavedCities(perm)).toEqual(baseline);
    }
  });

  it("property: isSameSavedCity is reflexive, symmetric, and transitive", () => {
    fc.assert(
      fc.property(savedCityArb, savedCityArb, savedCityArb, (a, b, c) => {
        expect(isSameSavedCity(a, a)).toBe(true);
        expect(isSameSavedCity(a, b)).toBe(isSameSavedCity(b, a));
        if (isSameSavedCity(a, b) && isSameSavedCity(b, c)) {
          expect(isSameSavedCity(a, c)).toBe(true);
        }
      }),
      { numRuns: 300 }
    );
  });

  it("property: Union-Find batch equivalence is reflexive, symmetric, and transitive", () => {
    fc.assert(
      fc.property(fc.array(savedCityArb, { minLength: 3, maxLength: 8 }), (batch) => {
        for (let i = 0; i < batch.length; i += 1) {
          expect(areEquivalentInBatch(batch, i, i)).toBe(true);
          for (let j = 0; j < batch.length; j += 1) {
            expect(areEquivalentInBatch(batch, i, j)).toBe(areEquivalentInBatch(batch, j, i));
            for (let k = 0; k < batch.length; k += 1) {
              if (areEquivalentInBatch(batch, i, j) && areEquivalentInBatch(batch, j, k)) {
                expect(areEquivalentInBatch(batch, i, k)).toBe(true);
              }
            }
          }
        }
      }),
      { numRuns: 150 }
    );
  });

  it("property: mergeSavedCityRecords is commutative, associative, and idempotent (join-semilattice)", () => {
    fc.assert(
      fc.property(savedCityArb, savedCityArb, savedCityArb, (a, b, c) => {
        const na = mergeSavedCityRecords(a, a);
        const nb = mergeSavedCityRecords(b, b);
        const nc = mergeSavedCityRecords(c, c);

        // Idempotence on normalized records
        expect(mergeSavedCityRecords(na, na)).toEqual(na);
        // Commutativity
        expect(mergeSavedCityRecords(a, b)).toEqual(mergeSavedCityRecords(b, a));
        // Associativity
        expect(mergeSavedCityRecords(mergeSavedCityRecords(na, nb), nc)).toEqual(
          mergeSavedCityRecords(na, mergeSavedCityRecords(nb, nc))
        );
      }),
      { numRuns: 300 }
    );
  });

  it("property: dedupeSavedCities is strictly idempotent and permutation-invariant on arbitrary inputs", () => {
    fc.assert(
      fc.property(fc.array(savedCityArb, { minLength: 0, maxLength: 10 }), (list) => {
        const once = dedupeSavedCities(list);
        const twice = dedupeSavedCities(once);
        expect(twice).toEqual(once);

        const reversed = dedupeSavedCities([...list].reverse());
        expect(reversed).toEqual(once);

        const rotated = list.length > 1 ? dedupeSavedCities([...list.slice(1), list[0]!]) : once;
        expect(rotated).toEqual(once);
      }),
      { numRuns: 300 }
    );
  });

  it("property: list-level dedupe is associative across conflict-free multi-source merges", () => {
    fc.assert(
      fc.property(
        fc.array(conflictFreeCityArb, { minLength: 0, maxLength: 6 }),
        fc.array(conflictFreeCityArb, { minLength: 0, maxLength: 6 }),
        fc.array(conflictFreeCityArb, { minLength: 0, maxLength: 6 }),
        (a, b, c) => {
          const left = normalizeSavedCities([...normalizeSavedCities([...a, ...b]), ...c]);
          const right = normalizeSavedCities([...a, ...normalizeSavedCities([...b, ...c])]);
          expect(left).toEqual(right);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("handles malformed comma coordinates commutatively and deduplicates direct empty-alias records", () => {
    const a: SavedCity = { id: "1", province: "P", city: "C", latitude: "1,2", longitude: "3" };
    const b: SavedCity = { id: "1", province: "P", city: "C", latitude: "1", longitude: "2,3" };
    expect(mergeSavedCityRecords(a, b)).toEqual(mergeSavedCityRecords(b, a));
    expect(mergeSavedCityRecords(a, b).latitude).toBeUndefined();
    expect(mergeSavedCityRecords(a, b).longitude).toBeUndefined();

    const emptyA: SavedCity = { id: "", province: "", city: "" };
    const emptyB: SavedCity = { id: "", province: "", city: "" };
    expect(dedupeSavedCities([emptyA, emptyB])).toHaveLength(1);
  });
});
