import { getFirestoreDb, hasFirebaseConfig } from "@/firebase";
import {
  STORAGE_SCHEMA_VERSION,
  getOrCreateClientId,
  normalizeSavedCities,
  type SavedCity,
} from "./persistence";

const COLLECTION_NAME = "weather_saved_cities";

const sanitizeForFirestore = (city: SavedCity): SavedCity =>
  Object.fromEntries(Object.entries(city).filter(([, value]) => value !== undefined)) as SavedCity;

export const isCloudSyncEnabled = (): boolean => hasFirebaseConfig();

const loadFirestoreContext = async () => {
  const [db, firestore] = await Promise.all([getFirestoreDb(), import("firebase/firestore")]);
  if (!db) {
    throw new Error("Firebase cloud sync is unavailable.");
  }
  const ref = firestore.doc(db, COLLECTION_NAME, getOrCreateClientId());
  return { ref, firestore };
};

export const saveCloudSavedCities = async (cities: SavedCity[]): Promise<void> => {
  const { ref, firestore } = await loadFirestoreContext();
  await firestore.setDoc(
    ref,
    {
      version: STORAGE_SCHEMA_VERSION,
      cities: cities.map(sanitizeForFirestore),
      updatedAt: firestore.serverTimestamp(),
    },
    { merge: true }
  );
};

export const loadCloudSavedCities = async (): Promise<SavedCity[]> => {
  const { ref, firestore } = await loadFirestoreContext();
  const snap = await firestore.getDoc(ref);
  return snap.exists() ? normalizeSavedCities(snap.data()?.cities) : [];
};
