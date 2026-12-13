import { DEMO_PROJECT_ID } from './policy';

export function isClientEmulatorMode(): boolean {
  return (
    process.env.NEXT_PUBLIC_SPATIAL_APP_MODE === 'emulator' ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === DEMO_PROJECT_ID ||
    Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST) ||
    Boolean(process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST)
  );
}

export function isFirebaseStorageAllowed(): boolean {
  if (isClientEmulatorMode()) {
    return false;
  }

  return (
    process.env.NEXT_PUBLIC_SPATIAL_ENABLE_EXTERNAL_STORAGE !== 'false'
  );
}

export function requireFirebaseStorage(): void {
  if (!isFirebaseStorageAllowed()) {
    throw new Error(
      'File uploads are disabled in the current environment.'
    );
  }
}