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
  requireAdmin: vi.fn(),
  geminiConstructor: vi.fn(),
  createTransport: vi.fn(),
}));

vi.mock('@/lib/firebase/serverAuth', () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    constructor() {
      mocks.geminiConstructor();
      throw new Error('Unexpected AI initialization');
    }
  },
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: mocks.createTransport,
  },
}));

import { GET } from '@/app/api/admin/integrations/route';

beforeEach(() => {
  vi.resetAllMocks();

  mocks.requireAdmin.mockResolvedValue({
    authorized: true,
  });

  vi.stubEnv('SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'emulator');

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

  vi.stubEnv(
    'FIRESTORE_EMULATOR_HOST',
    '127.0.0.1:8080'
  );

  vi.stubEnv(
    'FIREBASE_AUTH_EMULATOR_HOST',
    '127.0.0.1:9099'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST',
    '127.0.0.1:9099'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST',
    '127.0.0.1:8080'
  );

  vi.stubEnv('VERCEL', undefined);

  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'true');

  vi.stubEnv(
    'NEXT_PUBLIC_SPATIAL_ENABLE_EXTERNAL_STORAGE',
    'true'
  );

  vi.stubEnv('GEMINI_API_KEY', 'dummy-key');
  vi.stubEnv('SUPABASE_URL', 'https://example.invalid');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'dummy-key');
  vi.stubEnv('SMTP_USER', 'sender@example.invalid');
  vi.stubEnv('SMTP_PASS', 'dummy-password');

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'demo-spatial-furniture-ai.appspot.com'
  );

  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(
      new Error('Unexpected network request')
    )
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function cloudMode() {
  vi.stubEnv('SPATIAL_APP_MODE', 'production');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'production');

  vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined);
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined);

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST',
    undefined
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST',
    undefined
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'test-cloud-project'
  );

  vi.stubEnv('FIREBASE_PROJECT_ID', 'test-cloud-project');

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'dummy-cloud-key'
  );

  vi.stubEnv(
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'test-cloud-project.appspot.com'
  );
}

function request() {
  return new NextRequest(
    'http://localhost:3000/api/admin/integrations',
    {
      headers: {
        Authorization: 'Bearer dummy-test-token',
      },
    }
  );
}

describe('Administrative integration diagnostics', () => {
  it('reports local emulators and disabled external integrations', async () => {
    const response = await GET(request());

    expect(response.status).toBe(200);

    expect(await response.json()).toMatchObject({
      environment: 'emulator',
      firebase: 'Local emulator',
      firestore: 'Local emulator',
      gemini: 'Disabled',
      supabaseStorage: 'Disabled',
      firebaseStorage: 'Disabled',
      smtpEmail: 'Disabled',
    });
  });

  it('does not initialize external SDKs or make network requests', async () => {
    await GET(request());

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();

    expect(mocks.createTransport)
      .not.toHaveBeenCalled();

    expect(globalThis.fetch)
      .not.toHaveBeenCalled();
  });

  it('reports invalid emulator configuration accurately', async () => {
    vi.stubEnv(
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      'wrong-project'
    );

    const response = await GET(request());

    expect(await response.json()).toMatchObject({
      firebase: 'Invalid configuration',
      firestore: 'Invalid configuration',
      gemini: 'Disabled',
    });
  });

  it('reports configured cloud services without claiming connectivity', async () => {
    cloudMode();

    const response = await GET(request());

    expect(await response.json()).toMatchObject({
      environment: 'production',
      firebase: 'Configured',
      firestore: 'Connection not verified',
      gemini: 'Configured',
      supabaseStorage: 'Configured',
      firebaseStorage: 'Configured',
      smtpEmail: 'Configured',
    });

    expect(globalThis.fetch)
      .not.toHaveBeenCalled();
  });

  it('honors explicit external integration disable switches', async () => {
    cloudMode();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'false');
    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'false');
    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'false');

    vi.stubEnv(
      'NEXT_PUBLIC_SPATIAL_ENABLE_EXTERNAL_STORAGE',
      'false'
    );

    const response = await GET(request());

    expect(await response.json()).toMatchObject({
      gemini: 'Disabled',
      supabaseStorage: 'Disabled',
      firebaseStorage: 'Disabled',
      smtpEmail: 'Disabled',
    });
  });

  it('rejects unauthorized administrative access', async () => {
    mocks.requireAdmin.mockResolvedValue({
      authorized: false,
      response: NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      ),
    });

    const response = await GET(request());

    expect(response.status).toBe(403);

    expect(await response.json()).toEqual({
      error: 'Forbidden',
    });

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();

    expect(mocks.createTransport)
      .not.toHaveBeenCalled();
  });
});