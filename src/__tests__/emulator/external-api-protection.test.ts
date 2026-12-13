import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  requireRole: vi.fn(),
  requireAdmin: vi.fn(),
  verifyAuthToken: vi.fn(),

  fetchProducts: vi.fn(),
  generateRoomConcept: vi.fn(),

  geminiConstructor: vi.fn(),
  supabaseCreateClient: vi.fn(),

  getAdminAuth: vi.fn(),
  isFirebaseAdminReady: vi.fn(),
  getAdminConfigStatus: vi.fn(),

  sendCustomEmail: vi.fn(),
  getMailerConfigStatus: vi.fn(),

  reserveResendSlot: vi.fn(),
  commitResendSlot: vi.fn(),
  releaseResendSlot: vi.fn(),
}));

vi.mock('@/lib/firebase/serverAuth', () => ({
  requireAuth: mocks.requireAuth,
  requireRole: mocks.requireRole,
  requireAdmin: mocks.requireAdmin,
  verifyAuthToken: mocks.verifyAuthToken,
}));

vi.mock('@/lib/firebase/serverDb', () => ({
  fetchProductsFromServer: mocks.fetchProducts,
}));

vi.mock('@/lib/ai/gemini', () => ({
  generateRoomVisualizationConcept:
    mocks.generateRoomConcept,
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    constructor(options: unknown) {
      mocks.geminiConstructor(options);
      throw new Error('Unexpected Gemini initialization');
    }
  },
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: mocks.supabaseCreateClient,
}));

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: mocks.getAdminAuth,
  isFirebaseAdminReady: mocks.isFirebaseAdminReady,
  getAdminConfigStatus: mocks.getAdminConfigStatus,
}));

vi.mock('@/lib/email/mailer', () => ({
  sendCustomVerificationEmail: mocks.sendCustomEmail,
  getMailerConfigStatus: mocks.getMailerConfigStatus,
}));

vi.mock('@/lib/firebase/firestoreRateLimiter', () => ({
  reserveResendSlot: mocks.reserveResendSlot,
  commitResendSlot: mocks.commitResendSlot,
  releaseResendSlot: mocks.releaseResendSlot,
}));

import {
  POST as visualizeRoom,
} from '@/app/api/ai/visualize/route';

import {
  POST as recommendFurniture,
} from '@/app/api/ai/recommend/route';

import {
  POST as generateVisualization,
} from '@/app/api/ai/generate-visualization/route';

import {
  POST as getSignedUrls,
} from '@/app/api/room-scans/signed-urls/route';

import {
  POST as sendVerification,
} from '@/app/api/auth/send-verification/route';

const authorizedUser = {
  authorized: true,
  token: 'dummy-local-token',
  user: {
    uid: 'test-customer',
    email: 'customer@example.invalid',
    emailVerified: true,
  },
};

const authorizedAdmin = {
  ...authorizedUser,
  user: {
    uid: 'test-admin',
    email: 'admin@example.invalid',
    emailVerified: true,
    role: 'admin',
  },
};

