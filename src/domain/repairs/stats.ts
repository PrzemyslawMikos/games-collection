import { differenceInDays, isValidDateOnly, todayDateOnly } from '../dateOnly'
import { sumByCurrency, type CurrencyTotal } from '../stats'
import { remainingQuantity } from './stock'
import { batchTotal, netIncomeOf, purchaseGroups, type Money, type PurchaseGroup } from './money'
import { repairKinds, repairStatuses, workflowStatuses, type RepairItem, type RepairKind, type RepairsData, type RepairStatus } from './model'

export const STUCK_AFTER_DAYS = 30

export interface CurrencyPercent {
  currency: string
  percent: number
}

export interface ProfitBreakdown {
  label: string
  currency: string
  amount: number
  count: number
}

export interface MonthlyCashflow {
  currency: string
  points: Array<{ period: string; spent: number; income: number }>
}

export interface RepairsStats {
  totalItems: number
  totalPurchases: number
  soldItems: number
  spent: CurrencyTotal[]
  income: CurrencyTotal[]
  balance: CurrencyTotal[]
  realizedProfit: CurrencyTotal[]
  roi: CurrencyPercent[]
  averageProfit: CurrencyTotal[]
  capitalTiedUp: CurrencyTotal[]
  listedValue: CurrencyTotal[]
  stockValue: CurrencyTotal[]
  statusCounts: Array<{ status: RepairStatus; count: number }>
  sellThrough: number | null
  averageDaysToSell: number | null
  averageDaysPerStage: Array<{ status: RepairStatus; days: number }>
  stuck: Array<{ item: RepairItem; days: number }>
  profitByManufacturer: ProfitBreakdown[]
  profitByKind: Array<ProfitBreakdown & { kind: RepairKind }>
  best: PurchaseGroup[]
  worst: PurchaseGroup[]
  monthly: MonthlyCashflow[]
  groups: PurchaseGroup[]
}

const mergeTotals = (left: CurrencyTotal[], right: CurrencyTotal[], sign = 1): CurrencyTotal[] =>
  sumByCurrency([...left, ...right.map((value) => ({ ...value, amount: value.amount * sign }))])

const average = (values: number[]): number | null =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null

const daysBetween = (from: string, to: string): number | null =>
  isValidDateOnly(from) && isValidDateOnly(to) ? differenceInDays(from, to) : null

const breakdown = (groups: PurchaseGroup[], labelOf: (group: PurchaseGroup) => string): ProfitBreakdown[] => {
  const totals = new Map<string, ProfitBreakdown>()
  for (const group of groups) {
    if (group.profit === null || group.currency === null) continue
    const label = labelOf(group)
    const key = `${label}\u0000${group.currency}`
    const current = totals.get(key) ?? { label, currency: group.currency, amount: 0, count: 0 }
    totals.set(key, { ...current, amount: current.amount + group.profit, count: current.count + 1 })
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label))
}

const monthOf = (date: string | null | undefined): string | null => date && isValidDateOnly(date) ? date.slice(0, 7) : null

const monthRange = (first: string, last: string): string[] => {
  const periods: string[] = []
  let [year, month] = first.split('-').map(Number)
  const [lastYear, lastMonth] = last.split('-').map(Number)
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    periods.push(`${year}-${String(month).padStart(2, '0')}`)
    month += 1
    if (month === 13) {
      month = 1
      year += 1
    }
  }
  return periods
}

const createMonthly = (repairs: RepairsData): MonthlyCashflow[] => {
  const entries: Array<{ period: string; currency: string; spent: number; income: number }> = []
  for (const item of repairs.items) {
    const purchaseMonth = monthOf(item.purchase?.date)
    if (item.purchase?.cost != null && purchaseMonth) entries.push({ period: purchaseMonth, currency: item.purchase.currency, spent: item.purchase.cost, income: 0 })
    const income = netIncomeOf(item)
    const saleMonth = monthOf(item.sale?.date)
    if (income && saleMonth) entries.push({ period: saleMonth, currency: income.currency, spent: 0, income: income.amount })
  }
  for (const batch of repairs.stock) {
    const month = monthOf(batch.purchaseDate)
    if (month) entries.push({ period: month, currency: batch.currency, spent: batchTotal(batch).amount, income: 0 })
  }
  const currencies = [...new Set(entries.map((entry) => entry.currency))].sort()
  return currencies.map((currency) => {
    const own = entries.filter((entry) => entry.currency === currency)
    const periods = own.map((entry) => entry.period).sort()
    return {
      currency,
      points: monthRange(periods[0], periods[periods.length - 1]).map((period) => ({
        period,
        spent: own.filter((entry) => entry.period === period).reduce((sum, entry) => sum + entry.spent, 0),
        income: own.filter((entry) => entry.period === period).reduce((sum, entry) => sum + entry.income, 0),
      })),
    }
  })
}

