import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import apiClient from '@/lib/api/client';
import { API_ENDPOINTS } from '@/lib/api/endpoints';

export function useForgotPassword() {
  return useMutation({
    mutationFn: async (data: { email: string }) => {
      const response = await apiClient.post(API_ENDPOINTS.PASSWORD.FORGOT, data);
      return response.data;
    },
    onSuccess: () => {
      toast.success('OTP sent to your email');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to send OTP');
    },
  });
}

export function useVerifyOtp() {
  return useMutation({
    mutationFn: async (data: { email: string; otp: string }) => {
      const response = await apiClient.post(API_ENDPOINTS.PASSWORD.VERIFY_OTP, data);
      return response.data;
    },
    onSuccess: () => {
      toast.success('OTP verified successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Invalid or expired OTP');
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: async (data: { email: string; otp: string; newPassword: string }) => {
      const response = await apiClient.post(API_ENDPOINTS.PASSWORD.RESET, data);
      return response.data;
    },
    onSuccess: () => {
      toast.success('Password reset successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to reset password');
    },
  });
}
