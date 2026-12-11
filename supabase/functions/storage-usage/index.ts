import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getServiceRoleKey() {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;

  const secretKeysValue = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!secretKeysValue) return null;

  const secretKeys: unknown = JSON.parse(secretKeysValue);
  if (typeof secretKeys !== "object" || secretKeys === null || Array.isArray(secretKeys)) {
    throw new Error("SUPABASE_SECRET_KEYS is not a JSON object.");
  }
  const defaultKey = (secretKeys as Record<string, unknown>).default;
  return typeof defaultKey === "string" && defaultKey ? defaultKey : null;
}

Deno.serve(async (request) => {
  let stage = "request";
  try {
    if (request.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }
    if (request.method !== "POST") {
      return response({ error: "Method not allowed." }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) {
      return response({ error: "Secret bawaan SUPABASE_URL tidak tersedia di Edge Function." }, 500);
    }

    stage = "Supabase API key";
    const serviceRoleKey = getServiceRoleKey();
    if (!serviceRoleKey) {
      return response({
        error: "Kunci server Supabase tidak tersedia. Periksa SUPABASE_SECRET_KEYS bawaan atau SUPABASE_SERVICE_ROLE_KEY.",
      }, 500);
    }
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return response({ error: "Sesi login tidak tersedia." }, 401);

    stage = "user authentication";
    const {
      data: { user },
      error: authError,
    } = await adminClient.auth.getUser(token);
    if (authError || !user) return response({ error: "Sesi login tidak valid." }, 401);

    stage = "admin authorization";
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error("storage-usage profile lookup failed", profileError.message);
      return response({ error: "Gagal memeriksa hak akses admin." }, 500);
    }
    if (profile?.role !== "admin") return response({ error: "Akses admin diperlukan." }, 403);
    stage = "database size RPC";
    const { data: sizeBytes, error: sizeError } = await adminClient.rpc("get_database_size_bytes");
    if (sizeError) {
      console.error("storage-usage database size RPC failed", sizeError.message);
      return response({
        error: "Gagal membaca ukuran database. Pastikan migrasi RPC ukuran database sudah diterapkan.",
      }, 500);
    }
    if (
      (typeof sizeBytes !== "string" && typeof sizeBytes !== "number") ||
      (typeof sizeBytes === "string" && !/^\d+$/.test(sizeBytes))
    ) {
      console.error("storage-usage database size RPC returned invalid data", sizeBytes);
      return response({ error: "Ukuran database yang dikembalikan tidak valid." }, 502);
    }

    const usedBytes = Number(sizeBytes);
    if (!Number.isSafeInteger(usedBytes) || usedBytes < 0) {
      console.error("storage-usage database size RPC returned invalid size", sizeBytes);
      return response({ error: "Ukuran database yang dikembalikan tidak valid." }, 502);
    }

    return response({ usedBytes });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("storage-usage request failed", { stage, message });
    return response({ error: `Terjadi kesalahan pada tahap ${stage}. Periksa Edge Function logs.` }, 500);
  }
});
