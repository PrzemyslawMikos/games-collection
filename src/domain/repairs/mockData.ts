import { allocateCode } from './codes'
import type { PartBatch, RepairDiagnosis, RepairFix, RepairItem, RepairKind, RepairsData, RepairStatus, StatusChange } from './model'

const stamp = (date: string): string => `${date}T12:00:00.000Z`

const batch = (id: string, values: Omit<PartBatch, 'id' | 'code' | 'createdAt' | 'updatedAt' | 'notes'>): PartBatch => ({
  id,
  code: '',
  notes: '',
  createdAt: stamp(values.purchaseDate ?? '2026-01-01'),
  updatedAt: stamp(values.purchaseDate ?? '2026-01-01'),
  ...values,
})

interface MockItemValues {
  kind: RepairKind
  manufacturer: string
  model: string
  parentId?: string
  purchase?: { source: string; date: string; cost: number }
  history: Array<[RepairStatus, string]>
  diagnosis?: Omit<RepairDiagnosis, 'issues'> & { issues: string[] }
  fix?: Partial<RepairFix>
  listing?: { platform: string; price: number; date: string }
  sale?: { platform: string; price: number; fees: number; date: string }
  usedInItemId?: string
  notes?: string
}

const item = (id: string, values: MockItemValues): RepairItem => {
  const statusHistory: StatusChange[] = values.history.map(([status, date]) => ({ status, date }))
  const last = statusHistory[statusHistory.length - 1]
  const issues = (values.diagnosis?.issues ?? []).map((text, index) => ({ id: `${id}_issue_${index + 1}`, text, notes: '' }))
  return {
    id,
    code: '',
    kind: values.kind,
    parentId: values.parentId ?? null,
    manufacturer: values.manufacturer,
    model: values.model,
    status: last.status,
    statusHistory,
    purchase: values.purchase ? { ...values.purchase, url: '', currency: 'PLN' } : null,
    diagnosis: values.diagnosis ? { ...values.diagnosis, issues } : null,
    fix: values.fix ? {
      date: null,
      resolvedIssueIds: issues.map((issue) => issue.id),
      actions: [],
      stockUsages: [],
      donorItemIds: [],
      notes: '',
      ...values.fix,
    } : null,
    listing: values.listing ? { ...values.listing, currency: 'PLN', url: '' } : null,
    sale: values.sale ? { ...values.sale, currency: 'PLN', notes: '' } : null,
    usedInItemId: values.usedInItemId ?? null,
    notes: values.notes ?? '',
    createdAt: stamp(statusHistory[0].date),
    updatedAt: stamp(last.date),
  }
}

const sticks = 'mock_stock_joycon_sticks'
const lasers = 'mock_stock_ps2_lasers'
const paste = 'mock_stock_thermal_paste'
const wiiDonor = 'mock_repair_wii_donor'
const wiiFixed = 'mock_repair_wii_fixed'
const wiiBoard = 'mock_repair_wii_board'

export const mockRepairStock: PartBatch[] = [
  batch(sticks, { name: 'Joy-Con analog stick', fits: 'Switch Joy-Con', supplier: 'AliExpress', unitPrice: 12, quantity: 10, currency: 'PLN', purchaseDate: '2026-08-02' }),
  batch(lasers, { name: 'Laser KHS-400C', fits: 'PS2 Slim', supplier: 'Allegro', unitPrice: 45, quantity: 3, currency: 'PLN', purchaseDate: '2026-07-15' }),
  batch(paste, { name: 'Thermal paste', fits: '', supplier: 'Allegro', unitPrice: 25, quantity: 2, currency: 'PLN', purchaseDate: '2026-06-01' }),
]

