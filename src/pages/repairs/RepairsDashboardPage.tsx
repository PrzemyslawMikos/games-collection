import { useState, type ReactNode } from 'react'
import { AlarmClock, ArrowRight, Boxes, Coins, Hourglass, PiggyBank, Plus, Tag, TrendingUp, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCollection } from '../../app/useCollection'
import { sideStatuses, workflowStatuses, type RepairKind } from '../../domain/repairs/model'
import type { PurchaseGroup } from '../../domain/repairs/money'
import { STUCK_AFTER_DAYS } from '../../domain/repairs/stats'
import { useTranslation } from '../../i18n'
import { CashflowChart, PipelineChart, ProfitBars } from '../../ui/repairs/RepairCharts'
import { formatSigned, formatTotals, kindLabelKey, statusLabelKey } from '../../ui/repairs/labels'
import { ItemFormModal } from '../../ui/repairs/RepairForms'

export function RepairsDashboardPage() {
  const { repairsStats: stats } = useCollection()
  const { t, plural, locale } = useTranslation()
  const [creating, setCreating] = useState(false)
  const roi = stats.roi.map((entry) => `${Math.round(entry.percent)}%${stats.roi.length > 1 ? ` ${entry.currency}` : ''}`).join(' · ') || '—'
  const realized = stats.realizedProfit.map((total) => formatSigned(total.amount, total.currency, locale)).join(' + ') || formatSigned(0, 'PLN', locale)
  const realizedTone = stats.realizedProfit.some((total) => total.amount < 0) ? 'loss' : 'gain'
  const balance = stats.balance.map((total) => formatSigned(total.amount, total.currency, locale)).join(' + ') || formatSigned(0, 'PLN', locale)

  return <div className="page-stack">
    <section className="hero-row">
      <div>
        <p className="eyebrow">{t('repairs.dashboard.eyebrow')}</p>
        <h1>{t('repairs.dashboard.titleLine1')}<br /><em>{t('repairs.dashboard.titleLine2')}</em></h1>
        <p className="hero-copy">{t('repairs.dashboard.description')}</p>
      </div>
      <div className="hero-actions">
        <button className="button button-primary" type="button" onClick={() => setCreating(true)}><Plus size={16} /> {t('repairs.form.newItem')}</button>
        <Link className="text-link" to="/repairs/board">{t('repairs.dashboard.openBoard')} <ArrowRight size={15} /></Link>
      </div>
    </section>

    <section className="stat-grid">
      <StatCard icon={<Wallet size={20} />} label={t('repairs.money.spent')} value={formatTotals(stats.spent, locale)} detail={t('repairs.dashboard.spentDetail')} accent="gold" />
      <StatCard icon={<Coins size={20} />} label={t('repairs.money.income')} value={formatTotals(stats.income, locale)} detail={plural('repairs.dashboard.soldDetail', stats.soldItems)} accent="blue" />
      <StatCard icon={<TrendingUp size={20} />} label={t('repairs.money.realizedProfit')} value={realized} detail={t('repairs.dashboard.roiDetail', { roi })} accent={realizedTone === 'gain' ? 'green' : 'loss'} />
      <StatCard icon={<PiggyBank size={20} />} label={t('repairs.money.balance')} value={balance} detail={t('repairs.dashboard.balanceDetail')} accent="coral" />
    </section>

    <section className="metric-strip panel">
      <MiniMetric icon={<Hourglass size={16} />} label={t('repairs.money.capitalTiedUp')} value={formatTotals(stats.capitalTiedUp, locale)} />
      <MiniMetric icon={<Tag size={16} />} label={t('repairs.money.listedValue')} value={formatTotals(stats.listedValue, locale)} />
      <MiniMetric icon={<Boxes size={16} />} label={t('repairs.money.stockValue')} value={formatTotals(stats.stockValue, locale)} />
      <MiniMetric label={t('repairs.dashboard.averageProfit')} value={stats.averageProfit.map((total) => formatSigned(total.amount, total.currency, locale)).join(' + ') || '—'} />
      <MiniMetric label={t('repairs.dashboard.sellThrough')} value={stats.sellThrough === null ? '—' : `${Math.round(stats.sellThrough)}%`} />
      <MiniMetric label={t('repairs.dashboard.daysToSell')} value={stats.averageDaysToSell === null ? '—' : plural('repairs.dashboard.days', Math.round(stats.averageDaysToSell))} />
    </section>

    <section className="dashboard-grid">
      <div className="panel chart-panel">
        <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.pipelineEyebrow')}</p><h2>{t('repairs.dashboard.pipeline')}</h2></div><Link className="icon-link" to="/repairs/board" aria-label={t('repairs.dashboard.openBoard')}><ArrowRight size={17} /></Link></div>
        <PipelineChart counts={stats.statusCounts.filter((entry) => (workflowStatuses as readonly string[]).includes(entry.status))} />
        <div className="side-counts">{stats.statusCounts.filter((entry) => (sideStatuses as readonly string[]).includes(entry.status)).map((entry) => <span key={entry.status} className={`status-pill status-${entry.status}`}>{t(statusLabelKey[entry.status])}: {entry.count}</span>)}</div>
      </div>
      <div className="panel chart-panel">
        <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.speedEyebrow')}</p><h2>{t('repairs.dashboard.stageTimes')}</h2></div></div>
        {stats.averageDaysPerStage.length === 0 ? <p className="chart-empty">{t('repairs.dashboard.stageTimesEmpty')}</p> : <div className="platform-list">{stats.averageDaysPerStage.map((stage) => <div className="stage-row" key={stage.status}><span className={`status-pill status-${stage.status}`}>{t(statusLabelKey[stage.status])}</span><strong>{plural('repairs.dashboard.days', Math.round(stage.days))}</strong></div>)}</div>}
      </div>
    </section>

    <section className="panel chart-panel chart-panel-wide">
      <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.cashflowEyebrow')}</p><h2>{t('repairs.dashboard.cashflow')}</h2></div></div>
      <CashflowChart data={stats.monthly} />
    </section>

    <section className="chart-grid">
      <div className="panel chart-panel">
        <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.performanceEyebrow')}</p><h2>{t('repairs.dashboard.byManufacturer')}</h2></div></div>
        <ProfitBars data={stats.profitByManufacturer} emptyMessage={t('repairs.dashboard.profitEmpty')} />
      </div>
      <div className="panel chart-panel">
        <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.performanceEyebrow')}</p><h2>{t('repairs.dashboard.byKind')}</h2></div></div>
        <ProfitBars data={stats.profitByKind} labelFor={(entry) => t(kindLabelKey[entry.label as RepairKind] ?? 'repairs.kind.other')} emptyMessage={t('repairs.dashboard.profitEmpty')} />
      </div>
      <FlipList title={t('repairs.dashboard.bestFlips')} groups={stats.best.filter((group) => (group.profit ?? 0) >= 0)} />
      <FlipList title={t('repairs.dashboard.worstFlips')} groups={stats.worst.filter((group) => (group.profit ?? 0) < 0)} />
    </section>

    <section className="panel recent-panel">
      <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.stuckEyebrow')}</p><h2>{t('repairs.dashboard.stuck', { days: STUCK_AFTER_DAYS })}</h2></div><AlarmClock size={18} className="muted-icon" /></div>
      {stats.stuck.length === 0 ? <p className="muted-copy">{t('repairs.dashboard.stuckEmpty')}</p> : <div className="recent-list">{stats.stuck.map(({ item, days }) => <Link className="recent-row stuck-row" key={item.id} to={`/repairs/items/${item.id}`}><code className="code-badge">{item.code}</code><div><strong>{item.model || t('repairs.unnamed')}</strong><span>{item.manufacturer}</span></div><span className={`status-pill status-${item.status}`}>{t(statusLabelKey[item.status])}</span><strong className="recent-price stale">{plural('repairs.dashboard.days', days)}</strong></Link>)}</div>}
    </section>
    {creating && <ItemFormModal onClose={() => setCreating(false)} />}
  </div>
}

