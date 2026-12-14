import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Database, Download, RefreshCw, Trash2, Upload } from 'lucide-react'
import { useCollection } from '../app/useCollection'
import type { DemoDataKind } from '../app/collectionContext'
import { parseJsonCollection } from '../domain/jsonImporter'
import { useTranslation } from '../i18n'

export function DataPage() {
  const { data, replaceData, loadMockData, removeDemoData, loadRemote, sync, saving, auth } = useCollection()
  const { t } = useTranslation()
  const jsonInputRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [busyAction, setBusyAction] = useState<'json' | 'remote' | null>(null)

  const showSuccess = (text: string): void => setMessage({ text, error: false })
  const showError = (text: string): void => setMessage({ text, error: true })

  const handleJson = async (file: File): Promise<void> => {
    setBusyAction('json')
    setMessage(null)
    try {
      replaceData(parseJsonCollection(await file.text()))
      showSuccess(t('import.successImported'))
    } catch {
      showError(t('errors.importJson'))
    } finally {
      setBusyAction(null)
    }
  }

  const exportJson = (): void => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `retro-warsztat-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    showSuccess(t('import.successJson'))
  }

  const handleMockData = (kind: DemoDataKind): void => {
    setMessage(null)
    const result = loadMockData(kind)
    const parts = [
      ...(kind !== 'repairs' ? [t('import.mockLoadedGames', { games: result.addedGames, entries: result.addedEntries, plans: result.addedPlans })] : []),
      ...(kind !== 'games' ? [t('import.mockLoadedRepairs', { items: result.addedItems, batches: result.addedBatches })] : []),
    ]
    showSuccess(`${t('import.mockLoaded')} ${parts.join(' ')}`)
  }

  const handleRemoveMock = (): void => {
    if (!window.confirm(t('import.removeMockConfirm'))) return
    removeDemoData()
    showSuccess(t('import.mockRemoved'))
  }

  const remoteAction = async (action: () => Promise<void>, success: string): Promise<void> => {
    setBusyAction('remote')
    try {
      await action()
      showSuccess(success)
    } catch {
      // Error details are shown by the provider banner.
    } finally {
      setBusyAction(null)
    }
  }

  return <div className="page-stack">
    <section className="page-heading-row"><div><p className="eyebrow">{t('import.eyebrow')}</p><h1>{t('import.title')}</h1><p className="page-lead">{t('import.description')}</p></div></section>
    {message && <div className={message.error ? 'error-banner import-message' : 'success-banner'} role={message.error ? 'alert' : 'status'}>{message.error ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}{message.text}</div>}
    <section className="import-grid import-grid-two">
      <article className="panel import-card"><div className="import-icon soft"><Download size={23} /></div><p className="eyebrow">{t('import.backupEyebrow')}</p><h2>{t('import.jsonTitle')}</h2><p>{t('import.jsonDescription')}</p><div className="import-actions"><button className="button button-secondary" type="button" onClick={exportJson}><Download size={16} /> {t('import.downloadJson')}</button><input ref={jsonInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleJson(file); event.target.value = '' }} /><button className="button button-primary" type="button" disabled={busyAction !== null} onClick={() => jsonInputRef.current?.click()}><Upload size={16} />{busyAction === 'json' ? t('import.readingJson') : t('import.chooseJson')}</button></div></article>
      <article className="panel import-card"><div className="import-icon mock"><Database size={23} /></div><p className="eyebrow">{t('import.mockEyebrow')}</p><h2>{t('import.mockTitle')}</h2><p>{t('import.mockDescription')}</p><div className="import-actions"><button className="button button-secondary" type="button" disabled={busyAction !== null} onClick={() => handleMockData('games')}><Database size={16} /> {t('import.loadMockGames')}</button><button className="button button-secondary" type="button" disabled={busyAction !== null} onClick={() => handleMockData('repairs')}><Database size={16} /> {t('import.loadMockRepairs')}</button><button className="button button-primary" type="button" disabled={busyAction !== null} onClick={() => handleMockData('both')}><Database size={16} /> {t('import.loadMockBoth')}</button><button className="button button-danger" type="button" onClick={handleRemoveMock}><Trash2 size={16} /> {t('import.removeMock')}</button></div></article>
    </section>
    <section className="panel sync-panel"><div><p className="eyebrow">{t('import.syncEyebrow')}</p><h2>{t('import.githubStorage')}</h2><p>{auth ? t('import.githubActive') : t('import.githubInactive')}</p></div><div className="sync-actions"><button className="button button-secondary" type="button" disabled={!auth || saving || busyAction !== null} onClick={() => void remoteAction(loadRemote, t('import.remoteFetched'))}><RefreshCw size={16} /> {t('import.fetchGithub')}</button><button className="button button-primary" type="button" disabled={!auth || saving || busyAction !== null} onClick={() => void remoteAction(sync, t('import.dataSynced'))}><Upload size={16} /> {t('import.saveGithub')}</button></div></section>
  </div>
}
