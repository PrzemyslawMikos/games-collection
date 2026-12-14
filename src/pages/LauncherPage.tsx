import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { apps, appById, clearLaunchRedirect, peekLaunchRedirect, setActiveApp } from '../app/apps'
import { useCollection } from '../app/useCollection'
import { useTranslation } from '../i18n'

export function LauncherPage() {
  const { data, stats, repairsStats } = useCollection()
  const { t, plural } = useTranslation()
  const navigate = useNavigate()
  const [redirectTarget] = useState(peekLaunchRedirect)

  useEffect(() => {
    setActiveApp('launcher')
    if (!redirectTarget) return
    clearLaunchRedirect()
    navigate(appById(redirectTarget).basePath, { replace: true })
  }, [navigate, redirectTarget])

  if (redirectTarget) return null

  const summaries: Record<string, string> = {
    games: plural('launcher.gamesSummary', stats.totalEntries),
    repairs: plural('launcher.repairsSummary', repairsStats.totalItems - repairsStats.soldItems),
    settings: data.repairs.items.length + data.entries.length > 0 ? t('launcher.settingsSummary') : t('launcher.settingsEmpty'),
  }

  return (
    <div className="launcher">
      <header className="launcher-header">
        <img className="launcher-logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={56} height={56} />
        <div>
          <p className="eyebrow">{t('launcher.eyebrow')}</p>
          <h1>{t('launcher.title')}</h1>
          <p className="page-lead">{t('launcher.description')}</p>
        </div>
      </header>
      <nav className="launcher-grid" aria-label={t('layout.switchApp')}>
        {apps.map(({ id, basePath, name, description, icon: Icon }) => (
          <Link key={id} to={basePath} className={`launcher-tile launcher-tile-${id}`}>
            <span className="launcher-icon"><Icon size={26} /></span>
            <strong>{t(name)}</strong>
            <span className="launcher-description">{t(description)}</span>
            <span className="launcher-summary">{summaries[id]}</span>
            <span className="launcher-open">{t('launcher.open')} <ArrowRight size={15} /></span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
