import type { LocationRecord } from "@/features/weather/types";
import type { SavedCity } from "@/features/locations/services/persistence";

type SavedCityIdentity = Pick<
  SavedCity,
  "id" | "province" | "city" | "locationId" | "adcode" | "latitude" | "longitude"
>;
type LocationIdentity = Pick<
  LocationRecord,
  "id" | "province" | "name" | "latitude" | "longitude" | "adcode"
>;

const norm = (v?: string): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;
const normCoordPart = (v?: string): string | undefined => {
  const s = norm(v);
  if (!s || s.includes(",")) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? s : undefined;
};
const normCoords = (lat?: string, lon?: string): string | undefined => {
  const a = normCoordPart(lat);
  const b = normCoordPart(lon);
  return a && b ? `${a},${b}` : undefined;
};
const pickLexMin = (a?: string, b?: string): string | undefined => {
  const na = norm(a);
  const nb = norm(b);
  return !na ? nb : !nb ? na : na <= nb ? na : nb;
};

const pickAtomicNamePair = (
  a: Pick<SavedCity, "province" | "city">,
  b: Pick<SavedCity, "province" | "city">
) => {
  const [pa, ca, pb, cb] = [
    norm(a.province) ?? "",
    norm(a.city) ?? "",
    norm(b.province) ?? "",
    norm(b.city) ?? "",
  ];
  if (!pa && !ca) return { province: pb, city: cb };
  if (!pb && !cb) return { province: pa, city: ca };
  if (ca.length !== cb.length)
    return ca.length > cb.length ? { province: pa, city: ca } : { province: pb, city: cb };
  if (pa.length !== pb.length)
    return pa.length > pb.length ? { province: pa, city: ca } : { province: pb, city: cb };
  return `${pa}::${ca}` <= `${pb}::${cb}` ? { province: pa, city: ca } : { province: pb, city: cb };
};

const pickAtomicCoords = (
  a: Pick<SavedCity, "latitude" | "longitude">,
  b: Pick<SavedCity, "latitude" | "longitude">
) => {
  const la = normCoordPart(a.latitude);
  const loa = normCoordPart(a.longitude);
  const lb = normCoordPart(b.latitude);
  const lob = normCoordPart(b.longitude);
  const hasA = Boolean(la && loa);
  const hasB = Boolean(lb && lob);
  if (hasA && hasB) {
    const pickA = la! < lb! || (la === lb && loa! <= lob!);
    return pickA ? { latitude: la, longitude: loa } : { latitude: lb, longitude: lob };
  }
  if (hasA) return { latitude: la, longitude: loa };
  if (hasB) return { latitude: lb, longitude: lob };
  return { latitude: undefined, longitude: undefined };
};

const aliasesOf = (
  loc?: string,
  adcode?: string,
  lat?: string,
  lon?: string,
  prov?: string,
  name?: string,
  id?: string
): string[] => {
  const c = normCoords(lat, lon);
  const p = norm(prov);
  const n = norm(name);
  return Array.from(
    new Set(
      [
        norm(loc) ? `location:${norm(loc)}` : undefined,
        norm(adcode) ? `adcode:${norm(adcode)}` : undefined,
        c ? `coords:${c}` : undefined,
        p && n ? `name:${p}::${n}` : undefined,
        norm(id) ? `id:${norm(id)}` : undefined,
      ].filter((x): x is string => Boolean(x))
    )
  );
};

export const collectSavedCityAliases = (c: SavedCityIdentity): string[] =>
  aliasesOf(c.locationId, c.adcode, c.latitude, c.longitude, c.province, c.city, c.id);

const collectLocationAliases = (l: LocationIdentity): string[] =>
  aliasesOf(l.id, l.adcode, l.latitude, l.longitude, l.province, l.name);

export const getSavedCityKey = (c: SavedCityIdentity): string =>
  collectSavedCityAliases(c)[0] || `${c.province}::${c.city}`;

