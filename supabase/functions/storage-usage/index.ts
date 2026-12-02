import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const managementApiToken = Deno.env.get("MANAGEMENT_API_ACCESS_TOKEN");

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return response({ error: "Method not allowed." }, 405);
  }

  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return response({ error: "Sesi login tidak tersedia." }, 401);

  const {
    data: { user },
    error: authError,
  } = await adminClient.auth.getUser(token);
  if (authError || !user) return response({ error: "Sesi login tidak valid." }, 401);

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) return response({ error: "Gagal memeriksa hak akses admin." }, 500);
  if (profile?.role !== "admin") return response({ error: "Akses admin diperlukan." }, 403);
  if (!managementApiToken) {
    return response({ error: "Secret MANAGEMENT_API_ACCESS_TOKEN belum dikonfigurasi." }, 500);
  }

  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  if (!projectRef || projectRef === "localhost" || projectRef === "127") {
    return response({ error: "Project ref Supabase tidak dapat ditentukan." }, 500);
  }

  const managementResponse = await fetch(
    `https://api.supabase.com/v1/projects/${projectRef}/database/query/read-only`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${managementApiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query:
          "select pg_catalog.pg_database_size(pg_catalog.current_database())::text as size_bytes;",
      }),
    },
  );
  if (!managementResponse.ok) {
    return response(
      { error: `Supabase Management API gagal membaca ukuran database (HTTP ${managementResponse.status}).` },
      502,
    );
  }

  const result: unknown = await managementResponse.json();
  if (!Array.isArray(result) || result.length === 0 || typeof result[0] !== "object" || result[0] === null) {
    return response({ error: "Supabase Management API mengembalikan format ukuran database yang tidak valid." }, 502);
  }

  const sizeBytes = (result[0] as { size_bytes?: unknown }).size_bytes;
  if (typeof sizeBytes !== "string" && typeof sizeBytes !== "number") {
    return response({ error: "Supabase Management API tidak mengembalikan ukuran database." }, 502);
  }
  const usedBytes = Number(sizeBytes);
  if (!Number.isSafeInteger(usedBytes) || usedBytes < 0) {
    return response({ error: "Ukuran database yang dikembalikan tidak valid." }, 502);
  }

  return response({ usedBytes });
});
