import { requireRetailerAdmin } from '@/lib/retailers/admin-auth';

import {
  readRetailerJson,
  retailerResponse,
  retailerErrorResponse,
} from '@/lib/retailers/api-utils';

import {
  reviewRetailerApplication,
  RetailerServiceError,
} from '@/lib/retailers/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ id: string }>;
  }
) {
  try {
    const { db, auth, identity } =
      await requireRetailerAdmin(request);

    const { id } = await context.params;

    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
      throw new RetailerServiceError(
        'Invalid application identifier.',
        400
      );
    }

    const input = await readRetailerJson(request);

    if (
      input &&
      typeof input === 'object' &&
      'action' in input &&
      input.action === 'approve'
    ) {
      const applicant = await auth.getUser(id);

      if (
        applicant.disabled ||
        !applicant.emailVerified
      ) {
        throw new RetailerServiceError(
          'Applicant account must be active and email verified.',
          409
        );
      }
    }

    const application = await reviewRetailerApplication(
      db,
      identity.uid,
      id,
      input
    );

    return retailerResponse({
      success: true,
      message: 'Retailer application reviewed successfully.',
      application,
    });
  } catch (error) {
    return retailerErrorResponse(error);
  }
}