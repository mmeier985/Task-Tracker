import webpush from "web-push";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getRouteSupabaseClient } from "@/lib/supabase/server";
import { getPushPayload, getVapidSubject, hasPushEnv } from "@/lib/push";

export const runtime = "nodejs";

function configureWebPush() {
  if (!hasPushEnv()) {
    throw new Error("Missing push environment variables.");
  }

  webpush.setVapidDetails(
    getVapidSubject(),
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );
}

export async function POST(request: NextRequest) {
  try {
    configureWebPush();

    const supabase = getRouteSupabaseClient(request);
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: subscriptions, error: subscriptionError } = await supabase
      .from("push_subscriptions")
      .select("endpoint, subscription")
      .eq("user_id", user.id);

    if (subscriptionError) {
      return NextResponse.json({ error: subscriptionError.message }, { status: 500 });
    }

    const payload = getPushPayload(
      "Daily Streak",
      "Time to finish today's checklist and keep your streak alive.",
      "/",
    );

    const failedEndpoints: string[] = [];

    await Promise.allSettled(
      (subscriptions ?? []).map(async (subscriptionRow) => {
        try {
          await webpush.sendNotification(
            subscriptionRow.subscription as {
              endpoint: string;
              keys: { p256dh: string; auth: string };
            },
            payload,
          );
        } catch (error) {
          const pushError = error as { statusCode?: number };
          if (pushError.statusCode === 404 || pushError.statusCode === 410) {
            failedEndpoints.push(subscriptionRow.endpoint);
          }
          throw error;
        }
      }),
    );

    if (failedEndpoints.length > 0) {
      await Promise.all(
        failedEndpoints
          .map((endpoint) =>
            supabase
              .from("push_subscriptions")
              .delete()
              .eq("user_id", user.id)
              .eq("endpoint", endpoint),
          ),
      );
    }

    return NextResponse.json({
      ok: true,
      sent: subscriptions?.length ?? 0,
      cleanedUp: failedEndpoints.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not send test push" },
      { status: 500 },
    );
  }
}
