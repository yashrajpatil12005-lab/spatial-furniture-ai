import { NextRequest, NextResponse } from 'next/server';

import { requireAdmin } from '@/lib/firebase/serverAuth';

import {
  isEmulatorMode,
  assertServerEmulatorConfiguration,
} from '@/lib/environment/server';

import {
  isExternalIntegrationAllowed,
} from '@/lib/environment/integrations';

import {
  isFirebaseStorageAllowed,
} from '@/lib/environment/client';

import { getGeminiApiKey } from '@/lib/ai/geminiClient';
import { getMailerConfigStatus } from '@/lib/email/mailer';

function configurationStatus(
  enabled: boolean,
  configured: boolean
): string {
  if (!enabled) {
    return 'Disabled';
  }

  return configured
    ? 'Configured'
    : 'Not configured';
}

export async function GET(req: NextRequest) {
  const authResult = await requireAdmin(req);

  if (!authResult.authorized) {
    return authResult.response;
  }

  const emulatorMode = isEmulatorMode();

  const firebaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()
  );

  let firebaseStatus = firebaseConfigured
    ? 'Configured'
    : 'Not configured';

  let firestoreStatus = firebaseConfigured
    ? 'Connection not verified'
    : 'Not configured';

  if (emulatorMode) {
    try {
      assertServerEmulatorConfiguration();

      firebaseStatus = 'Local emulator';
      firestoreStatus = 'Local emulator';
    } catch {
      firebaseStatus = 'Invalid configuration';
      firestoreStatus = 'Invalid configuration';
    }
  }

  return NextResponse.json({
    environment: emulatorMode
      ? 'emulator'
      : 'production',

    firebase: firebaseStatus,

    firestore: firestoreStatus,

    gemini: configurationStatus(
      isExternalIntegrationAllowed('gemini'),
      Boolean(getGeminiApiKey())
    ),

    supabaseStorage: configurationStatus(
      isExternalIntegrationAllowed('supabase-storage'),
      Boolean(
        process.env.SUPABASE_URL?.trim() &&
        process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
      )
    ),

    firebaseStorage: configurationStatus(
      !emulatorMode && isFirebaseStorageAllowed(),
      firebaseConfigured &&
        Boolean(
          process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim()
        )
    ),

    smtpEmail: configurationStatus(
      isExternalIntegrationAllowed('smtp-email'),
      getMailerConfigStatus().isConfigured
    ),

    spatialComputing: 'In Development',
  });
}