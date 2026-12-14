import { z } from 'zod'

export const repairKinds = ['console', 'accessory', 'part', 'game', 'other'] as const
export type RepairKind = (typeof repairKinds)[number]

export const kindPrefix: Record<RepairKind, string> = {
  console: 'C',
  accessory: 'A',
  part: 'P',
  game: 'G',
  other: 'X',
}

export const STOCK_PREFIX = 'S'

export const workflowStatuses = ['bought', 'received', 'diagnosed', 'fixed', 'listed', 'sold'] as const
export const sideStatuses = ['split', 'written-off', 'kept', 'used-in-repair'] as const
export const repairStatuses = [...workflowStatuses, ...sideStatuses] as const
export type WorkflowStatus = (typeof workflowStatuses)[number]
export type SideStatus = (typeof sideStatuses)[number]
export type RepairStatus = (typeof repairStatuses)[number]

/** Statuses after which an item no longer needs any work or sale. */
export const finalStatuses: readonly RepairStatus[] = ['sold', 'used-in-repair', 'written-off', 'kept']

export const verdicts = ['repairable', 'works', 'for-parts', 'not-worth-it'] as const
export type Verdict = (typeof verdicts)[number]

export interface StatusChange {
  status: RepairStatus
  date: string
}

export interface RepairPurchase {
  source: string
  url: string
  date: string | null
  cost: number | null
  currency: string
}

export interface DiagnosisIssue {
  id: string
  text: string
  notes: string
}

export interface RepairDiagnosis {
  date: string | null
  issues: DiagnosisIssue[]
  verdict: Verdict
  notes: string
}

export interface StockUsage {
  batchId: string
  quantity: number
}

export interface RepairFix {
  date: string | null
  resolvedIssueIds: string[]
  actions: string[]
  stockUsages: StockUsage[]
  donorItemIds: string[]
  notes: string
}

export interface RepairListing {
  platform: string
  price: number | null
  currency: string
  date: string | null
  url: string
}

export interface RepairSale {
  platform: string
  price: number
  fees: number
  currency: string
  date: string | null
  notes: string
}

export interface RepairItem {
  id: string
  code: string
  kind: RepairKind
  parentId: string | null
  manufacturer: string
  model: string
  status: RepairStatus
  statusHistory: StatusChange[]
  purchase: RepairPurchase | null
  diagnosis: RepairDiagnosis | null
  fix: RepairFix | null
  listing: RepairListing | null
  sale: RepairSale | null
  usedInItemId: string | null
  notes: string
  createdAt: string
  updatedAt: string
}

export interface PartBatch {
  id: string
  code: string
  name: string
  fits: string
  supplier: string
  unitPrice: number
  quantity: number
  currency: string
  purchaseDate: string | null
  notes: string
  createdAt: string
  updatedAt: string
}

export interface RepairsData {
  nextCode: number
  items: RepairItem[]
  stock: PartBatch[]
}

export const createEmptyRepairs = (): RepairsData => ({ nextCode: 1, items: [], stock: [] })

const isoDate = z.string().datetime({ offset: true })
const dateOnly = z.string().date()
const currency = z.string().length(3)
const money = z.number().nonnegative()

export const repairItemSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1).max(6),
  kind: z.enum(repairKinds),
  parentId: z.string().min(1).nullable(),
  manufacturer: z.string(),
  model: z.string(),
  status: z.enum(repairStatuses),
  statusHistory: z.array(z.object({ status: z.enum(repairStatuses), date: dateOnly })),
  purchase: z.object({
    source: z.string(),
    url: z.string(),
    date: dateOnly.nullable(),
    cost: money.nullable(),
    currency,
  }).nullable(),
  diagnosis: z.object({
    date: dateOnly.nullable(),
    issues: z.array(z.object({ id: z.string().min(1), text: z.string(), notes: z.string() })),
    verdict: z.enum(verdicts),
    notes: z.string(),
  }).nullable(),
  fix: z.object({
    date: dateOnly.nullable(),
    resolvedIssueIds: z.array(z.string()),
    actions: z.array(z.string()),
    stockUsages: z.array(z.object({ batchId: z.string().min(1), quantity: z.number().int().positive() })),
    donorItemIds: z.array(z.string()),
    notes: z.string(),
  }).nullable(),
  listing: z.object({
    platform: z.string(),
    price: money.nullable(),
    currency,
    date: dateOnly.nullable(),
    url: z.string(),
  }).nullable(),
  sale: z.object({
    platform: z.string(),
    price: money,
    fees: money,
    currency,
    date: dateOnly.nullable(),
    notes: z.string(),
  }).nullable(),
  usedInItemId: z.string().min(1).nullable(),
  notes: z.string(),
  createdAt: isoDate,
  updatedAt: isoDate,
})

export const partBatchSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1).max(6),
  name: z.string().min(1),
  fits: z.string(),
  supplier: z.string(),
  unitPrice: money,
  quantity: z.number().int().positive(),
  currency,
  purchaseDate: dateOnly.nullable(),
  notes: z.string(),
  createdAt: isoDate,
  updatedAt: isoDate,
})

export const repairsSchema = z.object({
  nextCode: z.number().int().positive(),
  items: z.array(repairItemSchema),
  stock: z.array(partBatchSchema),
})

const codeNumber = (code: string): number => Number(code.slice(1)) || 0

/** Drops references to records that no longer exist and keeps the code counter ahead of every used code. */
export const normalizeRepairs = (repairs: RepairsData): RepairsData => {
  const itemIds = new Set(repairs.items.map((item) => item.id))
  const rootIds = new Set(repairs.items.filter((item) => item.parentId === null).map((item) => item.id))
  const batchIds = new Set(repairs.stock.map((batch) => batch.id))
  const items = repairs.items.map((item) => {
    const parentId = item.parentId && item.parentId !== item.id && rootIds.has(item.parentId) ? item.parentId : null
    const usedInItemId = item.usedInItemId && itemIds.has(item.usedInItemId) ? item.usedInItemId : null
    const fix = item.fix && {
      ...item.fix,
      stockUsages: item.fix.stockUsages.filter((usage) => batchIds.has(usage.batchId)),
      donorItemIds: item.fix.donorItemIds.filter((donorId) => donorId !== item.id && itemIds.has(donorId)),
    }
    const unchanged = parentId === item.parentId && usedInItemId === item.usedInItemId &&
      fix?.stockUsages.length === item.fix?.stockUsages.length && fix?.donorItemIds.length === item.fix?.donorItemIds.length
    return unchanged ? item : { ...item, parentId, usedInItemId, fix }
  })
  const highestCode = Math.max(0, ...items.map((item) => codeNumber(item.code)), ...repairs.stock.map((batch) => codeNumber(batch.code)))
  return { ...repairs, items, nextCode: Math.max(repairs.nextCode, highestCode + 1) }
}
