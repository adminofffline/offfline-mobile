import api from './client';

/** Body keys the backend accepts (unknown keys are rejected with 400 INVALID_BODY). */
export interface WalletOrderBody { amount: number; brand_name?: string }
export interface WalletVerifyBody { order_id: string; payment_id: string; signature: string; amount: number; user_id?: string }
export interface WalletFailureBody { order_id?: string; payment_id?: string; amount?: number; failure_reason?: string; error?: string; user_id?: string }

export const walletApi = {
  get: () => api.get('/wallet'),
  createOrder: (data: WalletOrderBody) => api.post('/wallet/orders', data),
  verify: (data: WalletVerifyBody) => api.post('/wallet/verify', data),
  recordFailure: (data: WalletFailureBody) => api.post('/wallet/failure', data),
};

export default walletApi;
