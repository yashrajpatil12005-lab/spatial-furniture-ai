import { requireRetailerAdmin } from '@/lib/retailers/admin-auth';

import {
  listRetailerApplications,
} from '@/lib/retailers/admin-service';

import {
  retailerResponse,
  retailerErrorResponse,
} from '@/lib/retailers/api-utils';

import {
  RetailerServiceError,
} from '@/lib/retailers/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { db, identity } =
      await requireRetailerAdmin(request);

    const url = new URL(request.url);

    const rawLimit = url.searchParams.get('limit');
    const cursor = url.searchParams.get('cursor');

    if (
      rawLimit !== null &&
      !/^[1-9]\d?$/.test(rawLimit)
    ) {
      throw new RetailerServiceError(
        'Invalid page size.',
        400
      );
    }

    const pageSize =
      rawLimit === null ? 20 : Number(rawLimit);

    const result = await listRetailerApplications(
      db,
      identity.uid,
      pageSize,
      cursor ?? undefined
    );

    return retailerResponse({
      success: true,
      ...result,
    });
  } catch (error) {
    return retailerErrorResponse(error);
  }
}