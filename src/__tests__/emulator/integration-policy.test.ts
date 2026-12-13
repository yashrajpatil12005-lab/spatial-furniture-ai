import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import {
  isExternalIntegrationAllowed,
  requireExternalIntegration,
  ExternalIntegrationDisabledError,
  type ExternalIntegration,
} from '@/lib/environment/integrations';

const integrations: ExternalIntegration[] = [
  'gemini',
  'supabase-storage',
  'firebase-storage',
  'smtp-email',
];

beforeEach(() => {
  vi.stubEnv('SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('NEXT_PUBLIC_SPATIAL_APP_MODE', 'emulator');
  vi.stubEnv('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080');
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');

  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'true');
  vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'true');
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

describe('External integration protection', () => {
  it.each(integrations)(
    'disables %s in emulator mode',
    (integration) => {
      expect(
        isExternalIntegrationAllowed(integration)
      ).toBe(false);
    }
  );

  it.each(integrations)(
    'blocks execution of %s in emulator mode',
    (integration) => {
      expect(
        () => requireExternalIntegration(integration)
      ).toThrow(ExternalIntegrationDisabledError);
    }
  );

  it.each(integrations)(
    'preserves %s outside emulator mode when enabled',
    (integration) => {
      useCloudConfiguration();

      expect(
        isExternalIntegrationAllowed(integration)
      ).toBe(true);
    }
  );

  it('honors the AI disable switch', () => {
    useCloudConfiguration();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_AI', 'false');

    expect(
      isExternalIntegrationAllowed('gemini')
    ).toBe(false);
  });

  it('honors the Supabase Storage disable switch', () => {
    useCloudConfiguration();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'false');

    expect(
      isExternalIntegrationAllowed('supabase-storage')
    ).toBe(false);
  });

  it('honors the Firebase Storage disable switch', () => {
    useCloudConfiguration();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_STORAGE', 'false');

    expect(
      isExternalIntegrationAllowed('firebase-storage')
    ).toBe(false);
  });

  it('honors the SMTP email disable switch', () => {
    useCloudConfiguration();

    vi.stubEnv('SPATIAL_ENABLE_EXTERNAL_EMAIL', 'false');

    expect(
      isExternalIntegrationAllowed('smtp-email')
    ).toBe(false);
  });

  it('returns a service unavailable error', () => {
    try {
      requireExternalIntegration('gemini');

      throw new Error('Expected integration to be blocked.');
    } catch (error) {
      expect(error).toBeInstanceOf(
        ExternalIntegrationDisabledError
      );

      expect(error).toMatchObject({
        status: 503,
        integration: 'gemini',
      });
    }
  });

  it('blocks external integrations with partial emulator configuration', () => {
    useCloudConfiguration();

    vi.stubEnv(
      'FIRESTORE_EMULATOR_HOST',
      '127.0.0.1:8080'
    );

    expect(
      isExternalIntegrationAllowed('gemini')
    ).toBe(false);
  });
});