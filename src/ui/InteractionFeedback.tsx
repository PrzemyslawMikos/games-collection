import { useEffect } from 'react'
import { triggerHapticFeedback } from './haptics'

const INTERACTIVE_SELECTOR = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"]'
const ACTIVATION_SELECTOR = 'button, input[type="button"], input[type="submit"], input[type="reset"], a[href], summary, [role="button"], [role="tab"]'
const CHECKABLE_SELECTOR = 'input[type="checkbox"], input[type="radio"]'
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number'])

function getInteractiveTarget(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  return target.closest<HTMLElement>(INTERACTIVE_SELECTOR)
}

function isDisabled(target: HTMLElement): boolean {
  return target.matches(':disabled') || target.getAttribute('aria-disabled') === 'true'
}

function isTextEntry(target: HTMLElement): boolean {
  if (target instanceof HTMLTextAreaElement) return true
  return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)
}

function isCheckable(target: HTMLElement): boolean {
  return target.matches(CHECKABLE_SELECTOR)
}

function flashColor(target: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof target.animate !== 'function') return

  const animation = target.animate([
    { filter: 'none', offset: 0 },
    { filter: 'drop-shadow(0 0 3px color-mix(in srgb, var(--coral) 70%, transparent)) brightness(1.14) saturate(1.35)', offset: 0.3 },
    { filter: 'drop-shadow(0 0 1px color-mix(in srgb, var(--coral) 45%, transparent)) brightness(1.04) saturate(1.12)', offset: 0.62 },
    { filter: 'none', offset: 1 },
  ], { duration: 180, easing: 'steps(3, end)' })
  animation.onfinish = () => animation.cancel()
}

export function InteractionFeedback() {
  useEffect(() => {
    let pointerTarget: Element | null = null
    let pointerFocusTimer = 0
    let keyboardFocusPending = false
    let keyboardFocusTimer = 0

    const handlePointerDown = (event: PointerEvent): void => {
      if (!event.isTrusted || !(event.target instanceof Element)) return
      pointerTarget = event.target
      window.clearTimeout(pointerFocusTimer)
      pointerFocusTimer = window.setTimeout(() => { pointerTarget = null }, 750)
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!event.isTrusted || event.key !== 'Tab') return
      keyboardFocusPending = true
      window.clearTimeout(keyboardFocusTimer)
      keyboardFocusTimer = window.setTimeout(() => { keyboardFocusPending = false }, 0)
    }

    const handleFocusIn = (event: FocusEvent): void => {
      const target = getInteractiveTarget(event.target)
      if (!event.isTrusted || !target || isDisabled(target) || !isTextEntry(target)) return

      const pointerLabel = pointerTarget?.closest('label') as HTMLLabelElement | null
      const focusedByPointer = pointerTarget === target || pointerLabel?.control === target
      if (focusedByPointer || keyboardFocusPending) triggerHapticFeedback()

      pointerTarget = null
      keyboardFocusPending = false
      window.clearTimeout(pointerFocusTimer)
      window.clearTimeout(keyboardFocusTimer)
    }

    const handleClick = (event: MouseEvent): void => {
      if (!event.isTrusted) return
      const target = getInteractiveTarget(event.target)
      if (!target || isDisabled(target)) return

      if (!target.matches('select') && !isCheckable(target)) flashColor(target)
      if (target.matches(ACTIVATION_SELECTOR) || target.matches('[role="checkbox"], [role="radio"], [role="switch"]')) {
        triggerHapticFeedback()
      }
    }

    const handleInput = (event: Event): void => {
      if (!event.isTrusted) return
      const target = getInteractiveTarget(event.target)
      if (target && !isDisabled(target) && isTextEntry(target)) flashColor(target)
    }

    const handleChange = (event: Event): void => {
      if (!event.isTrusted) return
      const target = getInteractiveTarget(event.target)
      if (!target || isDisabled(target)) return

      if (target.matches('select, input') || target.matches('[role="checkbox"], [role="radio"], [role="switch"]')) {
        if (!isTextEntry(target)) {
          flashColor(target)
          triggerHapticFeedback()
        }
      }
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown, true)
    document.addEventListener('focusin', handleFocusIn, true)
    document.addEventListener('click', handleClick, true)
    document.addEventListener('input', handleInput, true)
    document.addEventListener('change', handleChange, true)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
      document.removeEventListener('focusin', handleFocusIn, true)
      document.removeEventListener('click', handleClick, true)
      document.removeEventListener('input', handleInput, true)
      document.removeEventListener('change', handleChange, true)
      window.clearTimeout(pointerFocusTimer)
      window.clearTimeout(keyboardFocusTimer)
    }
  }, [])

  return null
}
