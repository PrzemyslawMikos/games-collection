import { differenceInDays, isValidDateOnly } from '../dateOnly'
import { sumByCurrency, type CurrencyTotal } from '../stats'
import { finalStatuses, type PartBatch, type RepairItem, type RepairsData } from './model'

export interface Money {
  amount: number
  currency: string
}

export const batchTotal = (batch: PartBatch): Money => ({ amount: batch.unitPrice * batch.quantity, currency: batch.currency })

/** Cost of the stock used to fix an item, allocated at the batch's unit price. */
export const stockCostOf = (repairs: RepairsData, item: RepairItem): Money[] =>
  (item.fix?.stockUsages ?? []).flatMap((usage) => {
    const batch = repairs.stock.find((candidate) => candidate.id === usage.batchId)
    return batch ? [{ amount: batch.unitPrice * usage.quantity, currency: batch.currency }] : []
  })

export const netIncomeOf = (item: RepairItem): Money | null =>
  item.sale ? { amount: item.sale.price - item.sale.fees, currency: item.sale.currency } : null

/** One purchase: the bought root and everything split off it. Profit is only computed when a single currency is involved. */
export interface PurchaseGroup {
  root: RepairItem
  children: RepairItem[]
  cost: CurrencyTotal[]
  income: CurrencyTotal[]
  currency: string | null
  profit: number | null
  mixedCurrency: boolean
  marginPercent: number | null
  hasSale: boolean
  complete: boolean
  settled: boolean
  lastSaleDate: string | null
  daysToSell: number | null
  salePlatforms: string[]
}

const isFinal = (item: RepairItem): boolean => finalStatuses.includes(item.status)

export const buildPurchaseGroup = (repairs: RepairsData, root: RepairItem): PurchaseGroup => {
  const children = repairs.items.filter((item) => item.parentId === root.id)
  const members = [root, ...children]
  const costEntries: Money[] = [
    ...(root.purchase?.cost != null ? [{ amount: root.purchase.cost, currency: root.purchase.currency }] : []),
    ...members.flatMap((item) => stockCostOf(repairs, item)),
  ]
  const incomeEntries = members.map(netIncomeOf).filter((value): value is Money => value !== null)
  const cost = sumByCurrency(costEntries)
  const income = sumByCurrency(incomeEntries)
  const currencies = new Set([...cost, ...income].map((value) => value.currency))
  const mixedCurrency = currencies.size > 1
  const currency = currencies.size === 1 ? [...currencies][0] : null
  const costAmount = cost.reduce((sum, value) => sum + value.amount, 0)
  const incomeAmount = income.reduce((sum, value) => sum + value.amount, 0)
  const profit = mixedCurrency ? null : incomeAmount - costAmount
  const workItems = children.length > 0 ? children : [root]
  const complete = workItems.every(isFinal)
  const sold = members.filter((item) => item.sale !== null && item.status === 'sold')
  const saleDates = sold.map((item) => item.sale?.date).filter((date): date is string => Boolean(date)).sort()
  const lastSaleDate = saleDates.length ? saleDates[saleDates.length - 1] : null
  const purchaseDate = root.purchase?.date ?? null
  return {
    root,
    children,
    cost,
    income,
    currency,
    profit,
    mixedCurrency,
    marginPercent: profit !== null && costAmount > 0 ? (profit / costAmount) * 100 : null,
    hasSale: sold.length > 0,
    complete,
    settled: complete && workItems.some((item) => item.status === 'sold' || item.status === 'written-off'),
    lastSaleDate,
    daysToSell: lastSaleDate && purchaseDate && isValidDateOnly(purchaseDate) ? differenceInDays(purchaseDate, lastSaleDate) : null,
    salePlatforms: [...new Set(sold.map((item) => item.sale?.platform.trim() ?? '').filter(Boolean))],
  }
}

export const purchaseGroups = (repairs: RepairsData): PurchaseGroup[] =>
  repairs.items.filter((item) => item.parentId === null).map((root) => buildPurchaseGroup(repairs, root))

/** Profit or loss of a single item: its own sale minus its own purchase and stock used. Children carry no purchase cost. */
export const itemProfit = (repairs: RepairsData, item: RepairItem): { amount: number; currency: string } | null => {
  const income = netIncomeOf(item)
  const costs = [
    ...(item.purchase?.cost != null ? [{ amount: item.purchase.cost, currency: item.purchase.currency }] : []),
    ...stockCostOf(repairs, item),
  ]
  if (!income) return null
  if (costs.some((cost) => cost.currency !== income.currency)) return null
  return { amount: income.amount - costs.reduce((sum, cost) => sum + cost.amount, 0), currency: income.currency }
}
