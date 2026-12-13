import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

const mocks = vi.hoisted(() => ({
  initializeApp: vi.fn(),
  getApps: vi.fn(),
  getAuth: vi.fn(),
  getFirestore: vi.fn(),
  getStorage: vi.fn(),
  connectAuthEmulator: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
}));

vi.mock('firebase/app', () => ({
  initializeApp: mocks.initializeApp,
  getApps: mocks.getApps,
}));

vi.mock('firebase/auth', () => ({
  getAuth: mocks.getAuth,
  connectAuthEmulator: mocks.connectAuthEmulator,
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: mocks.getFirestore,
  connectFirestoreEmulator: mocks.connectFirestoreEmulator,
}));

vi.mock('firebase/storage', () => ({
  getStorage: mocks.getStorage,
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();

  vi.stubEnv(
    'NEXT_PUBLIC_SPATIAL_APP_MODE',
    'emulator'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'demo-spatial-furniture-ai'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'demo-api-key'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'demo-spatial-furniture-ai.appspot.com'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST',
    '127.0.0.1:9099'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST',
    '127.0.0.1:8080'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_SPATIAL_ENABLE_EXTERNAL_STORAGE',
    'true'
  );

  mocks.getApps.mockReturnValue([]);

  mocks.initializeApp.mockImplementation(
    (options, name = '[DEFAULT]') => ({
      options,
      name,
    })
  );

  mocks.getAuth.mockReturnValue({});
  mocks.getFirestore.mockReturnValue({});
  mocks.getStorage.mockReturnValue({
    mockedStorage: true,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function useCloudConfiguration() {
  vi.stubEnv(
    'NEXT_PUBLIC_SPATIAL_APP_MODE',
    'production'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'test-cloud-project'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'dummy-cloud-key'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'test-cloud-project.appspot.com'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST',
    undefined
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST',
    undefined
  );
}

describe('Firebase Storage SDK protection', () => {
  it('does not initialize Storage when importing configuration', async () => {
    await import('@/lib/firebase/config');

    expect(mocks.getStorage)
      .not.toHaveBeenCalled();
  });

  it('blocks Firebase Storage in emulator mode', async () => {
    const { getFirebaseStorage } =
      await import('@/lib/firebase/config');

    expect(() => getFirebaseStorage())
      .toThrow('File uploads are disabled');

    expect(mocks.getStorage)
      .not.toHaveBeenCalled();
  });

  it('preserves local Authentication Emulator initialization', async () => {
    await import('@/lib/firebase/config');

    expect(mocks.connectAuthEmulator)
      .toHaveBeenCalledWith(
        expect.anything(),
        'http://127.0.0.1:9099'
      );

    expect(mocks.getStorage)
      .not.toHaveBeenCalled();
  });

  it('preserves local Firestore Emulator initialization', async () => {
    await import('@/lib/firebase/config');

    expect(mocks.connectFirestoreEmulator)
      .toHaveBeenCalledWith(
        expect.anything(),
        '127.0.0.1',
        8080
      );
  });

  it('blocks Storage when the public disable switch is false', async () => {
    useCloudConfiguration();

    vi.stubEnv(
      'NEXT_PUBLIC_SPATIAL_ENABLE_EXTERNAL_STORAGE',
      'false'
    );

    const { getFirebaseStorage } =
      await import('@/lib/firebase/config');

    expect(() => getFirebaseStorage())
      .toThrow('File uploads are disabled');

    expect(mocks.getStorage)
      .not.toHaveBeenCalled();
  });

  it('allows mocked Storage initialization in enabled cloud mode', async () => {
    useCloudConfiguration();

    const { getFirebaseStorage } =
      await import('@/lib/firebase/config');

    expect(mocks.getStorage)
      .not.toHaveBeenCalled();

    expect(getFirebaseStorage()).toEqual({
      mockedStorage: true,
    });

    expect(mocks.getStorage)
      .toHaveBeenCalledTimes(1);
  });

  it('blocks Storage when the demo project ID is detected', async () => {
    useCloudConfiguration();

    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      'demo-spatial-furniture-ai'
    );

    const { isFirebaseStorageAllowed } =
      await import('@/lib/environment/client');

    expect(isFirebaseStorageAllowed())
      .toBe(false);
  });

  it('blocks Storage with partial emulator configuration', async () => {
    useCloudConfiguration();

    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST',
      '127.0.0.1:9099'
    );

    const { isFirebaseStorageAllowed } =
      await import('@/lib/environment/client');

    expect(isFirebaseStorageAllowed())
      .toBe(false);
  });

  it('rejects a production storage bucket in emulator mode', async () => {
    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
      'production-bucket.appspot.com'
    );

    await expect(
      import('@/lib/firebase/config')
    ).rejects.toThrow(
      'Invalid emulator storage bucket'
    );

    expect(mocks.getStorage)
      .not.toHaveBeenCalled();
  });
});