import { todayDateOnly } from '../dateOnly'
import { makeId, now } from '../model'
import { allocateCode } from './codes'
import {
  finalStatuses,
  type PartBatch,
  type RepairFix,
  type RepairItem,
  type RepairKind,
  type RepairPurchase,
  type RepairsData,
  type RepairStatus,
  type Verdict,
} from './model'
import { overdrawnBatches, usedQuantity } from './stock'

export interface NewRepairItemValues {
  kind: RepairKind
  manufacturer: string
  model: string
  notes: string
  status: 'bought' | 'received'
  date: string
  purchase: RepairPurchase
}

export interface ChildItemValues {
  kind: RepairKind
  model: string
  notes: string
  status: RepairStatus
  date: string
}

export type BatchValues = Pick<PartBatch, 'name' | 'fits' | 'supplier' | 'unitPrice' | 'quantity' | 'currency' | 'purchaseDate' | 'notes'>

export type ItemPatch = Partial<Pick<RepairItem, 'kind' | 'manufacturer' | 'model' | 'notes' | 'purchase' | 'diagnosis' | 'fix' | 'listing' | 'sale'>>

/** A part bought while fixing: it becomes a stock batch and `usedQuantity` of it is used right away. */
export type NewPartValues = BatchValues & { usedQuantity: number }

export type RepairResult<T = Record<never, never>> = ({ ok: true; repairs: RepairsData } & T) | { ok: false; error: RepairError }
export type RepairError = 'not-found' | 'has-children' | 'batch-in-use' | 'stock-overdrawn' | 'quantity-below-used' | 'child-of-child'

const fail = (error: RepairError): { ok: false; error: RepairError } => ({ ok: false, error })

const blankItem = (id: string, code: string, timestamp: string): Omit<RepairItem, 'kind' | 'manufacturer' | 'model' | 'status' | 'statusHistory'> => ({
  id,
  code,
  parentId: null,
  purchase: null,
  diagnosis: null,
  fix: null,
  listing: null,
  sale: null,
  usedInItemId: null,
  notes: '',
  createdAt: timestamp,
  updatedAt: timestamp,
})

export const addRepairItem = (repairs: RepairsData, values: NewRepairItemValues, timestamp = now()): { repairs: RepairsData; item: RepairItem } => {
  const allocated = allocateCode(repairs, values.kind)
  const history = values.status === 'received'
    ? [{ status: 'bought' as const, date: values.purchase.date ?? values.date }, { status: 'received' as const, date: values.date }]
    : [{ status: 'bought' as const, date: values.purchase.date ?? values.date }]
  const item: RepairItem = {
    ...blankItem(makeId('repair'), allocated.code, timestamp),
    kind: values.kind,
    manufacturer: values.manufacturer.trim(),
    model: values.model.trim(),
    notes: values.notes.trim(),
    status: values.status,
    statusHistory: history,
    purchase: values.purchase,
  }
  return { repairs: { ...allocated.repairs, items: [...allocated.repairs.items, item] }, item }
}

const withStatus = (item: RepairItem, status: RepairStatus, date: string, timestamp: string): RepairItem => {
  if (item.status === status) return item
  return { ...item, status, statusHistory: [...item.statusHistory, { status, date }], updatedAt: timestamp }
}

export const splitOffItem = (repairs: RepairsData, rootId: string, values: ChildItemValues, timestamp = now()): RepairResult<{ item: RepairItem }> => {
  const root = repairs.items.find((item) => item.id === rootId)
  if (!root) return fail('not-found')
  if (root.parentId !== null) return fail('child-of-child')
  const allocated = allocateCode(repairs, values.kind)
  const item: RepairItem = {
    ...blankItem(makeId('repair'), allocated.code, timestamp),
    kind: values.kind,
    parentId: root.id,
    manufacturer: root.manufacturer,
    model: values.model.trim(),
    notes: values.notes.trim(),
    status: values.status,
    statusHistory: [{ status: values.status, date: values.date }],
  }
  const items = allocated.repairs.items.map((candidate) => candidate.id === root.id ? withStatus(candidate, 'split', values.date, timestamp) : candidate)
  return { ok: true, repairs: { ...allocated.repairs, items: [...items, item] }, item }
}

export const updateRepairItem = (repairs: RepairsData, itemId: string, patch: ItemPatch, timestamp = now()): RepairsData => ({
  ...repairs,
  items: repairs.items.map((item) => item.id === itemId ? { ...item, ...patch, updatedAt: timestamp } : item),
})

/** Edits the date of the newest history entry, so a back-dated move can be corrected later. */
export const setCurrentStatusDate = (repairs: RepairsData, itemId: string, date: string, timestamp = now()): RepairsData => ({
  ...repairs,
  items: repairs.items.map((item) => item.id !== itemId || item.statusHistory.length === 0 ? item : {
    ...item,
    statusHistory: [...item.statusHistory.slice(0, -1), { ...item.statusHistory[item.statusHistory.length - 1], date }],
    updatedAt: timestamp,
  }),
})

/** Keeps donor parts in sync with the donor list of a fix: newly used parts leave the board, released parts come back as received. */
const syncDonors = (repairs: RepairsData, itemId: string, previous: string[], next: string[], date: string, timestamp: string): RepairsData => {
  const added = next.filter((donorId) => !previous.includes(donorId))
  const removed = previous.filter((donorId) => !next.includes(donorId))
  if (added.length === 0 && removed.length === 0) return repairs
  return {
    ...repairs,
    items: repairs.items.map((item) => {
      if (added.includes(item.id)) return { ...withStatus(item, 'used-in-repair', date, timestamp), usedInItemId: itemId }
      if (removed.includes(item.id) && item.usedInItemId === itemId) return { ...withStatus(item, 'received', date, timestamp), usedInItemId: null }
      return item
    }),
  }
}

