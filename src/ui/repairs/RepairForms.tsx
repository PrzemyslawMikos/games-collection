import { useState, type FormEvent, type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useCollection } from '../../app/useCollection'
import { todayDateOnly } from '../../domain/dateOnly'
import { makeId } from '../../domain/model'
import { repairKinds, repairStatuses, verdicts, type DiagnosisIssue, type PartBatch, type RepairItem, type RepairKind, type RepairStatus, type Verdict } from '../../domain/repairs/model'
import { remainingQuantity } from '../../domain/repairs/stock'
import { defaultCurrencyFor, donorCandidates, rootOf, suggestedStatusForVerdict, type BatchValues, type NewPartValues, type StatusFormValues } from '../../domain/repairs/workflow'
import { useTranslation } from '../../i18n'
import { AutocompleteField } from '../AutocompleteField'
import { Modal } from '../Modal'
import { kindLabelKey, parseAmount, repairErrorKey, stageFormFor, statusLabelKey, verdictLabelKey } from './labels'
import { useRepairSuggestions } from './useRepairSuggestions'

function SuggestField({ label, value, suggestions, onChange, placeholder, required, autoFocus }: {
  label: string
  value: string
  suggestions: string[]
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  autoFocus?: boolean
}) {
  const { t } = useTranslation()
  return <AutocompleteField label={label} value={value} suggestions={suggestions} placeholder={placeholder} required={required} autoFocus={autoFocus} createLabel={t('forms.createValue', { value: value.trim() })} onChange={onChange} onCommit={(next) => onChange(next.trim())} />
}

function CurrencyField({ value, onChange, suggestions, label }: { value: string; onChange: (value: string) => void; suggestions: string[]; label?: string }) {
  const { t } = useTranslation()
  const formatted = value.trim().toUpperCase()
  return <AutocompleteField label={label ?? t('forms.currency')} value={value} suggestions={suggestions} maxLength={3} required createLabel={t('forms.createValue', { value: formatted })} canCreate={(next) => next.length === 3} formatValue={(next) => next.trim().toUpperCase()} onChange={(next) => onChange(next.toUpperCase())} onCommit={(next) => onChange(next.trim().toUpperCase())} />
}

function FormActions({ onCancel, submitLabel, extra }: { onCancel: () => void; submitLabel: string; extra?: ReactNode }) {
  const { t } = useTranslation()
  return <div className="form-actions"><button className="button button-quiet" type="button" onClick={onCancel}>{t('common.cancel')}</button>{extra}<button className="button button-primary" type="submit">{submitLabel}</button></div>
}

function FormError({ message }: { message: string }) {
  return message ? <p className="field-error form-error" role="alert">{message}</p> : null
}

const currencyIsValid = (value: string): boolean => /^[A-Z]{3}$/.test(value.trim().toUpperCase())

