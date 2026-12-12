import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  vi,
} from 'vitest';

import { randomUUID } from 'node:crypto';
import { getApps, deleteApp } from 'firebase-admin/app';

import {
  getRetailerApiRuntime,
} from '@/lib/retailers/api-runtime';

import {
  POST as submitApplication,
} from '@/app/api/retailer/apply/route';

import {
  GET as getApplication,
} from '@/app/api/retailer/application/route';

import {
  GET as listApplications,
} from '@/app/api/admin/retailer-applications/route';

import {
  PATCH as reviewApplication,
} from '@/app/api/admin/retailer-applications/[id]/route';

const PROJECT_ID = 'demo-spatial-furniture-ai';
const AUTH_HOST = '127.0.0.1:9099';
const FIRESTORE_HOST = '127.0.0.1:8080';

const validApplication = {
  businessName: 'Demo Furniture Studio',
  businessEmail: 'business@example.com',
  businessPhone: '9876543210',
  businessAddress: '123 Demo Furniture Market',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
};

type TestAccount = {
  uid: string;
  token: string;
};

let runtime: ReturnType<typeof getRetailerApiRuntime>;

let customer: TestAccount;
let secondCustomer: TestAccount;
let administrator: TestAccount;
let unverifiedCustomer: TestAccount;

const accountIds: string[] = [];

async function createAccount(
  role: 'customer' | 'admin',
  verified: boolean
): Promise<TestAccount> {
  const uid = `api-${randomUUID()}`;
  const email = `${uid}@example.com`;
  const password = 'LocalTestPassword123!';

  await runtime.auth.createUser({
    uid,
    email,
    password,
    emailVerified: verified,
  });

  accountIds.push(uid);

  await runtime.db.collection('users').doc(uid).set({
    uid,
    email,
    role,
  });

  const response = await fetch(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`,
    {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Local authentication failed: ${response.status}`
    );
  }

  const data = await response.json();

  if (
    typeof data.idToken !== 'string' ||
    data.localId !== uid
  ) {
    throw new Error('Invalid emulator authentication response.');
  }

  return {
    uid,
    token: data.idToken,
  };
}

function request(
  endpoint: string,
  method = 'GET',
  token?: string,
  body?: unknown
) {
  const headers = new Headers();

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  return new Request(
    `http://localhost${endpoint}`,
    {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
    }
  );
}

async function submit(token: string) {
  return submitApplication(
    request(
      '/api/retailer/apply',
      'POST',
      token,
      validApplication
    )
  );
}

async function review(
  token: string,
  uid: string,
  body: unknown
) {
  return reviewApplication(
    request(
      `/api/admin/retailer-applications/${uid}`,
      'PATCH',
      token,
      body
    ),
    {
      params: Promise.resolve({ id: uid }),
    }
  );
}

beforeAll(async () => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('API tests require test mode.');
  }

  vi.stubEnv('RETAILER_API_MODE', 'emulator');
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', FIRESTORE_HOST);
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', AUTH_HOST);
  vi.stubEnv('GCLOUD_PROJECT', PROJECT_ID);
  vi.stubEnv('GOOGLE_CLOUD_PROJECT', PROJECT_ID);

  runtime = getRetailerApiRuntime();

  if (
    process.env.NODE_ENV !== 'test' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    PROJECT_ID !== 'demo-spatial-furniture-ai'
  ) {
    throw new Error('Unsafe emulator database reset blocked.');
  }

  const resetResponse = await fetch(
    'http://127.0.0.1:8080/emulator/v1/projects/demo-spatial-furniture-ai/databases/(default)/documents',
    {
      method: 'DELETE',
      redirect: 'error',
    }
  );

  if (!resetResponse.ok) {
    throw new Error(
      `Local emulator database reset failed: ${resetResponse.status}`
    );
  }

  customer = await createAccount('customer', true);
  secondCustomer = await createAccount('customer', true);
  administrator = await createAccount('admin', true);
  unverifiedCustomer = await createAccount('customer', false);
}, 60000);

beforeEach(async () => {
  const accounts = [
    customer,
    secondCustomer,
    unverifiedCustomer,
    administrator,
  ];

  await Promise.all(
    accounts.map((account) =>
      runtime.db
        .collection('retailer_applications')
        .doc(account.uid)
        .delete()
    )
  );

  await Promise.all(
    accounts.map((account) =>
      runtime.db
        .collection('users')
        .doc(account.uid)
        .set({
          uid: account.uid,
          role:
            account.uid === administrator.uid
              ? 'admin'
              : 'customer',
        })
    )
  );
});

afterAll(async () => {
  try {
    if (runtime) {
      for (const uid of accountIds) {
        await runtime.db
          .collection('retailer_applications')
          .doc(uid)
          .delete();

        await runtime.db
          .collection('users')
          .doc(uid)
          .delete();

        await runtime.auth.deleteUser(uid);
      }

      await runtime.db.terminate();
    }
  } finally {
    const app = getApps().find(
      (item) =>
        item.name === 'spatial-retailer-api-emulator'
    );

    try {
      if (app) await deleteApp(app);
    } finally {
      vi.unstubAllEnvs();
    }
  }
}, 30000);

