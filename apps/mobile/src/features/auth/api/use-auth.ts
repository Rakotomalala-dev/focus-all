import { useMutation } from "@tanstack/react-query";
import {
  completeGoogleSignIn,
  confirmPasswordReset,
  deleteAccount,
  openGoogleConsent,
  requestPasswordReset,
  signIn,
  signInMfa,
  signOut,
  signUp,
} from "../../../data/auth/auth-service";
import { useSessionStore } from "../../../data/auth/session-store";

export function useSession() {
  return useSessionStore();
}

export function useLogin() {
  return useMutation({ mutationFn: signIn });
}

export function useRegister() {
  return useMutation({ mutationFn: signUp });
}

// RF-05 : deux mutations distinctes, car le consentement Google quitte l'écran
// et le retour arrive avec un code à échanger.
export function useStartGoogleSignIn() {
  return useMutation({ mutationFn: async () => openGoogleConsent() });
}

export function useCompleteGoogleSignIn() {
  return useMutation({ mutationFn: completeGoogleSignIn });
}

export function useVerifyMfa() {
  return useMutation({ mutationFn: signInMfa });
}

export function useMfaChallenge(): string | null {
  return useSessionStore((state) => state.mfaChallenge);
}

export function useSetMfaChallenge(): (challenge: string | null) => void {
  return useSessionStore((state) => state.setMfaChallenge);
}

export function useLogout() {
  return useMutation({ mutationFn: signOut });
}

export function useRequestPasswordReset() {
  return useMutation({ mutationFn: requestPasswordReset });
}

export function useConfirmPasswordReset() {
  return useMutation({
    mutationFn: (input: { token: string; password: string }) =>
      confirmPasswordReset(input.token, input.password),
  });
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: deleteAccount });
}
