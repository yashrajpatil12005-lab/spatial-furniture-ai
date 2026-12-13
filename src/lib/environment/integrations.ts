import { isEmulatorMode } from './server';

export type ExternalIntegration =
  | 'gemini'
  | 'supabase-storage'
  | 'firebase-storage'
  | 'smtp-email';

export class ExternalIntegrationDisabledError extends Error {
  public readonly status = 503;

  constructor(
    public readonly integration: ExternalIntegration
  ) {
    super(
      `${integration} is disabled in the local emulator environment.`
    );

    this.name = 'ExternalIntegrationDisabledError';
  }
}

export function isExternalIntegrationAllowed(
  integration: ExternalIntegration
): boolean {
  if (isEmulatorMode()) {
    return false;
  }

  switch (integration) {
    case 'gemini':
      return process.env.SPATIAL_ENABLE_EXTERNAL_AI !== 'false';

    case 'supabase-storage':
    case 'firebase-storage':
      return process.env.SPATIAL_ENABLE_EXTERNAL_STORAGE !== 'false';

    case 'smtp-email':
      return process.env.SPATIAL_ENABLE_EXTERNAL_EMAIL !== 'false';

    default:
      return false;
  }
}

export function requireExternalIntegration(
  integration: ExternalIntegration
): void {
  if (!isExternalIntegrationAllowed(integration)) {
    throw new ExternalIntegrationDisabledError(
      integration
    );
  }
}