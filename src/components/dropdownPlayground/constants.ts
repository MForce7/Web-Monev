import { DEFAULT_LOGBOOK_DROPDOWN_SETTINGS } from '@lib/logbookDropdownSettings'
import type { FundingCategory } from './types'

export const INITIAL_PENDANAAN_DATA: FundingCategory[] =
  DEFAULT_LOGBOOK_DROPDOWN_SETTINGS.fundingTree

export const INITIAL_TARGET_OUTPUT_OPTIONS =
  DEFAULT_LOGBOOK_DROPDOWN_SETTINGS.targetOutputOptions

export const INITIAL_LOGBOOK_OUTPUT_TYPES =
  DEFAULT_LOGBOOK_DROPDOWN_SETTINGS.outputTypes

let optionIdSequence = 0

export const createDropdownOption = (
  prefix: string,
  name: string,
): { id: string; name: string } => ({
  id: `${prefix}-${Date.now()}-${++optionIdSequence}`,
  name,
})