const products = [
  {
    id: 'product-1',
    name: 'Modern Sofa',
    price: 15000,
    stock: 5,
    style: 'Modern',
  },
  {
    id: 'product-2',
    name: 'Modern Chair',
    price: 5000,
    stock: 3,
    style: 'Modern',
  },
  {
    id: 'product-3',
    name: 'Unavailable Table',
    price: 8000,
    stock: 0,
    style: 'Modern',
  },
];

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubEnv('SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'emulator');

  vi.stubEnv(
    'FIRESTORE_EMULATOR_HOST',
    '127.0.0.1:8080'
  );

  vi.stubEnv(
    'FIREBASE_AUTH_EMULATOR_HOST',
    '127.0.0.1:9099'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'demo-spatial-furniture-ai'
  );

  vi.stubEnv(
    'FIREBASE_PROJECT_ID',
    'demo-spatial-furniture-ai'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'demo-api-key'
  );

  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'true');

  vi.stubEnv('GEMINI_API_KEY', 'dummy-gemini-key');
  vi.stubEnv('SUPABASE_URL', 'https://example.invalid');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'dummy-key');

  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(
      new Error('Unexpected network request')
    )
  );

  mocks.requireAuth.mockResolvedValue(authorizedUser);
  mocks.requireRole.mockResolvedValue(authorizedAdmin);
  mocks.requireAdmin.mockResolvedValue(authorizedAdmin);

  mocks.fetchProducts.mockResolvedValue(products);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function jsonRequest(path: string, body: object) {
  return new NextRequest(
    `http://localhost:3000${path}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer dummy-local-token',
      },
      body: JSON.stringify(body),
    }
  );
}

function roomRequest(consent: boolean) {
  const form = new FormData();

  form.append(
    'image',
    new File(
      ['dummy-room-image'],
      'room.jpg',
      { type: 'image/jpeg' }
    )
  );

  form.append(
    'product',
    JSON.stringify(products[0])
  );

  form.append(
    'customization',
    JSON.stringify({})
  );

  form.append(
    'sharingConsent',
    String(consent)
  );

  return new NextRequest(
    'http://localhost:3000/api/ai/visualize',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer dummy-local-token',
      },
      body: form,
    }
  );
}

describe('Room visualization API protection', () => {
  it('blocks room analysis before AI or storage operations', async () => {
    const response = await visualizeRoom(
      roomRequest(true)
    );

    const result = await response.json();

    expect(response.status).toBe(503);
    expect(result.success).toBe(false);
    expect(result.imageGenerated).toBe(false);

    expect(mocks.generateRoomConcept)
      .not.toHaveBeenCalled();

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();

    expect(globalThis.fetch)
      .not.toHaveBeenCalled();
  });

  it('preserves room photo consent enforcement', async () => {
    const response = await visualizeRoom(
      roomRequest(false)
    );

    expect(response.status).toBe(403);

    expect(mocks.generateRoomConcept)
      .not.toHaveBeenCalled();

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });

  it('preserves authentication requirements', async () => {
    mocks.requireAuth.mockResolvedValue({
      authorized: false,
      status: 401,
      error: 'Authentication required',
    });

    const response = await visualizeRoom(
      roomRequest(true)
    );

    expect(response.status).toBe(401);

    expect(mocks.generateRoomConcept)
      .not.toHaveBeenCalled();

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });
});

describe('Recommendation API protection', () => {
  it('returns local fallback without initializing Gemini', async () => {
    const response = await recommendFurniture(
      jsonRequest('/api/ai/recommend', {
        preferences: {},
      })
    );

    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.success).toBe(true);
    expect(result.aiFailed).toBe(true);
    expect(result.recommendations).toEqual([]);

    expect(result.fallbackProducts)
      .toHaveLength(2);

    expect(result.fallbackProducts.map(
      (product: { id: string }) => product.id
    )).not.toContain('product-3');

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();

    expect(globalThis.fetch)
      .not.toHaveBeenCalled();
  });

  it('preserves local product price filtering', async () => {
    const response = await recommendFurniture(
      jsonRequest('/api/ai/recommend', {
        preferences: {
          maxPrice: 10000,
        },
      })
    );

    const result = await response.json();

    expect(response.status).toBe(200);

    expect(result.fallbackProducts)
      .toHaveLength(1);

    expect(result.fallbackProducts[0].id)
      .toBe('product-2');

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();
  });

  it('rejects unauthenticated recommendations', async () => {
    mocks.requireAuth.mockResolvedValue({
      authorized: false,
      response: NextResponse.json(
        { success: false },
        { status: 401 }
      ),
    });

    const response = await recommendFurniture(
      jsonRequest('/api/ai/recommend', {})
    );

    expect(response.status).toBe(401);

    expect(mocks.fetchProducts)
      .not.toHaveBeenCalled();

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();
  });
});

describe('AI image synthesis preview protection', () => {
  it('returns preview status without external AI calls', async () => {
    const response = await generateVisualization(
      jsonRequest(
        '/api/ai/generate-visualization',
        {}
      )
    );

    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.comingSoon).toBe(true);
    expect(result.success).toBe(false);

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();

    expect(globalThis.fetch)
      .not.toHaveBeenCalled();
  });
});

describe('Room scan signed URL protection', () => {
  const validPath =
    'test-customer/12345678-1234-1234-1234-123456789abc.jpg';

  it('blocks signed URL generation in emulator mode', async () => {
    const response = await getSignedUrls(
      jsonRequest('/api/room-scans/signed-urls', {
        paths: [validPath],
      })
    );

    const result = await response.json();

    expect(response.status).toBe(503);
    expect(result.success).toBe(false);

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });

  it('preserves administrator-only access', async () => {
    mocks.requireRole.mockResolvedValue({
      authorized: false,
      status: 403,
      error: 'Forbidden',
    });

    const response = await getSignedUrls(
      jsonRequest('/api/room-scans/signed-urls', {
        paths: [validPath],
      })
    );

    expect(response.status).toBe(403);

    expect(mocks.requireRole).toHaveBeenCalledWith(
      expect.anything(),
      ['admin']
    );

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });

  it('rejects malformed image paths before storage access', async () => {
    const response = await getSignedUrls(
      jsonRequest('/api/room-scans/signed-urls', {
        paths: ['invalid-image-path'],
      })
    );

    expect(response.status).toBe(400);

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });
});

describe('Email verification API protection', () => {
  it('blocks custom verification before authentication or dispatch', async () => {
    const response = await sendVerification(
      jsonRequest('/api/auth/send-verification', {})
    );

    const result = await response.json();

    expect(response.status).toBe(503);

    expect(result).toMatchObject({
      success: false,
      code: 'auth/external-email-disabled',
    });

    expect(mocks.getAdminAuth)
      .not.toHaveBeenCalled();

    expect(mocks.verifyAuthToken)
      .not.toHaveBeenCalled();

    expect(mocks.reserveResendSlot)
      .not.toHaveBeenCalled();

    expect(mocks.sendCustomEmail)
      .not.toHaveBeenCalled();

    expect(globalThis.fetch)
      .not.toHaveBeenCalled();
  });

  it('honors the explicit SMTP disable switch in cloud mode', async () => {
    vi.stubEnv('SPATIAL_APP_MODE', 'production');
    vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'production');

    vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined);
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined);

    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      'test-cloud-project'
    );

    vi.stubEnv(
      'FIREBASE_PROJECT_ID',
      'test-cloud-project'
    );

    vi.stubEnv(
      'SPATIAL_ENABLE_EXTERNAL_EMAIL',
      'false'
    );

    const response = await sendVerification(
      jsonRequest('/api/auth/send-verification', {})
    );

    expect(response.status).toBe(503);

    expect(mocks.sendCustomEmail)
      .not.toHaveBeenCalled();

    expect(mocks.reserveResendSlot)
      .not.toHaveBeenCalled();
  });
});