import {
  FieldPath,
  type Firestore,
} from 'firebase-admin/firestore';

import type { RetailerApplication } from './types';

import { RetailerServiceError } from './service';

export async function listRetailerApplications(
  db: Firestore,
  adminUid: string,
  pageSize = 20,
  cursor?: string
) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(adminUid)) {
    throw new RetailerServiceError(
      'Invalid administrator identity.',
      401
    );
  }

  if (
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 50
  ) {
    throw new RetailerServiceError(
      'Page size must be between 1 and 50.',
      400
    );
  }

  if (
    cursor !== undefined &&
    !/^[A-Za-z0-9_-]{1,128}$/.test(cursor)
  ) {
    throw new RetailerServiceError(
      'Invalid pagination cursor.',
      400
    );
  }

  return db.runTransaction(async (transaction) => {
    const adminSnapshot = await transaction.get(
      db.collection('users').doc(adminUid)
    );

    const admin = adminSnapshot.data();

    if (
      !adminSnapshot.exists ||
      admin?.uid !== adminUid ||
      admin?.role !== 'admin'
    ) {
      throw new RetailerServiceError(
        'Administrator privileges required.',
        403
      );
    }

    let query = db
      .collection('retailer_applications')
      .orderBy(FieldPath.documentId())
      .limit(pageSize + 1);

    if (cursor) {
      query = query.startAfter(cursor);
    }

    const snapshot = await transaction.get(query);

    const hasMore = snapshot.docs.length > pageSize;

    const documents = snapshot.docs.slice(0, pageSize);

    const applications = documents.map((document) => {
      const data = document.data();

      if (
        data.id !== document.id ||
        data.userId !== document.id
      ) {
        throw new RetailerServiceError(
          'Application identity mismatch.',
          500
        );
      }

      return data as RetailerApplication;
    });

    return {
      applications,
      pagination: {
        pageSize,
        returned: applications.length,
        hasMore,
        nextCursor: hasMore
          ? documents[documents.length - 1].id
          : null,
      },
    };
  });
}