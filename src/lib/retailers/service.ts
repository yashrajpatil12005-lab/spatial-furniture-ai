import {
  resolveRetailerTransition,
  isRetailerReviewAction,
} from './workflow';

import type { Firestore } from 'firebase-admin/firestore';
import type { RetailerApplication } from './types';
import { validateRetailerApplication } from './validation';

export class RetailerServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly errors?: Record<string, string>
  ) {
    super(message);
    this.name = 'RetailerServiceError';
  }
}

function validateUserId(uid: string): void {
  if (
    typeof uid !== 'string' ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(uid)
  ) {
    throw new RetailerServiceError(
      'Invalid user identity.',
      400
    );
  }
}

export async function submitRetailerApplication(
  db: Firestore,
  uid: string,
  input: unknown
): Promise<RetailerApplication> {
  validateUserId(uid);

  const validation = validateRetailerApplication(input);

  if (!validation.valid) {
    throw new RetailerServiceError(
      'Invalid retailer application.',
      400,
      validation.errors
    );
  }

  const userRef = db.collection('users').doc(uid);
  const applicationRef = db
    .collection('retailer_applications')
    .doc(uid);

  return db.runTransaction(async (transaction) => {
    const userSnapshot = await transaction.get(userRef);
    const applicationSnapshot = await transaction.get(applicationRef);

    if (!userSnapshot.exists) {
      throw new RetailerServiceError(
        'User profile not found.',
        404
      );
    }

    const userData = userSnapshot.data();

    if (
      userData?.uid !== uid ||
      userData?.role !== 'customer'
    ) {
      throw new RetailerServiceError(
        'Only eligible customers can submit retailer applications.',
        403
      );
    }

    if (applicationSnapshot.exists) {
      throw new RetailerServiceError(
        'A retailer application already exists.',
        409
      );
    }

    const now = new Date().toISOString();

    const application: RetailerApplication = {
      ...validation.data,
      id: uid,
      userId: uid,
      status: 'pending',
      submittedAt: now,
      updatedAt: now,
      reviewedAt: null,
      reviewedBy: null,
      rejectionReason: null,
    };

    transaction.create(applicationRef, application);

    return application;
  });
}

export async function getRetailerApplication(
  db: Firestore,
  uid: string
): Promise<RetailerApplication | null> {
  validateUserId(uid);

  const snapshot = await db
    .collection('retailer_applications')
    .doc(uid)
    .get();

  if (!snapshot.exists) {
    return null;
  }

  const data = snapshot.data();

  if (data?.userId !== uid || data?.id !== uid) {
    throw new RetailerServiceError(
      'Application ownership could not be verified.',
      500
    );
  }

  return data as RetailerApplication;
}

export async function reviewRetailerApplication(
  db: Firestore,
  adminUid: string,
  applicantUid: string,
  input: unknown
): Promise<RetailerApplication> {
  validateUserId(adminUid);
  validateUserId(applicantUid);

  if (adminUid === applicantUid) {
    throw new RetailerServiceError(
      'Administrators cannot review their own applications.',
      403
    );
  }

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new RetailerServiceError('Invalid review data.', 400);
  }

  const body = input as Record<string, unknown>;

  if (
    Object.keys(body).some(
      (key) => key !== 'action' && key !== 'reason'
    )
  ) {
    throw new RetailerServiceError(
      'Unexpected review fields.',
      400
    );
  }

  const action = body.action;

  if (!isRetailerReviewAction(action)) {
    throw new RetailerServiceError(
      'Invalid review action.',
      400
    );
  }

  if (
    body.reason !== undefined &&
    typeof body.reason !== 'string'
  ) {
    throw new RetailerServiceError(
      'Invalid review reason.',
      400
    );
  }

  const reason =
    typeof body.reason === 'string'
      ? body.reason.trim()
      : '';

  if (
    action !== 'approve' &&
    (reason.length < 5 || reason.length > 500)
  ) {
    throw new RetailerServiceError(
      'Provide a review reason containing 5 to 500 characters.',
      400
    );
  }

  if (action === 'approve' && reason) {
    throw new RetailerServiceError(
      'Approval does not require a rejection reason.',
      400
    );
  }

  const adminRef = db.collection('users').doc(adminUid);
  const userRef = db.collection('users').doc(applicantUid);

  const applicationRef = db
    .collection('retailer_applications')
    .doc(applicantUid);

  return db.runTransaction(async (transaction) => {
    const adminSnapshot = await transaction.get(adminRef);

    if (
      !adminSnapshot.exists ||
      adminSnapshot.data()?.uid !== adminUid ||
      adminSnapshot.data()?.role !== 'admin'
    ) {
      throw new RetailerServiceError(
        'Administrator privileges required.',
        403
      );
    }

    const userSnapshot = await transaction.get(userRef);

    const applicationSnapshot =
      await transaction.get(applicationRef);

    if (!userSnapshot.exists || !applicationSnapshot.exists) {
      throw new RetailerServiceError(
        'User or retailer application not found.',
        404
      );
    }

    const userData = userSnapshot.data();
    const application = applicationSnapshot.data() as RetailerApplication;

    if (
      userData?.uid !== applicantUid ||
      application.id !== applicantUid ||
      application.userId !== applicantUid
    ) {
      throw new RetailerServiceError(
        'Application identity mismatch.',
        409
      );
    }

    const transition = resolveRetailerTransition(
      application.status,
      action
    );

    if (!transition) {
      throw new RetailerServiceError(
        'Application status does not permit this action.',
        409
      );
    }

    const expectedRole =
      action === 'suspend' ? 'retailer' : 'customer';

    if (userData?.role !== expectedRole) {
      throw new RetailerServiceError(
        'User role is inconsistent with the application status.',
        409
      );
    }

    const now = new Date().toISOString();

    const updatedApplication: RetailerApplication = {
      ...application,
      status: transition.status,
      updatedAt: now,
      reviewedAt: now,
      reviewedBy: adminUid,
      rejectionReason: action === 'approve' ? null : reason,
    };

    transaction.update(applicationRef, {
      status: updatedApplication.status,
      updatedAt: updatedApplication.updatedAt,
      reviewedAt: updatedApplication.reviewedAt,
      reviewedBy: updatedApplication.reviewedBy,
      rejectionReason: updatedApplication.rejectionReason,
    });

    transaction.update(userRef, {
      role: transition.role,
      updatedAt: now,
    });

    return updatedApplication;
  });
}