import type { RepairItem } from '../../domain/repairs/model'
import { normalizeSuggestion } from '../../domain/suggestions'

export const matchesItem = (item: RepairItem, query: string): boolean => {
  const normalized = normalizeSuggestion(query)
  if (!normalized) return true
  return [item.code, item.model, item.manufacturer, item.notes].some((value) => normalizeSuggestion(value).includes(normalized))
}
