"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase/client";

export function AuthCallbackClient({
  code,
  nextPath,
}: {
  code?: string;
  nextPath: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("Finishing sign in...");

  useEffect(() => {
    async function finishSignIn() {
      try {
        const supabase = getSupabaseClient();
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setMessage(error.message);
            return;
          }
        }

        router.replace(nextPath);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not finish sign in.");
      }
    }

    void finishSignIn();
  }, [code, nextPath, router]);

  return (
    <section className="panel status-panel">
      <p className="eyebrow">Daily Streak</p>
      <h1>Signing you in</h1>
      <p className="lede">{message}</p>
    </section>
  );
}
