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
    throw new Error("SUPABASE_SECRET_KEYS bawaan bukan JSON object.");
  }
  const defaultKey = (secretKeys as Record<string, unknown>).default;
  return typeof defaultKey === "string" && defaultKey ? defaultKey : null;
}

function parseYears(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Pilih minimal satu tahun.");
  }

  const years = [...new Set(value)];
  if (
    years.some(
      (year) => typeof year !== "number" || !Number.isInteger(year) || year < 2000 || year > 2100,
    )
  ) {
    throw new Error("Pilihan tahun tidak valid.");
  }
  return years as number[];
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return response({ error: "Method tidak diizinkan." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = getServiceRoleKey();
    if (!supabaseUrl || !serviceRoleKey) {
      return response({ error: "Konfigurasi server Supabase tidak tersedia." }, 500);
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "Sesi login tidak ditemukan." }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: authError,
    } = await adminClient.auth.getUser(authorization.slice(7));
    if (authError || !user) {
      return response({ error: "Sesi login tidak valid." }, 401);
    }

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error("logbook-backup admin lookup failed", profileError.message);
      return response({ error: "Gagal memeriksa hak akses admin." }, 500);
    }
    if (profile?.role !== "admin") {
      return response({ error: "Fitur backup hanya tersedia untuk admin." }, 403);
    }

    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("action" in body)) {
      return response({ error: "Aksi backup tidak valid." }, 400);
    }
    const payload = body as Record<string, unknown>;

    if (payload.action === "years") {
      const { data, error } = await adminClient
        .from("activities")
        .select("tahun_pelaksanaan, bulan_mulai_pelaksanaan, bulan_selesai_pelaksanaan")
        .order("bulan_mulai_pelaksanaan", { ascending: false });
      if (error) throw new Error(error.message);

      const yearSet = new Set<number>();
      for (const activity of data ?? []) {
        const parseDateYear = (value: string | null) => {
          const year = Number(value?.slice(0, 4));
          return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null;
        };
        const startYear = parseDateYear(activity.bulan_mulai_pelaksanaan) ?? activity.tahun_pelaksanaan;
        const endYear = parseDateYear(activity.bulan_selesai_pelaksanaan) ?? activity.tahun_pelaksanaan;
        if (!Number.isInteger(startYear) || !Number.isInteger(endYear)) continue;
        for (let year = startYear; year <= endYear; year += 1) {
          if (year >= 2000 && year <= 2100) yearSet.add(year);
        }
      }
      const years = [...yearSet].sort((a, b) => b - a);
      return response({ years });
    }

    if (payload.action === "export") {
      const years = parseYears(payload.years);
      const activitiesById = new Map<string, Record<string, unknown>>();
      for (const year of years) {
        const { data, error } = await adminClient
          .from("activities")
          .select("*, target_outputs(*), monthly_reports(*, support_files(*), monthly_report_outputs(*))")
          .lte("bulan_mulai_pelaksanaan", `${year}-12-31`)
          .gte("bulan_selesai_pelaksanaan", `${year}-01-01`)
          .order("nama_ketua", { ascending: true })
          .order("judul_aktivitas", { ascending: true });
        if (error) throw new Error(error.message);
        for (const activity of data ?? []) activitiesById.set(activity.id, activity);
      }
      const activities = [...activitiesById.values()].sort((a, b) =>
        String(a.nama_ketua ?? "").localeCompare(String(b.nama_ketua ?? "")) ||
        String(a.judul_aktivitas ?? "").localeCompare(String(b.judul_aktivitas ?? "")),
      );

      return response({
        format: "monev-logbook-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        years,
        activities,
      });
    }

    if (payload.action === "delete_years") {
      const years = parseYears(payload.years);
      const { data, error } = await adminClient.rpc("admin_delete_logbook_years", {
        p_years: years,
      });
      if (error) throw new Error(error.message);
      return response({ deletedActivities: Number(data ?? 0) });
    }

    if (payload.action === "restore") {
      if (!Array.isArray(payload.activities) || payload.activities.length === 0) {
        return response({ error: "Backup tidak berisi aktivitas untuk dipulihkan." }, 400);
      }

      // Backup lama mungkin dibuat sebelum monthly_reports.tahun diwajibkan.
      // Isi tahun laporan yang kosong dari tahun aktivitas induk agar sesuai skema terbaru.
      const activities = payload.activities.map((value) => {
        if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
        const activity = value as Record<string, unknown>;
        const reports = activity.monthly_reports;
        if (!Array.isArray(reports)) return activity;

        return {
          ...activity,
          monthly_reports: reports.map((reportValue) => {
            if (typeof reportValue !== "object" || reportValue === null || Array.isArray(reportValue)) {
              return reportValue;
            }
            const report = reportValue as Record<string, unknown>;
            return report.tahun === null || report.tahun === undefined
              ? { ...report, tahun: activity.tahun_pelaksanaan }
              : report;
          }),
        };
      });

      const { data, error } = await adminClient.rpc("admin_restore_logbook_backup", {
        p_activities: activities,
      });
      if (error) throw new Error(error.message);
      return response({ restoredActivities: Number(data ?? 0) });
    }

    return response({ error: "Aksi backup tidak dikenal." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan pada server.";
    console.error("logbook-backup error:", error);
    return response({ error: message }, 500);
  }
});
