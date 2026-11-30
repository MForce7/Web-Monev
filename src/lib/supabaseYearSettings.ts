import { supabase } from "./supabase";

export async function fetchAvailableLogbookYears(): Promise<number[]> {
  const { data, error } = await supabase.rpc("get_available_logbook_years");

  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) throw new Error("Server tidak mengembalikan daftar tahun logbook.");

  return data.filter(
    (year: unknown): year is number =>
      typeof year === "number" && Number.isInteger(year) && year >= 2000 && year <= 2100,
  );
}

export async function fetchGlobalLogbookYears(): Promise<number[]> {
  const { data, error } = await supabase
    .from("logbook_year_settings")
    .select("global_years")
    .eq("id", true)
    .single<{ global_years: number[] }>();

  if (error) throw new Error(error.message);
  return data.global_years;
}

export async function saveGlobalLogbookYears(years: number[]): Promise<void> {
  const { error } = await supabase.rpc("set_global_logbook_years", { p_years: years });
  if (error) throw new Error(error.message);
}

export async function saveResearcherLogbookYears(
  researcherId: string,
  years: number[] | null,
): Promise<void> {
  const { error } = await supabase.rpc("set_researcher_logbook_years", {
    p_researcher_id: researcherId,
    p_years: years,
  });
  if (error) throw new Error(error.message);
}