function FlipList({ title, groups }: { title: string; groups: PurchaseGroup[] }) {
  const { t, locale } = useTranslation()
  return <div className="panel chart-panel">
    <div className="panel-heading"><div><p className="eyebrow">{t('repairs.dashboard.flipsEyebrow')}</p><h2>{title}</h2></div><Link className="icon-link" to="/repairs/sold" aria-label={t('repairs.sold.title')}><ArrowRight size={17} /></Link></div>
    {groups.length === 0 ? <p className="chart-empty">{t('repairs.dashboard.flipsEmpty')}</p> : <div className="recent-list">{groups.map((group) => <Link className="recent-row flip-row" key={group.root.id} to={`/repairs/items/${group.root.id}`}><code className="code-badge">{group.root.code}</code><div><strong>{group.root.model}</strong><span>{group.root.manufacturer}</span></div><span className={`profit-badge ${(group.profit ?? 0) >= 0 ? 'gain' : 'loss'}`}>{formatSigned(group.profit ?? 0, group.currency ?? 'PLN', locale)}</span></Link>)}</div>}
  </div>
}

function StatCard({ icon, label, value, detail, accent }: { icon: ReactNode; label: string; value: string; detail: string; accent: string }) {
  return <article className={`stat-card stat-${accent}`}><div className="stat-icon">{icon}</div><span>{label}</span><strong className="stat-money">{value}</strong><small>{detail}</small></article>
}

function MiniMetric({ icon, label, value }: { icon?: ReactNode; label: string; value: string }) {
  return <div className="mini-metric">{icon}<span>{label}</span><strong>{value}</strong></div>
}
