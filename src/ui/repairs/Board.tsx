import { useRef, useState, type MouseEvent } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { ArrowRightLeft, ChevronDown, GitBranch, GripVertical } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCollection } from '../../app/useCollection'
import { differenceInDays, isValidDateOnly, todayDateOnly } from '../../domain/dateOnly'
import { sideStatuses, workflowStatuses, type RepairItem, type RepairStatus } from '../../domain/repairs/model'
import { stockCostOf } from '../../domain/repairs/money'
import { childrenOf, currentStatusDate, rootOf } from '../../domain/repairs/workflow'
import { useTranslation } from '../../i18n'
import { formatMoney } from '../format'
import { kindLabelKey, statusLabelKey } from './labels'
import { MoveDialog } from './RepairForms'

export function RepairBoard({ items }: { items: RepairItem[] }) {
  const { t, plural } = useTranslation()
  const [move, setMove] = useState<{ item: RepairItem; status?: RepairStatus } | null>(null)
  const [sideOpen, setSideOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  // Releasing a dragged card fires a click on whatever is under the pointer (usually the card's own link). Swallow it.
  const dragging = useRef(false)
  const blockClickAfterDrag = (event: MouseEvent): void => {
    if (!dragging.current) return
    event.preventDefault()
    event.stopPropagation()
  }
  const startDrag = (event: DragStartEvent): void => {
    dragging.current = true
    setActiveId(String(event.active.id))
  }
  const endDrag = (): void => {
    setActiveId(null)
    window.setTimeout(() => { dragging.current = false }, 0)
  }

  const onDragEnd = (event: DragEndEvent): void => {
    endDrag()
    const item = items.find((candidate) => candidate.id === event.active.id)
    const status = event.over?.id as RepairStatus | undefined
    if (item && status && status !== item.status) setMove({ item, status })
  }

  const inStatus = (status: RepairStatus): RepairItem[] => items
    .filter((item) => item.status === status)
    .sort((a, b) => (currentStatusDate(a) ?? '').localeCompare(currentStatusDate(b) ?? ''))
  const activeItem = activeId ? items.find((item) => item.id === activeId) : undefined
  const sideCount = items.filter((item) => (sideStatuses as readonly string[]).includes(item.status)).length

  return (
    <DndContext sensors={sensors} onDragStart={startDrag} onDragEnd={onDragEnd} onDragCancel={endDrag} accessibility={{ screenReaderInstructions: { draggable: t('repairs.board.dragInstructions') } }}>
      <div className="board-scroll" onClickCapture={blockClickAfterDrag} role="region" aria-label={t('repairs.board.workflow')} tabIndex={0}>
        <div className="board-columns">
          {workflowStatuses.map((status) => <BoardColumn key={status} status={status} items={inStatus(status)} onMove={(item) => setMove({ item })} />)}
        </div>
      </div>
      <section className={`panel board-side${sideOpen ? ' open' : ''}`} onClickCapture={blockClickAfterDrag}>
        <button className="board-side-toggle" type="button" aria-expanded={sideOpen} onClick={() => setSideOpen((open) => !open)}>
          <span><strong>{t('repairs.board.sideStatuses')}</strong><small>{plural('repairs.board.itemCount', sideCount)}</small></span>
          <ChevronDown size={17} />
        </button>
        {sideOpen && <div className="board-side-columns">
          {sideStatuses.map((status) => <BoardColumn key={status} status={status} items={inStatus(status)} compact onMove={(item) => setMove({ item })} />)}
        </div>}
      </section>
      {/* The floating copy lives outside the scrolling board, so dragging to an edge scrolls the board instead of stretching it. */}
      <DragOverlay>{activeItem && <CardBody item={activeItem} overlay />}</DragOverlay>
      {move && <MoveDialog item={move.item} status={move.status} onClose={() => setMove(null)} />}
    </DndContext>
  )
}

function BoardColumn({ status, items, compact = false, onMove }: { status: RepairStatus; items: RepairItem[]; compact?: boolean; onMove: (item: RepairItem) => void }) {
  const { t } = useTranslation()
  const { isOver, setNodeRef } = useDroppable({ id: status })
  return (
    <section ref={setNodeRef} className={`board-column status-${status}${isOver ? ' drop-target' : ''}${compact ? ' compact' : ''}`} aria-label={t(statusLabelKey[status])}>
      <header className="board-column-header"><span className="status-swatch" /><h2>{t(statusLabelKey[status])}</h2><span className="board-count">{items.length}</span></header>
      <div className="board-cards">
        {items.length === 0 && <p className="board-empty">{t('repairs.board.empty')}</p>}
        {items.map((item) => <RepairCard key={item.id} item={item} onMove={() => onMove(item)} />)}
      </div>
    </section>
  )
}

export function RepairCard({ item, onMove }: { item: RepairItem; onMove: () => void }) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id })
  return (
    <article ref={setNodeRef} className={`repair-card${isDragging ? ' drag-placeholder' : ''}`} {...attributes} {...listeners} aria-roledescription={t('repairs.board.card')}>
      <CardBody item={item} onMove={onMove} />
    </article>
  )
}

function CardBody({ item, onMove, overlay = false }: { item: RepairItem; onMove?: () => void; overlay?: boolean }) {
  const { data } = useCollection()
  const { t, plural, locale } = useTranslation()
  const since = currentStatusDate(item)
  const days = since && isValidDateOnly(since) ? Math.max(0, differenceInDays(since, todayDateOnly())) : null
  const children = childrenOf(data.repairs, item.id)
  const root = rootOf(data.repairs, item)
  const stockCost = stockCostOf(data.repairs, item).reduce((sum, cost) => sum + cost.amount, 0)
  const title = <><strong>{item.model || t('repairs.unnamed')}</strong><span>{item.manufacturer || '—'}</span></>

  const body = <>
    <div className="repair-card-top">
      <code className="code-badge">{item.code}</code>
      <span className="repair-card-kind">{t(kindLabelKey[item.kind])}</span>
      <GripVertical className="repair-card-grip" size={15} aria-hidden="true" />
    </div>
    {overlay
      ? <div className="repair-card-title">{title}</div>
      : <Link className="repair-card-title" to={`/repairs/items/${item.id}`} draggable={false} onKeyDown={(event) => event.stopPropagation()}>{title}</Link>}
    <div className="repair-card-meta">
      {days !== null && <span className={days > 30 ? 'stale' : ''}>{plural('repairs.board.daysInStatus', days)}</span>}
      {item.purchase?.cost != null && <span>{formatMoney(item.purchase.cost + stockCost, item.purchase.currency, locale)}</span>}
      {item.parentId && <span><GitBranch size={12} /> {root.code}</span>}
      {children.length > 0 && <span><GitBranch size={12} /> {plural('repairs.board.children', children.length)}</span>}
    </div>
    {!overlay && <button className="button button-small button-quiet repair-card-move" type="button" onKeyDown={(event) => event.stopPropagation()} onClick={onMove}><ArrowRightLeft size={13} /> {t('repairs.move.button')}</button>}
  </>
  return overlay ? <article className="repair-card dragging" aria-hidden="true">{body}</article> : body
}
