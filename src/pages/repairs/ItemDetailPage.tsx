import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRightLeft, ExternalLink, GitBranch, Pencil, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useCollection } from '../../app/useCollection'
import type { RepairItem, RepairStatus } from '../../domain/repairs/model'
import { buildPurchaseGroup, itemProfit, netIncomeOf, stockCostOf } from '../../domain/repairs/money'
import { childrenOf, rootOf } from '../../domain/repairs/workflow'
import { useTranslation } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'
import { formatDate, formatMoney } from '../../ui/format'
import { formatSigned, formatTotals, kindLabelKey, statusLabelKey, verdictLabelKey } from '../../ui/repairs/labels'
import { ItemFormModal, MoveDialog, SplitFormModal, StatusFormModal } from '../../ui/repairs/RepairForms'
import { repairErrorKey } from '../../ui/repairs/labels'

type Dialog = { kind: 'move' } | { kind: 'edit' } | { kind: 'split' } | { kind: 'stage'; status: RepairStatus } | null

export function ItemDetailPage() {
  const { itemId } = useParams()
  const { data, deleteRepairItem, setRepairStatusDate } = useCollection()
  const { t, locale } = useTranslation()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [error, setError] = useState('')
  const { repairs } = data
  const item = repairs.items.find((candidate) => candidate.id === itemId)

  if (!item) return <EmptyState title={t('repairs.detail.missingTitle')} description={t('repairs.detail.missingDescription')} action={<Link className="button button-secondary" to="/repairs/items"><ArrowLeft size={16} /> {t('repairs.detail.backToItems')}</Link>} />

  const root = rootOf(repairs, item)
  const children = childrenOf(repairs, item.id)
  const usedIn = item.usedInItemId ? repairs.items.find((candidate) => candidate.id === item.usedInItemId) : null
  const lastChange = item.statusHistory[item.statusHistory.length - 1]

  const remove = (): void => {
    if (!window.confirm(t('repairs.detail.deleteConfirm', { code: item.code }))) return
    const result = deleteRepairItem(item.id)
    if (!result.ok) return setError(t(repairErrorKey[result.error]))
    navigate('/repairs/items')
  }

  const stageButton = (status: RepairStatus): ReactNode => <button className="icon-button" type="button" aria-label={t('repairs.move.editStage', { stage: t(statusLabelKey[status]) })} onClick={() => setDialog({ kind: 'stage', status })}><Pencil size={15} /></button>

  return <div className="page-stack repair-detail">
    <Link className="text-link back-link" to="/repairs/items"><ArrowLeft size={15} /> {t('repairs.detail.backToItems')}</Link>
    <section className="page-heading-row">
      <div>
        <p className="eyebrow"><code className="code-badge code-badge-large">{item.code}</code> · {t(kindLabelKey[item.kind])}</p>
        <h1>{item.model || t('repairs.unnamed')}</h1>
        <p className="page-lead">{item.manufacturer || '—'} · <span className={`status-pill status-${item.status}`}>{t(statusLabelKey[item.status])}</span></p>
      </div>
      <div className="detail-actions">
        <button className="button button-primary" type="button" onClick={() => setDialog({ kind: 'move' })}><ArrowRightLeft size={16} /> {t('repairs.move.button')}</button>
        {!item.parentId && <button className="button button-secondary" type="button" onClick={() => setDialog({ kind: 'split' })}><GitBranch size={16} /> {t('repairs.split.button')}</button>}
        <button className="button button-secondary" type="button" onClick={() => setDialog({ kind: 'edit' })}><Pencil size={16} /> {t('common.edit')}</button>
        <button className="button button-danger" type="button" onClick={remove}><Trash2 size={16} /> {t('common.delete')}</button>
      </div>
    </section>
    {error && <div className="error-banner import-message" role="alert">{error}</div>}
    {item.parentId && <div className="info-banner"><GitBranch size={16} /><span>{t('repairs.detail.childOf')} <Link className="text-link" to={`/repairs/items/${root.id}`}><code className="code-badge">{root.code}</code> {root.model}</Link></span></div>}
    {usedIn && <div className="info-banner"><span>{t('repairs.detail.usedIn')} <Link className="text-link" to={`/repairs/items/${usedIn.id}`}><code className="code-badge">{usedIn.code}</code> {usedIn.model}</Link></span></div>}

    <ProfitPanel item={item} />

    <section className="detail-grid">
      {!item.parentId && <DetailPanel title={t('repairs.detail.purchase')} action={<button className="icon-button" type="button" aria-label={t('common.edit')} onClick={() => setDialog({ kind: 'edit' })}><Pencil size={15} /></button>}>
        {item.purchase && <dl className="detail-list">
          <div><dt>{t('repairs.field.source')}</dt><dd>{item.purchase.source || '—'}{item.purchase.url && <> <a className="icon-link-inline" href={item.purchase.url} target="_blank" rel="noreferrer" aria-label={t('repairs.detail.openListing')}><ExternalLink size={13} /></a></>}</dd></div>
          <div><dt>{t('repairs.field.purchaseDate')}</dt><dd>{formatDate(item.purchase.date, locale)}</dd></div>
          <div><dt>{t('repairs.field.purchaseCost')}</dt><dd>{formatMoney(item.purchase.cost, item.purchase.currency, locale)}</dd></div>
        </dl>}
      </DetailPanel>}
      <DetailPanel title={t('repairs.status.diagnosed')} action={stageButton('diagnosed')}>
        {item.diagnosis ? <>
          <dl className="detail-list"><div><dt>{t('repairs.field.diagnosisDate')}</dt><dd>{formatDate(item.diagnosis.date, locale)}</dd></div><div><dt>{t('repairs.field.verdict')}</dt><dd>{t(verdictLabelKey[item.diagnosis.verdict])}</dd></div></dl>
          {item.diagnosis.issues.length > 0 && <ul className="detail-bullets">{item.diagnosis.issues.map((issue) => <li key={issue.id} className={item.fix?.resolvedIssueIds.includes(issue.id) ? 'resolved' : ''}>{issue.text}{issue.notes && <small> — {issue.notes}</small>}</li>)}</ul>}
          {item.diagnosis.notes && <p className="detail-notes">{item.diagnosis.notes}</p>}
        </> : <p className="muted-copy">{t('repairs.detail.noDiagnosis')}</p>}
      </DetailPanel>
      <DetailPanel title={t('repairs.status.fixed')} action={stageButton('fixed')}>
        {item.fix ? <FixSummary item={item} /> : <p className="muted-copy">{t('repairs.detail.noFix')}</p>}
      </DetailPanel>
      <DetailPanel title={t('repairs.status.listed')} action={stageButton('listed')}>
        {item.listing ? <dl className="detail-list">
          <div><dt>{t('repairs.field.salePlatform')}</dt><dd>{item.listing.platform || '—'}{item.listing.url && <> <a className="icon-link-inline" href={item.listing.url} target="_blank" rel="noreferrer" aria-label={t('repairs.detail.openListing')}><ExternalLink size={13} /></a></>}</dd></div>
          <div><dt>{t('repairs.field.askingPrice')}</dt><dd>{formatMoney(item.listing.price, item.listing.currency, locale)}</dd></div>
          <div><dt>{t('repairs.field.listedDate')}</dt><dd>{formatDate(item.listing.date, locale)}</dd></div>
        </dl> : <p className="muted-copy">{t('repairs.detail.noListing')}</p>}
      </DetailPanel>
      <DetailPanel title={t('repairs.status.sold')} action={stageButton('sold')}>
        {item.sale ? <dl className="detail-list">
          <div><dt>{t('repairs.field.salePlatform')}</dt><dd>{item.sale.platform || '—'}</dd></div>
          <div><dt>{t('repairs.field.finalPrice')}</dt><dd>{formatMoney(item.sale.price, item.sale.currency, locale)}</dd></div>
          <div><dt>{t('repairs.field.fees')}</dt><dd>{formatMoney(item.sale.fees, item.sale.currency, locale)}</dd></div>
          <div><dt>{t('repairs.field.soldDate')}</dt><dd>{formatDate(item.sale.date, locale)}</dd></div>
        </dl> : <p className="muted-copy">{t('repairs.detail.noSale')}</p>}
      </DetailPanel>
      <DetailPanel title={t('repairs.detail.history')}>
        <ol className="status-history">
          {item.statusHistory.map((change, index) => <li key={`${change.status}-${index}`}><span className={`status-pill status-${change.status}`}>{t(statusLabelKey[change.status])}</span><span>{formatDate(change.date, locale)}</span></li>)}
        </ol>
        {lastChange && <label className="field field-narrow"><span>{t('repairs.detail.currentStatusDate')}</span><input type="date" value={lastChange.date} onChange={(event) => event.target.value && setRepairStatusDate(item.id, event.target.value)} /></label>}
      </DetailPanel>
    </section>

    {(children.length > 0 || item.status === 'split') && <section className="panel detail-panel">
      <div className="panel-heading"><div><p className="eyebrow">{t('repairs.detail.childrenEyebrow')}</p><h2>{t('repairs.detail.children')}</h2></div><button className="button button-secondary button-compact" type="button" onClick={() => setDialog({ kind: 'split' })}><GitBranch size={15} /> {t('repairs.split.button')}</button></div>
      {children.length === 0 ? <p className="muted-copy">{t('repairs.detail.noChildren')}</p> : <ul className="child-list">{children.map((child) => {
        const income = netIncomeOf(child)
        return <li key={child.id}><Link to={`/repairs/items/${child.id}`}><code className="code-badge">{child.code}</code><strong>{child.model || t('repairs.unnamed')}</strong></Link><span className={`status-pill status-${child.status}`}>{t(statusLabelKey[child.status])}</span><span className="child-income">{income ? formatMoney(income.amount, income.currency, locale) : '—'}</span></li>
      })}</ul>}
    </section>}

    {item.notes && <section className="panel detail-panel"><p className="eyebrow">{t('repairs.field.notes')}</p><p className="detail-notes">{item.notes}</p></section>}

    {dialog?.kind === 'move' && <MoveDialog item={item} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'edit' && <ItemFormModal item={item} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'split' && <SplitFormModal root={item} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'stage' && <StatusFormModal item={item} status={dialog.status} editOnly onClose={() => setDialog(null)} />}
  </div>
}

function DetailPanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <article className="panel detail-panel"><div className="detail-panel-heading"><h2>{title}</h2>{action}</div>{children}</article>
}

function FixSummary({ item }: { item: RepairItem }) {
  const { data } = useCollection()
  const { t, locale } = useTranslation()
  const fix = item.fix
  if (!fix) return null
  const batches = fix.stockUsages.flatMap((usage) => {
    const batch = data.repairs.stock.find((candidate) => candidate.id === usage.batchId)
    return batch ? [{ usage, batch }] : []
  })
  const donors = fix.donorItemIds.flatMap((donorId) => data.repairs.items.filter((candidate) => candidate.id === donorId))
  return <>
    <dl className="detail-list"><div><dt>{t('repairs.field.fixDate')}</dt><dd>{formatDate(fix.date, locale)}</dd></div></dl>
    {fix.actions.length > 0 && <ul className="detail-bullets">{fix.actions.map((action, index) => <li key={`${action}-${index}`}>{action}</li>)}</ul>}
    {batches.length > 0 && <ul className="detail-parts">{batches.map(({ usage, batch }) => <li key={batch.id}><Link to={`/repairs/stock?batch=${batch.id}`}><code className="code-badge">{batch.code}</code> {batch.name}</Link><span>{usage.quantity} × {formatMoney(batch.unitPrice, batch.currency, locale)}</span></li>)}</ul>}
    {donors.length > 0 && <ul className="detail-parts">{donors.map((donor) => <li key={donor.id}><Link to={`/repairs/items/${donor.id}`}><code className="code-badge">{donor.code}</code> {donor.model}</Link><span>{t('repairs.detail.donorPart')}</span></li>)}</ul>}
    {fix.notes && <p className="detail-notes">{fix.notes}</p>}
  </>
}

