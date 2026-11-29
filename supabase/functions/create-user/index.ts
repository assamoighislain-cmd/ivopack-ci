import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const ALLOWED_ROLES = ["admin", "commercial", "stock", "viewer", "technicien", "agent_production", "maintenancier", "livreur", "assistante_direction"];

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

    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return errorResponse("Content-Type invalide", 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller is an authenticated admin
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
      return errorResponse("Acces refuse : administrateur requis", 403);
    }

    const body = await req.json();
    const { email, password, role, full_name } = body;

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return errorResponse("Email invalide", 400);
    }

    if (!password || typeof password !== "string" || password.length < 8) {
      return errorResponse("Le mot de passe doit contenir au moins 8 caracteres", 400);
    }

    if (role !== undefined && !ALLOWED_ROLES.includes(role)) {
      return errorResponse("Role invalide", 400);
    }

    if (full_name !== undefined && full_name !== null) {
      if (typeof full_name !== "string" || full_name.length > 255) {
        return errorResponse("Nom invalide (255 caractères maximum)", 400);
      }
    }

    // Use service role to create user without affecting the current session
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      // Map known Supabase errors to user-friendly messages
      const message = error.message.includes("already registered")
        ? "Cet email est deja utilise"
        : "Erreur lors de la creation de l'utilisateur";
      return errorResponse(message, 400);
    }

    if (data.user) {
      // Wait for the trigger to create the profile, then upsert role/name
      await new Promise((r) => setTimeout(r, 500));
      await adminClient
        .from("user_profiles")
        .upsert({
          id: data.user.id,
          email: data.user.email ?? email,
          role: ALLOWED_ROLES.includes(role) ? role : "commercial",
          full_name: typeof full_name === "string" ? full_name.trim() || null : null,
        });
    }

    return new Response(
      JSON.stringify({ user: { id: data.user?.id, email: data.user?.email } }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (_err) {
    return errorResponse("Erreur interne du serveur", 500);
  }
});
