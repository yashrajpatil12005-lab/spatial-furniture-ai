import type { Auth } from 'firebase-admin/auth';

import { RetailerServiceError } from './service';

export interface VerifiedRetailerIdentity {
  uid: string;
  email: string;
  emailVerified: true;
}

type TokenVerifier = Pick<Auth, 'verifyIdToken'>;

export async function verifyRetailerIdentity(
  request: Request,
  auth: TokenVerifier
): Promise<VerifiedRetailerIdentity> {
  const authorization = request.headers.get('authorization');

  if (!authorization) {
    throw new RetailerServiceError(
      'Authentication required.',
      401
    );
  }

  const match = /^Bearer ([^\s]+)$/i.exec(authorization);

  if (!match || match[1].length > 8192) {
    throw new RetailerServiceError(
      'Invalid authorization header.',
      401
    );
  }

  let decoded;

  try {
    decoded = await auth.verifyIdToken(match[1], true);
  } catch {
    throw new RetailerServiceError(
      'Invalid, expired or revoked authentication token.',
      401
    );
  }

  if (
    typeof decoded.uid !== 'string' ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(decoded.uid)
  ) {
    throw new RetailerServiceError(
      'Invalid authenticated identity.',
      401
    );
  }

  if (
    decoded.email_verified !== true ||
    typeof decoded.email !== 'string' ||
    !decoded.email.trim()
  ) {
    throw new RetailerServiceError(
      'Email verification required.',
      403
    );
  }

  return {
    uid: decoded.uid,
    email: decoded.email,
    emailVerified: true,
  };
}