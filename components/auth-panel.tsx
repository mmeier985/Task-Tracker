"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseClient, hasSupabaseEnv } from "@/lib/supabase/client";

export function AuthPanel() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!hasSupabaseEnv()) {
      setStatus("Add your Supabase env vars before signing in.");
      return;
    }

    setIsSending(true);
    setStatus(null);

    try {
      const supabase = getSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: redirectTo,
        },
      });

      if (error) {
        setStatus(error.message);
        return;
      }

      setStatus("Magic link sent. Check your inbox and open it on this device.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not send the sign-in link.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <main className="app-shell centered-shell">
      <section className="panel status-panel">
        <p className="eyebrow">Private access</p>
        <h1>Daily tasks, one streak.</h1>
        <p className="lede">
          Sign in with a magic link to sync your checklist, streak, and reminder settings
          across your iPhone and the web.
        </p>

        <form onSubmit={handleSubmit} className="field-grid" style={{ marginTop: 20 }}>
          <label className="field-grid">
            <span className="label">Email address</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          <button className="primary-button" type="submit" disabled={isSending || !email}>
            {isSending ? "Sending..." : "Send magic link"}
          </button>
        </form>

        {status ? (
          <p className="notice" style={{ marginTop: 16 }}>
            {status}
          </p>
        ) : null}

        <p className="muted small" style={{ marginTop: 16 }}>
          Install this from Safari once you are signed in for a cleaner PWA-style experience
          on iPhone.
        </p>
      </section>
    </main>
  );
}
