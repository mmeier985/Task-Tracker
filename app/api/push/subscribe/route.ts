import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getRouteSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type SubscriptionPayload = {
  subscription?: {
    endpoint?: string;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
  deviceName?: string;
};

export async function POST(request: NextRequest) {
  try {
    const supabase = getRouteSupabaseClient(request);
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as SubscriptionPayload;
    const subscription = body.subscription;

    if (!subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return NextResponse.json({ error: "Invalid subscription payload" }, { status: 400 });
    }

    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        user_id: user.id,
        endpoint: subscription.endpoint,
        subscription,
        device_name: body.deviceName ?? null,
      },
      {
        onConflict: "user_id,endpoint",
      },
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save subscription" },
      { status: 500 },
    );
  }
}
