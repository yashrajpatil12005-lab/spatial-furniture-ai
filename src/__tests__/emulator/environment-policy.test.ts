import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import {
  isEmulatorMode,
  getIdentityToolkitBaseUrl,
  getFirestoreBaseUrl,
  assertExternalServicesAllowed,
} from '@/lib/environment/server';

import {
  resolveAppMode,
} from '@/lib/environment/policy';

beforeEach(() => {
  vi.stubEnv('SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'demo-spatial-furniture-ai');
  vi.stubEnv('FIREBASE_PROJECT_ID', 'demo-spatial-furniture-ai');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'demo-api-key');
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080');
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');
  vi.stubEnv('VERCEL', undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Application environment protection', () => {
  it('recognizes emulator mode', () => {
    expect(isEmulatorMode()).toBe(true);
  });

  it('uses local authentication endpoint', () => {
    expect(getIdentityToolkitBaseUrl()).toBe(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1'
    );
  });

  it('uses local Firestore endpoint', () => {
    expect(getFirestoreBaseUrl()).toBe(
      'http://127.0.0.1:8080/v1'
    );
  });

  it('rejects cloud project IDs in emulator mode', () => {
    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      'production-project'
    );

    expect(() => getFirestoreBaseUrl()).toThrow();
  });

  it('rejects incorrect authentication hosts', () => {
    vi.stubEnv(
      'FIREBASE_AUTH_EMULATOR_HOST',
      '127.0.0.1:9999'
    );

    expect(() => getIdentityToolkitBaseUrl()).toThrow();
  });

  it('rejects incorrect Firestore hosts', () => {
    vi.stubEnv(
      'FIRESTORE_EMULATOR_HOST',
      '127.0.0.1:9999'
    );

    expect(() => getFirestoreBaseUrl()).toThrow();
  });

  it('rejects mismatched client and server modes', () => {
    vi.stubEnv(
      'NEXT_PUBLIC_SPATIAL_APP_MODE',
      'production'
    );

    expect(() => getFirestoreBaseUrl()).toThrow();
  });

  it('rejects non-demo API keys', () => {
    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_API_KEY',
      'non-demo-key'
    );

    expect(() => getIdentityToolkitBaseUrl()).toThrow();
  });

  it('blocks emulator mode on Vercel', () => {
    vi.stubEnv('VERCEL', '1');

    expect(() => getFirestoreBaseUrl()).toThrow();
  });

  it('blocks emulator mode in production', () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect(() => getFirestoreBaseUrl()).toThrow();
  });

  it('blocks external services in emulator mode', () => {
    expect(
      () => assertExternalServicesAllowed()
    ).toThrow();
  });

  it('rejects unknown application modes', () => {
    expect(
      () => resolveAppMode('unknown')
    ).toThrow();
  });

  it('rejects missing application modes', () => {
    expect(
      () => resolveAppMode(undefined)
    ).toThrow();
  });

  it('preserves cloud endpoints outside emulator mode', () => {
    vi.stubEnv('SPATIAL_APP_MODE', 'production');
    vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'production');
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined);
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined);

    expect(isEmulatorMode()).toBe(false);

    expect(getFirestoreBaseUrl()).toBe(
      'https://firestore.googleapis.com/v1'
    );

    expect(getIdentityToolkitBaseUrl()).toBe(
      'https://identitytoolkit.googleapis.com/v1'
    );
  });
});