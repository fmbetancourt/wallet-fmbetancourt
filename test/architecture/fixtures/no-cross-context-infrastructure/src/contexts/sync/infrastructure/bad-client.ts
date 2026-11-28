// Fixture: one context importing another context's infrastructure violates
// `no-cross-context-infrastructure`.
import { billingClient } from '../../billing/infrastructure/billing-client';

export const client = billingClient;
