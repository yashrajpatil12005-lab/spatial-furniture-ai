export type RetailerApplicationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface RetailerApplicationInput {
  businessName: string;
  businessEmail: string;
  businessPhone: string;
  businessAddress: string;
  city: string;
  state: string;
  postalCode: string;
  gstNumber?: string;
  website?: string;
}

export interface RetailerApplication
  extends RetailerApplicationInput {
  id: string;
  userId: string;
  status: RetailerApplicationStatus;
  submittedAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  rejectionReason: string | null;
}