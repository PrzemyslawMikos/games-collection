import { describe, expect, it } from 'vitest'
import { findByCode, formatCode } from './codes'
import { createEmptyRepairs, normalizeRepairs, type RepairsData } from './model'
import { remainingQuantity } from './stock'
import {
  addRepairItem,
  addStockBatch,
  applyStatusForm,
  deleteRepairItem,
  deleteStockBatch,
  donorCandidates,
  splitOffItem,
  updateStockBatch,
  type NewRepairItemValues,
} from './workflow'

const purchase = (cost: number, date = '2026-01-10') => ({ source: 'Vinted', url: '', date, cost, currency: 'PLN' })

const console = (overrides: Partial<NewRepairItemValues> = {}): NewRepairItemValues => ({
  kind: 'console',
  manufacturer: 'Sony',
  model: 'PS2 Slim',
  notes: '',
  status: 'bought',
  date: '2026-01-10',
  purchase: purchase(80),
  ...overrides,
})

const batchValues = { name: 'Stick', fits: '', supplier: 'AliExpress', unitPrice: 12, quantity: 10, currency: 'PLN', purchaseDate: '2026-01-02', notes: '' }

const expectOk = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  expect(result.ok).toBe(true)
  return result as Extract<T, { ok: true }>
}

describe('repair codes', () => {
  it('gives every item and batch a unique code from one counter, prefixed by kind', () => {
    let repairs = createEmptyRepairs()
    const first = addRepairItem(repairs, console())
    repairs = first.repairs
    const second = addRepairItem(repairs, console({ kind: 'accessory' }))
    repairs = second.repairs
    const batch = addStockBatch(repairs, batchValues)

    expect([first.item.code, second.item.code, batch.batch.code]).toEqual(['C0001', 'A0002', 'S0003'])
    expect(findByCode(batch.repairs, ' a0002 ')).toEqual({ type: 'item', id: second.item.id })
    expect(formatCode('P', 123456)).toHaveLength(7)
  })

  it('never reuses a code after a delete', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const deleted = expectOk(deleteRepairItem(created.repairs, created.item.id))
    expect(addRepairItem(deleted.repairs, console()).item.code).toBe('C0002')
  })

  it('moves the counter past codes found in imported data', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const imported: RepairsData = { ...created.repairs, nextCode: 1, items: [{ ...created.item, code: 'C0041' }] }
    expect(normalizeRepairs(imported).nextCode).toBe(42)
  })
})

