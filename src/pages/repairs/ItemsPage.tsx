import { useMemo, useState } from 'react'
import { ChevronRight, GitBranch, Plus, Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useCollection } from '../../app/useCollection'
import { repairKinds, repairStatuses, type RepairKind, type RepairStatus } from '../../domain/repairs/model'
import { collectSuggestions } from '../../domain/suggestions'
import { useTranslation } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'
import { formatDate, formatMoney } from '../../ui/format'
import { kindLabelKey, statusLabelKey } from '../../ui/repairs/labels'
import { ItemFormModal } from '../../ui/repairs/RepairForms'
import { matchesItem } from './itemSearch'

export function ItemsPage() {
  const { data } = useCollection()
  const { t, locale } = useTranslation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<RepairKind | 'all'>('all')
  const [status, setStatus] = useState<RepairStatus | 'all'>('all')
  const [manufacturer, setManufacturer] = useState('all')
  const [creating, setCreating] = useState(false)
  const { items } = data.repairs
  const manufacturers = useMemo(() => collectSuggestions(items.map((item) => item.manufacturer)), [items])
  const codeOf = (id: string | null): string => items.find((item) => item.id === id)?.code ?? ''

  const filtered = items
    .filter((item) => matchesItem(item, query) &&
      (kind === 'all' || item.kind === kind) &&
      (status === 'all' || item.status === status) &&
      (manufacturer === 'all' || item.manufacturer === manufacturer))
    .sort((a, b) => b.code.slice(1).localeCompare(a.code.slice(1)))

  return <div className="page-stack">
    <section className="page-heading-row">
      <div><p className="eyebrow">{t('repairs.items.eyebrow')}</p><h1>{t('repairs.items.title')}</h1><p className="page-lead">{t('repairs.items.description')}</p></div>
      <button className="button button-primary" type="button" onClick={() => setCreating(true)}><Plus size={16} /> {t('repairs.form.newItem')}</button>
    </section>
    <div className="toolbar panel">
      <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('repairs.items.search')} aria-label={t('repairs.items.search')} /></label>
      <label className="select-field"><span>{t('repairs.field.kind')}</span><select value={kind} onChange={(event) => setKind(event.target.value as RepairKind | 'all')}><option value="all">{t('repairs.items.all')}</option>{repairKinds.map((value) => <option key={value} value={value}>{t(kindLabelKey[value])}</option>)}</select></label>
      <label className="select-field"><span>{t('repairs.field.status')}</span><select value={status} onChange={(event) => setStatus(event.target.value as RepairStatus | 'all')}><option value="all">{t('repairs.items.all')}</option>{repairStatuses.map((value) => <option key={value} value={value}>{t(statusLabelKey[value])}</option>)}</select></label>
      <label className="select-field"><span>{t('repairs.field.manufacturer')}</span><select value={manufacturer} onChange={(event) => setManufacturer(event.target.value)}><option value="all">{t('repairs.items.all')}</option>{manufacturers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
    </div>
    {items.length === 0 ? <EmptyState title={t('repairs.items.emptyTitle')} description={t('repairs.items.emptyDescription')} action={<button className="button button-primary" type="button" onClick={() => setCreating(true)}><Plus size={16} /> {t('repairs.form.newItem')}</button>} /> :
      filtered.length === 0 ? <p className="muted-copy">{t('repairs.items.noMatches')}</p> :
      <div className="panel repair-table repair-items-table" role="table" aria-label={t('repairs.items.title')}>
        <div className="repair-table-header" role="row"><span role="columnheader">{t('repairs.field.code')}</span><span role="columnheader">{t('repairs.field.item')}</span><span role="columnheader">{t('repairs.field.kind')}</span><span role="columnheader">{t('repairs.field.status')}</span><span role="columnheader">{t('repairs.field.purchaseDate')}</span><span role="columnheader">{t('repairs.field.purchaseCost')}</span><span /></div>
        {filtered.map((item) => <div className="repair-table-row clickable" role="row" key={item.id} onClick={() => navigate(`/repairs/items/${item.id}`)}>
          <span role="cell"><code className="code-badge">{item.code}</code></span>
          <span role="cell" className="repair-table-main"><Link to={`/repairs/items/${item.id}`} onClick={(event) => event.stopPropagation()}><strong>{item.model || t('repairs.unnamed')}</strong></Link><small>{item.manufacturer || '—'}{item.parentId && <> · <GitBranch size={11} /> {t('repairs.items.partOf', { code: codeOf(item.parentId) })}</>}</small></span>
          <span role="cell" data-label={t('repairs.field.kind')}>{t(kindLabelKey[item.kind])}</span>
          <span role="cell" data-label={t('repairs.field.status')}><span className={`status-pill status-${item.status}`}>{t(statusLabelKey[item.status])}</span></span>
          <span role="cell" data-label={t('repairs.field.purchaseDate')}>{item.purchase ? formatDate(item.purchase.date, locale) : '—'}</span>
          <span role="cell" data-label={t('repairs.field.purchaseCost')}>{item.purchase ? formatMoney(item.purchase.cost, item.purchase.currency, locale) : '—'}</span>
          <span role="cell" className="repair-table-chevron"><ChevronRight size={16} /></span>
        </div>)}
      </div>}
    {creating && <ItemFormModal onClose={() => setCreating(false)} onSaved={(item) => navigate(`/repairs/items/${item.id}`)} />}
  </div>
}
