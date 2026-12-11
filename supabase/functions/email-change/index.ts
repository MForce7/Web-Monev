import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !anonKey || !serviceRoleKey) {
  throw new Error("Supabase environment variables are not configured.");
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function normalizeEmail(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

function isValidEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function authenticate(request: Request) {
  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    throw new Error("Sesi login tidak tersedia.");
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();

  if (error || !user) {
    throw new Error("Sesi login tidak valid atau telah kedaluwarsa.");
  }

  return user;
}

async function requestConfirmation(
  user: { id: string; email?: string },
  newEmail: string,
  redirectTo: unknown,
) {
  const currentEmail = normalizeEmail(user.email);

  if (!currentEmail) {
    throw new Error("Akun ini tidak memiliki email untuk dikonfirmasi.");
  }
  if (!isValidEmail(newEmail)) {
    throw new Error("Format email baru tidak valid.");
  }
  if (newEmail === currentEmail) {
    throw new Error("Email baru harus berbeda dari email saat ini.");
  }
  if (typeof redirectTo !== "string") {
    throw new Error("URL konfirmasi tidak valid.");
  }

  const redirectUrl = new URL(redirectTo);
  if (redirectUrl.protocol !== "https:" && redirectUrl.protocol !== "http:") {
    throw new Error("URL konfirmasi tidak valid.");
  }

  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const { error: pendingError } = await adminClient
    .from("pending_email_changes")
    .upsert(
      {
        user_id: user.id,
        new_email: newEmail,
        expires_at: expiresAt,
      },
      { onConflict: "user_id" },
    );

  if (pendingError) {
    throw new Error("Permintaan perubahan email tidak dapat disimpan.");
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { error: emailError } = await authClient.auth.signInWithOtp({
    email: currentEmail,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: redirectUrl.toString(),
    },
  });

  if (emailError) {
    await adminClient
      .from("pending_email_changes")
      .delete()
      .eq("user_id", user.id);
    throw new Error("Email konfirmasi tidak dapat dikirim.");
  }

  return { ok: true };
}

async function applyConfirmation(user: { id: string; email?: string }) {
  const { data: pending, error: pendingError } = await adminClient
    .from("pending_email_changes")
    .select("new_email, expires_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (pendingError) {
    throw new Error("Permintaan perubahan email tidak dapat dibaca.");
  }
  if (!pending) {
    throw new Error("Permintaan perubahan email tidak ditemukan atau sudah digunakan.");
  }
  if (new Date(pending.expires_at).getTime() <= Date.now()) {
    await adminClient
      .from("pending_email_changes")
      .delete()
      .eq("user_id", user.id);
    throw new Error("Permintaan perubahan email telah kedaluwarsa.");
  }

  const newEmail = normalizeEmail(pending.new_email);
  if (!isValidEmail(newEmail) || newEmail === normalizeEmail(user.email)) {
    await adminClient
      .from("pending_email_changes")
      .delete()
      .eq("user_id", user.id);
    throw new Error("Permintaan perubahan email tidak valid.");
  }

  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    user.id,
    {
      email: newEmail,
      email_confirm: true,
    },
  );

  if (updateError) {
    throw new Error("Email belum dapat diperbarui.");
  }

  await adminClient
    .from("pending_email_changes")
    .delete()
    .eq("user_id", user.id);

  return { ok: true, email: newEmail };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return response({ error: "Metode tidak didukung." }, 405);
  }

  try {
    const user = await authenticate(request);
    const body = await request.json();

    if (body.action === "request") {
      return response(
        await requestConfirmation(user, normalizeEmail(body.newEmail), body.redirectTo),
      );
    }
    if (body.action === "confirm") {
      return response(await applyConfirmation(user));
    }

    return response({ error: "Tindakan tidak dikenali." }, 400);
  } catch (error) {
    return response(
      {
        error:
          error instanceof Error
            ? error.message
            : "Permintaan perubahan email gagal.",
      },
      400,
    );
  }
});