export const mockRepairItems: RepairItem[] = [
  item('mock_repair_ps2_slim', {
    kind: 'console', manufacturer: 'Sony', model: 'PS2 Slim SCPH-77004',
    purchase: { source: 'Vinted', date: '2026-07-10', cost: 80 },
    history: [['bought', '2026-07-10'], ['received', '2026-07-14'], ['diagnosed', '2026-07-16'], ['fixed', '2026-07-20'], ['listed', '2026-07-22'], ['sold', '2026-08-05']],
    diagnosis: { date: '2026-07-16', issues: ['Disc drive not reading'], verdict: 'repairable', notes: '' },
    fix: { date: '2026-07-20', actions: ['Replaced laser'], stockUsages: [{ batchId: lasers, quantity: 1 }] },
    listing: { platform: 'OLX', price: 250, date: '2026-07-22' },
    sale: { platform: 'OLX', price: 240, fees: 10, date: '2026-08-05' },
  }),
  item('mock_repair_joycons', {
    kind: 'accessory', manufacturer: 'Nintendo', model: 'Joy-Con pair (neon)',
    purchase: { source: 'Vinted', date: '2026-08-05', cost: 90 },
    history: [['bought', '2026-08-05'], ['received', '2026-08-08'], ['diagnosed', '2026-08-09'], ['fixed', '2026-08-12'], ['listed', '2026-08-14'], ['sold', '2026-08-30']],
    diagnosis: { date: '2026-08-09', issues: ['Stick drift', 'Stick drift (right)'], verdict: 'repairable', notes: '' },
    fix: { date: '2026-08-12', actions: ['Replaced analog sticks'], stockUsages: [{ batchId: sticks, quantity: 2 }] },
    listing: { platform: 'Vinted', price: 170, date: '2026-08-14' },
    sale: { platform: 'Vinted', price: 160, fees: 0, date: '2026-08-30' },
  }),
  item('mock_repair_x360', {
    kind: 'console', manufacturer: 'Microsoft', model: 'Xbox 360 Slim',
    purchase: { source: 'Allegro', date: '2026-06-20', cost: 150 },
    history: [['bought', '2026-06-20'], ['received', '2026-06-24'], ['diagnosed', '2026-06-26'], ['fixed', '2026-07-05'], ['listed', '2026-07-08'], ['sold', '2026-09-10']],
    diagnosis: { date: '2026-06-26', issues: ['Overheating', 'Loud fan'], verdict: 'repairable', notes: 'Took longer than expected.' },
    fix: { date: '2026-07-05', actions: ['Cleaned fan', 'Replaced thermal paste'], stockUsages: [{ batchId: paste, quantity: 1 }] },
    listing: { platform: 'Allegro', price: 199, date: '2026-07-08' },
    sale: { platform: 'Allegro', price: 140, fees: 12, date: '2026-09-10' },
    notes: 'Sold below cost after two months listed.',
  }),
  item(wiiDonor, {
    kind: 'console', manufacturer: 'Nintendo', model: 'Wii RVL-001 (for parts)',
    purchase: { source: 'OLX', date: '2026-09-01', cost: 60 },
    history: [['bought', '2026-09-01'], ['received', '2026-09-04'], ['diagnosed', '2026-09-05'], ['split', '2026-09-06']],
    diagnosis: { date: '2026-09-05', issues: ['Water damage on the mainboard'], verdict: 'for-parts', notes: '' },
  }),
  item('mock_repair_wii_drive', {
    kind: 'part', manufacturer: 'Nintendo', model: 'Wii disc drive', parentId: wiiDonor,
    history: [['received', '2026-09-06'], ['listed', '2026-09-08'], ['sold', '2026-10-02']],
    listing: { platform: 'Allegro', price: 60, date: '2026-09-08' },
    sale: { platform: 'Allegro', price: 55, fees: 5, date: '2026-10-02' },
  }),
  item('mock_repair_wii_psu', {
    kind: 'part', manufacturer: 'Nintendo', model: 'Wii power supply', parentId: wiiDonor,
    history: [['received', '2026-09-06'], ['listed', '2026-11-20']],
    listing: { platform: 'OLX', price: 40, date: '2026-11-20' },
  }),
  item(wiiBoard, {
    kind: 'part', manufacturer: 'Nintendo', model: 'Wii AV board', parentId: wiiDonor,
    history: [['received', '2026-09-06'], ['used-in-repair', '2026-10-05']],
    usedInItemId: wiiFixed,
  }),
  item(wiiFixed, {
    kind: 'console', manufacturer: 'Nintendo', model: 'Wii RVL-001',
    purchase: { source: 'Vinted', date: '2026-09-20', cost: 70 },
    history: [['bought', '2026-09-20'], ['received', '2026-09-24'], ['diagnosed', '2026-09-25'], ['fixed', '2026-10-05'], ['listed', '2026-10-10']],
    diagnosis: { date: '2026-09-25', issues: ['No video output'], verdict: 'repairable', notes: '' },
    fix: { date: '2026-10-05', actions: ['Swapped AV board from donor'], donorItemIds: [wiiBoard] },
    listing: { platform: 'Vinted', price: 220, date: '2026-10-10' },
  }),
  item('mock_repair_ps4', {
    kind: 'console', manufacturer: 'Sony', model: 'PS4 Fat CUH-1216A',
    purchase: { source: 'Allegro', date: '2026-11-02', cost: 300 },
    history: [['bought', '2026-11-02'], ['received', '2026-11-06'], ['diagnosed', '2026-11-08']],
    diagnosis: { date: '2026-11-08', issues: ['HDMI port damaged', 'Loud fan'], verdict: 'repairable', notes: 'Needs a new HDMI port.' },
  }),
  item('mock_repair_gbc', {
    kind: 'console', manufacturer: 'Nintendo', model: 'Game Boy Color',
    purchase: { source: 'Vinted', date: '2026-12-05', cost: 120 },
    history: [['bought', '2026-12-05']],
  }),
  item('mock_repair_psp', {
    kind: 'console', manufacturer: 'Sony', model: 'PSP 3004',
    purchase: { source: 'Vinted', date: '2026-10-15', cost: 140 },
    history: [['bought', '2026-10-15'], ['received', '2026-10-18'], ['diagnosed', '2026-10-19'], ['fixed', '2026-10-21'], ['kept', '2026-10-22']],
    diagnosis: { date: '2026-10-19', issues: ['Dirty UMD contacts'], verdict: 'repairable', notes: '' },
    fix: { date: '2026-10-21', actions: ['Cleaned contacts'] },
    notes: 'Kept for the personal collection.',
  }),
  item('mock_repair_ds4', {
    kind: 'accessory', manufacturer: 'Sony', model: 'DualShock 4 v2',
    purchase: { source: 'OLX', date: '2026-08-20', cost: 30 },
    history: [['bought', '2026-08-20'], ['received', '2026-08-23'], ['diagnosed', '2026-08-24'], ['written-off', '2026-08-25']],
    diagnosis: { date: '2026-08-24', issues: ['Cracked mainboard'], verdict: 'not-worth-it', notes: '' },
  }),
  item('mock_repair_pokemon', {
    kind: 'game', manufacturer: 'Nintendo', model: 'Pokémon Yellow',
    purchase: { source: 'Vinted', date: '2026-11-20', cost: 45 },
    history: [['bought', '2026-11-20'], ['received', '2026-11-23'], ['diagnosed', '2026-11-24'], ['fixed', '2026-11-26'], ['listed', '2026-11-28']],
    diagnosis: { date: '2026-11-24', issues: ['Save battery dead'], verdict: 'repairable', notes: '' },
    fix: { date: '2026-11-26', actions: ['Replaced save battery'] },
    listing: { platform: 'Vinted', price: 110, date: '2026-11-28' },
  }),
  item('mock_repair_megadrive', {
    kind: 'console', manufacturer: 'Sega', model: 'Mega Drive II',
    purchase: { source: 'OLX', date: '2026-10-25', cost: 95 },
    history: [['bought', '2026-10-25'], ['received', '2026-10-30']],
  }),
  item('mock_repair_x360_pad', {
    kind: 'accessory', manufacturer: 'Microsoft', model: 'Xbox 360 wireless controller',
    purchase: { source: 'Allegro', date: '2026-11-25', cost: 35 },
    history: [['bought', '2026-11-25'], ['received', '2026-11-28'], ['diagnosed', '2026-12-01'], ['fixed', '2026-12-08']],
    diagnosis: { date: '2026-12-01', issues: ['Sticky bumper'], verdict: 'repairable', notes: '' },
    fix: { date: '2026-12-08', actions: ['Cleaned contacts'] },
  }),
]

