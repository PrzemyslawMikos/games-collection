import { beforeEach, describe, expect, it } from 'vitest'
import { getHapticsEnabled, hapticsStorageKey, saveHapticsEnabled } from './haptics'

describe('haptic preference', () => {
  beforeEach(() => localStorage.clear())

  it('defaults to enabled and uses its own local preference key', () => {
    expect(getHapticsEnabled()).toBe(true)
    expect(hapticsStorageKey).toBe('games-collection-haptics')
  })

  it('persists enabled and disabled values locally', () => {
    saveHapticsEnabled(false)
    expect(getHapticsEnabled()).toBe(false)

    saveHapticsEnabled(true)
    expect(getHapticsEnabled()).toBe(true)
  })
})
