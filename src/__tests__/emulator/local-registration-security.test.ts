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

  deleteUser,
  signOut,
  type User,
} from 'firebase/auth';

import { terminate, doc, getDoc } from 'firebase/firestore';

const PROJECT_ID = 'demo-spatial-furniture-ai';

const AUTH_HOST = '127.0.0.1:9099';



const PASSWORD = 'Test@2026';

let firebase:
  typeof import('@/lib/firebase/config');

let authentication:
  typeof import('@/lib/firebase/auth');

let testUser: User | undefined;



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

  expect(process.env.FIRESTORE_EMULATOR_HOST)
    .toBe('127.0.0.1:8080');

}, 30000);

afterAll(async () => {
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
}, 30000);

describe('Actual registration role security', () => {
  const requestedRoles = [
    'customer',
    'retailer',
    'admin',
    'invalid-role',
  ];

  for (const requestedRole of requestedRoles) {
    it(
      `stores customer role when ${requestedRole} is requested`,
      async () => {
        const email =
          `registration-${randomUUID()}@example.invalid`;

        try {
          const credential =
            await authentication.registerUser(
              email,
              PASSWORD,
              'Local Test Customer',
              requestedRole as
                import('@/lib/firebase/auth').AllowedRegistrationRole
            );

          testUser = credential.user;

          expect(testUser.email).toBe(email);

          expect(testUser.emailVerified).toBe(false);

          const snapshot = await getDoc(
            doc(firebase.db, 'users', testUser.uid)
          );

          expect(snapshot.exists()).toBe(true);

          expect(snapshot.data()).toMatchObject({
            uid: testUser.uid,
            email,
            name: 'Local Test Customer',
            role: 'customer',
          });

          expect(snapshot.data()?.role)
            .not.toBe('retailer');

          expect(snapshot.data()?.role)
            .not.toBe('admin');

          const response = await fetch(
            `http://${AUTH_HOST}/emulator/v1/projects/${PROJECT_ID}/oobCodes`
          );

          expect(response.ok).toBe(true);

          const result = await response.json() as {
            oobCodes: Array<{
              email: string;
              requestType: string;
            }>;
          };

          expect(
            result.oobCodes.filter(
              (entry) =>
                entry.email === email &&
                entry.requestType === 'VERIFY_EMAIL'
            )
          ).toHaveLength(1);

        } finally {
          try {
            const currentUser = firebase.auth.currentUser;

            if (currentUser?.email === email) {
              await deleteUser(currentUser);
            }
          } finally {
            testUser = undefined;
            await signOut(firebase.auth);
          }
        }
      },
      20000
    );
  }
});