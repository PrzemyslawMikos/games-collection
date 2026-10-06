export const hapticsStorageKey = 'games-collection-haptics'

export const getHapticsEnabled = (): boolean => {
  try {
    return window.localStorage.getItem(hapticsStorageKey) !== 'false'
  } catch {
    return true
  }
}

export const saveHapticsEnabled = (enabled: boolean): void => {
  try {
    window.localStorage.setItem(hapticsStorageKey, String(enabled))
  } catch {
    // Feedback remains enabled for this session if browser storage is unavailable.
  }
}

export const triggerHapticFeedback = (): void => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !getHapticsEnabled()) return
  if (typeof navigator.vibrate !== 'function') return

  const supportsCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false
  const isIosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (!supportsCoarsePointer && !isStandalone && !isIosStandalone) return

  try {
    navigator.vibrate(10)
  } catch {
    // The Vibration API may be unavailable or blocked by the browser.
  }
}
