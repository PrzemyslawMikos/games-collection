import type { PartBatch, RepairsData, StockUsage } from './model'

export const usedQuantity = (repairs: RepairsData, batchId: string, excludeItemId?: string): number =>
  repairs.items.reduce((sum, item) => item.id === excludeItemId || !item.fix
    ? sum
    : sum + item.fix.stockUsages.filter((usage) => usage.batchId === batchId).reduce((total, usage) => total + usage.quantity, 0), 0)

export const remainingQuantity = (repairs: RepairsData, batch: PartBatch, excludeItemId?: string): number =>
  batch.quantity - usedQuantity(repairs, batch.id, excludeItemId)

/** Returns the ids of batches whose requested quantity exceeds what is left in stock for this item. */
export const overdrawnBatches = (repairs: RepairsData, itemId: string, usages: StockUsage[]): string[] => {
  const requested = new Map<string, number>()
  for (const usage of usages) requested.set(usage.batchId, (requested.get(usage.batchId) ?? 0) + usage.quantity)
  return [...requested.entries()]
    .filter(([batchId, quantity]) => {
      const batch = repairs.stock.find((candidate) => candidate.id === batchId)
      return !batch || quantity > remainingQuantity(repairs, batch, itemId)
    })
    .map(([batchId]) => batchId)
}

export const itemsUsingBatch = (repairs: RepairsData, batchId: string): string[] =>
  repairs.items.filter((item) => item.fix?.stockUsages.some((usage) => usage.batchId === batchId)).map((item) => item.id)
