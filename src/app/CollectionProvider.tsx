import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  clearGitHubAuth,
  beginDeviceLogin,
  type DeviceCodeResponse,
  GitHubCollectionRepository,
  getGitHubUsername,
  pollDeviceLogin,
  refreshGitHubAuth,
  readGitHubAuth,
  type GitHubAuth,
  writeGitHubAuth,
} from '../storage/github'
import { loadLocalCollection, loadMockDataState, saveLocalCollection, saveMockDataState } from '../storage/local'
import {
  cloneCollection,
  createEntry,
  createEmptyCollection,
  createGame,
  createPlan,
  migrateCollection,
  normalizeCollection,
  now,
  type CollectionData,
} from '../domain/model'
import { calculateStats } from '../domain/stats'
import { mergeMockCollection, mergeMockRepairData, removeDemoData } from '../domain/mockData'
import type { RepairsData } from '../domain/repairs/model'
import { calculateRepairsStats } from '../domain/repairs/stats'
import * as workflow from '../domain/repairs/workflow'
import { useTranslation } from '../i18n'
import { LocalizedError, localizedErrorMessage } from '../i18n/errors'
import { CollectionContext, type CollectionContextValue, type RepairOutcome } from './collectionContext'
import { remoteVersionChanged } from './syncState'

const repository = new GitHubCollectionRepository()

