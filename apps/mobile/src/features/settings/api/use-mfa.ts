import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "../../../data/auth/auth-instance";

const MFA_STATUS_KEY = ["mfa", "status"] as const;

export function useMfaStatus() {
  return useQuery({
    queryKey: MFA_STATUS_KEY,
    queryFn: () => authApi.mfaStatus(),
  });
}

export function useEnrollMfaMutation() {
  return useMutation({ mutationFn: () => authApi.mfaEnroll() });
}

export function useVerifyMfaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => authApi.mfaVerify(code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MFA_STATUS_KEY });
    },
  });
}

export function useDisableMfaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => authApi.mfaDisable(code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MFA_STATUS_KEY });
    },
  });
}
