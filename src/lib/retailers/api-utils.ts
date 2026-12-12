import { NextResponse } from 'next/server';
import { RetailerServiceError } from './service';

const MAX_BODY_BYTES = 16 * 1024;

export function retailerResponse(
  data: unknown,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function retailerErrorResponse(error: unknown) {

  if (error instanceof RetailerServiceError) {
    return retailerResponse(
      {
        success: false,
        message:
          error.status >= 500
            ? 'Unable to complete the request.'
            : error.message,
        ...(error.status < 500 && error.errors
          ? { errors: error.errors }
          : {}),
      },
      error.status
    );
  }

  console.error('[Retailer API] Unexpected request failure.');

  return retailerResponse(
    {
      success: false,
      message: 'An unexpected server error occurred.',
    },
    500
  );
}

export async function readRetailerJson(
  request: Request
): Promise<unknown> {
  const contentType = request.headers
    .get('content-type')
    ?.split(';')[0]
    .trim()
    .toLowerCase();

  if (contentType !== 'application/json') {
    throw new RetailerServiceError(
      'Content-Type must be application/json.',
      415
    );
  }

  const contentLength = request.headers.get('content-length');

  if (
    contentLength &&
    Number(contentLength) > MAX_BODY_BYTES
  ) {
    throw new RetailerServiceError(
      'Request body is too large.',
      413
    );
  }

  if (!request.body) {
    throw new RetailerServiceError(
      'Request body is required.',
      400
    );
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', {
    fatal: true,
  });

  let totalBytes = 0;
  let text = '';

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > MAX_BODY_BYTES) {
        throw new RetailerServiceError(
          'Request body is too large.',
          413
        );
      }

      text += decoder.decode(value, {
        stream: true,
      });
    }

    text += decoder.decode();

    return JSON.parse(text);
  } catch (error) {
    await reader.cancel().catch(() => undefined);

    if (error instanceof RetailerServiceError) {
      throw error;
    }

    throw new RetailerServiceError(
      'Invalid JSON request.',
      400
    );
  } finally {
    reader.releaseLock();
  }
}