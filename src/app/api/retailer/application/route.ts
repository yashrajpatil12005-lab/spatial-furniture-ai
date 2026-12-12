import {
  requireRetailerApiIdentity,
} from '@/lib/retailers/api-runtime';

import {
  retailerResponse,
  retailerErrorResponse,
} from '@/lib/retailers/api-utils';

import {
  getRetailerApplication,
} from '@/lib/retailers/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { db, identity } =
      await requireRetailerApiIdentity(request);

    const application = await getRetailerApplication(
      db,
      identity.uid
    );

    return retailerResponse({
      success: true,
      application,
    });
  } catch (error) {
    return retailerErrorResponse(error);
  }
}