import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function errorResponse(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return errorResponse("Methode non autorisee", 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return errorResponse("Non autorise", 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller is authenticated admin
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: callerUser } } = await callerClient.auth.getUser();
    if (!callerUser) return errorResponse("Non autorise", 401);

    const { data: callerProfile } = await callerClient
      .from("user_profiles")
      .select("role")
      .eq("id", callerUser.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.role !== "admin") {
      return errorResponse("Acces refuse : administrateur requis pour un avoir", 403);
    }

    const body = await req.json();
    const { fneInvoiceId, items } = body;

    if (!fneInvoiceId || typeof fneInvoiceId !== "string") {
      return errorResponse("fneInvoiceId (UUID de la facture FNE) requis", 400);
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return errorResponse("items (liste des articles a rembourser) requis", 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Load FNE settings
    const { data: settings, error: settingsError } = await adminClient
      .from("fne_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle();

    if (settingsError || !settings || !settings.api_url || !settings.api_key) {
      return errorResponse("Parametres FNE non configures", 400);
    }

    // Load the original certified invoice from our DB
    const { data: originalInvoice, error: origError } = await adminClient
      .from("fne_invoices")
      .select("id, fne_invoice_id, fne_reference, order_id, status")
      .eq("id", fneInvoiceId)
      .maybeSingle();

    if (origError || !originalInvoice) {
      return errorResponse("Facture FNE introuvable", 404);
    }

    if (originalInvoice.status === "refunded") {
      return errorResponse("Cette facture a deja fait l'objet d'un avoir", 409);
    }

    if (!originalInvoice.fne_invoice_id) {
      return errorResponse("Identifiant DGI de la facture manquant (raw_response incomplet)", 400);
    }

    // Call DGI refund endpoint
    const refundEndpoint = `${settings.api_url.replace(/\/$/, "")}/external/invoices/${originalInvoice.fne_invoice_id}/refund`;
    const refundResponse = await fetch(refundEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Authorization": settings.api_key,
      },
      body: JSON.stringify({
        items: items.map((it: { id: string; quantity: number }) => ({
          id: it.id,
          quantity: it.quantity,
        })),
      }),
    });

    const refundJson = await refundResponse.json();

    if (!refundResponse.ok) {
      return errorResponse(
        refundJson.message || refundJson.error || `Erreur lors de l'avoir FNE (${refundResponse.status})`,
        refundResponse.status === 401 ? 401 : 400,
      );
    }

    // Mark original invoice as refunded
    await adminClient
      .from("fne_invoices")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .eq("id", originalInvoice.id);

    // Store the refund (avoir) as a new fne_invoice row
    const refundInsert = {
      order_id: originalInvoice.order_id,
      user_id: callerUser.id,
      fne_reference: refundJson.reference || null,
      fne_token: refundJson.token || null,
      invoice_type: "refund",
      status: "certified",
      balance_sticker: refundJson.balance_sticker ?? null,
      warning: refundJson.warning ?? false,
      parent_invoice_id: originalInvoice.id,
      raw_response: refundJson,
    };

    const { data: inserted, error: insertError } = await adminClient
      .from("fne_invoices")
      .insert(refundInsert)
      .select("id, fne_reference, fne_token, balance_sticker, warning, status")
      .single();

    if (insertError) {
      return errorResponse("Avoir certifie mais erreur d'enregistrement: " + insertError.message, 500);
    }

    return new Response(
      JSON.stringify({
        success: true,
        refund: inserted,
        reference: refundJson.reference,
        token: refundJson.token,
        balance_sticker: refundJson.balance_sticker,
        warning: refundJson.warning,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur interne du serveur";
    return errorResponse(msg, 500);
  }
});
