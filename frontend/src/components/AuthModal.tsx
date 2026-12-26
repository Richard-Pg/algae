"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Form";
import { Notice } from "@/components/ui/Primitives";

type Mode = "signin" | "signup" | "verify" | "forgot" | "reset";

const titles: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create an account",
  verify: "Confirm your email",
  forgot: "Reset your password",
  reset: "Choose a new password",
};

const actions: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create account",
  verify: "Confirm email",
  forgot: "Send reset code",
  reset: "Save and sign in",
};

const MIN_PASSWORD = 8;

/** The one sign-in dialog, opened from anywhere with useAuth().requestSignIn(). */
export default function AuthModal() {
  const { authPrompt, closeSignIn, signIn, signUp, verifyEmail, resendCode, requestPasswordReset, resetPassword } =
    useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchTo = (next: Mode) => {
    setMode(next);
    setError(null);
    setSuccess(null);
    setPassword("");
    setConfirm("");
    setCode("");
  };

  const usesCode = mode === "verify" || mode === "reset";
  const usesPassword = mode !== "verify" && mode !== "forgot";
  const setsPassword = mode === "signup" || mode === "reset";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const address = email.trim();
    if (!address) return setError("Enter your email address.");
    if (usesCode && !code.trim()) return setError("Enter the code from the email.");
    if (usesPassword && !password) return setError("Enter your password.");
    if (setsPassword && password.length < MIN_PASSWORD) {
      return setError(`Passwords need at least ${MIN_PASSWORD} characters.`);
    }
    if (setsPassword && password !== confirm) return setError("The passwords don't match.");

    setBusy(true);
    const { error, needsVerification } =
      mode === "signin" ? await signIn(address, password)
      : mode === "signup" ? await signUp(address, password)
      : mode === "verify" ? await verifyEmail(address, code.trim())
      : mode === "forgot" ? await requestPasswordReset(address)
      : await resetPassword(address, code.trim(), password);
    setBusy(false);
    if (error) return setError(error);

    if (mode === "signup" || needsVerification) {
      switchTo("verify");
      setSuccess(`We sent a code to ${address}. It works for 5 minutes; check your spam folder too.`);
    } else if (mode === "forgot") {
      switchTo("reset");
      setSuccess(`If ${address} has an account, a code is on its way. Check your spam folder too.`);
    } else {
      switchTo("signin");
      closeSignIn();
    }
  };

  const resend = async () => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    const { error } = mode === "reset" ? await requestPasswordReset(email.trim()) : await resendCode(email.trim());
    setBusy(false);
    if (error) setError(error);
    else setSuccess("A new code is on its way.");
  };

  return (
    <Dialog open={authPrompt.open} onClose={closeSignIn} title={titles[mode]}>
      {authPrompt.message && (mode === "signin" || mode === "signup") && <p className="-mt-2 mb-5 text-sm text-muted">{authPrompt.message}</p>}

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Email" htmlFor="auth-email">
          <Input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={usesCode}
            placeholder="you@university.edu"
          />
        </Field>
        {usesCode && (
          <Field label="Code from the email" htmlFor="auth-code">
            <Input
              id="auth-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        )}
        {usesPassword && (
          <Field label={mode === "reset" ? "New password" : "Password"} htmlFor="auth-password">
            <Input
              id="auth-password"
              type="password"
              autoComplete={setsPassword ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {setsPassword && (
          <Field label="Confirm password" htmlFor="auth-confirm">
            <Input
              id="auth-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
        )}

        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success">{success}</Notice>}

        <Button type="submit" disabled={busy} className="mt-1 w-full">
          {busy ? "Please wait…" : actions[mode]}
        </Button>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm">
        {mode === "signin" && (
          <>
            <button type="button" className="text-brand hover:underline" onClick={() => switchTo("signup")}>
              Create an account
            </button>
            <button type="button" className="text-muted hover:text-text" onClick={() => switchTo("forgot")}>
              Forgot password?
            </button>
          </>
        )}
        {mode !== "signin" && (
          <button type="button" className="text-brand hover:underline" onClick={() => switchTo("signin")}>
            {mode === "signup" ? "Already have an account? Sign in" : "Back to sign in"}
          </button>
        )}
        {usesCode && (
          <button type="button" className="text-muted hover:text-text" onClick={resend} disabled={busy}>
            Send a new code
          </button>
        )}
      </div>
    </Dialog>
  );
}
