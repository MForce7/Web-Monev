import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const PAGE_SIZE = 50;

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const KOLOM_WAJIB = [
  "Uraian Kemajuan Aktivitas",
  "Data Dukung Progres",
  "Jenis Output",
  "Judul Output",
  "Status",
  "Presentase Progress (%)",
  "Output Data Dukung",
];

const KOLOM_PENANDA_ISI = [
  "Uraian Kemajuan Aktivitas",
  "Data Dukung Progres",
  "Jenis Output",
  "Judul Output",
  "Output Data Dukung",
];

type StatusPantau = "Lengkap" | "Belum Lengkap" | "Kosong";
type Sel = { status: StatusPantau; belumSesuai: string[] };
type SupportFileKategoriRow = { kategori: "aktivitas" | "output" };

type MonthlyReportRow = {
  bulan: number;
  tahun: number;
  uraian: string | null;
  output_jenis: string | null;
  output_judul: string | null;
  output_status: string | null;
  output_capaian: number | null;
  support_files: SupportFileKategoriRow[] | null;
};

type ActivityRow = {
  id: string;
  nama_ketua: string | null;
  unit_kerja: string | null;
  judul_aktivitas: string | null;
  bulan_mulai_pelaksanaan: string;
  bulan_selesai_pelaksanaan: string;
  monthly_reports: MonthlyReportRow[] | null;
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function periksaIsi(isi?: Record<string, unknown>): Sel {
  if (!isi) return { status: "Kosong", belumSesuai: ["Belum ada isian utama"] };

  const terisi = (key: string) => {
    const value = isi[key];
    return value !== undefined && value !== null && String(value).trim() !== "";
  };
  if (!KOLOM_PENANDA_ISI.some(terisi)) {
    return { status: "Kosong", belumSesuai: ["Belum ada isian utama"] };
  }

  const kosong = KOLOM_WAJIB.filter((key) => !terisi(key));
  if (kosong.length) return { status: "Belum Lengkap", belumSesuai: kosong };
  return { status: "Lengkap", belumSesuai: [] };
}

function adaFile(files: SupportFileKategoriRow[] | null, kategori: "aktivitas" | "output"): boolean {
  return !!files?.some((file) => file.kategori === kategori);
}

function toIsi(row: MonthlyReportRow | undefined): Record<string, unknown> | undefined {
  if (!row) return undefined;

  return {
    "Uraian Kemajuan Aktivitas": row.uraian,
    "Data Dukung Progres": adaFile(row.support_files, "aktivitas") ? "ada" : "",
    "Jenis Output": row.output_jenis,
    "Judul Output": row.output_judul,
    "Status": row.output_status,
    "Presentase Progress (%)": row.output_capaian,
    "Output Data Dukung": adaFile(row.support_files, "output") ? "ada" : "",
  };
}

function toBarisPantau(row: ActivityRow, year: number) {
  const byBulan = new Map((row.monthly_reports ?? []).filter((report) => report.tahun === year).map((report) => [report.bulan, report]));
  const bulan: Record<string, Sel> = {};

  BULAN.forEach((namaBulan, index) => {
    const date = `${year}-${String(index + 1).padStart(2, "0")}-01`;
    if (date >= row.bulan_mulai_pelaksanaan.slice(0, 10) && date <= row.bulan_selesai_pelaksanaan.slice(0, 10)) {
      bulan[namaBulan] = periksaIsi(toIsi(byBulan.get(index + 1)));
    }
  });

  return {
    id: row.id,
    nama: row.nama_ketua ?? "",
    judul: row.judul_aktivitas ?? "",
    pusatRiset: row.unit_kerja ?? "",
    bulan,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "Sesi login tidak ditemukan." }, 401);
    }

    const token = authorization.slice(7);
    const {
      data: { user },
      error: authError,
    } = await adminClient.auth.getUser(token);

    if (authError || !user) {
      return response({ error: "Sesi login tidak valid." }, 401);
    }

    const body: unknown = await req.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("year" in body) ||
      typeof body.year !== "number" ||
      !Number.isInteger(body.year) ||
      body.year < 2000 ||
      body.year > 2100
    ) {
      return response({ error: "Tahun pemantauan tidak valid." }, 400);
    }

    const year = body.year;
    const rows: ActivityRow[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await adminClient
        .from("activities")
        .select(`
          id, nama_ketua, unit_kerja, judul_aktivitas, bulan_mulai_pelaksanaan, bulan_selesai_pelaksanaan,
          monthly_reports (
            bulan, tahun, uraian,
            output_jenis, output_judul, output_status, output_capaian,
            support_files ( kategori )
          )
        `)
        .lte("bulan_mulai_pelaksanaan", `${year}-12-01`)
        .gte("bulan_selesai_pelaksanaan", `${year}-01-01`)
        .order("nama_ketua", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) throw new Error(error.message);

      const page = (data ?? []) as unknown as ActivityRow[];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }

    return response({ success: true, year, data: rows.map((row) => toBarisPantau(row, year)) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan pada server.";
    console.error("pemantauan-status error:", error);
    return response({ error: message }, 400);
  }
});
