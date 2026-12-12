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
  reviewRetailerApplication,
  getRetailerApplication,
} from '@/lib/retailers/service';

const adminId = 'review-admin';
const customerId = 'review-customer';
const otherId = 'review-other';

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

beforeAll(() => {
  db = getTestFirestore();
});

beforeEach(async () => {
  await db
    .collection('retailer_applications')
    .doc(customerId)
    .delete();

  await Promise.all([
    db.collection('users').doc(adminId).set({
      uid: adminId,
      role: 'admin',
    }),

    db.collection('users').doc(customerId).set({
      uid: customerId,
      role: 'customer',
    }),

    db.collection('users').doc(otherId).set({
      uid: otherId,
      role: 'customer',
    }),
  ]);

  await submitRetailerApplication(
    db,
    customerId,
    validApplication
  );
});

afterAll(async () => {
  await closeTestFirestore();
});

async function getRole(uid: string) {
  const snapshot = await db.collection('users').doc(uid).get();
  return snapshot.data()?.role;
}

describe('Administrator retailer review transactions', () => {
  it('approves an application and promotes the customer', async () => {
    const result = await reviewRetailerApplication(
      db,
      adminId,
      customerId,
      { action: 'approve' }
    );

    expect(result.status).toBe('approved');
    expect(result.reviewedBy).toBe(adminId);
    expect(result.reviewedAt).not.toBeNull();

    expect(await getRole(customerId)).toBe('retailer');

    expect(
      await getRetailerApplication(db, customerId)
    ).toEqual(result);
  });

  it('rejects an application without granting retailer access', async () => {
    const result = await reviewRetailerApplication(
      db,
      adminId,
      customerId,
      {
        action: 'reject',
        reason: 'Business documents are incomplete.',
      }
    );

    expect(result.status).toBe('rejected');
    expect(result.rejectionReason).toBe(
      'Business documents are incomplete.'
    );

    expect(await getRole(customerId)).toBe('customer');
  });

  it('suspends an approved retailer and removes retailer privileges', async () => {
    await reviewRetailerApplication(
      db,
      adminId,
      customerId,
      { action: 'approve' }
    );

    const result = await reviewRetailerApplication(
      db,
      adminId,
      customerId,
      {
        action: 'suspend',
        reason: 'Business verification requires review.',
      }
    );

    expect(result.status).toBe('suspended');
    expect(await getRole(customerId)).toBe('customer');
  });

  it('blocks non-administrator reviews', async () => {
    await expect(
      reviewRetailerApplication(
        db,
        otherId,
        customerId,
        { action: 'approve' }
      )
    ).rejects.toMatchObject({ status: 403 });

    expect(await getRole(customerId)).toBe('customer');

    expect(
      (await getRetailerApplication(db, customerId))?.status
    ).toBe('pending');
  });

  it('blocks self-review', async () => {
    await expect(
      reviewRetailerApplication(
        db,
        adminId,
        adminId,
        { action: 'approve' }
      )
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects duplicate approval', async () => {
    await reviewRetailerApplication(
      db,
      adminId,
      customerId,
      { action: 'approve' }
    );

    await expect(
      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        { action: 'approve' }
      )
    ).rejects.toMatchObject({ status: 409 });
  });

  it('blocks suspension of a pending application', async () => {
    await expect(
      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        {
          action: 'suspend',
          reason: 'Invalid suspension attempt.',
        }
      )
    ).rejects.toMatchObject({ status: 409 });
  });

  it('requires a rejection reason', async () => {
    await expect(
      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        { action: 'reject' }
      )
    ).rejects.toMatchObject({ status: 400 });
  });

  it('blocks unauthorized review fields', async () => {
    await expect(
      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        {
          action: 'approve',
          role: 'admin',
        }
      )
    ).rejects.toMatchObject({ status: 400 });
  });

  it('blocks changes to an applicant with an inconsistent role', async () => {
    await db.collection('users').doc(customerId).update({
      role: 'admin',
    });

    await expect(
      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        { action: 'approve' }
      )
    ).rejects.toMatchObject({ status: 409 });

    expect(await getRole(customerId)).toBe('admin');

    expect(
      (await getRetailerApplication(db, customerId))?.status
    ).toBe('pending');
  });

  it('prevents simultaneous conflicting administrator decisions', async () => {
    const results = await Promise.allSettled([
      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        { action: 'approve' }
      ),

      reviewRetailerApplication(
        db,
        adminId,
        customerId,
        {
          action: 'reject',
          reason: 'Business documents are incomplete.',
        }
      ),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled')
    ).toHaveLength(1);

    expect(
      results.find((result) => result.status === 'rejected')
    ).toMatchObject({
      status: 'rejected',
      reason: { status: 409 },
    });

    const application = await getRetailerApplication(
      db,
      customerId
    );

    expect(['approved', 'rejected']).toContain(
      application?.status
    );

    expect(await getRole(customerId)).toBe(
      application?.status === 'approved'
        ? 'retailer'
        : 'customer'
    );
  });
});