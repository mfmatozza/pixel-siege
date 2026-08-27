"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import CoinFace from "@/components/coinflip/PixelCoin";
import PixelButton from "@/components/ui/pixel-button";
import { MIN_PASSWORD_LENGTH, MAX_FAILED_ATTEMPTS, LOCKOUT_MINUTES } from "@/lib/auth/policy";

type Mode = "signin" | "register";

const LOCKED_MESSAGE =
  `Too many failed attempts. This account is locked for ${LOCKOUT_MINUTES} minutes.`;

export default function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  /**
   * Signing in returns you where you came from; registering always lands on
   * the board — a brand new account has nothing to read on the landing page
   * and everything to do on the grid.
   */
  const requestedNext = params.get("next");

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get("code") === "locked" ? LOCKED_MESSAGE : null,
  );

  const finish = (mode: Mode) => {
    router.replace(mode === "register" ? "/grid" : (requestedNext ?? "/grid"));
    router.refresh();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      if (mode === "register") {
        const res = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setError(json?.message ?? "Could not create that account.");
          return;
        }
      }

      const res = await signIn("password", {
        email,
        password,
        redirect: false,
      });

      if (res?.error) {
        setError(
          res.code === "locked"
            ? LOCKED_MESSAGE
            : `Wrong email or password. After ${MAX_FAILED_ATTEMPTS} failed attempts an account is locked for ${LOCKOUT_MINUTES} minutes.`,
        );
        return;
      }

      finish(mode);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const registering = mode === "register";

  return (
    <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-8 shadow-sm">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <CoinFace side="heads" size={48} />
        <h1 className="text-2xl font-semibold tracking-tight">Pixel Siege</h1>
        <p className="text-sm text-muted">
          {registering
            ? "Create an account and claim your first block."
            : "Sign in to claim your first block."}
        </p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-medium text-muted"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-11 w-full rounded-lg border border-line bg-surface px-3 focus:border-gold-deep focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-sm font-medium text-muted"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={registering ? MIN_PASSWORD_LENGTH : undefined}
            autoComplete={registering ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-line bg-surface px-3 focus:border-gold-deep focus:outline-none"
          />
          {registering && (
            <p className="mt-1.5 text-xs text-muted">
              At least {MIN_PASSWORD_LENGTH} characters. There is no password
              reset yet — store it somewhere safe.
            </p>
          )}
        </div>

        <PixelButton type="submit" disabled={busy} variant="primary" className="w-full">
          {busy
            ? registering
              ? "Creating account…"
              : "Signing in…"
            : registering
              ? "Create account"
              : "Sign in"}
        </PixelButton>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </form>

      <p className="mt-5 border-t border-line pt-4 text-center text-sm text-muted">
        {registering ? "Already have an account?" : "No account yet?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(registering ? "signin" : "register");
            setError(null);
          }}
          className="font-semibold text-foreground underline underline-offset-2"
        >
          {registering ? "Sign in" : "Create one"}
        </button>
      </p>
    </div>
  );
}
