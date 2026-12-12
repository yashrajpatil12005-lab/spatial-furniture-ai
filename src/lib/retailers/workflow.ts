import type { RetailerApplicationStatus } from './types';

export type RetailerReviewAction =
  | 'approve'
  | 'reject'
  | 'suspend';

export interface RetailerTransition {
  status: RetailerApplicationStatus;
  role: 'customer' | 'retailer';
}

export function resolveRetailerTransition(
  currentStatus: RetailerApplicationStatus,
  action: RetailerReviewAction
): RetailerTransition | null {
  if (currentStatus === 'pending' && action === 'approve') {
    return {
      status: 'approved',
      role: 'retailer',
    };
  }

  if (currentStatus === 'pending' && action === 'reject') {
    return {
      status: 'rejected',
      role: 'customer',
    };
  }

  if (currentStatus === 'approved' && action === 'suspend') {
    return {
      status: 'suspended',
      role: 'customer',
    };
  }

  return null;
}

export function isRetailerReviewAction(
  value: unknown
): value is RetailerReviewAction {
  return (
    value === 'approve' ||
    value === 'reject' ||
    value === 'suspend'
  );
}