import type { PerisetImport } from "@lib/excelPeriset";

const STORAGE_KEY = "monev:temporary-researcher-import:v1";
const EXPIRY_MS = 24 * 60 * 60 * 1000;

type TemporaryImport = { expiresAt: number; data: PerisetImport[] };

function readStored(): TemporaryImport | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<TemporaryImport>;
    if (!Array.isArray(value.data) || typeof value.expiresAt !== "number" || value.expiresAt <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return value as TemporaryImport;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function saveTemporaryResearcherImport(data: PerisetImport[]) {
  const expiresAt = Date.now() + EXPIRY_MS;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ data, expiresAt } satisfies TemporaryImport));
  return expiresAt;
}

export function loadTemporaryResearcherImport() {
  return readStored();
}

export function clearTemporaryResearcherImport() {
  localStorage.removeItem(STORAGE_KEY);
}

export function formatTemporaryExpiry(expiresAt: number) {
  return new Date(expiresAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}
