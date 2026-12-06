import { getComponent, getPart, isCompatible, powerSource } from '../../engine/engine'
import { useLab } from '../../store/lab'

export interface KeyboardEventLike {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  defaultPrevented?: boolean
  target?: EventTarget | { tagName?: string; isContentEditable?: boolean } | null
  preventDefault?: () => void
}

function isEditableTarget(target: KeyboardEventLike['target']): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as { tagName?: string; isContentEditable?: boolean }
  if (el.isContentEditable) return true
  const tag = el.tagName?.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Keyboard repair flow for LabPage:
 * - `[` / `]`: cycle selected component (outermost-first order)
 * - `R`: remove selected part
 * - `I`: install matching spare from workbench (prefers healthy compatible)
 * - `B`: toggle battery connector
 * - `M`: mark selected part faulty (repair mode)
 * - `T`: run device diagnostic test
 * - `Esc`: clear selection
 */
export function handleLabKey(e: KeyboardEventLike): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return false
  if (isEditableTarget(e.target)) return false

  const { device, state, mode, selected, repair, select, remove, install, power, flag, runDevice } = useLab.getState()
  if (!device || !state || repair?.done) return false

  const key = e.key.toLowerCase()
  const order = [...device.components].sort((a, b) => b.layer - a.layer)
  const prevent = () => e.preventDefault?.()

  if (key === '[' || key === ']') {
    if (!order.length) return false
    const idx = selected ? order.findIndex((c) => c.id === selected) : -1
    const nextIdx =
      key === ']'
        ? idx < 0
          ? 0
          : (idx + 1) % order.length
        : idx < 0
          ? order.length - 1
          : (idx - 1 + order.length) % order.length
    select(order[nextIdx].id)
    prevent()
    return true
  }

  if (key === 'escape') {
    if (!selected) return false
    select(null)
    prevent()
    return true
  }

  if (key === 'b') {
    const bat = powerSource(device)
    if (!state.slots[bat.id]) return false
    power(!state.powerConnected)
    prevent()
    return true
  }

  if (key === 't') {
    runDevice()
    prevent()
    return true
  }

  if (!selected) return false
  const comp = getComponent(device, selected)
  if (!comp) return false

  if (key === 'r') {
    if (!state.slots[selected]) return false
    remove(selected)
    prevent()
    return true
  }

  if (key === 'i') {
    if (state.slots[selected]) return false
    const fits = state.bench.filter((pid) => getPart(device, pid)?.kind === comp.kind)
    if (!fits.length) return false
    const preferred =
      fits.find((pid) => {
        const p = getPart(device, pid)
        return !!p && !p.damaged && isCompatible(device, pid)
      }) ?? fits[0]
    install(preferred, selected)
    prevent()
    return true
  }

  if (key === 'm') {
    if (mode !== 'repair' || !state.slots[selected]) return false
    flag(selected)
    prevent()
    return true
  }

  return false
}
