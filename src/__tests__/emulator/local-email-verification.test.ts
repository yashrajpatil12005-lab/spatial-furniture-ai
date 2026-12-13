import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  afterAll,
} from 'vitest';

import { randomUUID } from 'node:crypto';

import { deleteApp } from 'firebase/app';

import {
  createUserWithEmailAndPassword,
  deleteUser,
  signOut,
  type User,
} from 'firebase/auth';

import { terminate } from 'firebase/firestore';

const PROJECT_ID = 'demo-spatial-furniture-ai';

const AUTH_HOST = '127.0.0.1:9099';

const EMAIL =
  `verification-${randomUUID()}@example.invalid`;

const PASSWORD = 'LocalTestPassword123!';

let firebase:
  typeof import('@/lib/firebase/config');

let authentication:
  typeof import('@/lib/firebase/auth');

let testUser: User | undefined;

let verificationCode: string | undefined;

beforeAll(async () => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error(
      'Local verification tests require test mode.'
    );
  }

  if (
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH_HOST
  ) {
    throw new Error(
      'Expected local Authentication Emulator is unavailable.'
    );
  }

  vi.stubEnv('SPATIAL_APP_MODE', 'emulator');

  vi.stubEnv(
    'NEXT_PUBLIC_SPATIAL_APP_MODE',
    'emulator'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    PROJECT_ID
  );

  vi.stubEnv(
    'FIREBASE_PROJECT_ID',
    PROJECT_ID
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'demo-api-key'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    `${PROJECT_ID}.firebaseapp.com`
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    `${PROJECT_ID}.appspot.com`
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST',
    AUTH_HOST
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST',
    '127.0.0.1:8080'
  );

  vi.stubEnv(
    'FIRESTORE_EMULATOR_HOST',
    '127.0.0.1:8080'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_APP_ID',
    '1:000000000000:web:demo'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    '000000000000'
  );

  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'false');

  vi.stubEnv(
    'SPATIAL_ENABLE_EXTERNAL_STORAGE',
    'false'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_SPATIAL_ENABLE_EXTERNAL_STORAGE',
    'false'
  );

  vi.stubEnv(
    'SPATIAL_ENABLE_EXTERNAL_EMAIL',
    'false'
  );

  const originalFetch = globalThis.fetch.bind(globalThis);

  vi.stubGlobal(
    'fetch',
    vi.fn(async (
      input: RequestInfo | URL,
      init?: RequestInit
    ) => {
      const url = new URL(
        input instanceof Request
          ? input.url
          : String(input)
      );

      if (
        url.protocol !== 'http:' ||
        url.hostname !== '127.0.0.1' ||
        url.port !== '9099'
      ) {
        throw new Error(
          'Non-local fetch request blocked by verification test.'
        );
      }

      return originalFetch(input, init);
    })
  );

  firebase = await import('@/lib/firebase/config');

  authentication = await import('@/lib/firebase/auth');

  expect(firebase.auth.app.options.projectId)
    .toBe(PROJECT_ID);

  expect(firebase.auth.emulatorConfig)
    .toMatchObject({
      host: '127.0.0.1',
      port: 9099,
      protocol: 'http',
    });

  const credential =
    await createUserWithEmailAndPassword(
      firebase.auth,
      EMAIL,
      PASSWORD
    );

  testUser = credential.user;
}, 30000);

afterAll(async () => {
  try {
    if (testUser) {
      await deleteUser(testUser);
    }
  } finally {
    try {
      if (firebase) {
        await signOut(firebase.auth);
        await terminate(firebase.db);
        await deleteApp(firebase.default);
      }
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  }
}, 30000);

describe('Actual local email verification', () => {
  it('creates an initially unverified local account', () => {
    expect(testUser).toBeDefined();

    expect(testUser?.email).toBe(EMAIL);

    expect(testUser?.emailVerified).toBe(false);

    expect(firebase.auth.currentUser?.uid)
      .toBe(testUser?.uid);
  });

  it('generates a real local verification code', async () => {
    await authentication.sendVerificationEmail(testUser);

    const response = await fetch(
      `http://${AUTH_HOST}/emulator/v1/projects/${PROJECT_ID}/oobCodes`
    );

    expect(response.ok).toBe(true);

    const result = await response.json() as {
      oobCodes: Array<{
        email: string;
        oobCode: string;
        requestType: string;
        oobLink: string;
      }>;
    };

    const entry = result.oobCodes.find(
      (item) =>
        item.email === EMAIL &&
        item.requestType === 'VERIFY_EMAIL'
    );

    expect(entry).toBeDefined();

    expect(entry?.oobCode).toBeTruthy();

    verificationCode = entry?.oobCode;

    expect(testUser?.emailVerified).toBe(false);
  }, 15000);

  it('rejects an invalid email verification code', async () => {
    await expect(
      authentication.applyVerificationCode(
        'invalid-local-verification-code'
      )
    ).rejects.toThrow();

    await testUser?.reload();

    expect(testUser?.emailVerified).toBe(false);
  });

  it('applies the real local verification code', async () => {
    expect(verificationCode).toBeTruthy();

    await authentication.applyVerificationCode(
      verificationCode!
    );

    const verified =
      await authentication.checkEmailVerification(
        testUser!
      );

    expect(verified).toBe(true);

    expect(testUser?.emailVerified).toBe(true);
  }, 15000);

  it('includes verified email status in the refreshed token', async () => {
    const tokenResult =
      await testUser!.getIdTokenResult(true);

    expect(tokenResult.claims.email_verified)
      .toBe(true);
  });

  it('does not resend verification for an already verified account', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);

    fetchMock.mockClear();

    await authentication.sendVerificationEmail(testUser);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});