export function ItemFormModal({ item, onClose, onSaved }: { item?: RepairItem; onClose: () => void; onSaved?: (item: RepairItem) => void }) {
  const { createRepairItem, updateRepairItem } = useCollection()
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const isChild = Boolean(item?.parentId)
  const defaultCurrency = suggestions.currencies.length === 1 ? suggestions.currencies[0] : 'PLN'
  const [kind, setKind] = useState<RepairKind>(item?.kind ?? 'console')
  const [manufacturer, setManufacturer] = useState(item?.manufacturer ?? '')
  const [model, setModel] = useState(item?.model ?? '')
  const [source, setSource] = useState(item?.purchase?.source ?? '')
  const [url, setUrl] = useState(item?.purchase?.url ?? '')
  const [purchaseDate, setPurchaseDate] = useState(item?.purchase?.date ?? todayDateOnly())
  const [cost, setCost] = useState(item?.purchase?.cost?.toString() ?? '')
  const [currency, setCurrency] = useState(item?.purchase?.currency ?? defaultCurrency)
  const [status, setStatus] = useState<'bought' | 'received'>('bought')
  const [receivedDate, setReceivedDate] = useState(todayDateOnly())
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [error, setError] = useState('')

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (!model.trim()) return setError(t('repairs.form.modelRequired'))
    if (!isChild && !currencyIsValid(currency)) return setError(t('forms.currencyLength'))
    const purchase = isChild ? null : { source: source.trim(), url: url.trim(), date: purchaseDate || null, cost: parseAmount(cost), currency: currency.trim().toUpperCase() }
    if (item) {
      updateRepairItem(item.id, { kind, manufacturer: manufacturer.trim(), model: model.trim(), notes: notes.trim(), ...(isChild ? {} : { purchase }) })
      onSaved?.(item)
    } else if (purchase) {
      const created = createRepairItem({ kind, manufacturer, model, notes, status, date: status === 'received' ? receivedDate : purchaseDate || todayDateOnly(), purchase })
      onSaved?.(created)
    }
    onClose()
  }

  return <Modal title={item ? t('repairs.form.editItem') : t('repairs.form.newItem')} wide onClose={onClose}>
    <form className="form-stack" onSubmit={submit}>
      {item && <p className="modal-copy">{t('repairs.form.codeFixed', { code: item.code })}</p>}
      <div className="form-grid form-grid-three">
        <label className="field"><span>{t('repairs.field.kind')}</span><select value={kind} onChange={(event) => setKind(event.target.value as RepairKind)}>{repairKinds.map((value) => <option key={value} value={value}>{t(kindLabelKey[value])}</option>)}</select></label>
        <SuggestField label={t('repairs.field.manufacturer')} value={manufacturer} suggestions={suggestions.manufacturers} onChange={setManufacturer} autoFocus={!item} />
        <SuggestField label={t('repairs.field.model')} value={model} suggestions={suggestions.models} placeholder={t('repairs.form.modelPlaceholder')} onChange={setModel} required />
      </div>
      {!isChild && <>
        <p className="form-section-title">{t('repairs.form.purchaseSection')}</p>
        <div className="form-grid form-grid-three">
          <SuggestField label={t('repairs.field.source')} value={source} suggestions={suggestions.platforms} onChange={setSource} />
          <label className="field"><span>{t('repairs.field.purchaseCost')}</span><input type="number" min="0" step="0.01" value={cost} onChange={(event) => setCost(event.target.value)} placeholder={t('repairs.form.costHint')} /></label>
          <CurrencyField value={currency} onChange={setCurrency} suggestions={suggestions.currencies} />
        </div>
        <div className="form-grid form-grid-two">
          <label className="field"><span>{t('repairs.field.purchaseDate')}</span><input type="date" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} /></label>
          <label className="field"><span>{t('repairs.field.url')}</span><input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" /></label>
        </div>
      </>}
      {!item && <div className="form-grid form-grid-two">
        <label className="field"><span>{t('repairs.field.startStatus')}</span><select value={status} onChange={(event) => setStatus(event.target.value as 'bought' | 'received')}><option value="bought">{t('repairs.status.bought')}</option><option value="received">{t('repairs.status.received')}</option></select></label>
        {status === 'received' && <label className="field"><span>{t('repairs.field.receivedDate')}</span><input type="date" value={receivedDate} onChange={(event) => setReceivedDate(event.target.value)} required /></label>}
      </div>}
      <label className="field"><span>{t('repairs.field.notes')}</span><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      <FormError message={error} />
      <FormActions onCancel={onClose} submitLabel={item ? t('common.saveChanges') : t('repairs.form.addItem')} />
    </form>
  </Modal>
}