export const calculateRepairsStats = (repairs: RepairsData, today = todayDateOnly()): RepairsStats => {
  const groups = purchaseGroups(repairs)
  const roots = groups.map((group) => group.root)
  const spent = sumByCurrency([
    ...roots.map((root) => ({ amount: root.purchase?.cost ?? null, currency: root.purchase?.currency ?? 'PLN' })),
    ...repairs.stock.map(batchTotal),
  ])
  const income = sumByCurrency(repairs.items.map(netIncomeOf).filter((value): value is Money => value !== null))
  const settled = groups.filter((group) => group.settled && group.profit !== null && group.currency !== null)
  const realizedProfit = sumByCurrency(settled.map((group) => ({ amount: group.profit, currency: group.currency as string })))
  const settledCost = sumByCurrency(settled.flatMap((group) => group.cost))
  const roi = realizedProfit.flatMap((profit) => {
    const cost = settledCost.find((value) => value.currency === profit.currency)?.amount ?? 0
    return cost > 0 ? [{ currency: profit.currency, percent: (profit.amount / cost) * 100 }] : []
  })
  const averageProfit = realizedProfit.map((profit) => ({
    currency: profit.currency,
    amount: profit.amount / settled.filter((group) => group.currency === profit.currency).length,
  }))
  const capitalTiedUp = sumByCurrency(groups.filter((group) => !group.complete).flatMap((group) => group.cost))
  const listedValue = sumByCurrency(repairs.items
    .filter((item) => item.status === 'listed' && item.listing)
    .map((item) => ({ amount: item.listing?.price ?? null, currency: item.listing?.currency ?? 'PLN' })))
  const stockValue = sumByCurrency(repairs.stock.map((batch) => ({ amount: remainingQuantity(repairs, batch) * batch.unitPrice, currency: batch.currency })))
    .filter((value) => value.amount > 0)

  const statusCounts = repairStatuses.map((status) => ({ status, count: repairs.items.filter((item) => item.status === status).length }))
  const sellable = repairs.items.filter((item) => (workflowStatuses as readonly string[]).includes(item.status))
  const soldItems = repairs.items.filter((item) => item.status === 'sold')

  const daysToSell = soldItems.flatMap((item) => {
    const root = item.parentId ? repairs.items.find((candidate) => candidate.id === item.parentId) : item
    const days = root?.purchase?.date && item.sale?.date ? daysBetween(root.purchase.date, item.sale.date) : null
    return days === null ? [] : [days]
  })

  const stageDurations = new Map<RepairStatus, number[]>()
  for (const item of repairs.items) {
    item.statusHistory.forEach((change, index) => {
      const next = item.statusHistory[index + 1]
      if (!next) return
      const days = daysBetween(change.date, next.date)
      if (days === null || days < 0) return
      stageDurations.set(change.status, [...(stageDurations.get(change.status) ?? []), days])
    })
  }
  const averageDaysPerStage = workflowStatuses
    .filter((status) => status !== 'sold')
    .flatMap((status) => {
      const days = average(stageDurations.get(status) ?? [])
      return days === null ? [] : [{ status: status as RepairStatus, days }]
    })

  const stuck = repairs.items
    .filter((item) => item.status !== 'sold' && (workflowStatuses as readonly string[]).includes(item.status))
    .flatMap((item) => {
      const since = item.statusHistory[item.statusHistory.length - 1]?.date
      const days = since ? daysBetween(since, today) : null
      return days !== null && days > STUCK_AFTER_DAYS ? [{ item, days }] : []
    })
    .sort((a, b) => b.days - a.days)

  const ranked = settled.filter((group) => group.hasSale)
  const kindLabels = new Map<string, RepairKind>(repairKinds.map((kind) => [kind, kind]))

  return {
    totalItems: repairs.items.length,
    totalPurchases: roots.length,
    soldItems: soldItems.length,
    spent,
    income,
    balance: mergeTotals(income, spent, -1),
    realizedProfit,
    roi,
    averageProfit,
    capitalTiedUp,
    listedValue,
    stockValue,
    statusCounts,
    sellThrough: sellable.length ? (soldItems.length / sellable.length) * 100 : null,
    averageDaysToSell: average(daysToSell),
    averageDaysPerStage,
    stuck,
    profitByManufacturer: breakdown(settled, (group) => group.root.manufacturer.trim() || '—'),
    profitByKind: breakdown(settled, (group) => group.root.kind).map((entry) => ({ ...entry, kind: kindLabels.get(entry.label) ?? 'other' })),
    best: [...ranked].sort((a, b) => (b.profit ?? 0) - (a.profit ?? 0)).slice(0, 5),
    worst: [...ranked].sort((a, b) => (a.profit ?? 0) - (b.profit ?? 0)).slice(0, 5),
    monthly: createMonthly(repairs),
    groups,
  }
}
