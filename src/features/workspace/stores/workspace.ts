import { computed, shallowRef } from "vue";
import { defineStore } from "pinia";

export type WorkspaceGroup = "all" | "favorites" | "recent";
export const WORKSPACE_STORAGE_KEY = "weather-workspace-state";
const GROUPS: WorkspaceGroup[] = ["all", "favorites", "recent"];
const STORAGE_VERSION = 1;
const LIMITS = { compare: 4, recent: 8, favorite: 12 };

type PersistedState = {
  version: number;
  favoriteLocationIds: string[];
  recentLocationIds: string[];
  compareLocationIds: string[];
};

const emptyState = (): PersistedState => ({
  version: STORAGE_VERSION,
  favoriteLocationIds: [],
  recentLocationIds: [],
  compareLocationIds: [],
});

const sanitizeIds = (input: unknown, limit: number): string[] => {
  if (!Array.isArray(input)) return [];
  const next: string[] = [];
  for (const item of input) {
    const id = typeof item === "string" ? item.trim() : "";
    if (id && !next.includes(id)) {
      next.push(id);
      if (next.length >= limit) break;
    }
  }
  return next;
};

const normalizeGroup = (g: unknown): WorkspaceGroup =>
  g === "favorites" || g === "recent" || g === "all" ? g : "all";

export const useWorkspaceStore = defineStore("workspace", () => {
  const selectedGroup = shallowRef<WorkspaceGroup>("all");
  const recentLocationIds = shallowRef<string[]>([]);
  const compareLocationIds = shallowRef<string[]>([]);
  const favoriteLocationIds = shallowRef<string[]>([]);
  const hasHydrated = shallowRef(false);

  const snapshot = (): PersistedState => ({
    version: STORAGE_VERSION,
    favoriteLocationIds: favoriteLocationIds.value,
    recentLocationIds: recentLocationIds.value,
    compareLocationIds: compareLocationIds.value,
  });

  const apply = (s: PersistedState) => {
    favoriteLocationIds.value = s.favoriteLocationIds;
    recentLocationIds.value = s.recentLocationIds;
    compareLocationIds.value = s.compareLocationIds;
  };

  const persist = () => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(snapshot()));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  };

  const hydrate = (): PersistedState => {
    if (hasHydrated.value || typeof window === "undefined") {
      hasHydrated.value = true;
      return snapshot();
    }
    hasHydrated.value = true;
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    } catch {
      apply(emptyState());
      return snapshot();
    }
    if (!raw) {
      apply(emptyState());
      return snapshot();
    }
    try {
      const p = JSON.parse(raw) as Partial<PersistedState> | null;
      apply({
        version: STORAGE_VERSION,
        favoriteLocationIds: sanitizeIds(p?.favoriteLocationIds, LIMITS.favorite),
        recentLocationIds: sanitizeIds(p?.recentLocationIds, LIMITS.recent),
        compareLocationIds: sanitizeIds(p?.compareLocationIds, LIMITS.compare),
      });
      if (!p || typeof p !== "object" || p.version !== STORAGE_VERSION) persist();
    } catch {
      apply(emptyState());
      persist();
    }
    return snapshot();
  };

  const ensure = () => {
    if (!hasHydrated.value) hydrate();
  };

  return {
    selectedGroup,
    recentLocationIds,
    compareLocationIds,
    favoriteLocationIds,
    hasHydrated,
    availableGroups: computed(() => GROUPS),
    hydrate,
    snapshot,
    setSelectedGroup: (group: WorkspaceGroup | string | null | undefined) =>
      (selectedGroup.value = normalizeGroup(group)),
    rememberRecentLocation: (id: string | undefined) => {
      ensure();
      if (!id) return recentLocationIds.value;
      recentLocationIds.value = [id, ...recentLocationIds.value.filter((x) => x !== id)].slice(
        0,
        LIMITS.recent
      );
      persist();
      return recentLocationIds.value;
    },
    toggleCompareLocation: (id: string) => {
      ensure();
      compareLocationIds.value = compareLocationIds.value.includes(id)
        ? compareLocationIds.value.filter((x) => x !== id)
        : [...compareLocationIds.value, id].slice(-LIMITS.compare);
      persist();
      return compareLocationIds.value;
    },
    syncCompareLocations: (ids: string[]) => {
      ensure();
      compareLocationIds.value = sanitizeIds(ids, LIMITS.compare);
      persist();
      return compareLocationIds.value;
    },
    toggleFavoriteLocation: (id: string) => {
      ensure();
      favoriteLocationIds.value = favoriteLocationIds.value.includes(id)
        ? favoriteLocationIds.value.filter((x) => x !== id)
        : [id, ...favoriteLocationIds.value].slice(0, LIMITS.favorite);
      persist();
      return favoriteLocationIds.value;
    },
    pruneLocationIds: (validIds: string[]) => {
      ensure();
      const valid = new Set(sanitizeIds(validIds, Number.MAX_SAFE_INTEGER));
      favoriteLocationIds.value = favoriteLocationIds.value.filter((x) => valid.has(x));
      recentLocationIds.value = recentLocationIds.value.filter((x) => valid.has(x));
      compareLocationIds.value = compareLocationIds.value.filter((x) => valid.has(x));
      persist();
      return snapshot();
    },
    isFavoriteLocation: (id: string | undefined) =>
      Boolean(id && favoriteLocationIds.value.includes(id)),
    isCompareLocation: (id: string | undefined) =>
      Boolean(id && compareLocationIds.value.includes(id)),
  };
});