const withTimestamp = (data: CollectionData): CollectionData => ({ ...normalizeCollection(data), updatedAt: now() })

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [data, setData] = useState<CollectionData>(createEmptyCollection)
  const [remoteSha, setRemoteSha] = useState<string | null>(null)
  const [mockDataLoaded, setMockDataLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [remoteChanged, setRemoteChanged] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [auth, setAuth] = useState<GitHubAuth | null>(() => readGitHubAuth())
  const [loginPrompt, setLoginPrompt] = useState<{ url: string; code: string } | null>(null)
  const pendingDeviceCode = useRef<DeviceCodeResponse | null>(null)
  const latestData = useRef(data)
  const latestRemoteSha = useRef(remoteSha)
  const syncRef = useRef<() => Promise<void>>(async () => undefined)
  const remoteCheckToken = useRef<string | null>(null)
  const remoteCheckPromise = useRef<Promise<void> | null>(null)
  const remoteCheckGeneration = useRef(0)

  useEffect(() => {
    latestData.current = data
  }, [data])

  useEffect(() => {
    latestRemoteSha.current = remoteSha
  }, [remoteSha])

  useEffect(() => {
    void Promise.all([loadLocalCollection(), loadMockDataState()])
      .then(([record, mockLoaded]) => {
        setMockDataLoaded(mockLoaded)
        if (!record) return
        setData(migrateCollection(record.data))
        setRemoteSha(record.remoteSha)
        setDirty(false)
      })
      .catch(() => setError(t('errors.localLoad')))
      .finally(() => setLoading(false))
  }, [t])

  const mutate = (change: (current: CollectionData) => CollectionData): void => {
    setData((current) => withTimestamp(change(cloneCollection(current))))
    setDirty(true)
  }

  /** Repair actions compute their result from the latest data synchronously, so callers can use the outcome right away. */
  const commitRepairs = (repairs: RepairsData): void => {
    const next = withTimestamp({ ...latestData.current, repairs })
    latestData.current = next
    setData(next)
    setDirty(true)
  }

  const saveLocal = async (): Promise<void> => {
    await saveLocalCollection(latestData.current, latestRemoteSha.current)
    setDirty(false)
  }

  useEffect(() => {
    if (loading) return
    void saveLocalCollection(data, remoteSha).catch(() => setError(t('errors.localSave')))
  }, [data, loading, remoteSha, t])

  useEffect(() => {
    if (loading) return
    if (!auth) {
      remoteCheckToken.current = null
      setRemoteChanged(false)
      return
    }
    if (remoteCheckToken.current === auth.accessToken || remoteCheckPromise.current) return

    remoteCheckToken.current = auth.accessToken
    const generation = ++remoteCheckGeneration.current
    const checkRemote = async (): Promise<void> => {
      setSaving(true)
      setError(null)
      try {
        const currentAuth = await refreshGitHubAuth(auth)
        remoteCheckToken.current = currentAuth.accessToken
        if (currentAuth !== auth) setAuth(currentAuth)
        const remote = await repository.load(currentAuth)
        if (generation !== remoteCheckGeneration.current) return
        setRemoteChanged(remoteVersionChanged(remote?.sha ?? null, latestRemoteSha.current))
      } catch (checkError) {
        if (generation !== remoteCheckGeneration.current) return
        setRemoteChanged(false)
        setError(localizedErrorMessage(checkError, t, 'errors.fetchFailed'))
      } finally {
        if (generation === remoteCheckGeneration.current) setSaving(false)
      }
    }

    const promise = checkRemote()
    remoteCheckPromise.current = promise
    void promise.finally(() => {
      if (remoteCheckPromise.current === promise) remoteCheckPromise.current = null
    })
  }, [auth, loading, t])

  const value = useMemo<CollectionContextValue>(
    () => {
      const commitResult = <T,>(result: { ok: true; repairs: RepairsData } | { ok: false; error: workflow.RepairError }, value: T): RepairOutcome<T> => {
        if (!result.ok) return result
        commitRepairs(result.repairs)
        return { ok: true, value }
      }

      const updateMockDataState = (loaded: boolean): void => {
        setMockDataLoaded(loaded)
        void saveMockDataState(loaded).catch(() => setError(t('errors.localSave')))
      }

      return {
        data,
        stats: calculateStats(data),
        repairsStats: calculateRepairsStats(data.repairs),
        loading,
        saving,
        dirty,
        remoteChanged,
        remoteSha,
        mockDataLoaded,
        error,
        auth,
        loginPrompt,
        repositoryReference: repository.reference,
        setError,
        replaceData: (nextData) => {
        setData(withTimestamp(cloneCollection(nextData)))
        setRemoteSha(null)
        setDirty(true)
        updateMockDataState(false)
      },
      loadMockData: (kind) => {
        let next = latestData.current
        const result = { addedGames: 0, addedEntries: 0, addedPlans: 0, addedItems: 0, addedBatches: 0 }
        if (kind !== 'repairs') {
          const merged = mergeMockCollection(next)
          next = merged.data
          Object.assign(result, { addedGames: merged.addedGames, addedEntries: merged.addedEntries, addedPlans: merged.addedPlans })
        }
        if (kind !== 'games') {
          const merged = mergeMockRepairData(next)
          next = merged.data
          Object.assign(result, { addedItems: merged.addedItems, addedBatches: merged.addedBatches })
        }
        const timestamped = withTimestamp(next)
        latestData.current = timestamped
        setData(timestamped)
        setDirty(true)
        updateMockDataState(true)
        return result
      },
      removeDemoData: () => {
        const next = withTimestamp(removeDemoData(latestData.current))
        latestData.current = next
        setData(next)
        setDirty(true)
        updateMockDataState(false)
      },
      createRepairItem: (values) => {
        const created = workflow.addRepairItem(latestData.current.repairs, values)
        commitRepairs(created.repairs)
        return created.item
      },
      updateRepairItem: (itemId, patch) => commitRepairs(workflow.updateRepairItem(latestData.current.repairs, itemId, patch)),
      applyRepairStatus: (itemId, values) => commitResult(workflow.applyStatusForm(latestData.current.repairs, itemId, values), undefined),
      moveRepairItem: (itemId, status, date) => commitRepairs(workflow.moveRepairItem(latestData.current.repairs, itemId, status, date)),
      setRepairStatusDate: (itemId, date) => commitRepairs(workflow.setCurrentStatusDate(latestData.current.repairs, itemId, date)),
      splitRepairItem: (rootId, values) => {
        const result = workflow.splitOffItem(latestData.current.repairs, rootId, values)
        if (!result.ok) return result
        commitRepairs(result.repairs)
        return { ok: true, value: result.item }
      },
      deleteRepairItem: (itemId) => commitResult(workflow.deleteRepairItem(latestData.current.repairs, itemId), undefined),
      addStockBatch: (values) => {
        const created = workflow.addStockBatch(latestData.current.repairs, values)
        commitRepairs(created.repairs)
        return created.batch
      },
      updateStockBatch: (batchId, values) => commitResult(workflow.updateStockBatch(latestData.current.repairs, batchId, values), undefined),
      deleteStockBatch: (batchId) => commitResult(workflow.deleteStockBatch(latestData.current.repairs, batchId), undefined),
      addGame: (title) => {
        if (!title.trim()) return null
        const game = createGame(title)
        mutate((current) => ({ ...current, games: [...current.games, game] }))
        return game
      },
      updateGame: (gameId, values) => {
        mutate((current) => ({
          ...current,
          games: current.games.map((game) =>
            game.id === gameId
              ? {
                ...game,
                ...values,
                aliases: values.title && values.title !== game.title
                  ? [...new Set([game.title, ...game.aliases, ...(values.aliases ?? [])].filter((alias) => alias !== values.title))]
                  : values.aliases ?? game.aliases,
                updatedAt: now(),
              }
              : game,
          ),
        }))
      },
      mergeGames: (targetId, sourceId) => {
        if (targetId === sourceId) return
        mutate((current) => {
          const target = current.games.find((game) => game.id === targetId)
          const source = current.games.find((game) => game.id === sourceId)
          if (!target || !source) return current
          const aliases = [...new Set([...target.aliases, source.title, ...source.aliases].filter((alias) => alias !== target.title))]
          return {
            ...current,
            games: current.games
              .filter((game) => game.id !== sourceId)
              .map((game) => game.id === targetId ? { ...game, aliases, updatedAt: now() } : game),
            entries: current.entries.map((entry) => entry.gameId === sourceId ? { ...entry, gameId: targetId, updatedAt: now() } : entry),
            plans: current.plans.map((plan) => plan.gameId === sourceId ? { ...plan, gameId: targetId, updatedAt: now() } : plan),
            futurePlayGameIds: current.futurePlayGameIds.map((gameId) => gameId === sourceId ? targetId : gameId),
          }
        })
      },
      deleteGame: (gameId) => {
        mutate((current) => ({
          ...current,
          games: current.games.filter((game) => game.id !== gameId),
          entries: current.entries.filter((entry) => entry.gameId !== gameId),
          plans: current.plans.filter((plan) => plan.gameId !== gameId),
        }))
      },
      addEntry: (gameId, values) => {
        const entry = createEntry(gameId, values)
        mutate((current) => ({ ...current, entries: [...current.entries, entry] }))
      },
      updateEntry: (entryId, values) => {
        mutate((current) => ({
          ...current,
          entries: current.entries.map((entry) =>
            entry.id === entryId ? { ...entry, ...values, updatedAt: now() } : entry,
          ),
        }))
      },
      deleteEntry: (entryId) => {
        mutate((current) => ({ ...current, entries: current.entries.filter((entry) => entry.id !== entryId) }))
      },
      addFuturePlayGame: (gameId) => {
        mutate((current) => {
          if (current.futurePlayGameIds.length >= 5 || current.futurePlayGameIds.includes(gameId)) return current
          if (!current.games.some((game) => game.id === gameId) || !current.entries.some((entry) => entry.gameId === gameId && entry.completion !== 'completed')) return current
          return { ...current, futurePlayGameIds: [...current.futurePlayGameIds, gameId] }
        })
      },
      removeFuturePlayGame: (gameId) => {
        mutate((current) => ({
          ...current,
          futurePlayGameIds: current.futurePlayGameIds.filter((candidate) => candidate !== gameId),
        }))
      },
      finishFuturePlayGame: (gameId) => {
        mutate((current) => ({
          ...current,
          entries: current.entries.map((entry) => entry.gameId === gameId
            ? { ...entry, completion: 'completed', updatedAt: now() }
            : entry),
          futurePlayGameIds: current.futurePlayGameIds.filter((candidate) => candidate !== gameId),
        }))
      },
      moveFuturePlayGame: (gameId, direction) => {
        mutate((current) => {
          const index = current.futurePlayGameIds.indexOf(gameId)
          const targetIndex = direction === 'up' ? index - 1 : index + 1
          if (index < 0 || targetIndex < 0 || targetIndex >= current.futurePlayGameIds.length) return current
          const futurePlayGameIds = [...current.futurePlayGameIds]
          const targetGameId = futurePlayGameIds[targetIndex]
          futurePlayGameIds[targetIndex] = futurePlayGameIds[index]
          futurePlayGameIds[index] = targetGameId
          return { ...current, futurePlayGameIds }
        })
      },
      reorderFuturePlayGame: (gameId, targetIndex) => {
        mutate((current) => {
          const sourceIndex = current.futurePlayGameIds.indexOf(gameId)
          if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= current.futurePlayGameIds.length || sourceIndex === targetIndex) return current
          const futurePlayGameIds = [...current.futurePlayGameIds]
          futurePlayGameIds.splice(sourceIndex, 1)
          futurePlayGameIds.splice(targetIndex, 0, gameId)
          return { ...current, futurePlayGameIds }
        })
      },
      addPlan: (gameId, values) => {
        const plan = createPlan(gameId, values)
        mutate((current) => ({ ...current, plans: [...current.plans, plan] }))
      },
      updatePlan: (planId, values) => {
        mutate((current) => ({
          ...current,
          plans: current.plans.map((plan) =>
            plan.id === planId ? { ...plan, ...values, updatedAt: now() } : plan,
          ),
        }))
      },
      deletePlan: (planId) => {
        mutate((current) => ({ ...current, plans: current.plans.filter((plan) => plan.id !== planId) }))
      },
      convertPlan: (planId, values) => {
        mutate((current) => {
          const plan = current.plans.find((candidate) => candidate.id === planId)
          if (!plan) return current
          const entry = createEntry(plan.gameId, {
            platform: plan.platform,
            version: plan.version,
            notes: plan.notes,
            ...values,
          })
          return {
            ...current,
            entries: [...current.entries, entry],
            plans: current.plans.filter((candidate) => candidate.id !== planId),
          }
        })
      },
      saveLocal,
      loadRemote: async () => {
        if (!auth) throw new LocalizedError('errors.loginRequiredFetch')
        setSaving(true)
        setError(null)
        try {
           const currentAuth = await refreshGitHubAuth(auth)
           if (currentAuth !== auth) setAuth(currentAuth)
           const remote = await repository.load(currentAuth)
           if (!remote) throw new LocalizedError('errors.remoteMissing')
           setData(migrateCollection(remote.data))
           setRemoteSha(remote.sha)
           setDirty(false)
           setRemoteChanged(false)
           updateMockDataState(false)
        } catch (loadError) {
           setError(localizedErrorMessage(loadError, t, 'errors.fetchFailed'))
          throw loadError
        } finally {
          setSaving(false)
        }
      },
      sync: async () => {
        if (!auth) throw new LocalizedError('errors.loginRequiredSync')
        setSaving(true)
        setError(null)
        try {
          const currentAuth = await refreshGitHubAuth(auth)
          if (currentAuth !== auth) setAuth(currentAuth)
          const sha = await repository.save(currentAuth, latestData.current, latestRemoteSha.current)
          setRemoteSha(sha)
          setDirty(false)
          setRemoteChanged(false)
          await saveLocalCollection(latestData.current, sha)
        } catch (syncError) {
           const message = localizedErrorMessage(syncError, t, 'errors.syncFailed')
          setError(message)
          throw syncError
        } finally {
          setSaving(false)
        }
      },
      login: async () => {
        const deviceCode = await beginDeviceLogin()
        pendingDeviceCode.current = deviceCode
        setLoginPrompt({ url: deviceCode.verification_uri, code: deviceCode.user_code })
      },
      completeLogin: async () => {
        const deviceCode = pendingDeviceCode.current
         if (!deviceCode) throw new LocalizedError('errors.loginCode')
        const nextAuth = await pollDeviceLogin(deviceCode)
        const username = await getGitHubUsername(nextAuth)
        const authenticated = { ...nextAuth, username }
        writeGitHubAuth(authenticated)
        setAuth(authenticated)
        pendingDeviceCode.current = null
        setLoginPrompt(null)
      },
      logout: () => {
        clearGitHubAuth()
        pendingDeviceCode.current = null
        remoteCheckGeneration.current += 1
        remoteCheckToken.current = null
        setRemoteChanged(false)
        setSaving(false)
        setAuth(null)
      },
      }
    },
    [auth, data, dirty, error, loading, loginPrompt, mockDataLoaded, remoteChanged, remoteSha, saving, t],
  )

  syncRef.current = value.sync

  useEffect(() => {
    if (!auth || !dirty) return
    const syncWhenOnline = (): void => {
      void syncRef.current().catch(() => undefined)
    }
    window.addEventListener('online', syncWhenOnline)
    return () => window.removeEventListener('online', syncWhenOnline)
  }, [auth, dirty])

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>
}
