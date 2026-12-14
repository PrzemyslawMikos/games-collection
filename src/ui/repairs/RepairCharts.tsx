import type { RepairStatus } from '../../domain/repairs/model'
import type { MonthlyCashflow, ProfitBreakdown } from '../../domain/repairs/stats'
import { useTranslation } from '../../i18n'
import { formatMoney, formatTimelinePeriod } from '../format'
import { formatSigned, statusLabelKey } from './labels'

function ChartData({ items }: { items: Array<{ label: string; value: string }> }) {
  const { t } = useTranslation()
  return <details className="chart-data-details"><summary>{t('charts.chartData')}</summary><ul>{items.map((item) => <li key={item.label}><span>{item.label}</span><strong>{item.value}</strong></li>)}</ul></details>
}

export function PipelineChart({ counts }: { counts: Array<{ status: RepairStatus; count: number }> }) {
  const { t } = useTranslation()
  const maximum = Math.max(1, ...counts.map((entry) => entry.count))
  if (counts.every((entry) => entry.count === 0)) return <p className="chart-empty">{t('repairs.dashboard.pipelineEmpty')}</p>
  return <div className="chart-content">
    <div className="pipeline-bars">
      {counts.map(({ status, count }) => <div className={`pipeline-row status-${status}`} key={status}>
        <span>{t(statusLabelKey[status])}</span>
        <div className="pipeline-track"><i style={{ width: `${(count / maximum) * 100}%` }} /></div>
        <strong>{count}</strong>
      </div>)}
    </div>
    <ChartData items={counts.map(({ status, count }) => ({ label: t(statusLabelKey[status]), value: String(count) }))} />
  </div>
}

export function ProfitBars({ data, labelFor, emptyMessage }: { data: ProfitBreakdown[]; labelFor?: (entry: ProfitBreakdown) => string; emptyMessage: string }) {
  const { t, locale } = useTranslation()
  if (data.length === 0) return <p className="chart-empty">{emptyMessage}</p>
  const maximum = Math.max(1, ...data.map((entry) => Math.abs(entry.amount)))
  const label = (entry: ProfitBreakdown): string => labelFor?.(entry) ?? entry.label
  return <div className="chart-content spending-chart">
    <div className="spending-bars">
      {data.map((entry) => <div className="spending-row" key={`${entry.label}-${entry.currency}`}>
        <div className="spending-label"><span>{label(entry)} <small>({entry.count})</small></span><strong className={entry.amount >= 0 ? 'gain-text' : 'loss-text'}>{formatSigned(entry.amount, entry.currency, locale)}</strong></div>
        <div className="spending-track"><i className={entry.amount >= 0 ? 'bar-gain' : 'bar-loss'} style={{ width: `${(Math.abs(entry.amount) / maximum) * 100}%` }} /></div>
      </div>)}
    </div>
    <ChartData items={data.map((entry) => ({ label: `${label(entry)} (${entry.currency})`, value: `${formatSigned(entry.amount, entry.currency, locale)} · ${t('repairs.dashboard.purchasesCount', { count: entry.count })}` }))} />
  </div>
}

export function CashflowChart({ data }: { data: MonthlyCashflow[] }) {
  const { t, locale } = useTranslation()
  if (data.length === 0) return <p className="chart-empty">{t('repairs.dashboard.cashflowEmpty')}</p>
  return <div className="chart-content">
    <div className="cashflow-legend"><span><i className="swatch-spent" />{t('repairs.money.spent')}</span><span><i className="swatch-income" />{t('repairs.money.income')}</span></div>
    {data.map((series) => {
      const points = series.points.slice(-12)
      const maximum = Math.max(1, ...points.flatMap((point) => [point.spent, point.income]))
      const width = 960
      const left = 20
      const right = 940
      const baseline = 160
      const slot = (right - left) / points.length
      const bar = Math.min(26, slot * 0.34)
      return <section className="timeline-chart" key={series.currency}>
        {data.length > 1 && <h3 className="cashflow-currency">{series.currency}</h3>}
        <svg viewBox={`0 0 ${width} 200`} role="img" aria-label={t('repairs.dashboard.cashflowAria', { currency: series.currency })}>
          <line className="timeline-axis" x1={left} x2={right} y1={baseline} y2={baseline} />
          {points.map((point, index) => {
            const center = left + slot * index + slot / 2
            const spentHeight = (point.spent / maximum) * 130
            const incomeHeight = (point.income / maximum) * 130
            return <g key={point.period}>
              <rect className="cashflow-spent" x={center - bar - 1} y={baseline - spentHeight} width={bar} height={spentHeight} rx="3"><title>{`${formatTimelinePeriod(point.period, locale)} · ${t('repairs.money.spent')}: ${formatMoney(point.spent, series.currency, locale)}`}</title></rect>
              <rect className="cashflow-income" x={center + 1} y={baseline - incomeHeight} width={bar} height={incomeHeight} rx="3"><title>{`${formatTimelinePeriod(point.period, locale)} · ${t('repairs.money.income')}: ${formatMoney(point.income, series.currency, locale)}`}</title></rect>
              <text className="timeline-label" x={center} y="180" textAnchor="middle">{formatTimelinePeriod(point.period, locale)}</text>
            </g>
          })}
        </svg>
        <ChartData items={points.map((point) => ({ label: `${formatTimelinePeriod(point.period, locale)} (${series.currency})`, value: `${formatMoney(point.spent, series.currency, locale)} / ${formatMoney(point.income, series.currency, locale)}` }))} />
      </section>
    })}
  </div>
}
