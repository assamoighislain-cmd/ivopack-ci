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

interface OrderItemRow {
  id: string;
  product_id: string | null;
  product_name: string;
  volume: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  products?: { bottles_per_pack: number | null } | null;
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

    // Verify caller is authenticated and is admin or commercial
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

    if (!callerProfile || !["admin", "commercial"].includes(callerProfile.role)) {
      return errorResponse("Acces refuse : admin ou commercial requis", 403);
    }

    const body = await req.json();
    const { orderId, paymentMethod, template, clientNcc, clientSellerName, foreignCurrency, foreignCurrencyRate } = body;

    if (!orderId || typeof orderId !== "string") {
      return errorResponse("orderId requis", 400);
    }

    // Use service role to read order data and FNE settings
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Load FNE settings
    const { data: settings, error: settingsError } = await adminClient
      .from("fne_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle();

    if (settingsError || !settings) {
      return errorResponse("Parametres FNE non configures. Configurez-les dans Facturation FNE.", 400);
    }

    if (!settings.api_url || !settings.api_key || !settings.company_ncc) {
      return errorResponse("Parametres FNE incomplets (URL API, cle API, NCC requis)", 400);
    }

    // Check if order is already certified (not refunded)
    const { data: existingInvoice } = await adminClient
      .from("fne_invoices")
      .select("id, fne_reference, status")
      .eq("order_id", orderId)
      .eq("status", "certified")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingInvoice) {
      return errorResponse(`Cette commande est deja certifiee (reference: ${existingInvoice.fne_reference})`, 409);
    }

    // Load order with client info
    const { data: order, error: orderError } = await adminClient
      .from("orders")
      .select("*, clients(name, commune, address, phone, whatsapp, email, company)")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError || !order) {
      return errorResponse("Commande introuvable", 404);
    }

    // Load order items
    const { data: orderItems, error: itemsError } = await adminClient
      .from("order_items")
      .select("*, products(bottles_per_pack)")
      .eq("order_id", orderId);

    if (itemsError || !orderItems || orderItems.length === 0) {
      return errorResponse("Aucun article dans la commande", 400);
    }

    const typedItems = orderItems as OrderItemRow[];

    // Build FNE payload
    const resolvedTemplate = template || settings.default_template || "B2B";
    const resolvedPayment = paymentMethod || settings.default_payment_method || "mobile-money";
    const taxType = settings.default_tax_type || "TVA";

    const clientData = order.clients as unknown as {
      name: string;
      commune: string | null;
      address: string | null;
      phone: string | null;
      whatsapp: string | null;
      email: string | null;
      company: string | null;
    } | null;

    const clientPhoneStr = (() => {
      const raw = clientData?.whatsapp || clientData?.phone || "0709080765";
      return String(raw).replace(/\D/g, "");
    })();

    const fnePayload: Record<string, unknown> = {
      invoiceType: "sale",
      paymentMethod: resolvedPayment,
      template: resolvedTemplate,
      isRne: false,
      clientCompanyName: clientData?.company || clientData?.name || "Client",
      clientPhone: parseInt(clientPhoneStr, 10) || 0,
      clientEmail: clientData?.email || "client@exemple.ci",
      pointOfSale: settings.point_of_sale || "1",
      establishment: settings.establishment || "Principal",
      commercialMessage: settings.commercial_message || "",
      footer: settings.footer || "",
      foreignCurrency: foreignCurrency || "",
      foreignCurrencyRate: foreignCurrencyRate || 0,
      items: typedItems.map((item) => ({
        taxes: [taxType],
        customTaxes: [],
        reference: item.product_id ? item.product_id.slice(0, 8) : "ref",
        description: `${item.product_name} (${item.volume})`,
        quantity: item.quantity,
        amount: item.unit_price,
        discount: 0,
        measurementUnit: "pcs",
      })),
      customTaxes: [],
      discount: 0,
    };

    // B2B requires clientNcc
    if (resolvedTemplate === "B2B") {
      fnePayload.clientNcc = clientNcc || "";
    }
    if (clientSellerName) fnePayload.clientSellerName = clientSellerName;

    // Call DGI FNE API
    const fneEndpoint = `${settings.api_url.replace(/\/$/, "")}/external/invoices/sign`;
    const fneResponse = await fetch(fneEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Authorization": settings.api_key,
      },
      body: JSON.stringify(fnePayload),
    });

    const fneJson = await fneResponse.json();

    if (!fneResponse.ok) {
      // Store the failed attempt for audit
      await adminClient.from("fne_invoices").insert({
        order_id: orderId,
        user_id: callerUser.id,
        invoice_type: "sale",
        template: resolvedTemplate,
        payment_method: resolvedPayment,
        status: "failed",
        raw_response: fneJson,
        error_message: fneJson.message || fneJson.error || `Erreur DGI (${fneResponse.status})`,
      });

      return errorResponse(
        fneJson.message || fneJson.error || `Erreur lors de la certification FNE (${fneResponse.status})`,
        fneResponse.status === 401 ? 401 : 400,
      );
    }

    // Store the certified invoice
    const invoiceData = fneJson.invoice || {};
    const insertData = {
      order_id: orderId,
      user_id: callerUser.id,
      fne_reference: fneJson.reference || null,
      fne_token: fneJson.token || null,
      fne_invoice_id: invoiceData.id || null,
      invoice_type: "sale",
      template: resolvedTemplate,
      payment_method: resolvedPayment,
      amount: invoiceData.amount ?? null,
      vat_amount: invoiceData.vatAmount ?? null,
      fiscal_stamp: invoiceData.fiscalStamp ?? 0,
      balance_sticker: fneJson.balance_sticker ?? null,
      warning: fneJson.warning ?? false,
      status: "certified",
      raw_response: fneJson,
    };

    const { data: inserted, error: insertError } = await adminClient
      .from("fne_invoices")
      .insert(insertData)
      .select("id, fne_reference, fne_token, amount, vat_amount, balance_sticker, warning, status")
      .single();

    if (insertError) {
      return errorResponse("Certification reussie mais erreur d'enregistrement: " + insertError.message, 500);
    }

    return new Response(
      JSON.stringify({
        success: true,
        invoice: inserted,
        reference: fneJson.reference,
        token: fneJson.token,
        balance_sticker: fneJson.balance_sticker,
        warning: fneJson.warning,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur interne du serveur";
    return errorResponse(msg, 500);
  }
});
