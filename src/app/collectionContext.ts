import { createContext } from 'react'
import type { CollectionData, Game, GameEntry, GamePlan } from '../domain/model'
import type { CollectionStats } from '../domain/stats'
import type { PartBatch, RepairItem, RepairStatus } from '../domain/repairs/model'
import type { RepairsStats } from '../domain/repairs/stats'
import type { BatchValues, ChildItemValues, ItemPatch, NewRepairItemValues, RepairError, StatusFormValues } from '../domain/repairs/workflow'
import type { GitHubAuth } from '../storage/github'

export type DemoDataKind = 'games' | 'repairs' | 'both'

export interface DemoDataResult {
  addedGames: number
  addedEntries: number
  addedPlans: number
  addedItems: number
  addedBatches: number
}

export type RepairOutcome<T = void> = { ok: true; value: T } | { ok: false; error: RepairError }

export interface CollectionContextValue {
  data: CollectionData
  stats: CollectionStats
  repairsStats: RepairsStats
  loading: boolean
  saving: boolean
  dirty: boolean
  remoteChanged: boolean
  remoteSha: string | null
  mockDataLoaded: boolean
  error: string | null
  auth: GitHubAuth | null
  loginPrompt: { url: string; code: string } | null
  repositoryReference: string
  setError: (message: string | null) => void
  replaceData: (data: CollectionData) => void
  loadMockData: (kind: DemoDataKind) => DemoDataResult
  removeDemoData: () => void
  createRepairItem: (values: NewRepairItemValues) => RepairItem
  updateRepairItem: (itemId: string, patch: ItemPatch) => void
  applyRepairStatus: (itemId: string, values: StatusFormValues) => RepairOutcome
  moveRepairItem: (itemId: string, status: RepairStatus, date: string) => void
  setRepairStatusDate: (itemId: string, date: string) => void
  splitRepairItem: (rootId: string, values: ChildItemValues) => RepairOutcome<RepairItem>
  deleteRepairItem: (itemId: string) => RepairOutcome
  addStockBatch: (values: BatchValues) => PartBatch
  updateStockBatch: (batchId: string, values: BatchValues) => RepairOutcome
  deleteStockBatch: (batchId: string) => RepairOutcome
  addGame: (title: string) => Game | null
  updateGame: (gameId: string, values: Partial<Pick<Game, 'title' | 'aliases' | 'notes'>>) => void
  mergeGames: (targetId: string, sourceId: string) => void
  deleteGame: (gameId: string) => void
  addEntry: (gameId: string, values: Partial<Omit<GameEntry, 'id' | 'gameId' | 'createdAt' | 'updatedAt'>>) => void
  updateEntry: (entryId: string, values: Partial<Omit<GameEntry, 'id' | 'gameId' | 'createdAt' | 'updatedAt'>>) => void
  deleteEntry: (entryId: string) => void
  addFuturePlayGame: (gameId: string) => void
  removeFuturePlayGame: (gameId: string) => void
  finishFuturePlayGame: (gameId: string) => void
  moveFuturePlayGame: (gameId: string, direction: 'up' | 'down') => void
  reorderFuturePlayGame: (gameId: string, targetIndex: number) => void
  addPlan: (gameId: string, values: Partial<Omit<GamePlan, 'id' | 'gameId' | 'createdAt' | 'updatedAt'>>) => void
  updatePlan: (planId: string, values: Partial<Omit<GamePlan, 'id' | 'gameId' | 'createdAt' | 'updatedAt'>>) => void
  deletePlan: (planId: string) => void
  convertPlan: (planId: string, values: Partial<Omit<GameEntry, 'id' | 'gameId' | 'createdAt' | 'updatedAt'>>) => void
  saveLocal: () => Promise<void>
  loadRemote: () => Promise<void>
  sync: () => Promise<void>
  login: () => Promise<void>
  completeLogin: () => Promise<void>
  logout: () => void
}

export const CollectionContext = createContext<CollectionContextValue | null>(null)
