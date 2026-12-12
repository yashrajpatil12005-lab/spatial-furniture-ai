import { describe, it, expect } from 'vitest';

import {
  resolveRetailerTransition,
  isRetailerReviewAction,
} from '@/lib/retailers/workflow';

import type {
  RetailerApplicationStatus,
} from '@/lib/retailers/types';

import type {
  RetailerReviewAction,
} from '@/lib/retailers/workflow';

describe('Retailer approval workflow', () => {
  it('approves pending applications', () => {
    expect(
      resolveRetailerTransition('pending', 'approve')
    ).toEqual({
      status: 'approved',
      role: 'retailer',
    });
  });

  it('rejects pending applications', () => {
    expect(
      resolveRetailerTransition('pending', 'reject')
    ).toEqual({
      status: 'rejected',
      role: 'customer',
    });
  });

  it('suspends approved retailers', () => {
    expect(
      resolveRetailerTransition('approved', 'suspend')
    ).toEqual({
      status: 'suspended',
      role: 'customer',
    });
  });

  const invalidTransitions: [
    RetailerApplicationStatus,
    RetailerReviewAction
  ][] = [
    ['pending', 'suspend'],
    ['approved', 'approve'],
    ['approved', 'reject'],
    ['rejected', 'approve'],
    ['rejected', 'reject'],
    ['rejected', 'suspend'],
    ['suspended', 'approve'],
    ['suspended', 'reject'],
    ['suspended', 'suspend'],
  ];

  it.each(invalidTransitions)(
    'blocks invalid transition from %s using %s',
    (status, action) => {
      expect(
        resolveRetailerTransition(status, action)
      ).toBeNull();
    }
  );

  it.each(['approve', 'reject', 'suspend'])(
    'accepts valid action %s',
    (action) => {
      expect(isRetailerReviewAction(action)).toBe(true);
    }
  );

  it.each([
    'admin',
    'delete',
    'activate',
    '',
    null,
    undefined,
    123,
    {},
  ])('rejects invalid review action %j', (action) => {
    expect(isRetailerReviewAction(action)).toBe(false);
  });
});