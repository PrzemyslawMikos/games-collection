import {
  Boxes,
  CalendarDays,
  Database,
  Gamepad2,
  KanbanSquare,
  LayoutDashboard,
  List,
  PackageOpen,
  Receipt,
  Settings,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { TranslationKey } from '../i18n'

export type AppId = 'games' | 'repairs' | 'settings'

export interface NavItem {
  to: string
  label: TranslationKey
  icon: LucideIcon
  end?: boolean
}

export interface AppDefinition {
  id: AppId
  basePath: string
  name: TranslationKey
  tagline: TranslationKey
  description: TranslationKey
  icon: LucideIcon
  navItems: NavItem[]
}

export const apps: AppDefinition[] = [
  {
    id: 'games',
    basePath: '/games',
    name: 'apps.games.name',
    tagline: 'apps.games.tagline',
    description: 'apps.games.description',
    icon: Gamepad2,
    navItems: [
      { to: '/games', label: 'nav.dashboard', icon: LayoutDashboard, end: true },
      { to: '/games/collection', label: 'nav.collection', icon: Gamepad2 },
      { to: '/games/buy-plan', label: 'nav.buyPlan', icon: CalendarDays },
      { to: '/games/titles', label: 'nav.games', icon: PackageOpen },
    ],
  },
  {
    id: 'repairs',
    basePath: '/repairs',
    name: 'apps.repairs.name',
    tagline: 'apps.repairs.tagline',
    description: 'apps.repairs.description',
    icon: Wrench,
    navItems: [
      { to: '/repairs', label: 'nav.dashboard', icon: LayoutDashboard, end: true },
      { to: '/repairs/board', label: 'nav.repairBoard', icon: KanbanSquare },
      { to: '/repairs/items', label: 'nav.repairItems', icon: List },
      { to: '/repairs/stock', label: 'nav.repairStock', icon: Boxes },
      { to: '/repairs/sold', label: 'nav.repairSold', icon: Receipt },
    ],
  },
  {
    id: 'settings',
    basePath: '/settings',
    name: 'apps.settings.name',
    tagline: 'apps.settings.tagline',
    description: 'apps.settings.description',
    icon: Settings,
    navItems: [
      { to: '/settings', label: 'nav.settings', icon: Settings, end: true },
      { to: '/settings/data', label: 'nav.data', icon: Database },
    ],
  },
]

export const appById = (id: AppId): AppDefinition => apps.find((app) => app.id === id) ?? apps[0]

const LAST_APP_KEY = 'games-collection-last-app'

export const getLastApp = (): AppId | null => {
  try {
    const saved = localStorage.getItem(LAST_APP_KEY)
    return saved === 'games' || saved === 'repairs' ? saved : null
  } catch {
    return null
  }
}

export const saveLastApp = (id: Exclude<AppId, 'settings'>): void => {
  try {
    localStorage.setItem(LAST_APP_KEY, id)
  } catch {
    // Remembering the app is a convenience only.
  }
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '')
const startedAtLauncher = typeof window !== 'undefined' && [base, `${base}/`].includes(window.location.pathname)

/** Opening the app at its root forwards to the last used app once; later visits to the launcher stay there. */
let launchRedirect: AppId | null = startedAtLauncher ? getLastApp() : null

export const peekLaunchRedirect = (): AppId | null => launchRedirect

export const clearLaunchRedirect = (): void => {
  launchRedirect = null
}

export const setActiveApp = (id: AppId | 'launcher'): void => {
  document.documentElement.dataset.app = id
}
