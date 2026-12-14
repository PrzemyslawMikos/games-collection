import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { useCollection } from '../../app/useCollection'
import { useTranslation } from '../../i18n'
import { RepairBoard } from '../../ui/repairs/Board'
import { ItemFormModal } from '../../ui/repairs/RepairForms'
import { matchesItem } from './itemSearch'

export function BoardPage() {
  const { data } = useCollection()
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const items = data.repairs.items.filter((item) => matchesItem(item, query))

  return <div className="page-stack board-page">
    <section className="page-heading-row">
      <div><p className="eyebrow">{t('repairs.board.eyebrow')}</p><h1>{t('repairs.board.title')}</h1><p className="page-lead">{t('repairs.board.description')}</p></div>
      <button className="button button-primary" type="button" onClick={() => setCreating(true)}><Plus size={16} /> {t('repairs.form.newItem')}</button>
    </section>
    <div className="toolbar panel"><label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('repairs.items.search')} aria-label={t('repairs.items.search')} /></label></div>
    <RepairBoard items={items} />
    {creating && <ItemFormModal onClose={() => setCreating(false)} />}
  </div>
}
