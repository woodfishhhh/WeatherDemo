import type { FirebaseApp } from "firebase/app";
import type { Analytics } from "firebase/analytics";
import type { Firestore } from "firebase/firestore";
import {
  appEnv,
  hasFirebaseConfig as hasFirebaseEnvConfig,
  isPlaceholderFirebaseValue,
} from "@/config/env";

const getFirebaseConfig = () => ({
  apiKey: appEnv.firebase.apiKey,
  authDomain: appEnv.firebase.authDomain,
  projectId: appEnv.firebase.projectId,
  storageBucket: appEnv.firebase.storageBucket,
  messagingSenderId: appEnv.firebase.messagingSenderId,
  appId: appEnv.firebase.appId,
  measurementId: appEnv.firebase.measurementId,
});

export const hasFirebaseConfig = (): boolean => {
  const cfg = getFirebaseConfig();
  return (
    hasFirebaseEnvConfig() &&
    !isPlaceholderFirebaseValue(cfg.apiKey) &&
    !isPlaceholderFirebaseValue(cfg.authDomain) &&
    !isPlaceholderFirebaseValue(cfg.projectId) &&
    !isPlaceholderFirebaseValue(cfg.storageBucket) &&
    !isPlaceholderFirebaseValue(cfg.messagingSenderId) &&
    !isPlaceholderFirebaseValue(cfg.appId)
  );
};

let appPromise: Promise<FirebaseApp | null> | null = null;
let dbPromise: Promise<Firestore | null> | null = null;
let analyticsPromise: Promise<Analytics | null> | null = null;

export const getFirebaseApp = (): Promise<FirebaseApp | null> => {
  if (!hasFirebaseConfig()) return Promise.resolve(null);
  if (!appPromise) {
    appPromise = import("firebase/app")
      .then(({ initializeApp }) => initializeApp(getFirebaseConfig()))
      .catch((error) => {
        appPromise = null;
        throw error;
      });
  }
  return appPromise;
};

export const getFirestoreDb = (): Promise<Firestore | null> => {
  if (!hasFirebaseConfig()) return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = Promise.all([getFirebaseApp(), import("firebase/firestore")])
      .then(([app, { getFirestore }]) => (app ? getFirestore(app) : null))
      .catch((error) => {
        dbPromise = null;
        throw error;
      });
  }
  return dbPromise;
};

export const getFirebaseAnalytics = (): Promise<Analytics | null> => {
  if (!hasFirebaseConfig()) return Promise.resolve(null);
  if (!analyticsPromise) {
    analyticsPromise = Promise.all([getFirebaseApp(), import("firebase/analytics")])
      .then(async ([app, { getAnalytics, isSupported }]) => {
        if (!app || !(await isSupported())) return null;
        return getAnalytics(app);
      })
      .catch((error) => {
        analyticsPromise = null;
        throw error;
      });
  }
  return analyticsPromise;
};
