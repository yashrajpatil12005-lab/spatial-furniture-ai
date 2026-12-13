export const DEMO_PROJECT_ID = 'demo-spatial-furniture-ai';

export const LOCAL_AUTH_HOST = '127.0.0.1:9099';

export const LOCAL_FIRESTORE_HOST = '127.0.0.1:8080';

export type AppMode = 'emulator' | 'production';

export function resolveAppMode(value: unknown): AppMode {
  if (value === 'emulator' || value === 'production') {
    return value;
  }

  throw new Error('Invalid or missing application environment mode.');
}

export function assertEmulatorConfiguration(config: {
  projectId?: string;
  authHost?: string;
  firestoreHost?: string;
}): void {
  if (config.projectId !== DEMO_PROJECT_ID) {
    throw new Error('Local development requires the demo Firebase project.');
  }

  if (config.authHost !== LOCAL_AUTH_HOST) {
    throw new Error('Invalid Authentication Emulator host.');
  }

  if (config.firestoreHost !== LOCAL_FIRESTORE_HOST) {
    throw new Error('Invalid Firestore Emulator host.');
  }
}