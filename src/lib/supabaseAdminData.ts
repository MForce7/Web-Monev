import { supabase } from './supabase'
import { FunctionsHttpError } from '@supabase/supabase-js'

export interface AdminProfileSummary {
  id: string
  fullName: string
  unitKerja: string
  satuanKerja: string
  role: string
}

export interface ActivityFundingFields {
  kategoriPendanaan: string
  unitPengampuDifa: string
  programSkemaPendanaan: string
}

export interface BulkActivityUpdateResult {
  success: true
  updatedAccounts: number
  updatedActivities: number
}

/** Daftar seluruh profile (untuk list/filter/search di halaman admin) */
export async function fetchAllResearcherProfiles(): Promise<AdminProfileSummary[]> {
  const pageSize = 50
  const profiles: AdminProfileSummary[] = []

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, unit_kerja, satuan_kerja, role')
      .order('full_name', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)

    if (error) throw new Error(error.message)

    const page = data ?? []
    profiles.push(
      ...page.map((p) => ({
        id: p.id,
        fullName: p.full_name ?? '',
        unitKerja: p.unit_kerja ?? '',
        satuanKerja: p.satuan_kerja ?? '',
        role: p.role ?? 'researcher',
      })),
    )
    if (page.length < pageSize) break
  }

  return profiles
}

export async function bulkUpdateActivityFunding(
  activityIds: string[],
  fields: ActivityFundingFields,
): Promise<BulkActivityUpdateResult> {
  const { data, error } = await supabase.functions.invoke<BulkActivityUpdateResult>(
    'manage-researcher',
    {
      body: {
        action: 'bulk_update_activity_funding',
        activityIds,
        fields,
      },
    },
  )

  if (error) {
    let message = error.message
    if (error instanceof FunctionsHttpError) {
      try {
        const detail: unknown = await error.context.clone().json()
        if (
          typeof detail === 'object' &&
          detail !== null &&
          'error' in detail &&
          typeof detail.error === 'string'
        ) {
          message = detail.error
        }
      } catch {
        message = error.message
      }
    }
    throw new Error(message)
  }

  if (
    !data ||
    data.success !== true ||
    !Number.isInteger(data.updatedAccounts) ||
    !Number.isInteger(data.updatedActivities)
  ) {
    throw new Error('Server tidak mengembalikan hasil pembaruan yang valid.')
  }

  return data
}