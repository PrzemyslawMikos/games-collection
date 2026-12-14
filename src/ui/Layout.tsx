import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { AlertTriangle, Cloud, CloudOff, Download, LayoutGrid, Menu, Moon, ScanLine, Sun, Upload, X } from 'lucide-react'
import { appById, apps, saveLastApp, setActiveApp, type AppId } from '../app/apps'
import { useCollection } from '../app/useCollection'
import { findByCode } from '../domain/repairs/codes'
import { useTranslation } from '../i18n'
import { applyThemePreference, getThemePreference, resolveTheme, saveThemePreference, type ThemePreference } from './theme'

export function Layout({ appId }: { appId: AppId }) {
  const { auth, data, dirty, remoteChanged, saving, error, mockDataLoaded, sync, loadRemote, login, completeLogin, loginPrompt, setError } = useCollection()
  const { locale, setLocale, t } = useTranslation()
  const navigate = useNavigate()
  const app = appById(appId)
  const AppIcon = app.icon
  const [menuOpen, setMenuOpen] = useState(false)
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => getThemePreference())
  const [lookup, setLookup] = useState('')
  const [lookupMissing, setLookupMissing] = useState(false)

  useEffect(() => {
    setActiveApp(appId)
    if (appId !== 'settings') saveLastApp(appId)
  }, [appId])

  const runLookup = (event: FormEvent): void => {
    event.preventDefault()
    const found = findByCode(data.repairs, lookup)
    if (!found) {
      setLookupMissing(true)
      return
    }
    setLookup('')
    setLookupMissing(false)
    navigate(found.type === 'item' ? `/repairs/items/${found.id}` : `/repairs/stock?batch=${found.id}`)
  }

  useEffect(() => {
    applyThemePreference(themePreference)
    if (themePreference !== 'system') return
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const updateForSystemTheme = (): void => applyThemePreference('system')
    mediaQuery.addEventListener('change', updateForSystemTheme)
    return () => mediaQuery.removeEventListener('change', updateForSystemTheme)
  }, [themePreference])

  useEffect(() => {
    const handleThemeChange = (): void => setThemePreference(getThemePreference())
    window.addEventListener('themechange', handleThemeChange)
    return () => window.removeEventListener('themechange', handleThemeChange)
  }, [])

  const runUpload = async (): Promise<void> => {
    try {
      if (!auth) {
        if (loginPrompt) await completeLogin()
        else await login()
      } else {
        await sync()
      }
    } catch {
      // The provider exposes the actionable error state.
    }
  }

  const runDownload = async (): Promise<void> => {
    try {
      await loadRemote()
    } catch {
      // The provider exposes the actionable error state.
    }
  }

  return (
    <div className="app-frame">
      <aside className={`sidebar${menuOpen ? ' sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><AppIcon size={21} /></div>
          <div>
            <strong>{t(app.name)}</strong>
            <span>{t(app.tagline)}</span>
          </div>
          <button className="icon-button mobile-close" type="button" aria-label={t('layout.closeMenu')} onClick={() => setMenuOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="app-switcher" aria-label={t('layout.switchApp')}>
          <Link to="/" className="app-switch app-switch-home" aria-label={t('layout.allApps')} title={t('layout.allApps')} onClick={() => setMenuOpen(false)}><LayoutGrid size={16} /></Link>
          {apps.map(({ id, basePath, name, icon: Icon }) => (
            <Link key={id} to={basePath} className={`app-switch app-switch-${id}${id === appId ? ' active' : ''}`} aria-label={t(name)} aria-current={id === appId ? 'true' : undefined} title={t(name)} onClick={() => setMenuOpen(false)}><Icon size={16} /></Link>
          ))}
        </nav>
        <nav className="main-nav" aria-label={t('layout.mainNavigation')}>
          {app.navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)}>
              <Icon size={18} />
              <span>{t(label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className={`connection-chip ${auth ? 'connected' : ''}`}>
            {auth ? <Cloud size={16} /> : <CloudOff size={16} />}
            <span>{auth ? t('layout.connectedGithub') : t('layout.localMode')}</span>
          </div>
          <button className="theme-button" type="button" onClick={() => saveThemePreference(resolveTheme(themePreference) === 'light' ? 'dark' : 'light')}>
            {resolveTheme(themePreference) === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            {resolveTheme(themePreference) === 'light' ? t('layout.darkTheme') : t('layout.lightTheme')}
          </button>
          <label className="language-switcher">
            <span>{t('settings.language')}</span>
            <select value={locale} aria-label={t('settings.language')} onChange={(event) => setLocale(event.target.value as 'en' | 'pl')}>
              <option value="pl">{t('settings.polish')}</option>
              <option value="en">{t('settings.english')}</option>
            </select>
          </label>
        </div>
      </aside>

      {menuOpen && <button className="mobile-overlay" type="button" aria-label={t('layout.closeMenu')} onClick={() => setMenuOpen(false)} />}
      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu" type="button" aria-label={t('layout.openMenu')} onClick={() => setMenuOpen(true)}>
            <Menu size={21} />
          </button>
          {appId === 'repairs' ? (
            <form className={`code-lookup${lookupMissing ? ' code-lookup-missing' : ''}`} role="search" onSubmit={runLookup}>
              <ScanLine size={16} />
              <input value={lookup} maxLength={6} placeholder={t('layout.codeLookup')} aria-label={t('layout.codeLookup')} aria-invalid={lookupMissing} onChange={(event) => { setLookup(event.target.value.toUpperCase()); setLookupMissing(false) }} />
              {lookupMissing && <span className="code-lookup-error" role="status">{t('layout.codeNotFound')}</span>}
            </form>
          ) : <div className="topbar-spacer" />}
          <div className="sync-status">
            <span className={`status-dot ${dirty ? 'status-dot-dirty' : 'status-dot-ok'}`} />
            {dirty ? t('layout.unsavedChanges') : t('layout.localDataCurrent')}
          </div>
          {auth ? (
            <div className="topbar-actions">
              <button
                className="button button-primary button-compact sync-action"
                type="button"
                disabled={saving || !dirty}
                aria-label={t('layout.upload')}
                onClick={() => void runUpload()}
              >
                <Upload size={16} />
                <span className="toolbar-action-text">{t('layout.upload')}</span>
              </button>
              <button
                className="button button-secondary button-compact sync-action"
                type="button"
                disabled={saving || !remoteChanged}
                aria-label={t('layout.download')}
                onClick={() => void runDownload()}
              >
                <Download size={16} />
                <span className="toolbar-action-text">{t('layout.download')}</span>
              </button>
            </div>
          ) : (
            <button className="button button-primary button-compact" type="button" disabled={saving} onClick={() => void runUpload()}>
              <Cloud size={16} />
              {loginPrompt ? t('layout.confirmAuth') : t('layout.connectGithub')}
            </button>
          )}
        </header>
        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button className="icon-button" type="button" aria-label={t('layout.hideMessage')} onClick={() => setError(null)}><X size={16} /></button>
          </div>
        )}
        {loginPrompt && <div className="info-banner login-prompt"><span>{t('layout.loginPrompt')}</span><strong>{loginPrompt.code}</strong><a href={loginPrompt.url} target="_blank" rel="noreferrer">{t('layout.openGithub')}</a><button className="button button-small button-secondary" type="button" disabled={saving} onClick={() => void completeLogin()}>{t('layout.confirmAuthorization')}</button></div>}
        {mockDataLoaded && <div className="mock-data-banner" role="status"><AlertTriangle size={17} /><span>{t('layout.mockDataBanner')}</span></div>}
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
