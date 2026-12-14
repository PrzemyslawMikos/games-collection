import { useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useCollection } from '../../app/useCollection'
import type { PartBatch } from '../../domain/repairs/model'
import { batchTotal } from '../../domain/repairs/money'
import { usedQuantity } from '../../domain/repairs/stock'
import { normalizeSuggestion } from '../../domain/suggestions'
import { useTranslation } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'
import { formatDate, formatMoney } from '../../ui/format'
import { BatchFormModal } from '../../ui/repairs/RepairForms'
import { repairErrorKey } from '../../ui/repairs/labels'

export function StockPage() {
  const { data, deleteStockBatch } = useCollection()
  const { t, locale } = useTranslation()
  const [searchParams] = useSearchParams()
  const highlighted = searchParams.get('batch')
  const [query, setQuery] = useState(() => data.repairs.stock.find((batch) => batch.id === highlighted)?.code ?? '')
  const [inStockOnly, setInStockOnly] = useState(!highlighted)
  const [editing, setEditing] = useState<PartBatch | 'new' | null>(null)
  const [error, setError] = useState('')
  const { repairs } = data
  const rows = repairs.stock
    .map((batch) => ({ batch, used: usedQuantity(repairs, batch.id) }))
    .filter(({ batch, used }) => (!inStockOnly || batch.quantity - used > 0) &&
      [batch.code, batch.name, batch.fits, batch.supplier].some((value) => normalizeSuggestion(value).includes(normalizeSuggestion(query))))
    .sort((a, b) => a.batch.name.localeCompare(b.batch.name))
  const usersOf = (batchId: string): string[] => repairs.items.filter((item) => item.fix?.stockUsages.some((usage) => usage.batchId === batchId)).map((item) => item.code)

  const remove = (batch: PartBatch): void => {
    if (!window.confirm(t('repairs.stock.deleteConfirm', { code: batch.code }))) return
    const result = deleteStockBatch(batch.id)
    setError(result.ok ? '' : t(repairErrorKey[result.error]))
  }

  return <div className="page-stack">
    <section className="page-heading-row">
      <div><p className="eyebrow">{t('repairs.stock.eyebrow')}</p><h1>{t('repairs.stock.title')}</h1><p className="page-lead">{t('repairs.stock.description')}</p></div>
      <button className="button button-primary" type="button" onClick={() => setEditing('new')}><Plus size={16} /> {t('repairs.stock.addBatch')}</button>
    </section>
    {error && <div className="error-banner import-message" role="alert">{error}</div>}
    <div className="toolbar panel">
      <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('repairs.stock.search')} aria-label={t('repairs.stock.search')} /></label>
      <label className="select-field toggle-field"><input type="checkbox" checked={inStockOnly} onChange={(event) => setInStockOnly(event.target.checked)} /><span>{t('repairs.stock.inStockOnly')}</span></label>
    </div>
    {repairs.stock.length === 0 ? <EmptyState title={t('repairs.stock.emptyTitle')} description={t('repairs.stock.emptyDescription')} action={<button className="button button-primary" type="button" onClick={() => setEditing('new')}><Plus size={16} /> {t('repairs.stock.addBatch')}</button>} /> :
      rows.length === 0 ? <p className="muted-copy">{t('repairs.stock.noMatches')}</p> :
      <div className="panel repair-table stock-table" role="table" aria-label={t('repairs.stock.title')}>
        <div className="repair-table-header" role="row"><span role="columnheader">{t('repairs.field.code')}</span><span role="columnheader">{t('repairs.field.partName')}</span><span role="columnheader">{t('repairs.field.unitPrice')}</span><span role="columnheader">{t('repairs.stock.bought')}</span><span role="columnheader">{t('repairs.stock.used')}</span><span role="columnheader">{t('repairs.stock.remaining')}</span><span role="columnheader">{t('repairs.stock.total')}</span><span /></div>
        {rows.map(({ batch, used }) => {
          const remaining = batch.quantity - used
          const users = usersOf(batch.id)
          return <div className={`repair-table-row${batch.id === highlighted ? ' highlighted' : ''}`} role="row" key={batch.id}>
            <span role="cell"><code className="code-badge">{batch.code}</code></span>
            <span role="cell" className="repair-table-main"><strong>{batch.name}</strong><small>{[batch.fits, batch.supplier, batch.purchaseDate ? formatDate(batch.purchaseDate, locale) : ''].filter(Boolean).join(' · ')}</small>{users.length > 0 && <small>{t('repairs.stock.usedIn', { codes: users.join(', ') })}</small>}</span>
            <span role="cell" data-label={t('repairs.field.unitPrice')}>{formatMoney(batch.unitPrice, batch.currency, locale)}</span>
            <span role="cell" data-label={t('repairs.stock.bought')}>{batch.quantity}</span>
            <span role="cell" data-label={t('repairs.stock.used')}>{used}</span>
            <span role="cell" data-label={t('repairs.stock.remaining')}><span className={`stock-remaining${remaining === 0 ? ' empty' : ''}`}>{remaining}</span></span>
            <span role="cell" data-label={t('repairs.stock.total')}>{formatMoney(batchTotal(batch).amount, batch.currency, locale)}</span>
            <span role="cell" className="repair-table-actions"><button className="icon-button" type="button" aria-label={t('repairs.stock.editBatch', { code: batch.code })} onClick={() => setEditing(batch)}><Pencil size={15} /></button><button className="icon-button danger" type="button" aria-label={t('repairs.stock.deleteBatch', { code: batch.code })} onClick={() => remove(batch)}><Trash2 size={15} /></button></span>
          </div>
        })}
      </div>}
    {editing && <BatchFormModal batch={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
  </div>
}
