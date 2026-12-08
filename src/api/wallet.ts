import api from './client';

export const walletApi = {
  get: () => api.get('/wallet'),
  createOrder: (data: { amount: number }) => api.post('/wallet/orders', data),
  verify: (data: any) => api.post('/wallet/verify', data),
  recordFailure: (data: any) => api.post('/wallet/failure', data),
};

export default walletApi;
