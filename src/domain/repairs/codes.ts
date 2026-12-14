import { kindPrefix, STOCK_PREFIX, type RepairKind, type RepairsData } from './model'

export const formatCode = (prefix: string, value: number): string => `${prefix}${String(value).padStart(4, '0')}`

/** Reserves the next code from the shared counter. Codes are never reused, even after a delete. */
export const allocateCode = (repairs: RepairsData, kind: RepairKind | 'stock'): { code: string; repairs: RepairsData } => {
  const prefix = kind === 'stock' ? STOCK_PREFIX : kindPrefix[kind]
  return { code: formatCode(prefix, repairs.nextCode), repairs: { ...repairs, nextCode: repairs.nextCode + 1 } }
}

export const normalizeCode = (value: string): string => value.trim().toUpperCase()

export const findByCode = (repairs: RepairsData, value: string): { type: 'item' | 'stock'; id: string } | null => {
  const code = normalizeCode(value)
  if (!code) return null
  const item = repairs.items.find((candidate) => candidate.code === code)
  if (item) return { type: 'item', id: item.id }
  const batch = repairs.stock.find((candidate) => candidate.code === code)
  return batch ? { type: 'stock', id: batch.id } : null
}
