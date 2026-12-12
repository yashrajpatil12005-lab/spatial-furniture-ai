import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';

import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
} from 'vitest';

import { readFileSync } from 'node:fs';

const PROJECT_ID = 'demo-spatial-furniture-ai';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await Promise.all([
      setDoc(doc(db, 'users', 'customer-a'), {
        uid: 'customer-a',
        role: 'customer',
      }),

      setDoc(doc(db, 'users', 'customer-b'), {
        uid: 'customer-b',
        role: 'customer',
      }),

      setDoc(doc(db, 'users', 'retailer-a'), {
        uid: 'retailer-a',
        role: 'retailer',
      }),

      setDoc(doc(db, 'users', 'retailer-b'), {
        uid: 'retailer-b',
        role: 'retailer',
      }),

      setDoc(doc(db, 'users', 'admin-a'), {
        uid: 'admin-a',
        role: 'admin',
      }),

      setDoc(doc(db, 'retailer_applications', 'customer-a'), {
        userId: 'customer-a',
        status: 'pending',
      }),

      setDoc(doc(db, 'room_scans', 'scan-a'), {
        customerId: 'customer-a',
        imagePath: 'customer-a/test.jpg',
        productId: 'product-a',
        productName: 'Demo Sofa',
        analysis: 'Local test data',
        createdAt: Timestamp.now(),
      }),

      setDoc(doc(db, 'products', 'product-a'), {
        name: 'Demo Sofa',
        retailerId: 'retailer-a',
        price: 15000,
      }),
    ]);
  });
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

function userDb(uid: string) {
  return testEnv.authenticatedContext(uid, {
    email_verified: true,
  }).firestore();
}

describe('User role security', () => {
  it('allows customer registration', async () => {
    const db = userDb('new-user');

    await assertSucceeds(
      setDoc(doc(db, 'users', 'new-user'), {
        uid: 'new-user',
        role: 'customer',
      })
    );
  });

  it('blocks self-assigned retailer registration', async () => {
    const db = userDb('new-retailer');

    await assertFails(
      setDoc(doc(db, 'users', 'new-retailer'), {
        uid: 'new-retailer',
        role: 'retailer',
      })
    );
  });

  it('blocks self-assigned admin registration', async () => {
    const db = userDb('new-admin');

    await assertFails(
      setDoc(doc(db, 'users', 'new-admin'), {
        uid: 'new-admin',
        role: 'admin',
      })
    );
  });

  it('blocks customer privilege escalation', async () => {
    const db = userDb('customer-a');

    await assertFails(
      updateDoc(doc(db, 'users', 'customer-a'), {
        role: 'retailer',
      })
    );
  });
});

describe('Retailer application security', () => {
  it('allows users to read their own application', async () => {
    const db = userDb('customer-a');

    await assertSucceeds(
      getDoc(doc(db, 'retailer_applications', 'customer-a'))
    );
  });

  it('blocks access to another users application', async () => {
    const db = userDb('customer-b');

    await assertFails(
      getDoc(doc(db, 'retailer_applications', 'customer-a'))
    );
  });

  it('blocks direct application creation', async () => {
    const db = userDb('customer-b');

    await assertFails(
      setDoc(doc(db, 'retailer_applications', 'customer-b'), {
        status: 'pending',
      })
    );
  });

  it('blocks customer self-approval', async () => {
    const db = userDb('customer-a');

    await assertFails(
      updateDoc(doc(db, 'retailer_applications', 'customer-a'), {
        status: 'approved',
      })
    );
  });

  it('allows administrators to read applications', async () => {
    const db = userDb('admin-a');

    await assertSucceeds(
      getDoc(doc(db, 'retailer_applications', 'customer-a'))
    );
  });

  it('blocks direct administrator application writes', async () => {
    const db = userDb('admin-a');

    await assertFails(
      updateDoc(doc(db, 'retailer_applications', 'customer-a'), {
        status: 'approved',
      })
    );
  });
});

describe('Customer room scan privacy', () => {
  it('allows customers to read their own room scans', async () => {
    const db = userDb('customer-a');

    await assertSucceeds(
      getDoc(doc(db, 'room_scans', 'scan-a'))
    );
  });

  it('blocks other customers from reading private scans', async () => {
    const db = userDb('customer-b');

    await assertFails(
      getDoc(doc(db, 'room_scans', 'scan-a'))
    );
  });

  it('blocks retailers from reading private scans', async () => {
    const db = userDb('retailer-a');

    await assertFails(
      getDoc(doc(db, 'room_scans', 'scan-a'))
    );
  });

  it('blocks unauthenticated room scan access', async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    await assertFails(
      getDoc(doc(db, 'room_scans', 'scan-a'))
    );
  });

  it('allows administrators to read room scans', async () => {
    const db = userDb('admin-a');

    await assertSucceeds(
      getDoc(doc(db, 'room_scans', 'scan-a'))
    );
  });
});

describe('Retailer product ownership', () => {
  it('allows retailers to update their own products', async () => {
    const db = userDb('retailer-a');

    await assertSucceeds(
      updateDoc(doc(db, 'products', 'product-a'), {
        price: 16000,
      })
    );
  });

  it('blocks retailers from updating another retailers products', async () => {
    const db = userDb('retailer-b');

    await assertFails(
      updateDoc(doc(db, 'products', 'product-a'), {
        price: 1,
      })
    );
  });

  it('allows public product discovery', async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    await assertSucceeds(
      getDoc(doc(db, 'products', 'product-a'))
    );
  });
});