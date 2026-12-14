import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CollectionProvider } from './app/CollectionProvider'
import { CollectionPage } from './pages/CollectionPage'
import { BuyPlanPage } from './pages/BuyPlanPage'
import { DashboardPage } from './pages/DashboardPage'
import { DataPage } from './pages/DataPage'
import { GamesPage } from './pages/GamesPage'
import { LauncherPage } from './pages/LauncherPage'
import { SettingsPage } from './pages/SettingsPage'
import { RepairsDashboardPage } from './pages/repairs/RepairsDashboardPage'
import { BoardPage } from './pages/repairs/BoardPage'
import { ItemsPage } from './pages/repairs/ItemsPage'
import { ItemDetailPage } from './pages/repairs/ItemDetailPage'
import { StockPage } from './pages/repairs/StockPage'
import { SoldPage } from './pages/repairs/SoldPage'
import { Layout } from './ui/Layout'
import { InteractionFeedback } from './ui/InteractionFeedback'
import { I18nProvider } from './i18n'

export function App() {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '')
  return (
    <I18nProvider>
      <BrowserRouter basename={basename}>
        <CollectionProvider>
          <InteractionFeedback />
          <Routes>
            <Route index element={<LauncherPage />} />
            <Route path="games" element={<Layout appId="games" />}>
              <Route index element={<DashboardPage />} />
              <Route path="collection" element={<CollectionPage />} />
              <Route path="buy-plan" element={<BuyPlanPage />} />
              <Route path="titles" element={<GamesPage />} />
              <Route path="*" element={<Navigate to="/games" replace />} />
            </Route>
            <Route path="repairs" element={<Layout appId="repairs" />}>
              <Route index element={<RepairsDashboardPage />} />
              <Route path="board" element={<BoardPage />} />
              <Route path="items" element={<ItemsPage />} />
              <Route path="items/:itemId" element={<ItemDetailPage />} />
              <Route path="stock" element={<StockPage />} />
              <Route path="sold" element={<SoldPage />} />
              <Route path="*" element={<Navigate to="/repairs" replace />} />
            </Route>
            <Route path="settings" element={<Layout appId="settings" />}>
              <Route index element={<SettingsPage />} />
              <Route path="data" element={<DataPage />} />
              <Route path="*" element={<Navigate to="/settings" replace />} />
            </Route>
            <Route path="collection" element={<Navigate to="/games/collection" replace />} />
            <Route path="buy-plan" element={<Navigate to="/games/buy-plan" replace />} />
            <Route path="import-export" element={<Navigate to="/settings/data" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </CollectionProvider>
      </BrowserRouter>
    </I18nProvider>
  )
}
