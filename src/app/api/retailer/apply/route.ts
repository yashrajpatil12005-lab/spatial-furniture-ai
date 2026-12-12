import {
  requireRetailerApiIdentity,
} from '@/lib/retailers/api-runtime';

import {
  readRetailerJson,
  retailerResponse,
  retailerErrorResponse,
} from '@/lib/retailers/api-utils';

import {
  submitRetailerApplication,
} from '@/lib/retailers/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const { db, identity } =
      await requireRetailerApiIdentity(request);

    const input = await readRetailerJson(request);

    const application = await submitRetailerApplication(
      db,
      identity.uid,
      input
    );

    return retailerResponse(
      {
        success: true,
        message: 'Retailer application submitted successfully.',
        application,
      },
      201
    );
  } catch (error) {
    return retailerErrorResponse(error);
  }
}