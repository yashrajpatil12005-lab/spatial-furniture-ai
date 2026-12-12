import type { Firestore } from 'firebase-admin/firestore';

import { requireRetailerApiIdentity } from './api-runtime';
import { RetailerServiceError } from './service';

export async function requireRetailerAdminRole(
  db: Firestore,
  uid: string
): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    throw new RetailerServiceError(
      'Invalid authenticated identity.',
      401
    );
  }

  const snapshot = await db
    .collection('users')
    .doc(uid)
    .get();

  const profile = snapshot.data();

  if (
    !snapshot.exists ||
    profile?.uid !== uid ||
    profile?.role !== 'admin'
  ) {
    throw new RetailerServiceError(
      'Administrator privileges required.',
      403
    );
  }
}

export async function requireRetailerAdmin(
  request: Request
) {
  const context = await requireRetailerApiIdentity(request);

  await requireRetailerAdminRole(
    context.db,
    context.identity.uid
  );

  return context;
}