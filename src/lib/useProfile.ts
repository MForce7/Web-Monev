import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'

export interface ProfileData {
  fullName: string
  unitKerja: string
  satuanKerja: string
  role: string
  avatarFileId: string | null
}

export function useProfile(userId: string | undefined) {
  const query = useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ProfileData | null> => {
      if (!userId) return null

      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, unit_kerja, satuan_kerja, role, avatar_file_id')
        .eq('id', userId)
        .maybeSingle()

      if (error) throw new Error(error.message)
      if (!data) return null

      return {
        fullName: data.full_name ?? '',
        unitKerja: data.unit_kerja ?? '',
        satuanKerja: data.satuan_kerja ?? '',
        role: data.role ?? 'researcher',
        avatarFileId: data.avatar_file_id ?? null,
      }
    },
  })

  return {
    profile: query.data ?? null,
    loading: Boolean(userId && query.isPending),
    error: query.error instanceof Error ? query.error.message : null,
  }
}