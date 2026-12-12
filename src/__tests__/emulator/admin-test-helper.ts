import {
  initializeApp,
  deleteApp,
  type App,
} from 'firebase-admin/app';

import {
  getFirestore,
  type Firestore,
} from 'firebase-admin/firestore';

export const TEST_PROJECT_ID = 'demo-spatial-furniture-ai';

const FIRESTORE_HOST = '127.0.0.1:8080';
const AUTH_HOST = '127.0.0.1:9099';

let app: App | null = null;
let db: Firestore | null = null;

export function getTestFirestore(): Firestore {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Test database access is restricted to test environments.');
  }

  process.env.FIRESTORE_EMULATOR_HOST = FIRESTORE_HOST;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;
  process.env.GCLOUD_PROJECT = TEST_PROJECT_ID;
  process.env.GOOGLE_CLOUD_PROJECT = TEST_PROJECT_ID;

  if (db) {
    return db;
  }

  app = initializeApp(
    {
      projectId: TEST_PROJECT_ID,
    },
    'spatial-retailer-service-tests'
  );

  db = getFirestore(app);

  return db;
}

export async function closeTestFirestore(): Promise<void> {
  try {
    if (db) {
      await db.terminate();
    }
  } finally {
    if (app) {
      await deleteApp(app);
    }

    db = null;
    app = null;
  }
}