export const mockRepairItemIds = new Set(mockRepairItems.map((candidate) => candidate.id))
export const mockRepairStockIds = new Set(mockRepairStock.map((candidate) => candidate.id))

/** Adds the missing demo records, giving each one a fresh code from the shared counter. */
export const mergeMockRepairs = (current: RepairsData): { repairs: RepairsData; addedItems: number; addedBatches: number } => {
  let repairs = current
  let addedItems = 0
  let addedBatches = 0
  for (const mock of mockRepairStock) {
    if (repairs.stock.some((candidate) => candidate.id === mock.id)) continue
    const allocated = allocateCode(repairs, 'stock')
    repairs = { ...allocated.repairs, stock: [...allocated.repairs.stock, { ...structuredClone(mock), code: allocated.code }] }
    addedBatches += 1
  }
  for (const mock of mockRepairItems) {
    if (repairs.items.some((candidate) => candidate.id === mock.id)) continue
    const allocated = allocateCode(repairs, mock.kind)
    repairs = { ...allocated.repairs, items: [...allocated.repairs.items, { ...structuredClone(mock), code: allocated.code }] }
    addedItems += 1
  }
  return { repairs, addedItems, addedBatches }
}

export const removeMockRepairs = (current: RepairsData): RepairsData => ({
  ...current,
  items: current.items.filter((candidate) => !mockRepairItemIds.has(candidate.id)),
  stock: current.stock.filter((candidate) => !mockRepairStockIds.has(candidate.id)),
})