export const getLocationRecordKey = (l: LocationIdentity): string =>
  collectLocationAliases(l)[0] || `coords:${l.latitude},${l.longitude}`;

export const isSameSavedCity = (a: SavedCityIdentity, b: SavedCityIdentity): boolean =>
  getSavedCityKey(a) === getSavedCityKey(b);

export const matchesSavedCityLocation = (c: SavedCityIdentity, l: LocationIdentity): boolean => {
  const set = new Set(collectLocationAliases(l));
  return collectSavedCityAliases(c).some((a) => set.has(a));
};

export const mergeSavedCityRecords = (a: SavedCity, b: SavedCity): SavedCity => ({
  id: pickLexMin(a.id, b.id) ?? "",
  ...pickAtomicNamePair(a, b),
  adcode: pickLexMin(a.adcode, b.adcode),
  locationId: pickLexMin(a.locationId, b.locationId),
  ...pickAtomicCoords(a, b),
  timezone: pickLexMin(a.timezone, b.timezone),
  country: pickLexMin(a.country, b.country),
  countryCode: pickLexMin(a.countryCode, b.countryCode),
});

class DisjointSet {
  private readonly parent: number[];
  private readonly rank: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.rank = new Array<number>(n).fill(0);
  }
  find(x: number): number {
    let r = x;
    while (this.parent[r] !== r) r = this.parent[r]!;
    for (let c = x; this.parent[c] !== r;) {
      const next = this.parent[c]!;
      this.parent[c] = r;
      c = next;
    }
    return r;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    if (this.rank[ra]! < this.rank[rb]!) this.parent[ra] = rb;
    else {
      this.parent[rb] = ra;
      if (this.rank[ra] === this.rank[rb]) this.rank[ra]! += 1;
    }
  }
}

const buildAliasUnionFind = (cities: SavedCity[]): DisjointSet => {
  const uf = new DisjointSet(cities.length);
  const owner = new Map<string, number>();
  cities.forEach((city, i) => {
    const aliases = collectSavedCityAliases(city);
    const keys = aliases.length
      ? aliases
      : [`fallback:${norm(city.province) ?? ""}::${norm(city.city) ?? ""}`];
    for (const alias of keys) {
      const prev = owner.get(alias);
      if (prev === undefined) owner.set(alias, i);
      else uf.union(prev, i);
    }
  });
  return uf;
};

export const areEquivalentInBatch = (cities: SavedCity[], a: number, b: number): boolean =>
  a >= 0 && b >= 0 && a < cities.length && b < cities.length
    ? buildAliasUnionFind(cities).find(a) === buildAliasUnionFind(cities).find(b)
    : false;

const compareMergedOrder = (a: SavedCity, b: SavedCity): number => {
  const ak = a.locationId || a.adcode || getSavedCityKey(a);
  const bk = b.locationId || b.adcode || getSavedCityKey(b);
  if (ak !== bk) return ak < bk ? -1 : 1;
  const lk = getSavedCityKey(a);
  const rk = getSavedCityKey(b);
  return lk < rk ? -1 : lk > rk ? 1 : 0;
};

export const dedupeSavedCities = (cities: SavedCity[]): SavedCity[] => {
  if (!cities.length) return [];
  const uf = buildAliasUnionFind(cities);
  const groups = new Map<number, SavedCity>();
  cities.forEach((c, i) => {
    const root = uf.find(i);
    const prev = groups.get(root);
    groups.set(root, prev ? mergeSavedCityRecords(prev, c) : mergeSavedCityRecords(c, c));
  });
  return Array.from(groups.values()).sort(compareMergedOrder);
};

export const toSavedCityRecord = (loc: LocationRecord, existingId?: string): SavedCity => ({
  id: existingId || loc.id,
  province: loc.province || loc.name,
  city: loc.name,
  adcode: loc.adcode,
  locationId: loc.id,
  latitude: loc.latitude,
  longitude: loc.longitude,
  timezone: loc.timezone,
  country: loc.country,
  countryCode: loc.countryCode,
});