function ProfitPanel({ item }: { item: RepairItem }) {
  const { data } = useCollection()
  const { t, locale } = useTranslation()
  if (item.parentId) {
    const income = netIncomeOf(item)
    const stock = stockCostOf(data.repairs, item)
    const profit = itemProfit(data.repairs, item)
    return <section className="panel profit-panel">
      <Metric label={t('repairs.money.partsUsed')} value={formatTotals(stock.map((cost) => ({ amount: cost.amount, currency: cost.currency })), locale)} />
      <Metric label={t('repairs.money.netIncome')} value={income ? formatMoney(income.amount, income.currency, locale) : '—'} />
      <Metric label={t('repairs.money.result')} value={profit ? formatSigned(profit.amount, profit.currency, locale) : '—'} tone={profit ? (profit.amount >= 0 ? 'gain' : 'loss') : undefined} hint={t('repairs.money.childHint')} />
    </section>
  }
  const group = buildPurchaseGroup(data.repairs, item)
  return <section className="panel profit-panel">
    <Metric label={t('repairs.money.totalCost')} value={formatTotals(group.cost, locale)} hint={t('repairs.money.totalCostHint')} />
    <Metric label={t('repairs.money.netIncome')} value={formatTotals(group.income, locale)} />
    <Metric
      label={group.complete ? t('repairs.money.result') : t('repairs.money.resultSoFar')}
      value={group.mixedCurrency ? t('repairs.money.mixedCurrency') : formatSigned(group.profit ?? 0, group.currency ?? 'PLN', locale)}
      tone={group.profit === null ? undefined : group.profit >= 0 ? 'gain' : 'loss'}
      hint={group.marginPercent !== null ? t('repairs.money.margin', { percent: Math.round(group.marginPercent) }) : undefined}
    />
  </section>
}

function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'gain' | 'loss' }) {
  return <div className={`metric${tone ? ` metric-${tone}` : ''}`}><span>{label}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div>
}
