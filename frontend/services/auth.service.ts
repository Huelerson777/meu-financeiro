import { api } from './api';

export const authService = {
  login: (email: string, password: string, rememberMe?: boolean) =>
    api.post('/auth/login', { email, password, rememberMe }).then((r) => r.data.data),

  register: (name: string, email: string, password: string) =>
    api.post('/auth/register', { name, email, password }).then((r) => r.data.data),

  verifyEmail: (email: string, code: string, signupToken?: string) =>
    api.post('/auth/verify-email', { email, code, signupToken }).then((r) => r.data.data),

  resendVerification: (email: string) =>
    api.post('/auth/resend-verification', { email }).then((r) => r.data.data),

  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }).then((r) => r.data.data),

  resetPassword: (token: string, newPassword: string) =>
    api.post('/auth/reset-password', { token, newPassword }).then((r) => r.data.data),
};
