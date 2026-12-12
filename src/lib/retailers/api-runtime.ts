import {
  initializeApp,
  getApps,
} from 'firebase-admin/app';

import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

import { RetailerServiceError } from './service';
import { verifyRetailerIdentity } from './server-auth';

const PROJECT_ID = 'demo-spatial-furniture-ai';
const APP_NAME = 'spatial-retailer-api-emulator';

export function getRetailerApiRuntime() {
  const allowed =
    process.env.NODE_ENV !== 'production' &&
    !process.env.VERCEL &&
    process.env.RETAILER_API_MODE === 'emulator' &&
    process.env.FIRESTORE_EMULATOR_HOST === '127.0.0.1:8080' &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST === '127.0.0.1:9099';

  if (!allowed) {
    throw new RetailerServiceError(
      'Retailer service is currently unavailable.',
      503
    );
  }

  const existingApp = getApps().find(
    (app) => app.name === APP_NAME
  );

  const app =
    existingApp ??
    initializeApp(
      {
        projectId: PROJECT_ID,
      },
      APP_NAME
    );

  if (app.options.projectId !== PROJECT_ID) {
    throw new RetailerServiceError(
      'Invalid retailer service configuration.',
      503
    );
  }

  return {
    auth: getAuth(app),
    db: getFirestore(app),
  };
}

export async function requireRetailerApiIdentity(
  request: Request
) {
  const runtime = getRetailerApiRuntime();

  const identity = await verifyRetailerIdentity(
    request,
    runtime.auth
  );

  return {
    ...runtime,
    identity,
  };
}