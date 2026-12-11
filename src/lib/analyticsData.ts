import { supabase } from './supabase'
import type { LeaderboardData } from '@components/dashboard_2/leaderboard'
import type { DashboardData } from '@/types/dashboard'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasProgramCharts(value: unknown): boolean {
  if (!isRecord(value)) return false
  const triwulan = value.triwulan
  if (!isRecord(triwulan)) return false

  const categories = ['publikasi', 'purwarupa', 'ki', 'model', 'paten', 'hakCipta']
  return ['I', 'II', 'III', 'IV'].every((quarter) => {
    const quarterData = triwulan[quarter]
    const programs = isRecord(quarterData) ? quarterData.programRealisasi : null
    return isRecord(programs) && ['RIIM', 'PRIS'].every((program) => {
      const values = programs[program]
      return isRecord(values) && categories.every((category) => typeof values[category] === 'number')
    })
  })
}

export async function fetchLeaderboardData(year: number): Promise<LeaderboardData> {
  const { data, error } = await supabase.rpc('get_completion_leaderboard', { p_year: year })
  if (error) throw new Error(error.message)

  return {
    'Status Kelengkapan Data': (data ?? []).map((row: { nama: string; pr: string; persen: number }) => ({
      nama: row.nama,
      PR: row.pr,
      persen: row.persen,
    })),
  }
}

export async function fetchTriwulanDashboardData(year: number): Promise<DashboardData> {
  const { data, error } = await supabase.rpc('get_triwulan_dashboard', { p_year: year })
  if (error) throw new Error(error.message)

  if (!hasProgramCharts(data)) {
    throw new Error('Data grafik RIIM/PRIS belum tersedia. Terapkan migrasi dashboard terbaru lalu muat ulang.')
  }

  return data as DashboardData
}