describe('Retailer API integration', () => {
  it('rejects unauthenticated submission', async () => {
    const response = await submitApplication(
      request(
        '/api/retailer/apply',
        'POST',
        undefined,
        validApplication
      )
    );

    expect(response.status).toBe(401);
  });

  it('rejects invalid authentication tokens', async () => {
    const response = await submit('invalid-token');

    expect(response.status).toBe(401);
  });

  it('rejects unverified customer accounts', async () => {
    const response = await submit(
      unverifiedCustomer.token
    );

    expect(response.status).toBe(403);
  });

  it('creates an application for a verified customer', async () => {
    const response = await submit(customer.token);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.application.status).toBe('pending');
    expect(data.application.userId).toBe(customer.uid);
    expect(response.headers.get('Cache-Control'))
      .toContain('no-store');
  });

  it('rejects duplicate application submissions', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    expect(
      (await submit(customer.token)).status
    ).toBe(409);
  });

  it('rejects unauthorized application fields', async () => {
    const response = await submitApplication(
      request(
        '/api/retailer/apply',
        'POST',
        customer.token,
        {
          ...validApplication,
          status: 'approved',
          role: 'admin',
        }
      )
    );

    expect(response.status).toBe(400);
  });

  it('retrieves the authenticated customers application', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    const response = await getApplication(
      request(
        '/api/retailer/application',
        'GET',
        customer.token
      )
    );

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.application.userId).toBe(customer.uid);
  });

  it('prevents access to another customers application', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    const response = await getApplication(
      request(
        `/api/retailer/application?userId=${customer.uid}`,
        'GET',
        secondCustomer.token
      )
    );

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.application).toBeNull();
  });

  it('rejects oversized application requests', async () => {
    const response = await submitApplication(
      request(
        '/api/retailer/apply',
        'POST',
        customer.token,
        {
          ...validApplication,
          businessName: 'x'.repeat(17000),
        }
      )
    );

    expect(response.status).toBe(413);
  });

  it('rejects unsupported content types', async () => {
    const response = await submitApplication(
      new Request(
        'http://localhost/api/retailer/apply',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${customer.token}`,
            'Content-Type': 'text/plain',
          },
          body: 'Invalid request',
        }
      )
    );

    expect(response.status).toBe(415);
  });

  it('rejects malformed JSON', async () => {
    const response = await submitApplication(
      new Request(
        'http://localhost/api/retailer/apply',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${customer.token}`,
            'Content-Type': 'application/json',
          },
          body: '{"invalid":',
        }
      )
    );

    expect(response.status).toBe(400);
  });
});

describe('Administrator API integration', () => {
  it('blocks customers from listing applications', async () => {
    const response = await listApplications(
      request(
        '/api/admin/retailer-applications',
        'GET',
        customer.token
      )
    );

    expect(response.status).toBe(403);
  });

  it('allows administrators to list applications', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    const response = await listApplications(
      request(
        '/api/admin/retailer-applications',
        'GET',
        administrator.token
      )
    );

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);

    expect(data.applications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: customer.uid,
          status: 'pending',
        }),
      ])
    );
  });

  it('rejects invalid pagination limits', async () => {
    const response = await listApplications(
      request(
        '/api/admin/retailer-applications?limit=99',
        'GET',
        administrator.token
      )
    );

    expect(response.status).toBe(400);
  });

  it('blocks unauthorized administrator review', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    const response = await review(
      secondCustomer.token,
      customer.uid,
      { action: 'approve' }
    );

    expect(response.status).toBe(403);
  });

  it('allows administrators to approve applications', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    const response = await review(
      administrator.token,
      customer.uid,
      { action: 'approve' }
    );

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.application.status).toBe('approved');

    const profile = await runtime.db
      .collection('users')
      .doc(customer.uid)
      .get();

    expect(profile.data()?.role).toBe('retailer');
  });

  it('allows administrators to reject applications', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    const response = await review(
      administrator.token,
      customer.uid,
      {
        action: 'reject',
        reason: 'Business documents are incomplete.',
      }
    );

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.application.status).toBe('rejected');
  });

  it('allows administrators to suspend approved retailers', async () => {
    expect(
      (await submit(customer.token)).status
    ).toBe(201);

    expect(
      (await review(
        administrator.token,
        customer.uid,
        { action: 'approve' }
      )).status
    ).toBe(200);

    const response = await review(
      administrator.token,
      customer.uid,
      {
        action: 'suspend',
        reason: 'Business verification requires review.',
      }
    );

    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.application.status).toBe('suspended');

    const profile = await runtime.db
      .collection('users')
      .doc(customer.uid)
      .get();

    expect(profile.data()?.role).toBe('customer');
  });

  it('blocks approval of an unverified applicant', async () => {
    await runtime.db
      .collection('retailer_applications')
      .doc(unverifiedCustomer.uid)
      .set({
        ...validApplication,
        id: unverifiedCustomer.uid,
        userId: unverifiedCustomer.uid,
        status: 'pending',
      });

    const response = await review(
      administrator.token,
      unverifiedCustomer.uid,
      { action: 'approve' }
    );

    expect(response.status).toBe(409);
  });
});

describe('Retailer API environment protection', () => {
  it('rejects requests when emulator mode is disabled', async () => {
    vi.stubEnv('RETAILER_API_MODE', 'disabled');

    try {
      const response = await getApplication(
        request(
          '/api/retailer/application',
          'GET',
          customer.token
        )
      );

      expect(response.status).toBe(503);
    } finally {
      vi.stubEnv('RETAILER_API_MODE', 'emulator');
    }
  });

  it('rejects unexpected Firestore emulator addresses', async () => {
    vi.stubEnv(
      'FIRESTORE_EMULATOR_HOST',
      '127.0.0.1:9999'
    );

    try {
      const response = await getApplication(
        request(
          '/api/retailer/application',
          'GET',
          customer.token
        )
      );

      expect(response.status).toBe(503);
    } finally {
      vi.stubEnv(
        'FIRESTORE_EMULATOR_HOST',
        FIRESTORE_HOST
      );
    }
  });
});