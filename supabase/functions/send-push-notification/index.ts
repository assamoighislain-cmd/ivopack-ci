import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const VAPID_PUBLIC_KEY =
  "BGR752zah5kjVYqhnkxgxomEZIznwoy_hvwZ9IjWuOjTO7O0OZfaBLGKRS-xPwqLfthAbfUFMvslEGRciL9N80Q";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { orderId, clientName } = await req.json();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: settings, error: settingsError } = await supabase
      .from("push_settings")
      .select("vapid_private_key, vapid_subject")
      .eq("id", 1)
      .single();

    if (settingsError || !settings) {
      throw new Error("VAPID settings not found");
    }

    webpush.setVapidDetails(
      settings.vapid_subject,
      VAPID_PUBLIC_KEY,
      settings.vapid_private_key
    );

    const { data: order } = await supabase
      .from("orders")
      .select("commercial_id")
      .eq("id", orderId)
      .maybeSingle();

    let commercialUserId: string | null = null;
    if (order?.commercial_id) {
      const { data: commercial } = await supabase
        .from("commercials")
        .select("auth_user_id")
        .eq("id", order.commercial_id)
        .maybeSingle();
      commercialUserId = commercial?.auth_user_id ?? null;
    }

    const { data: allSubs } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh_key, auth_key, user_id");

    if (!allSubs || allSubs.length === 0) {
      return new Response(
        JSON.stringify({ succeeded: 0, failed: 0, total: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: profiles } = await supabase
      .from("user_profiles")
      .select("id, role");

    const targetSubs = allSubs.filter((sub) => {
      const profile = profiles?.find((p) => p.id === sub.user_id);
      if (!profile) return false;
      if (profile.role === "stock" || profile.role === "admin") return true;
      if (commercialUserId && sub.user_id === commercialUserId) return true;
      return false;
    });

    if (targetSubs.length === 0) {
      return new Response(
        JSON.stringify({ succeeded: 0, failed: 0, total: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const payload = JSON.stringify({
      title: "Commande en livraison",
      body: `La commande de ${clientName} est marquee en livraison`,
      tag: `order-${orderId}`,
      data: { orderId },
    });

    const results = await Promise.allSettled(
      targetSubs.map((sub) =>
        webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
          },
          payload
        )
      )
    );

    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    return new Response(
      JSON.stringify({ succeeded, failed, total: targetSubs.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