describe('repair workflow', () => {
  it('records the bought and received dates when an item is registered as already received', () => {
    const { item } = addRepairItem(createEmptyRepairs(), console({ status: 'received', date: '2026-01-14' }))
    expect(item.statusHistory).toEqual([{ status: 'bought', date: '2026-01-10' }, { status: 'received', date: '2026-01-14' }])
  })

  it('keeps later stage data when an item moves back', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const listing = { platform: 'OLX', price: 250, currency: 'PLN', date: '2026-02-01', url: '' }
    const listed = expectOk(applyStatusForm(created.repairs, created.item.id, { status: 'listed', date: '2026-02-01', patch: { listing } }))
    const back = expectOk(applyStatusForm(listed.repairs, created.item.id, { status: 'fixed', date: '2026-02-03', patch: {} }))
    const item = back.repairs.items[0]

    expect(item.status).toBe('fixed')
    expect(item.listing).toEqual(listing)
    expect(item.statusHistory.map((change) => change.status)).toEqual(['bought', 'listed', 'fixed'])
  })

  it('creates a batch for a part bought during a fix and uses part of it', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const fix = { date: '2026-01-20', resolvedIssueIds: [], actions: ['Replaced sticks'], stockUsages: [], donorItemIds: [], notes: '' }
    const fixed = expectOk(applyStatusForm(created.repairs, created.item.id, {
      status: 'fixed',
      date: '2026-01-20',
      patch: { fix },
      newParts: [{ ...batchValues, quantity: 4, usedQuantity: 2 }],
    }))
    const batch = fixed.repairs.stock[0]

    expect(fixed.repairs.items[0].fix?.stockUsages).toEqual([{ batchId: batch.id, quantity: 2 }])
    expect(remainingQuantity(fixed.repairs, batch)).toBe(2)
  })

  it('refuses to use more stock than remains', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const stocked = addStockBatch(created.repairs, { ...batchValues, quantity: 1 })
    const fix = { date: null, resolvedIssueIds: [], actions: [], stockUsages: [{ batchId: stocked.batch.id, quantity: 2 }], donorItemIds: [], notes: '' }
    expect(applyStatusForm(stocked.repairs, created.item.id, { status: 'fixed', date: '2026-01-20', patch: { fix } })).toEqual({ ok: false, error: 'stock-overdrawn' })
  })

  it('splits a root into children that inherit the manufacturer, and moves the root to split', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const split = expectOk(splitOffItem(created.repairs, created.item.id, { kind: 'part', model: 'Disc drive', notes: '', status: 'received', date: '2026-01-15' }))

    expect(split.item).toMatchObject({ code: 'P0002', parentId: created.item.id, manufacturer: 'Sony', purchase: null })
    expect(split.repairs.items.find((item) => item.id === created.item.id)?.status).toBe('split')
    expect(splitOffItem(split.repairs, split.item.id, { kind: 'part', model: 'Screw', notes: '', status: 'received', date: '2026-01-15' })).toEqual({ ok: false, error: 'child-of-child' })
  })

  it('moves donor parts to used-in-repair and releases them when the fix no longer uses them', () => {
    let repairs = addRepairItem(createEmptyRepairs(), console()).repairs
    const donorRoot = repairs.items[0]
    const target = addRepairItem(repairs, console({ model: 'PS2 Fat' }))
    repairs = target.repairs
    const part = expectOk(splitOffItem(repairs, donorRoot.id, { kind: 'part', model: 'Laser', notes: '', status: 'received', date: '2026-01-15' }))
    repairs = part.repairs

    expect(donorCandidates(repairs, target.item.id).map((item) => item.id)).toEqual([part.item.id])
    const fix = { date: '2026-01-20', resolvedIssueIds: [], actions: [], stockUsages: [], donorItemIds: [part.item.id], notes: '' }
    repairs = expectOk(applyStatusForm(repairs, target.item.id, { status: 'fixed', date: '2026-01-20', patch: { fix } })).repairs
    expect(repairs.items.find((item) => item.id === part.item.id)).toMatchObject({ status: 'used-in-repair', usedInItemId: target.item.id })

    repairs = expectOk(deleteRepairItem(repairs, target.item.id)).repairs
    expect(repairs.items.find((item) => item.id === part.item.id)).toMatchObject({ status: 'received', usedInItemId: null })
  })
})

describe('delete and edit safety', () => {
  it('blocks deleting a root that still has children', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const split = expectOk(splitOffItem(created.repairs, created.item.id, { kind: 'part', model: 'Drive', notes: '', status: 'received', date: '2026-01-15' }))
    expect(deleteRepairItem(split.repairs, created.item.id)).toEqual({ ok: false, error: 'has-children' })
  })

  it('blocks deleting a used batch or shrinking it below the used quantity', () => {
    const created = addRepairItem(createEmptyRepairs(), console())
    const stocked = addStockBatch(created.repairs, batchValues)
    const fix = { date: null, resolvedIssueIds: [], actions: [], stockUsages: [{ batchId: stocked.batch.id, quantity: 3 }], donorItemIds: [], notes: '' }
    const fixed = expectOk(applyStatusForm(stocked.repairs, created.item.id, { status: 'fixed', date: '2026-01-20', patch: { fix } }))

    expect(deleteStockBatch(fixed.repairs, stocked.batch.id)).toEqual({ ok: false, error: 'batch-in-use' })
    expect(updateStockBatch(fixed.repairs, stocked.batch.id, { ...batchValues, quantity: 2 })).toEqual({ ok: false, error: 'quantity-below-used' })

    const freed = expectOk(deleteRepairItem(fixed.repairs, created.item.id))
    expect(remainingQuantity(freed.repairs, freed.repairs.stock[0])).toBe(10)
    expect(deleteStockBatch(freed.repairs, stocked.batch.id).ok).toBe(true)
  })
})
