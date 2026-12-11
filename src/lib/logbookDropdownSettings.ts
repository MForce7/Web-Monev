import { hasKeterangan, JENIS_OUTPUT, STATUS_BY_JENIS } from './config'

export interface DropdownOption {
  id: string
  name: string
}

export interface LogbookOutputType extends DropdownOption {
  statuses: DropdownOption[]
  hasKeterangan: boolean
}

export interface FundingProgram extends DropdownOption {
  value: string
  locked?: boolean
}

export interface FundingUnit extends DropdownOption {
  value: string
  programs: FundingProgram[]
  locked?: boolean
}

export interface FundingCategory extends DropdownOption {
  value: string
  units: FundingUnit[]
  locked?: boolean
}

export interface GlobalLogbookDropdownSettings {
  fundingTree: FundingCategory[]
  targetOutputOptions: DropdownOption[]
  outputTypes: LogbookOutputType[]
}

const option = (id: string, name: string, value = name): FundingProgram => ({ id, name, value })

export const DEFAULT_LOGBOOK_DROPDOWN_SETTINGS: GlobalLogbookDropdownSettings = {
  fundingTree: [
    {
      id: 'kat-1',
      name: 'Rupiah Murni',
      value: 'Rupiah Murni',
      units: [
        {
          id: 'unit-1-1',
          name: 'ORPA (Organisasi Riset Penerbangan dan Antariksa)',
          value: 'ORPA',
          programs: [
            option('prog-1-1-1', 'RIIM (Riset dan Inovasi untuk Indonesia Maju)', 'RIIM'),
            option('prog-1-1-2', 'PRIS (Program Riset Inovasi Substantif / Strategis)', 'PRIS'),
            option('prog-1-1-3', 'Hibah'),
          ],
        },
        {
          id: 'unit-1-2',
          name: 'DFRI (Deputi Bidang Fasilitasi Riset dan Inovasi)',
          value: 'DFRI',
          programs: [option('prog-1-2-1', 'SBKU')],
        },
      ],
    },
    {
      id: 'kat-2',
      name: 'PNBP',
      value: 'PNBP',
      units: [
        {
          id: 'unit-2-1',
          name: 'ORPA (Organisasi Riset Penerbangan dan Antariksa)',
          value: 'ORPA',
          programs: [],
        },
      ],
    },
  ],
  targetOutputOptions: JENIS_OUTPUT.map((name, index) => ({
    id: `target-output-${index + 1}`,
    name,
  })),
  outputTypes: JENIS_OUTPUT.map((name, index) => ({
    id: `logbook-output-${index + 1}`,
    name,
    statuses: (STATUS_BY_JENIS[name] ?? []).map((status, statusIndex) => ({
      id: `status-${index + 1}-${statusIndex + 1}`,
      name: status,
    })),
    hasKeterangan: hasKeterangan(name),
  })),
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOption(value: unknown): value is Record<string, unknown> & DropdownOption {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0
}

function hasUniqueStringField(items: unknown[], field: string): boolean {
  const values = items.flatMap((item) => {
    if (!isRecord(item)) return []
    const value = item[field]
    return typeof value === 'string' ? [value] : []
  })
  return values.length === items.length && new Set(values).size === values.length
}

export function isGlobalLogbookDropdownSettings(
  value: unknown,
): value is GlobalLogbookDropdownSettings {
  if (!isRecord(value)) return false
  if (!Array.isArray(value.fundingTree) || !Array.isArray(value.targetOutputOptions) || !Array.isArray(value.outputTypes)) {
    return false
  }

  const validFunding = value.fundingTree.length > 0 &&
    hasUniqueStringField(value.fundingTree, 'id') &&
    hasUniqueStringField(value.fundingTree, 'value') &&
    value.fundingTree.every((category) =>
    isOption(category) &&
    typeof category.value === 'string' &&
    category.value.trim().length > 0 &&
    Array.isArray(category.units) &&
    hasUniqueStringField(category.units, 'id') &&
    hasUniqueStringField(category.units, 'value') &&
    category.units.every((unit) =>
      isOption(unit) &&
      typeof unit.value === 'string' &&
      unit.value.trim().length > 0 &&
      Array.isArray(unit.programs) &&
      hasUniqueStringField(unit.programs, 'id') &&
      hasUniqueStringField(unit.programs, 'value') &&
      unit.programs.every((program) =>
        isOption(program) &&
        typeof program.value === 'string' &&
        program.value.trim().length > 0,
      ),
    ),
  )

  const validOutputs = value.targetOutputOptions.length > 0 &&
    value.targetOutputOptions.every(isOption) &&
    hasUniqueStringField(value.targetOutputOptions, 'id') &&
    hasUniqueStringField(value.targetOutputOptions, 'name')
  const validTypes = value.outputTypes.length > 0 &&
    value.outputTypes.every((type) =>
    isOption(type) &&
    typeof type.hasKeterangan === 'boolean' &&
    Array.isArray(type.statuses) &&
    type.statuses.length > 0 &&
    hasUniqueStringField(type.statuses, 'id') &&
    hasUniqueStringField(type.statuses, 'name') &&
    type.statuses.every(isOption),
  ) &&
    hasUniqueStringField(value.outputTypes, 'id') &&
    hasUniqueStringField(value.outputTypes, 'name')

  return validFunding && validOutputs && validTypes
}