export const addStockBatch = (repairs: RepairsData, values: BatchValues, timestamp = now()): { repairs: RepairsData; batch: PartBatch } => {
  const allocated = allocateCode(repairs, 'stock')
  const batch: PartBatch = {
    id: makeId('stock'),
    code: allocated.code,
    ...values,
    name: values.name.trim(),
    fits: values.fits.trim(),
    supplier: values.supplier.trim(),
    notes: values.notes.trim(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  return { repairs: { ...allocated.repairs, stock: [...allocated.repairs.stock, batch] }, batch }
}

export const updateStockBatch = (repairs: RepairsData, batchId: string, values: BatchValues, timestamp = now()): RepairResult => {
  if (!repairs.stock.some((batch) => batch.id === batchId)) return fail('not-found')
  if (values.quantity < usedQuantity(repairs, batchId)) return fail('quantity-below-used')
  return {
    ok: true,
    repairs: { ...repairs, stock: repairs.stock.map((batch) => batch.id === batchId ? { ...batch, ...values, updatedAt: timestamp } : batch) },
  }
}

export const deleteStockBatch = (repairs: RepairsData, batchId: string): RepairResult => {
  if (usedQuantity(repairs, batchId) > 0) return fail('batch-in-use')
  return { ok: true, repairs: { ...repairs, stock: repairs.stock.filter((batch) => batch.id !== batchId) } }
}

export interface StatusFormValues {
  status: RepairStatus
  date: string
  patch: ItemPatch
  newParts?: NewPartValues[]
}

/**
 * Applies a status form: stores its data, creates batches for newly bought parts, keeps donor parts in sync
 * and records the move in the history. Data of other stages is kept so moving back never loses anything.
 */
export const applyStatusForm = (repairs: RepairsData, itemId: string, values: StatusFormValues, timestamp = now()): RepairResult => {
  const item = repairs.items.find((candidate) => candidate.id === itemId)
  if (!item) return fail('not-found')
  let next = repairs
  let patch = values.patch

  if (patch.fix) {
    let fix: RepairFix = patch.fix
    for (const part of values.newParts ?? []) {
      const created = addStockBatch(next, part, timestamp)
      next = created.repairs
      if (part.usedQuantity > 0) fix = { ...fix, stockUsages: [...fix.stockUsages, { batchId: created.batch.id, quantity: part.usedQuantity }] }
    }
    if (overdrawnBatches(next, itemId, fix.stockUsages).length > 0) return fail('stock-overdrawn')
    next = syncDonors(next, itemId, item.fix?.donorItemIds ?? [], fix.donorItemIds, fix.date ?? values.date, timestamp)
    patch = { ...patch, fix }
  }

  next = updateRepairItem(next, itemId, patch, timestamp)
  next = {
    ...next,
    items: next.items.map((candidate) => {
      if (candidate.id !== itemId) return candidate
      if (candidate.status === values.status) return candidate
      return withStatus(candidate, values.status, values.date, timestamp)
    }),
  }
  return { ok: true, repairs: next }
}

export const moveRepairItem = (repairs: RepairsData, itemId: string, status: RepairStatus, date = todayDateOnly(), timestamp = now()): RepairsData => ({
  ...repairs,
  items: repairs.items.map((item) => item.id === itemId ? withStatus(item, status, date, timestamp) : item),
})

/** Deletes an item, returning stock it used and freeing donor parts. Roots with children must be emptied first. */
export const deleteRepairItem = (repairs: RepairsData, itemId: string, date = todayDateOnly(), timestamp = now()): RepairResult => {
  const item = repairs.items.find((candidate) => candidate.id === itemId)
  if (!item) return fail('not-found')
  if (repairs.items.some((candidate) => candidate.parentId === itemId)) return fail('has-children')
  const freed = syncDonors(repairs, itemId, item.fix?.donorItemIds ?? [], [], date, timestamp)
  return {
    ok: true,
    repairs: {
      ...freed,
      items: freed.items
        .filter((candidate) => candidate.id !== itemId)
        .map((candidate) => candidate.fix?.donorItemIds.includes(itemId)
          ? { ...candidate, fix: { ...candidate.fix, donorItemIds: candidate.fix.donorItemIds.filter((donorId) => donorId !== itemId) }, updatedAt: timestamp }
          : candidate),
    },
  }
}

/** Split children that can still be put into another item, plus the ones this item already uses. */
export const donorCandidates = (repairs: RepairsData, itemId: string): RepairItem[] =>
  repairs.items.filter((item) => item.parentId !== null && item.id !== itemId &&
    (item.usedInItemId === itemId || !finalStatuses.includes(item.status)))

export const suggestedStatusForVerdict = (verdict: Verdict): RepairStatus | null => {
  if (verdict === 'for-parts') return 'split'
  if (verdict === 'not-worth-it') return 'written-off'
  if (verdict === 'works') return 'listed'
  return null
}

export const currentStatusDate = (item: RepairItem): string | null =>
  item.statusHistory.length ? item.statusHistory[item.statusHistory.length - 1].date : null

export const childrenOf = (repairs: RepairsData, rootId: string): RepairItem[] =>
  repairs.items.filter((item) => item.parentId === rootId)

export const rootOf = (repairs: RepairsData, item: RepairItem): RepairItem =>
  item.parentId ? repairs.items.find((candidate) => candidate.id === item.parentId) ?? item : item

/** The currency to suggest for an item's listing or sale: its own purchase currency, or its root's. */
export const defaultCurrencyFor = (repairs: RepairsData, item: RepairItem, fallback = 'PLN'): string =>
  item.sale?.currency ?? item.listing?.currency ?? rootOf(repairs, item).purchase?.currency ?? fallback
