import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCollection } from '../../app/useCollection'
import type { PurchaseGroup } from '../../domain/repairs/money'
import { netIncomeOf } from '../../domain/repairs/money'
import { useTranslation } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'
import { formatDate, formatMoney } from '../../ui/format'
import { formatSigned, formatTotals, statusLabelKey } from '../../ui/repairs/labels'

type Filter = 'all' | 'profit' | 'loss' | 'in-progress'

export function SoldPage() {
  const { repairsStats } = useCollection()
  const { t, plural, locale } = useTranslation()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState<Filter>('all')
  const sold = repairsStats.groups
    .filter((group) => group.hasSale)
    .sort((a, b) => (b.lastSaleDate ?? '').localeCompare(a.lastSaleDate ?? ''))
  const rows = sold.filter((group) => filter === 'all' ||
    (filter === 'in-progress' && !group.complete) ||
    (filter === 'profit' && group.complete && (group.profit ?? 0) >= 0 && group.profit !== null) ||
    (filter === 'loss' && group.complete && (group.profit ?? 0) < 0))
  const profitable = sold.filter((group) => group.complete && group.profit !== null && group.profit >= 0).length
  const losses = sold.filter((group) => group.complete && group.profit !== null && group.profit < 0).length

  const toggle = (id: string): void => setExpanded((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  return <div className="page-stack">
    <section className="page-heading-row">
      <div><p className="eyebrow">{t('repairs.sold.eyebrow')}</p><h1>{t('repairs.sold.title')}</h1><p className="page-lead">{t('repairs.sold.description')}</p></div>
      <div className="sold-summary"><span className="profit-badge gain">{plural('repairs.sold.profitCount', profitable)}</span><span className="profit-badge loss">{plural('repairs.sold.lossCount', losses)}</span></div>
    </section>
    {sold.length === 0 ? <EmptyState title={t('repairs.sold.emptyTitle')} description={t('repairs.sold.emptyDescription')} /> : <>
      <div className="toolbar panel sold-toolbar">
        <div className="filter-tabs sold-filters">{(['all', 'profit', 'loss', 'in-progress'] as Filter[]).map((value) => <button key={value} className={filter === value ? 'active' : ''} type="button" onClick={() => setFilter(value)}>{t(`repairs.sold.filter.${value}` as const)}</button>)}</div>
      </div>
      <div className="panel repair-table sold-table" role="table" aria-label={t('repairs.sold.title')}>
        <div className="repair-table-header" role="row"><span role="columnheader">{t('repairs.field.code')}</span><span role="columnheader">{t('repairs.field.item')}</span><span role="columnheader">{t('repairs.field.soldDate')}</span><span role="columnheader">{t('repairs.money.totalCost')}</span><span role="columnheader">{t('repairs.money.netIncome')}</span><span role="columnheader">{t('repairs.money.result')}</span><span role="columnheader">{t('repairs.sold.margin')}</span><span role="columnheader">{t('repairs.sold.days')}</span></div>
        {rows.map((group) => <Fragment key={group.root.id}>
          <div className={`repair-table-row${group.children.length ? ' expandable' : ''}`} role="row">
            <span role="cell">{group.children.length > 0
              ? <button className="icon-button" type="button" aria-expanded={expanded.has(group.root.id)} aria-label={t('repairs.sold.toggleChildren', { code: group.root.code })} onClick={() => toggle(group.root.id)}>{expanded.has(group.root.id) ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
              : <span className="expand-spacer" />}<code className="code-badge">{group.root.code}</code></span>
            <span role="cell" className="repair-table-main"><Link to={`/repairs/items/${group.root.id}`}><strong>{group.root.model || t('repairs.unnamed')}</strong></Link><small>{[group.root.manufacturer, group.salePlatforms.join(', ')].filter(Boolean).join(' · ')}</small></span>
            <span role="cell" data-label={t('repairs.field.soldDate')}>{formatDate(group.lastSaleDate, locale)}</span>
            <span role="cell" data-label={t('repairs.money.totalCost')}>{formatTotals(group.cost, locale)}</span>
            <span role="cell" data-label={t('repairs.money.netIncome')}>{formatTotals(group.income, locale)}</span>
            <span role="cell" data-label={t('repairs.money.result')}><ResultBadge group={group} /></span>
            <span role="cell" data-label={t('repairs.sold.margin')}>{group.marginPercent !== null ? `${Math.round(group.marginPercent)}%` : '—'}</span>
            <span role="cell" data-label={t('repairs.sold.days')}>{group.daysToSell ?? '—'}</span>
          </div>
          {expanded.has(group.root.id) && group.children.map((child) => {
            const income = netIncomeOf(child)
            return <div className="repair-table-row child-row" role="row" key={child.id}>
              <span role="cell"><code className="code-badge">{child.code}</code></span>
              <span role="cell" className="repair-table-main"><Link to={`/repairs/items/${child.id}`}><strong>{child.model || t('repairs.unnamed')}</strong></Link><small><span className={`status-pill status-${child.status}`}>{t(statusLabelKey[child.status])}</span>{child.sale?.platform ? ` · ${child.sale.platform}` : ''}</small></span>
              <span role="cell" data-label={t('repairs.field.soldDate')}>{child.sale ? formatDate(child.sale.date, locale) : '—'}</span>
              <span role="cell" data-label={t('repairs.money.totalCost')}>—</span>
              <span role="cell" data-label={t('repairs.money.netIncome')}>{income ? formatMoney(income.amount, income.currency, locale) : '—'}</span>
              <span role="cell" /><span role="cell" /><span role="cell" />
            </div>
          })}
        </Fragment>)}
      </div>
    </>}
  </div>
}

function ResultBadge({ group }: { group: PurchaseGroup }) {
  const { t, locale } = useTranslation()
  if (group.mixedCurrency || group.profit === null) return <span className="profit-badge neutral">{t('repairs.money.mixedCurrency')}</span>
  const tone = group.profit >= 0 ? 'gain' : 'loss'
  return <span className="profit-cell">
    <span className={`profit-badge ${tone}`}>{formatSigned(group.profit, group.currency ?? 'PLN', locale)}</span>
    {!group.complete && <small className="in-progress">{t('repairs.sold.inProgress')}</small>}
  </span>
}
