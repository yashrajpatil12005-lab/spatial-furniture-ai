import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

const mocks = vi.hoisted(() => ({
  geminiConstructor: vi.fn(),
  supabaseCreateClient: vi.fn(),
  smtpCreateTransport: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    constructor(options: unknown) {
      mocks.geminiConstructor(options);
    }
  },
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: mocks.supabaseCreateClient,
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: mocks.smtpCreateTransport,
  },
}));

import {
  createGenAIClient,
  GeminiServiceError,
} from '@/lib/ai/geminiClient';

import {
  getSupabaseAdmin,
} from '@/lib/supabase/server';

import {
  createMailTransporter,
  sendCustomVerificationEmail,
} from '@/lib/email/mailer';

import {
  ExternalIntegrationDisabledError,
} from '@/lib/environment/integrations';

beforeEach(() => {
  vi.clearAllMocks();

  vi.stubEnv('SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080');
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');

  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'true');

  vi.stubEnv('GEMINI_API_KEY', 'dummy-gemini-key');
  vi.stubEnv('SUPABASE_URL', 'https://example.invalid');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'dummy-service-key');

  vi.stubEnv('SMTP_HOST', 'smtp.example.invalid');
  vi.stubEnv('SMTP_PORT', '465');
  vi.stubEnv('SMTP_USER', 'sender@example.invalid');
  vi.stubEnv('SMTP_PASS', 'dummy-password');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function useCloudConfiguration() {
  vi.stubEnv('SPATIAL_APP_MODE', 'production');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'production');
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined);
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined);
}

describe('Gemini SDK environment protection', () => {
  it('blocks Gemini SDK initialization in emulator mode', () => {
    expect(() => createGenAIClient())
      .toThrow(GeminiServiceError);

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();
  });

  it('blocks Gemini before reading missing API credentials', () => {
    vi.stubEnv('GEMINI_API_KEY', undefined);
    vi.stubEnv('GOOGLE_API_KEY', undefined);
    vi.stubEnv('GOOGLE_GENAI_API_KEY', undefined);

    try {
      createGenAIClient();
      throw new Error('Expected Gemini to be blocked.');
    } catch (error) {
      expect(error).toMatchObject({
        status: 503,
        code: 'EXTERNAL_AI_DISABLED',
      });
    }

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();
  });

  it('blocks Gemini when the AI switch is disabled', () => {
    useCloudConfiguration();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'false');

    expect(() => createGenAIClient())
      .toThrow(GeminiServiceError);

    expect(mocks.geminiConstructor)
      .not.toHaveBeenCalled();
  });

  it('allows mocked Gemini initialization when enabled', () => {
    useCloudConfiguration();

    createGenAIClient();

    expect(mocks.geminiConstructor)
      .toHaveBeenCalledTimes(1);

    expect(mocks.geminiConstructor)
      .toHaveBeenCalledWith({
        apiKey: 'dummy-gemini-key',
      });
  });
});

describe('Supabase SDK environment protection', () => {
  it('blocks Supabase initialization in emulator mode', () => {
    expect(() => getSupabaseAdmin())
      .toThrow(ExternalIntegrationDisabledError);

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });

  it('blocks Supabase before requiring credentials', () => {
    vi.stubEnv('SUPABASE_URL', undefined);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', undefined);

    expect(() => getSupabaseAdmin())
      .toThrow(ExternalIntegrationDisabledError);

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });

  it('honors the external storage disable switch', () => {
    useCloudConfiguration();

    vi.stubEnv(
      'SPATIAL_ENABLE_EXTERNAL_STORAGE',
      'false'
    );

    expect(() => getSupabaseAdmin())
      .toThrow(ExternalIntegrationDisabledError);

    expect(mocks.supabaseCreateClient)
      .not.toHaveBeenCalled();
  });

  it('allows mocked initialization and protects cached clients', () => {
    useCloudConfiguration();

    const fakeClient = { storage: {} };

    mocks.supabaseCreateClient.mockReturnValue(fakeClient);

    expect(getSupabaseAdmin()).toBe(fakeClient);
    expect(getSupabaseAdmin()).toBe(fakeClient);

    expect(mocks.supabaseCreateClient)
      .toHaveBeenCalledTimes(1);

    vi.stubEnv('SPATIAL_APP_MODE', 'emulator');
    vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'emulator');

    expect(() => getSupabaseAdmin())
      .toThrow(ExternalIntegrationDisabledError);

    expect(mocks.supabaseCreateClient)
      .toHaveBeenCalledTimes(1);
  });
});

describe('SMTP environment protection', () => {
  it('blocks SMTP transporter creation in emulator mode', () => {
    expect(() => createMailTransporter())
      .toThrow(ExternalIntegrationDisabledError);

    expect(mocks.smtpCreateTransport)
      .not.toHaveBeenCalled();
  });

  it('blocks real verification email dispatch in emulator mode', async () => {
    const result = await sendCustomVerificationEmail({
      to: 'customer@example.invalid',
      actionLink: 'https://example.invalid/verify',
    });

    expect(result.success).toBe(false);

    expect(result.error).toContain(
      'External email delivery is disabled'
    );

    expect(mocks.smtpCreateTransport)
      .not.toHaveBeenCalled();

    expect(mocks.sendMail)
      .not.toHaveBeenCalled();
  });

  it('honors the SMTP disable switch outside emulator mode', async () => {
    useCloudConfiguration();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'false');

    expect(() => createMailTransporter())
      .toThrow(ExternalIntegrationDisabledError);

    const result = await sendCustomVerificationEmail({
      to: 'customer@example.invalid',
      actionLink: 'https://example.invalid/verify',
    });

    expect(result.success).toBe(false);

    expect(mocks.smtpCreateTransport)
      .not.toHaveBeenCalled();
  });

  it('preserves mocked SMTP dispatch when enabled', async () => {
    useCloudConfiguration();

    mocks.sendMail.mockResolvedValue({
      messageId: 'mock-message-id',
    });

    mocks.smtpCreateTransport.mockReturnValue({
      sendMail: mocks.sendMail,
    });

    const result = await sendCustomVerificationEmail({
      to: 'customer@example.invalid',
      name: 'Test Customer',
      actionLink: 'https://example.invalid/verify',
    });

    expect(result.success).toBe(true);
    expect(result.messageId).toBe('mock-message-id');

    expect(mocks.smtpCreateTransport)
      .toHaveBeenCalledTimes(1);

    expect(mocks.sendMail)
      .toHaveBeenCalledTimes(1);
  });
});