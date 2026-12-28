"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { authClient, clearApiToken, currentUser, markSignedOut, type AuthUser } from "@/lib/auth";
import type { Me } from "@/lib/types";

type Outcome = { error: string | null; needsVerification?: boolean };
type Result = Promise<Outcome>;

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match an account.",
  invalid_credentials: "That email and password don't match an account.",
  INVALID_OTP: "That code isn't right. Check the latest email and try again.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Ask for a new one.",
  PASSWORD_TOO_SHORT: "Passwords need at least 8 characters.",
  AUTH_NOT_CONFIGURED: "Sign-in is not available right now. Please try again later.",
};

function codesOf(error: unknown): string[] {
  const e = error as { code?: string; error?: { code?: string } } | null;
  return [e?.error?.code, e?.code].filter((c): c is string => Boolean(c));
}

/** Run one auth call; the client may throw or return its error. */
async function attempt(call: () => Promise<unknown>): Result {
  try {
    const result = (await call()) as { error?: unknown } | null | undefined;
    if (!result?.error) return { error: null };
    throw result.error;
  } catch (error) {
    const codes = codesOf(error);
    if (codes.some((c) => c === "EMAIL_NOT_VERIFIED" || c === "email_not_confirmed")) {
      return { error: null, needsVerification: true };
    }
    const known = codes.map((c) => MESSAGES[c]).find(Boolean);
    return { error: known ?? ((error as Error)?.message || "Something went wrong. Please try again.") };
  }
}

interface AuthContextType {
  user: AuthUser | null;
  /** Profile from the API, including whether the user is a reviewer. */
  me: Me | null;
  /** True while the API profile for the signed-in user is being fetched. */
  meLoading: boolean;
  loading: boolean;
  isAdmin: boolean;
  signUp: (email: string, password: string) => Result;
  signIn: (email: string, password: string) => Result;
  signOut: () => Promise<void>;
  updateProfile: (displayName: string) => Result;
  /** Confirm the address with the code from the email; signs the user in. */
  verifyEmail: (email: string, code: string) => Result;
  resendCode: (email: string) => Result;
  /** Email a code that allows choosing a new password. */
  requestPasswordReset: (email: string) => Result;
  resetPassword: (email: string, code: string, newPassword: string) => Result;
  /** `quiet` updates the counts without showing pages as loading. */
  refreshMe: (quiet?: boolean) => Promise<void>;
  /** Open the shared sign-in dialog, optionally explaining why. */
  requestSignIn: (message?: string) => void;
  authPrompt: { open: boolean; message?: string };
  closeSignIn: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [meLoading, setMeLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authPrompt, setAuthPrompt] = useState<{ open: boolean; message?: string }>({ open: false });

  const refreshMe = useCallback(async (quiet = false) => {
    if (!quiet) setMeLoading(true);
    try {
      setMe(await api<Me>("/api/me"));
    } catch {
      if (!quiet) setMe(null);
    } finally {
      if (!quiet) setMeLoading(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const next = await currentUser();
      setUser(next);
      if (next) setAuthPrompt({ open: false });
      return next;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Read the session once, and again when returning to the tab in case it changed elsewhere.
  useEffect(() => {
    void Promise.resolve().then(refreshUser);
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      void refreshUser();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshUser]);

  // Keep the API profile in step with the signed-in user.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) {
      setMe(null);
      return;
    }
    refreshMe();
  }, [userId, refreshMe]);

  const signIn = async (email: string, password: string): Result => {
    const outcome = await attempt(() => authClient.signIn.email({ email, password }));
    if (!outcome.error && !outcome.needsVerification) {
      clearApiToken();
      if (!(await refreshUser())) return { error: "Sign-in didn't complete. Check that cookies are allowed and try again." };
    }
    return outcome;
  };

  const value: AuthContextType = {
    user,
    me,
    meLoading,
    loading,
    isAdmin: Boolean(me?.is_admin),
    signUp: (email, password) =>
      attempt(() => authClient.signUp.email({ email, password, name: email.split("@")[0] || "User" })),
    signIn,
    signOut: async () => {
      await attempt(() => authClient.signOut());
      markSignedOut();
      setUser(null);
    },
    verifyEmail: async (email, code) => {
      const outcome = await attempt(() => authClient.emailOtp.verifyEmail({ email, otp: code }));
      if (!outcome.error) {
        clearApiToken();
        await refreshUser();
      }
      return outcome;
    },
    resendCode: (email) => attempt(() => authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" })),
    requestPasswordReset: (email) => attempt(() => authClient.forgetPassword.emailOtp({ email })),
    resetPassword: async (email, code, newPassword) => {
      const outcome = await attempt(() => authClient.emailOtp.resetPassword({ email, otp: code, password: newPassword }));
      return outcome.error ? outcome : signIn(email, newPassword);
    },
    updateProfile: async (displayName) => {
      const outcome = await attempt(() => authClient.updateUser({ name: displayName }));
      if (!outcome.error) {
        clearApiToken(); // the name travels in the token
        setUser((current) => (current ? { ...current, name: displayName } : current));
        await refreshMe();
      }
      return outcome;
    },
    refreshMe,
    requestSignIn: (message) => setAuthPrompt({ open: true, message }),
    authPrompt,
    closeSignIn: () => setAuthPrompt({ open: false }),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
