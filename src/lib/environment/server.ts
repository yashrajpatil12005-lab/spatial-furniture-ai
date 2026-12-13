import {
  assertEmulatorConfiguration,
} from './policy';

export function isEmulatorMode(): boolean {
  return (
    process.env.SPATIAL_APP_MODE === 'emulator' ||
    process.env.NEXT_PUBLIC_SPATIAL_APP_MODE === 'emulator' ||
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
    Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST)
  );
}

export function assertServerEmulatorConfiguration(): void {
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL
  ) {
    throw new Error(
      'Emulator mode is not permitted in production.'
    );
  }

  if (
    process.env.SPATIAL_APP_MODE !== 'emulator' ||
    process.env.NEXT_PUBLIC_SPATIAL_APP_MODE !== 'emulator'
  ) {
    throw new Error(
      'Server and client environment modes must match.'
    );
  }

  assertEmulatorConfiguration({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    authHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    firestoreHost: process.env.FIRESTORE_EMULATOR_HOST,
  });

  if (
    process.env.FIREBASE_PROJECT_ID !== 'demo-spatial-furniture-ai' ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY !== 'demo-api-key'
  ) {
    throw new Error('Invalid server emulator configuration.');
  }
}

export function getIdentityToolkitBaseUrl(): string {
  if (isEmulatorMode()) {
    assertServerEmulatorConfiguration();

    return 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  }

  return 'https://identitytoolkit.googleapis.com/v1';
}

export function getFirestoreBaseUrl(): string {
  if (isEmulatorMode()) {
    assertServerEmulatorConfiguration();

    return 'http://127.0.0.1:8080/v1';
  }

  return 'https://firestore.googleapis.com/v1';
}

export function assertExternalServicesAllowed(): void {
  if (isEmulatorMode()) {
    throw new Error(
      'External services are disabled in emulator mode.'
    );
  }
}