export function SplitFormModal({ root, onClose }: { root: RepairItem; onClose: () => void }) {
  const { splitRepairItem } = useCollection()
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const [kind, setKind] = useState<RepairKind>('part')
  const [model, setModel] = useState('')
  const [status, setStatus] = useState<RepairStatus>('received')
  const [date, setDate] = useState(todayDateOnly())
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [added, setAdded] = useState<string[]>([])

  const save = (keepOpen: boolean): void => {
    if (!model.trim()) return setError(t('repairs.form.modelRequired'))
    const result = splitRepairItem(root.id, { kind, model, notes, status, date })
    if (!result.ok) return setError(t(repairErrorKey[result.error]))
    if (!keepOpen) return onClose()
    setAdded((current) => [...current, `${result.value.code} · ${result.value.model}`])
    setModel('')
    setNotes('')
    setError('')
  }

  return <Modal title={t('repairs.split.title', { code: root.code })} wide onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => { event.preventDefault(); save(false) }}>
      <p className="modal-copy">{t('repairs.split.description', { manufacturer: root.manufacturer || '—' })}</p>
      {added.length > 0 && <div className="success-banner">{t('repairs.split.added', { items: added.join(', ') })}</div>}
      <div className="form-grid form-grid-two">
        <label className="field"><span>{t('repairs.field.kind')}</span><select value={kind} onChange={(event) => setKind(event.target.value as RepairKind)}>{repairKinds.map((value) => <option key={value} value={value}>{t(kindLabelKey[value])}</option>)}</select></label>
        <SuggestField label={t('repairs.field.model')} value={model} suggestions={suggestions.models} placeholder={t('repairs.split.modelPlaceholder')} onChange={setModel} required autoFocus />
      </div>
      <div className="form-grid form-grid-two">
        <label className="field"><span>{t('repairs.field.startStatus')}</span><select value={status} onChange={(event) => setStatus(event.target.value as RepairStatus)}>{repairStatuses.filter((value) => value !== 'split' && value !== 'used-in-repair').map((value) => <option key={value} value={value}>{t(statusLabelKey[value])}</option>)}</select></label>
        <label className="field"><span>{t('repairs.field.date')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
      </div>
      <label className="field"><span>{t('repairs.field.notes')}</span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      <FormError message={error} />
      <FormActions onCancel={onClose} submitLabel={t('repairs.split.save')} extra={<button className="button button-secondary" type="button" onClick={() => save(true)}>{t('repairs.split.saveAndAdd')}</button>} />
    </form>
  </Modal>
}

export function BatchFormModal({ batch, onClose }: { batch?: PartBatch; onClose: () => void }) {
  const { addStockBatch, updateStockBatch } = useCollection()
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const [name, setName] = useState(batch?.name ?? '')
  const [fits, setFits] = useState(batch?.fits ?? '')
  const [supplier, setSupplier] = useState(batch?.supplier ?? '')
  const [unitPrice, setUnitPrice] = useState(batch?.unitPrice.toString() ?? '')
  const [quantity, setQuantity] = useState(batch?.quantity.toString() ?? '1')
  const [currency, setCurrency] = useState(batch?.currency ?? (suggestions.currencies.length === 1 ? suggestions.currencies[0] : 'PLN'))
  const [purchaseDate, setPurchaseDate] = useState(batch?.purchaseDate ?? todayDateOnly())
  const [notes, setNotes] = useState(batch?.notes ?? '')
  const [error, setError] = useState('')

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    const price = parseAmount(unitPrice)
    const count = Number(quantity)
    if (!name.trim()) return setError(t('repairs.form.nameRequired'))
    if (price === null) return setError(t('repairs.form.priceRequired'))
    if (!Number.isInteger(count) || count < 1) return setError(t('repairs.form.quantityInvalid'))
    if (!currencyIsValid(currency)) return setError(t('forms.currencyLength'))
    const values: BatchValues = { name: name.trim(), fits: fits.trim(), supplier: supplier.trim(), unitPrice: price, quantity: count, currency: currency.trim().toUpperCase(), purchaseDate: purchaseDate || null, notes: notes.trim() }
    if (batch) {
      const result = updateStockBatch(batch.id, values)
      if (!result.ok) return setError(t(repairErrorKey[result.error]))
    } else {
      addStockBatch(values)
    }
    onClose()
  }

  return <Modal title={batch ? t('repairs.stock.editBatch', { code: batch.code }) : t('repairs.stock.addBatch')} wide onClose={onClose}>
    <form className="form-stack" onSubmit={submit}>
      <div className="form-grid form-grid-two">
        <SuggestField label={t('repairs.field.partName')} value={name} suggestions={suggestions.partNames} onChange={setName} required autoFocus />
        <SuggestField label={t('repairs.field.fits')} value={fits} suggestions={suggestions.fits} placeholder={t('common.optional')} onChange={setFits} />
      </div>
      <div className="form-grid form-grid-three">
        <label className="field"><span>{t('repairs.field.unitPrice')}</span><input type="number" min="0" step="0.01" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} required /></label>
        <label className="field"><span>{t('repairs.field.quantity')}</span><input type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /></label>
        <CurrencyField value={currency} onChange={setCurrency} suggestions={suggestions.currencies} />
      </div>
      <div className="form-grid form-grid-two">
        <SuggestField label={t('repairs.field.supplier')} value={supplier} suggestions={suggestions.suppliers} onChange={setSupplier} />
        <label className="field"><span>{t('repairs.field.purchaseDate')}</span><input type="date" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} /></label>
      </div>
      <label className="field"><span>{t('repairs.field.notes')}</span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      <FormError message={error} />
      <FormActions onCancel={onClose} submitLabel={batch ? t('common.saveChanges') : t('repairs.stock.addBatch')} />
    </form>
  </Modal>
}

