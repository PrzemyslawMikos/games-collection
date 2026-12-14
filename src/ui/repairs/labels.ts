import type { RepairKind, RepairStatus, Verdict } from '../../domain/repairs/model'
import type { RepairError } from '../../domain/repairs/workflow'
import type { CurrencyTotal } from '../../domain/stats'
import type { Locale, TranslationKey } from '../../i18n'
import { formatMoney } from '../format'

export const statusLabelKey: Record<RepairStatus, TranslationKey> = {
  bought: 'repairs.status.bought',
  received: 'repairs.status.received',
  diagnosed: 'repairs.status.diagnosed',
  fixed: 'repairs.status.fixed',
  listed: 'repairs.status.listed',
  sold: 'repairs.status.sold',
  split: 'repairs.status.split',
  'written-off': 'repairs.status.writtenOff',
  kept: 'repairs.status.kept',
  'used-in-repair': 'repairs.status.usedInRepair',
}

export const kindLabelKey: Record<RepairKind, TranslationKey> = {
  console: 'repairs.kind.console',
  accessory: 'repairs.kind.accessory',
  part: 'repairs.kind.part',
  game: 'repairs.kind.game',
  other: 'repairs.kind.other',
}

export const verdictLabelKey: Record<Verdict, TranslationKey> = {
  repairable: 'repairs.verdict.repairable',
  works: 'repairs.verdict.works',
  'for-parts': 'repairs.verdict.forParts',
  'not-worth-it': 'repairs.verdict.notWorthIt',
}

export const formatTotals = (totals: CurrencyTotal[], locale: Locale, fallbackCurrency = 'PLN'): string =>
  totals.map((total) => formatMoney(total.amount, total.currency, locale)).join(' + ') || formatMoney(0, fallbackCurrency, locale)

export const formatSigned = (amount: number, currency: string, locale: Locale): string =>
  `${amount > 0 ? '+' : ''}${formatMoney(amount, currency, locale)}`

export const parseAmount = (value: string): number | null => {
  if (!value.trim()) return null
  const parsed = Number(value.replace(',', '.'))
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

export const manufacturerSeeds = ['Nintendo', 'Sony', 'Microsoft', 'Sega']
export const platformSeeds = ['Vinted', 'Allegro', 'OLX', 'eBay']

export const repairErrorKey: Record<RepairError, TranslationKey> = {
  'not-found': 'repairs.error.notFound',
  'has-children': 'repairs.error.hasChildren',
  'batch-in-use': 'repairs.error.batchInUse',
  'stock-overdrawn': 'repairs.error.stockOverdrawn',
  'quantity-below-used': 'repairs.error.quantityBelowUsed',
  'child-of-child': 'repairs.error.childOfChild',
}

export type StageForm = 'diagnosis' | 'fix' | 'listing' | 'sale' | 'simple'

export const stageFormFor = (status: RepairStatus): StageForm => {
  if (status === 'diagnosed') return 'diagnosis'
  if (status === 'fixed') return 'fix'
  if (status === 'listed') return 'listing'
  if (status === 'sold') return 'sale'
  return 'simple'
}
