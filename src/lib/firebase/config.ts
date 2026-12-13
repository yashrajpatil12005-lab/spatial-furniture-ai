import { requireFirebaseStorage } from '@/lib/environment/client';
import {
  initializeApp,
  getApps,
} from 'firebase/app';

import {
  getAuth,
  connectAuthEmulator,
} from 'firebase/auth';

import {
  getFirestore,
  connectFirestoreEmulator,
} from 'firebase/firestore';

import { getStorage } from 'firebase/storage';

import {
  assertEmulatorConfiguration,
  DEMO_PROJECT_ID,
} from '@/lib/environment/policy';

const emulatorMode =
  process.env.NEXT_PUBLIC_SPATIAL_APP_MODE === 'emulator';

const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'dummy-key',

  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    'dummy-domain.firebaseapp.com',

  projectId:
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'spatial-furniture-ai',

  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    'dummy-bucket.appspot.com',

  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
    '1234567890',

  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    '1:1234567890:web:1234567890abcdef',

  measurementId:
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

if (emulatorMode) {
  assertEmulatorConfiguration({
    projectId: firebaseConfig.projectId,
    authHost:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST,
    firestoreHost:
      process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST,
  });

  if (firebaseConfig.apiKey !== 'demo-api-key') {
    throw new Error('Emulator mode requires a demo API key.');
  }

  if (
    firebaseConfig.storageBucket !==
    `${DEMO_PROJECT_ID}.appspot.com`
  ) {
    throw new Error('Invalid emulator storage bucket.');
  }
}

const appName = emulatorMode
  ? 'spatial-client-emulator'
  : '[DEFAULT]';

const existingApp = getApps().find(
  (item) => item.name === appName
);

const app =
  existingApp ??
  (
    emulatorMode
      ? initializeApp(firebaseConfig, appName)
      : initializeApp(firebaseConfig)
  );

if (app.options.projectId !== firebaseConfig.projectId) {
  throw new Error('Firebase project configuration mismatch.');
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export function getFirebaseStorage() {
  requireFirebaseStorage();

  return getStorage(app);
}

if (emulatorMode && !existingApp) {
  connectAuthEmulator(
    auth,
    'http://127.0.0.1:9099'
  );

  connectFirestoreEmulator(
    db,
    '127.0.0.1',
    8080
  );
}

export default app;