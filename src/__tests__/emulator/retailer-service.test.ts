import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
} from 'vitest';

import type { Firestore } from 'firebase-admin/firestore';

import {
  getTestFirestore,
  closeTestFirestore,
} from './admin-test-helper';

import {
  submitRetailerApplication,
  getRetailerApplication,
} from '@/lib/retailers/service';

const validApplication = {
  businessName: 'Demo Furniture Studio',
  businessEmail: 'business@example.com',
  businessPhone: '9876543210',
  businessAddress: '123 Demo Furniture Market',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
};

let db: Firestore;

const customerId = 'service-customer';
const retailerId = 'service-retailer';
const adminId = 'service-admin';
const missingId = 'service-missing';
const invalidProfileId = 'service-invalid-profile';

beforeAll(() => {
  db = getTestFirestore();
});

beforeEach(async () => {
  const ids = [
    customerId,
    retailerId,
    adminId,
    missingId,
    invalidProfileId,
  ];

  await Promise.all(
    ids.map((uid) =>
      db.collection('retailer_applications').doc(uid).delete()
    )
  );

  await Promise.all([
    db.collection('users').doc(customerId).set({
      uid: customerId,
      role: 'customer',
    }),

    db.collection('users').doc(retailerId).set({
      uid: retailerId,
      role: 'retailer',
    }),

    db.collection('users').doc(adminId).set({
      uid: adminId,
      role: 'admin',
    }),

    db.collection('users').doc(missingId).delete(),

    db.collection('users').doc(invalidProfileId).set({
      uid: 'different-user',
      role: 'customer',
    }),
  ]);
});

afterAll(async () => {
  await closeTestFirestore();
});

describe('Retailer application database service', () => {
  it('creates a pending retailer application', async () => {
    const result = await submitRetailerApplication(
      db,
      customerId,
      validApplication
    );

    expect(result.status).toBe('pending');
    expect(result.userId).toBe(customerId);
    expect(result.id).toBe(customerId);
    expect(result.reviewedAt).toBeNull();
    expect(result.reviewedBy).toBeNull();
    expect(result.rejectionReason).toBeNull();

    const stored = await db
      .collection('retailer_applications')
      .doc(customerId)
      .get();

    expect(stored.exists).toBe(true);
    expect(stored.data()).toEqual(result);
  });

  it('preserves the customer role after submission', async () => {
    await submitRetailerApplication(
      db,
      customerId,
      validApplication
    );

    const user = await db
      .collection('users')
      .doc(customerId)
      .get();

    expect(user.data()?.role).toBe('customer');
  });

  it('prevents duplicate applications', async () => {
    await submitRetailerApplication(
      db,
      customerId,
      validApplication
    );

    await expect(
      submitRetailerApplication(
        db,
        customerId,
        validApplication
      )
    ).rejects.toMatchObject({
      status: 409,
    });
  });

  it('prevents simultaneous duplicate submissions', async () => {
    const results = await Promise.allSettled([
      submitRetailerApplication(
        db,
        customerId,
        validApplication
      ),
      submitRetailerApplication(
        db,
        customerId,
        validApplication
      ),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled')
    ).toHaveLength(1);

    expect(
      results.filter((result) => result.status === 'rejected')
    ).toHaveLength(1);

    const rejected = results.find(
      (result) => result.status === 'rejected'
    );

    expect(rejected).toMatchObject({
      status: 'rejected',
      reason: {
        status: 409,
      },
    });
  });

  it('rejects applications from existing retailers', async () => {
    await expect(
      submitRetailerApplication(
        db,
        retailerId,
        validApplication
      )
    ).rejects.toMatchObject({
      status: 403,
    });
  });

  it('rejects applications from administrators', async () => {
    await expect(
      submitRetailerApplication(
        db,
        adminId,
        validApplication
      )
    ).rejects.toMatchObject({
      status: 403,
    });
  });

  it('rejects missing user profiles', async () => {
    await expect(
      submitRetailerApplication(
        db,
        missingId,
        validApplication
      )
    ).rejects.toMatchObject({
      status: 404,
    });
  });

  it('rejects mismatched user identities', async () => {
    await expect(
      submitRetailerApplication(
        db,
        invalidProfileId,
        validApplication
      )
    ).rejects.toMatchObject({
      status: 403,
    });
  });

  it('rejects invalid business data without writing an application', async () => {
    await expect(
      submitRetailerApplication(db, customerId, {
        ...validApplication,
        businessEmail: 'invalid-email',
      })
    ).rejects.toMatchObject({
      status: 400,
    });

    const stored = await db
      .collection('retailer_applications')
      .doc(customerId)
      .get();

    expect(stored.exists).toBe(false);
  });

  it('rejects unauthorized application status fields', async () => {
    await expect(
      submitRetailerApplication(db, customerId, {
        ...validApplication,
        status: 'approved',
      })
    ).rejects.toMatchObject({
      status: 400,
    });

    const stored = await db
      .collection('retailer_applications')
      .doc(customerId)
      .get();

    expect(stored.exists).toBe(false);
  });

  it('retrieves an existing retailer application', async () => {
    const submitted = await submitRetailerApplication(
      db,
      customerId,
      validApplication
    );

    const retrieved = await getRetailerApplication(
      db,
      customerId
    );

    expect(retrieved).toEqual(submitted);
  });

  it('returns null when no application exists', async () => {
    expect(
      await getRetailerApplication(db, customerId)
    ).toBeNull();
  });

  it('rejects application ownership mismatches', async () => {
    await db
      .collection('retailer_applications')
      .doc(customerId)
      .set({
        id: customerId,
        userId: 'different-user',
        status: 'pending',
      });

    await expect(
      getRetailerApplication(db, customerId)
    ).rejects.toMatchObject({
      status: 500,
    });
  });

  it('rejects invalid user document identifiers', async () => {
    await expect(
      getRetailerApplication(db, 'invalid/user/id')
    ).rejects.toMatchObject({
      status: 400,
    });
  });
});