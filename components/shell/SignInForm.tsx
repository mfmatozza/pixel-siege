"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import CoinFace from "@/components/coinflip/PixelCoin";

export default function SignInForm({ devEnabled }: { devEnabled: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (mode: "resend" | "dev") => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "dev") {
        const res = await signIn("dev", { email, redirect: false });
        if (res?.error) {
          setError("Could not sign in.");
        } else {
          // Full reload so the server layout re-reads the new session.
          router.replace("/");
          router.refresh();
        }
      } else {
        await signIn("resend", { email, callbackUrl: "/" });
        setSent(true);
      }
    } catch {
      setError("Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-8 shadow-sm">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <CoinFace side="heads" size={48} />
        <h1 className="text-2xl font-semibold tracking-tight">Pixel Siege</h1>
        <p className="text-sm text-muted">
          Sign in to claim your first block.
        </p>
      </div>

      {sent ? (
        <p className="rounded-lg bg-gold-soft p-4 text-center text-sm">
          Check your inbox — we sent a sign-in link to{" "}
          <strong className="font-semibold">{email}</strong>.
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit("resend");
          }}
          className="flex flex-col gap-3"
        >
          <label htmlFor="email" className="text-sm font-medium text-muted">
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
            className="h-11 rounded-lg border border-line bg-surface px-3 focus:border-gold-deep focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-11 rounded-lg bg-gold font-semibold text-stone-900 hover:brightness-105 disabled:opacity-50"
          >
            {busy ? "Sending…" : "Email me a sign-in link"}
          </button>

          {devEnabled && (
            <button
              type="button"
              onClick={() => submit("dev")}
              disabled={busy}
              className="h-11 rounded-lg border border-dashed border-line text-sm font-medium text-muted hover:bg-stone-50 disabled:opacity-50"
            >
              Dev sign-in (skips email)
            </button>
          )}

          {error && <p className="text-sm text-red-700">{error}</p>}
        </form>
      )}
    </div>
  );
}