/**
 * Moves an item into `status` (or, with `editOnly`, edits that stage's data in place) through the form of that stage.
 */
export function StatusFormModal({ item, status, editOnly = false, onClose }: { item: RepairItem; status: RepairStatus; editOnly?: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const stage = stageFormFor(status)
  const title = editOnly ? t('repairs.move.editStage', { stage: t(statusLabelKey[status]) }) : t('repairs.move.title', { code: item.code, status: t(statusLabelKey[status]) })
  return <Modal title={title} wide onClose={onClose}>
    {stage === 'diagnosis' && <DiagnosisForm item={item} editOnly={editOnly} onClose={onClose} />}
    {stage === 'fix' && <FixForm item={item} editOnly={editOnly} onClose={onClose} />}
    {stage === 'listing' && <ListingForm item={item} editOnly={editOnly} onClose={onClose} />}
    {stage === 'sale' && <SaleForm item={item} editOnly={editOnly} onClose={onClose} />}
    {stage === 'simple' && <SimpleMoveForm item={item} status={status} onClose={onClose} />}
  </Modal>
}

function useSubmitStage(item: RepairItem, target: RepairStatus, editOnly: boolean, onClose: () => void) {
  const { applyRepairStatus } = useCollection()
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const submit = (values: Omit<StatusFormValues, 'status'>, status: RepairStatus = editOnly ? item.status : target): void => {
    const result = applyRepairStatus(item.id, { ...values, status })
    if (!result.ok) return setError(t(repairErrorKey[result.error]))
    onClose()
  }
  return { error, setError, submit }
}

function SimpleMoveForm({ item, status, onClose }: { item: RepairItem; status: RepairStatus; onClose: () => void }) {
  const { t } = useTranslation()
  const [date, setDate] = useState(todayDateOnly())
  const { error, submit } = useSubmitStage(item, status, false, onClose)
  return <form className="form-stack" onSubmit={(event) => { event.preventDefault(); submit({ date, patch: {} }) }}>
    {status === 'split' && <p className="modal-copy">{t('repairs.move.splitHint')}</p>}
    {status === 'used-in-repair' && <p className="modal-copy">{t('repairs.move.usedHint')}</p>}
    <label className="field"><span>{t('repairs.field.date')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
    <FormError message={error} />
    <FormActions onCancel={onClose} submitLabel={t('repairs.move.confirm')} />
  </form>
}

function DiagnosisForm({ item, editOnly, onClose }: { item: RepairItem; editOnly: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const [date, setDate] = useState(item.diagnosis?.date ?? todayDateOnly())
  const [verdict, setVerdict] = useState<Verdict>(item.diagnosis?.verdict ?? 'repairable')
  const [issues, setIssues] = useState<DiagnosisIssue[]>(item.diagnosis?.issues.length ? item.diagnosis.issues : [{ id: makeId('issue'), text: '', notes: '' }])
  const [notes, setNotes] = useState(item.diagnosis?.notes ?? '')
  const { error, submit } = useSubmitStage(item, 'diagnosed', editOnly, onClose)
  const suggestion = suggestedStatusForVerdict(verdict)

  const updateIssue = (id: string, values: Partial<DiagnosisIssue>): void => setIssues((current) => current.map((issue) => issue.id === id ? { ...issue, ...values } : issue))
  const save = (status?: RepairStatus): void => submit({
    date,
    patch: { diagnosis: { date: date || null, verdict, notes: notes.trim(), issues: issues.filter((issue) => issue.text.trim()).map((issue) => ({ ...issue, text: issue.text.trim(), notes: issue.notes.trim() })) } },
  }, status)

  return <form className="form-stack" onSubmit={(event) => { event.preventDefault(); save() }}>
    <div className="form-grid form-grid-two">
      <label className="field"><span>{t('repairs.field.diagnosisDate')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
      <label className="field"><span>{t('repairs.field.verdict')}</span><select value={verdict} onChange={(event) => setVerdict(event.target.value as Verdict)}>{verdicts.map((value) => <option key={value} value={value}>{t(verdictLabelKey[value])}</option>)}</select></label>
    </div>
    <p className="form-section-title">{t('repairs.diagnosis.issues')}</p>
    <div className="form-rows">
      {issues.map((issue, index) => <div className="form-row form-row-issue" key={issue.id}>
        <SuggestField label={t('repairs.diagnosis.issue', { number: index + 1 })} value={issue.text} suggestions={suggestions.issues} placeholder={t('repairs.diagnosis.issuePlaceholder')} onChange={(text) => updateIssue(issue.id, { text })} />
        <label className="field"><span>{t('repairs.field.details')}</span><input value={issue.notes} onChange={(event) => updateIssue(issue.id, { notes: event.target.value })} placeholder={t('common.optional')} /></label>
        <button className="icon-button danger row-remove" type="button" aria-label={t('repairs.form.removeRow')} onClick={() => setIssues((current) => current.filter((candidate) => candidate.id !== issue.id))}><Trash2 size={15} /></button>
      </div>)}
      <button className="button button-small button-secondary" type="button" onClick={() => setIssues((current) => [...current, { id: makeId('issue'), text: '', notes: '' }])}><Plus size={14} /> {t('repairs.diagnosis.addIssue')}</button>
    </div>
    <label className="field"><span>{t('repairs.field.notes')}</span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    {suggestion && <p className="form-hint">{t('repairs.diagnosis.verdictHint', { status: t(statusLabelKey[suggestion]) })}</p>}
    <FormError message={error} />
    <FormActions onCancel={onClose} submitLabel={t('common.saveChanges')} extra={suggestion && <button className="button button-secondary" type="button" onClick={() => save(suggestion)}>{t('repairs.diagnosis.saveAndMove', { status: t(statusLabelKey[suggestion]) })}</button>} />
  </form>
}

interface StockRow { key: string; batchId: string; quantity: string }
interface NewPartRow { key: string; name: string; supplier: string; unitPrice: string; quantity: string; usedQuantity: string; currency: string }

function FixForm({ item, editOnly, onClose }: { item: RepairItem; editOnly: boolean; onClose: () => void }) {
  const { data } = useCollection()
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const repairs = data.repairs
  const currency = defaultCurrencyFor(repairs, item)
  const [date, setDate] = useState(item.fix?.date ?? todayDateOnly())
  const [resolved, setResolved] = useState<string[]>(item.fix?.resolvedIssueIds ?? item.diagnosis?.issues.map((issue) => issue.id) ?? [])
  const [actions, setActions] = useState<Array<{ key: string; text: string }>>((item.fix?.actions.length ? item.fix.actions : ['']).map((text) => ({ key: makeId('action'), text })))
  const [stockRows, setStockRows] = useState<StockRow[]>((item.fix?.stockUsages ?? []).map((usage) => ({ key: makeId('usage'), batchId: usage.batchId, quantity: String(usage.quantity) })))
  const [newParts, setNewParts] = useState<NewPartRow[]>([])
  const [donors, setDonors] = useState<string[]>(item.fix?.donorItemIds ?? [])
  const [notes, setNotes] = useState(item.fix?.notes ?? '')
  const { error, setError, submit } = useSubmitStage(item, 'fixed', editOnly, onClose)
  const availableBatches = repairs.stock.filter((batch) => remainingQuantity(repairs, batch, item.id) > 0 || stockRows.some((row) => row.batchId === batch.id))
  const candidates = donorCandidates(repairs, item.id)

  const save = (event: FormEvent): void => {
    event.preventDefault()
    const stockUsages = stockRows.filter((row) => row.batchId).map((row) => ({ batchId: row.batchId, quantity: Number(row.quantity) }))
    if (stockUsages.some((usage) => !Number.isInteger(usage.quantity) || usage.quantity < 1)) return setError(t('repairs.form.quantityInvalid'))
    const parts: NewPartValues[] = []
    for (const row of newParts) {
      const unitPrice = parseAmount(row.unitPrice)
      const quantity = Number(row.quantity)
      const usedQuantity = Number(row.usedQuantity)
      if (!row.name.trim()) return setError(t('repairs.form.nameRequired'))
      if (unitPrice === null) return setError(t('repairs.form.priceRequired'))
      if (!Number.isInteger(quantity) || quantity < 1 || !Number.isInteger(usedQuantity) || usedQuantity < 0 || usedQuantity > quantity) return setError(t('repairs.form.quantityInvalid'))
      if (!currencyIsValid(row.currency)) return setError(t('forms.currencyLength'))
      parts.push({ name: row.name, fits: item.model, supplier: row.supplier, unitPrice, quantity, usedQuantity, currency: row.currency.trim().toUpperCase(), purchaseDate: date || null, notes: '' })
    }
    submit({
      date,
      patch: { fix: { date: date || null, resolvedIssueIds: resolved, actions: actions.map((action) => action.text.trim()).filter(Boolean), stockUsages, donorItemIds: donors, notes: notes.trim() } },
      newParts: parts,
    })
  }

  const toggle = (list: string[], value: string): string[] => list.includes(value) ? list.filter((candidate) => candidate !== value) : [...list, value]
  const updateNewPart = (key: string, values: Partial<NewPartRow>): void => setNewParts((current) => current.map((row) => row.key === key ? { ...row, ...values } : row))

  return <form className="form-stack" onSubmit={save}>
    <label className="field field-narrow"><span>{t('repairs.field.fixDate')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
    {item.diagnosis && item.diagnosis.issues.length > 0 && <fieldset className="check-group"><legend>{t('repairs.fix.resolvedIssues')}</legend>{item.diagnosis.issues.map((issue) => <label key={issue.id} className="check-option"><input type="checkbox" checked={resolved.includes(issue.id)} onChange={() => setResolved((current) => toggle(current, issue.id))} /><span>{issue.text}</span></label>)}</fieldset>}
    <p className="form-section-title">{t('repairs.fix.actions')}</p>
    <div className="form-rows">
      {actions.map((action, index) => <div className="form-row form-row-single" key={action.key}>
        <SuggestField label={t('repairs.fix.action', { number: index + 1 })} value={action.text} suggestions={suggestions.actions} placeholder={t('repairs.fix.actionPlaceholder')} onChange={(text) => setActions((current) => current.map((candidate) => candidate.key === action.key ? { ...candidate, text } : candidate))} />
        <button className="icon-button danger row-remove" type="button" aria-label={t('repairs.form.removeRow')} onClick={() => setActions((current) => current.filter((candidate) => candidate.key !== action.key))}><Trash2 size={15} /></button>
      </div>)}
      <button className="button button-small button-secondary" type="button" onClick={() => setActions((current) => [...current, { key: makeId('action'), text: '' }])}><Plus size={14} /> {t('repairs.fix.addAction')}</button>
    </div>
    <p className="form-section-title">{t('repairs.fix.fromStock')}</p>
    <div className="form-rows">
      {stockRows.map((row) => <div className="form-row form-row-stock" key={row.key}>
        <label className="field"><span>{t('repairs.fix.batch')}</span><select value={row.batchId} onChange={(event) => setStockRows((current) => current.map((candidate) => candidate.key === row.key ? { ...candidate, batchId: event.target.value } : candidate))}><option value="">{t('repairs.fix.chooseBatch')}</option>{availableBatches.map((batch) => <option key={batch.id} value={batch.id}>{t('repairs.fix.batchOption', { code: batch.code, name: batch.name, remaining: remainingQuantity(repairs, batch, item.id) })}</option>)}</select></label>
        <label className="field"><span>{t('repairs.field.quantity')}</span><input type="number" min="1" step="1" value={row.quantity} onChange={(event) => setStockRows((current) => current.map((candidate) => candidate.key === row.key ? { ...candidate, quantity: event.target.value } : candidate))} /></label>
        <button className="icon-button danger row-remove" type="button" aria-label={t('repairs.form.removeRow')} onClick={() => setStockRows((current) => current.filter((candidate) => candidate.key !== row.key))}><Trash2 size={15} /></button>
      </div>)}
      {availableBatches.length === 0 && stockRows.length === 0 && <p className="form-hint">{t('repairs.fix.noStock')}</p>}
      {availableBatches.length > 0 && <button className="button button-small button-secondary" type="button" onClick={() => setStockRows((current) => [...current, { key: makeId('usage'), batchId: '', quantity: '1' }])}><Plus size={14} /> {t('repairs.fix.addFromStock')}</button>}
    </div>
    <p className="form-section-title">{t('repairs.fix.buyNew')}</p>
    <div className="form-rows">
      {newParts.map((row) => <div className="form-row form-row-part" key={row.key}>
        <SuggestField label={t('repairs.field.partName')} value={row.name} suggestions={suggestions.partNames} onChange={(name) => updateNewPart(row.key, { name })} required />
        <SuggestField label={t('repairs.field.supplier')} value={row.supplier} suggestions={suggestions.suppliers} onChange={(supplier) => updateNewPart(row.key, { supplier })} />
        <label className="field"><span>{t('repairs.field.unitPrice')}</span><input type="number" min="0" step="0.01" value={row.unitPrice} onChange={(event) => updateNewPart(row.key, { unitPrice: event.target.value })} required /></label>
        <CurrencyField value={row.currency} suggestions={suggestions.currencies} onChange={(value) => updateNewPart(row.key, { currency: value })} />
        <label className="field"><span>{t('repairs.fix.quantityBought')}</span><input type="number" min="1" step="1" value={row.quantity} onChange={(event) => updateNewPart(row.key, { quantity: event.target.value })} required /></label>
        <label className="field"><span>{t('repairs.fix.quantityUsed')}</span><input type="number" min="0" step="1" value={row.usedQuantity} onChange={(event) => updateNewPart(row.key, { usedQuantity: event.target.value })} required /></label>
        <button className="icon-button danger row-remove" type="button" aria-label={t('repairs.form.removeRow')} onClick={() => setNewParts((current) => current.filter((candidate) => candidate.key !== row.key))}><Trash2 size={15} /></button>
      </div>)}
      <p className="form-hint">{t('repairs.fix.buyNewHint')}</p>
      <button className="button button-small button-secondary" type="button" onClick={() => setNewParts((current) => [...current, { key: makeId('part'), name: '', supplier: '', unitPrice: '', quantity: '1', usedQuantity: '1', currency }])}><Plus size={14} /> {t('repairs.fix.addNewPart')}</button>
    </div>
    {candidates.length > 0 && <fieldset className="check-group"><legend>{t('repairs.fix.donorParts')}</legend>{candidates.map((candidate) => <label key={candidate.id} className="check-option"><input type="checkbox" checked={donors.includes(candidate.id)} onChange={() => setDonors((current) => toggle(current, candidate.id))} /><span><code className="code-badge">{candidate.code}</code> {candidate.model} <small>{t('repairs.fix.fromDonor', { code: rootOf(repairs, candidate).code })}</small></span></label>)}</fieldset>}
    <label className="field"><span>{t('repairs.field.notes')}</span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    <FormError message={error} />
    <FormActions onCancel={onClose} submitLabel={editOnly ? t('common.saveChanges') : t('repairs.move.confirm')} />
  </form>
}

function ListingForm({ item, editOnly, onClose }: { item: RepairItem; editOnly: boolean; onClose: () => void }) {
  const { data } = useCollection()
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const [platform, setPlatform] = useState(item.listing?.platform ?? '')
  const [price, setPrice] = useState(item.listing?.price?.toString() ?? '')
  const [currency, setCurrency] = useState(item.listing?.currency ?? defaultCurrencyFor(data.repairs, item))
  const [date, setDate] = useState(item.listing?.date ?? todayDateOnly())
  const [url, setUrl] = useState(item.listing?.url ?? '')
  const { error, setError, submit } = useSubmitStage(item, 'listed', editOnly, onClose)

  const save = (event: FormEvent): void => {
    event.preventDefault()
    if (!currencyIsValid(currency)) return setError(t('forms.currencyLength'))
    submit({ date, patch: { listing: { platform: platform.trim(), price: parseAmount(price), currency: currency.trim().toUpperCase(), date: date || null, url: url.trim() } } })
  }

  return <form className="form-stack" onSubmit={save}>
    <div className="form-grid form-grid-three">
      <SuggestField label={t('repairs.field.salePlatform')} value={platform} suggestions={suggestions.platforms} onChange={setPlatform} autoFocus />
      <label className="field"><span>{t('repairs.field.askingPrice')}</span><input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
      <CurrencyField value={currency} onChange={setCurrency} suggestions={suggestions.currencies} />
    </div>
    <div className="form-grid form-grid-two">
      <label className="field"><span>{t('repairs.field.listedDate')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
      <label className="field"><span>{t('repairs.field.url')}</span><input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" /></label>
    </div>
    <FormError message={error} />
    <FormActions onCancel={onClose} submitLabel={editOnly ? t('common.saveChanges') : t('repairs.move.confirm')} />
  </form>
}

function SaleForm({ item, editOnly, onClose }: { item: RepairItem; editOnly: boolean; onClose: () => void }) {
  const { data } = useCollection()
  const { t } = useTranslation()
  const suggestions = useRepairSuggestions()
  const [platform, setPlatform] = useState(item.sale?.platform ?? item.listing?.platform ?? '')
  const [price, setPrice] = useState(item.sale?.price.toString() ?? item.listing?.price?.toString() ?? '')
  const [fees, setFees] = useState(item.sale?.fees.toString() ?? '0')
  const [currency, setCurrency] = useState(defaultCurrencyFor(data.repairs, item))
  const [date, setDate] = useState(item.sale?.date ?? todayDateOnly())
  const [notes, setNotes] = useState(item.sale?.notes ?? '')
  const { error, setError, submit } = useSubmitStage(item, 'sold', editOnly, onClose)

  const save = (event: FormEvent): void => {
    event.preventDefault()
    const salePrice = parseAmount(price)
    if (salePrice === null) return setError(t('repairs.form.priceRequired'))
    if (!currencyIsValid(currency)) return setError(t('forms.currencyLength'))
    submit({ date, patch: { sale: { platform: platform.trim(), price: salePrice, fees: parseAmount(fees) ?? 0, currency: currency.trim().toUpperCase(), date: date || null, notes: notes.trim() } } })
  }

  return <form className="form-stack" onSubmit={save}>
    <div className="form-grid form-grid-three">
      <SuggestField label={t('repairs.field.salePlatform')} value={platform} suggestions={suggestions.platforms} onChange={setPlatform} autoFocus />
      <label className="field"><span>{t('repairs.field.finalPrice')}</span><input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
      <CurrencyField value={currency} onChange={setCurrency} suggestions={suggestions.currencies} />
    </div>
    <div className="form-grid form-grid-two">
      <label className="field"><span>{t('repairs.field.fees')}</span><input type="number" min="0" step="0.01" value={fees} onChange={(event) => setFees(event.target.value)} /></label>
      <label className="field"><span>{t('repairs.field.soldDate')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
    </div>
    <label className="field"><span>{t('repairs.field.notes')}</span><textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    <FormError message={error} />
    <FormActions onCancel={onClose} submitLabel={editOnly ? t('common.saveChanges') : t('repairs.move.confirm')} />
  </form>
}

/** Lets the user pick any status for an item, then opens that status's form. */
export function MoveMenuModal({ item, onClose, onPick }: { item: RepairItem; onClose: () => void; onPick: (status: RepairStatus) => void }) {
  const { t } = useTranslation()
  return <Modal title={t('repairs.move.pickTitle', { code: item.code })} onClose={onClose}>
    <div className="move-menu">
      {repairStatuses.map((status) => <button key={status} className={`move-option status-${status}${status === item.status ? ' current' : ''}`} type="button" disabled={status === item.status} onClick={() => onPick(status)}>
        <span className="status-swatch" />{t(statusLabelKey[status])}{status === item.status && <small>{t('repairs.move.current')}</small>}
      </button>)}
    </div>
  </Modal>
}

/** "Move to…" flow: pick a status first (unless already known), then fill in that status's form. */
export function MoveDialog({ item, status, onClose }: { item: RepairItem; status?: RepairStatus; onClose: () => void }) {
  const [target, setTarget] = useState<RepairStatus | null>(status ?? null)
  if (!target) return <MoveMenuModal item={item} onClose={onClose} onPick={setTarget} />
  return <StatusFormModal item={item} status={target} onClose={onClose} />
}
