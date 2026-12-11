import { createContext, useContext } from 'react'
import type { GlobalLogbookDropdownSettings } from './logbookDropdownSettings'

export interface LogbookDropdownSettingsContextValue {
  settings: GlobalLogbookDropdownSettings
  isLoading: boolean
  isSaving: boolean
  loadError: string | null
  saveSettings: (settings: GlobalLogbookDropdownSettings) => Promise<void>
}

export const LogbookDropdownSettingsContext =
  createContext<LogbookDropdownSettingsContextValue | undefined>(undefined)

export function useLogbookDropdownSettings() {
  const context = useContext(LogbookDropdownSettingsContext)
  if (!context) {
    throw new Error('useLogbookDropdownSettings harus dipakai di dalam LogbookDropdownSettingsProvider.')
  }
  return context
}
