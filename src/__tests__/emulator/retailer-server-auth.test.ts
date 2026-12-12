import { describe, it, expect, vi } from 'vitest';

import type {
  Auth,
  DecodedIdToken,
} from 'firebase-admin/auth';

import {
  verifyRetailerIdentity,
} from '@/lib/retailers/server-auth';

const validToken = {
  uid: 'verified-customer',
  email: 'customer@example.com',
  email_verified: true,
} as DecodedIdToken;

function createAuth(
  token: DecodedIdToken = validToken
) {
  return {
    verifyIdToken: vi
      .fn<Auth['verifyIdToken']>()
      .mockResolvedValue(token),
  };
}

function createRequest(authorization?: string) {
  return new Request(
    'http://localhost/api/retailer/application',
    {
      headers: authorization
        ? { Authorization: authorization }
        : {},
    }
  );
}

describe('Retailer server authentication', () => {
  it('accepts a verified Firebase identity', async () => {
    const auth = createAuth();

    const result = await verifyRetailerIdentity(
      createRequest('Bearer demo-token'),
      auth
    );

    expect(result).toEqual({
      uid: 'verified-customer',
      email: 'customer@example.com',
      emailVerified: true,
    });

    expect(auth.verifyIdToken).toHaveBeenCalledWith(
      'demo-token',
      true
    );
  });

  it('rejects missing authorization', async () => {
    const auth = createAuth();

    await expect(
      verifyRetailerIdentity(createRequest(), auth)
    ).rejects.toMatchObject({ status: 401 });

    expect(auth.verifyIdToken).not.toHaveBeenCalled();
  });

  it.each([
    'Basic demo-token',
    'Bearer',
    'Bearer token extra',
    'InvalidToken',
  ])('rejects malformed authorization %s', async (header) => {
    const auth = createAuth();

    await expect(
      verifyRetailerIdentity(
        createRequest(header),
        auth
      )
    ).rejects.toMatchObject({ status: 401 });

    expect(auth.verifyIdToken).not.toHaveBeenCalled();
  });

  it.each([
    'auth/invalid-id-token',
    'auth/id-token-expired',
    'auth/id-token-revoked',
    'auth/user-disabled',
  ])('rejects Firebase verification failure %s', async (code) => {
    const auth = createAuth();

    auth.verifyIdToken.mockRejectedValue(
      Object.assign(new Error('Token rejected'), {
        code,
      })
    );

    await expect(
      verifyRetailerIdentity(
        createRequest('Bearer demo-token'),
        auth
      )
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects unverified email addresses', async () => {
    const auth = createAuth({
      ...validToken,
      email_verified: false,
    });

    await expect(
      verifyRetailerIdentity(
        createRequest('Bearer demo-token'),
        auth
      )
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects missing email addresses', async () => {
    const auth = createAuth({
      ...validToken,
      email: undefined,
    });

    await expect(
      verifyRetailerIdentity(
        createRequest('Bearer demo-token'),
        auth
      )
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects invalid authenticated user identifiers', async () => {
    const auth = createAuth({
      ...validToken,
      uid: 'invalid/user/id',
    });

    await expect(
      verifyRetailerIdentity(
        createRequest('Bearer demo-token'),
        auth
      )
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects oversized authentication tokens', async () => {
    const auth = createAuth();

    await expect(
      verifyRetailerIdentity(
        createRequest('Bearer ' + 'x'.repeat(8193)),
        auth
      )
    ).rejects.toMatchObject({ status: 401 });

    expect(auth.verifyIdToken).not.toHaveBeenCalled();
  });

  it('does not trust client-supplied identity headers', async () => {
    const auth = createAuth();

    const request = new Request(
      'http://localhost/api/retailer/application',
      {
        headers: {
          Authorization: 'Bearer demo-token',
          'X-User-Id': 'administrator',
          'X-Role': 'admin',
        },
      }
    );

    const result = await verifyRetailerIdentity(
      request,
      auth
    );

    expect(result.uid).toBe('verified-customer');
    expect(result).not.toHaveProperty('role');
  });
});