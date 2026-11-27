export interface CustomerSummary {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  loyaltyPoints?: number | string | null;
}

export interface CustomerFeedbackPayload {
  customerId: string;
  rating: number;
  comment?: string;
}

export interface LoyaltyRedemptionPayload {
  points: number;
  type: "REDEEM";
}
