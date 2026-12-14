import { describe, expect, it } from 'vitest'
import { createEmptyRepairs } from './model'
import { buildPurchaseGroup } from './money'
import { mergeMockRepairs } from './mockData'
import { calculateRepairsStats } from './stats'
import { addRepairItem, addStockBatch, applyStatusForm, splitOffItem } from './workflow'

const today = '2026-12-14'

describe('repair money', () => {
  it('counts whole batches as spent but allocates only used stock to an item profit', () => {
    let repairs = createEmptyRepairs()
    const created = addRepairItem(repairs, { kind: 'accessory', manufacturer: 'Nintendo', model: 'Joy-Con', notes: '', status: 'received', date: '2026-08-05', purchase: { source: 'Vinted', url: '', date: '2026-08-05', cost: 90, currency: 'PLN' } })
    const stocked = addStockBatch(created.repairs, { name: 'Stick', fits: '', supplier: '', unitPrice: 12, quantity: 10, currency: 'PLN', purchaseDate: '2026-08-02', notes: '' })
    repairs = stocked.repairs
    const fix = { date: '2026-08-12', resolvedIssueIds: [], actions: [], stockUsages: [{ batchId: stocked.batch.id, quantity: 2 }], donorItemIds: [], notes: '' }
    const sale = { platform: 'Vinted', price: 160, fees: 0, currency: 'PLN', date: '2026-08-30', notes: '' }
    const result = applyStatusForm(repairs, created.item.id, { status: 'fixed', date: '2026-08-12', patch: { fix } })
    if (!result.ok) throw new Error(result.error)
    const sold = applyStatusForm(result.repairs, created.item.id, { status: 'sold', date: '2026-08-30', patch: { sale } })
    if (!sold.ok) throw new Error(sold.error)

    const group = buildPurchaseGroup(sold.repairs, sold.repairs.items[0])
    expect(group).toMatchObject({ profit: 46, currency: 'PLN', complete: true, settled: true, daysToSell: 25 })

    const stats = calculateRepairsStats(sold.repairs, today)
    expect(stats.spent).toEqual([{ currency: 'PLN', amount: 210 }])
    expect(stats.income).toEqual([{ currency: 'PLN', amount: 160 }])
    expect(stats.realizedProfit).toEqual([{ currency: 'PLN', amount: 46 }])
    expect(stats.stockValue).toEqual([{ currency: 'PLN', amount: 96 }])
  })

  it('keeps a split purchase in progress until every child is final and shows profit so far', () => {
    const created = addRepairItem(createEmptyRepairs(), { kind: 'console', manufacturer: 'Nintendo', model: 'Wii', notes: '', status: 'received', date: '2026-09-04', purchase: { source: 'OLX', url: '', date: '2026-09-01', cost: 60, currency: 'PLN' } })
    const first = splitOffItem(created.repairs, created.item.id, { kind: 'part', model: 'Drive', notes: '', status: 'received', date: '2026-09-06' })
    if (!first.ok) throw new Error(first.error)
    const second = splitOffItem(first.repairs, created.item.id, { kind: 'part', model: 'PSU', notes: '', status: 'received', date: '2026-09-06' })
    if (!second.ok) throw new Error(second.error)
    const sold = applyStatusForm(second.repairs, first.item.id, { status: 'sold', date: '2026-10-02', patch: { sale: { platform: 'Allegro', price: 55, fees: 5, currency: 'PLN', date: '2026-10-02', notes: '' } } })
    if (!sold.ok) throw new Error(sold.error)

    const group = buildPurchaseGroup(sold.repairs, sold.repairs.items[0])
    expect(group).toMatchObject({ profit: -10, hasSale: true, complete: false })
    expect(calculateRepairsStats(sold.repairs, today).capitalTiedUp).toEqual([{ currency: 'PLN', amount: 60 }])
  })

  it('does not compute profit across currencies', () => {
    const created = addRepairItem(createEmptyRepairs(), { kind: 'console', manufacturer: 'Sony', model: 'PSP', notes: '', status: 'received', date: '2026-01-04', purchase: { source: 'eBay', url: '', date: '2026-01-01', cost: 50, currency: 'EUR' } })
    const sold = applyStatusForm(created.repairs, created.item.id, { status: 'sold', date: '2026-02-01', patch: { sale: { platform: 'OLX', price: 300, fees: 0, currency: 'PLN', date: '2026-02-01', notes: '' } } })
    if (!sold.ok) throw new Error(sold.error)
    expect(buildPurchaseGroup(sold.repairs, sold.repairs.items[0])).toMatchObject({ profit: null, mixedCurrency: true })
  })
})

describe('repair dashboard statistics', () => {
  it('summarizes the demo data', () => {
    const { repairs } = mergeMockRepairs(createEmptyRepairs())
    const stats = calculateRepairsStats(repairs, today)

    expect(stats.totalPurchases).toBe(12)
    expect(stats.soldItems).toBe(4)
    expect(stats.statusCounts.filter((entry) => entry.count > 0).map((entry) => entry.status)).toEqual([
      'bought', 'received', 'diagnosed', 'fixed', 'listed', 'sold', 'split', 'written-off', 'kept', 'used-in-repair',
    ])
    expect(stats.best[0].root.model).toBe('PS2 Slim SCPH-77004')
    expect(stats.worst[0].root.model).toBe('Xbox 360 Slim')
    expect(stats.stuck.map((entry) => entry.item.model)).toContain('Mega Drive II')
    expect(stats.monthly[0].currency).toBe('PLN')
    expect(stats.averageDaysToSell).not.toBeNull()
  })
})
