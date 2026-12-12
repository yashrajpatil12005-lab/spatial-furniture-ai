import type { RetailerApplicationInput } from './types';

export type ValidationResult =
  | { valid: true; data: RetailerApplicationInput }
  | { valid: false; errors: Record<string, string> };

export function validateRetailerApplication(
  input: unknown
): ValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      valid: false,
      errors: { form: 'Invalid application data.' },
    };
  }

  const body = input as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const read = (key: string): string =>
    typeof body[key] === 'string'
      ? body[key].trim()
      : '';

  const businessName = read('businessName');
  const businessEmail = read('businessEmail').toLowerCase();
  const businessPhone = read('businessPhone');
  const businessAddress = read('businessAddress');
  const city = read('city');
  const state = read('state');
  const postalCode = read('postalCode');
  const gstNumber = read('gstNumber').toUpperCase();
  const website = read('website');

  const allowedFields = new Set([
    'businessName',
    'businessEmail',
    'businessPhone',
    'businessAddress',
    'city',
    'state',
    'postalCode',
    'gstNumber',
    'website',
  ]);

  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    errors.form = 'Unexpected application fields.';
  }

  if (businessName.length < 2 || businessName.length > 120) {
    errors.businessName = 'Business name must contain 2 to 120 characters.';
  }

  if (
    businessEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)
  ) {
    errors.businessEmail = 'Enter a valid business email.';
  }

  if (!/^(?:\+91)?[6-9]\d{9}$/.test(businessPhone)) {
    errors.businessPhone = 'Enter a valid Indian mobile number.';
  }

  if (businessAddress.length < 10 || businessAddress.length > 500) {
    errors.businessAddress = 'Enter a valid business address.';
  }

  if (city.length < 2 || city.length > 80) {
    errors.city = 'Enter a valid city.';
  }

  if (state.length < 2 || state.length > 80) {
    errors.state = 'Enter a valid state.';
  }

  if (!/^[1-9]\d{5}$/.test(postalCode)) {
    errors.postalCode = 'Enter a valid six-digit PIN code.';
  }

  if (
    gstNumber &&
    !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstNumber)
  ) {
    errors.gstNumber = 'Enter a valid GSTIN format.';
  }

  for (const key of ['gstNumber', 'website']) {
    if (body[key] !== undefined && typeof body[key] !== 'string') {
      errors[key] = 'Invalid field value.';
    }
  }

  if (website) {
    try {
      const url = new URL(website);

      if (
        website.length > 500 ||
        !['https:', 'http:'].includes(url.protocol) ||
        url.username ||
        url.password
      ) {
        errors.website = 'Enter a valid website URL.';
      }
    } catch {
      errors.website = 'Enter a valid website URL.';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      businessName,
      businessEmail,
      businessPhone,
      businessAddress,
      city,
      state,
      postalCode,
      ...(gstNumber ? { gstNumber } : {}),
      ...(website ? { website } : {}),
    },
  };
}