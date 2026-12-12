import { describe, it, expect } from 'vitest';
import { validateRetailerApplication } from '@/lib/retailers/validation';

const validApplication = {
  businessName: 'Demo Furniture Studio',
  businessEmail: 'business@example.com',
  businessPhone: '9876543210',
  businessAddress: '123 Demo Furniture Market',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
};

describe('Retailer application validation', () => {
  it('accepts valid business details', () => {
    expect(
      validateRetailerApplication(validApplication).valid
    ).toBe(true);
  });

  it('normalizes business names and emails', () => {
    const result = validateRetailerApplication({
      ...validApplication,
      businessName: '  Demo Furniture Studio  ',
      businessEmail: '  BUSINESS@EXAMPLE.COM  ',
    });

    expect(result.valid).toBe(true);

    if (result.valid) {
      expect(result.data.businessName).toBe(
        'Demo Furniture Studio'
      );

      expect(result.data.businessEmail).toBe(
        'business@example.com'
      );
    }
  });

  it('rejects invalid business email', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        businessEmail: 'invalid-email',
      }).valid
    ).toBe(false);
  });

  it('rejects invalid mobile number', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        businessPhone: '12345',
      }).valid
    ).toBe(false);
  });

  it('accepts an Indian international mobile number', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        businessPhone: '+919876543210',
      }).valid
    ).toBe(true);
  });

  it('rejects invalid postal code', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        postalCode: '123',
      }).valid
    ).toBe(false);
  });

  it('rejects invalid GSTIN format', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        gstNumber: 'INVALIDGST',
      }).valid
    ).toBe(false);
  });

  it('accepts valid website URL', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        website: 'https://example.com',
      }).valid
    ).toBe(true);
  });

  it('rejects unsafe website protocols', () => {
    expect(
      validateRetailerApplication({
        ...validApplication,
        website: 'javascript:alert(1)',
      }).valid
    ).toBe(false);
  });

  it.each(['role', 'status', 'userId', 'reviewedBy'])(
    'rejects unauthorized field %s',
    (field) => {
      expect(
        validateRetailerApplication({
          ...validApplication,
          [field]: 'unauthorized-value',
        }).valid
      ).toBe(false);
    }
  );

  it('rejects empty applications', () => {
    expect(
      validateRetailerApplication({}).valid
    ).toBe(false);
  });

  it('rejects null input', () => {
    expect(
      validateRetailerApplication(null).valid
    ).toBe(false);
  });

  it('rejects array input', () => {
    expect(
      validateRetailerApplication([]).valid
    ).toBe(false);
  });
});