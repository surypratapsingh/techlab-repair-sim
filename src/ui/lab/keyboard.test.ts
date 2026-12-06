import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import type { Device } from '../../engine/types'
import { useLab } from '../../store/lab'
import { InfoPanel } from './InfoPanel'
import { handleLabKey } from './keyboard'

const shapes = [{ type: 'box' as const, size: [10, 10, 2] as [number, number, number], pos: [0, 0, 0] as [number, number, number], color: '#ccc' }]
const info = { what: 'Part', does: 'Works', ifFails: 'Breaks' }

const testDevice: Device = {
  id: 'kb-phone',
  name: 'KB Phone',
  brand: 'Test',
  category: 'phone',
  released: 2026,
  summary: 'Keyboard test fixture',
  dimensionsMm: [70, 150, 8],
  specs: {},
  verification: { status: 'draft', sources: [], notes: '' },
  components: [
    {
      id: 'cover',
      name: 'Back Cover',
      kind: 'cover',
      system: 'structure',
      difficulty: 'easy',
      requires: [],
      connectsTo: [],
      layer: 2,
      shapes,
      info,
      specs: { Material: 'Glass' },
      onMissing: { outcome: 'degraded', symptom: 'Open' },
      verified: true,
    },
    {
      id: 'board',
      name: 'Mainboard',
      kind: 'board',
      system: 'compute',
      difficulty: 'medium',
      requires: ['cover'],
      connectsTo: ['battery'],
      electrical: true,
      layer: 1,
      shapes,
      info,
      onMissing: { outcome: 'no-power', symptom: 'No board' },
      verified: true,
    },
    {
      id: 'battery',
      name: 'Battery',
      kind: 'battery',
      system: 'power',
      difficulty: 'medium',
      requires: ['cover'],
      connectsTo: ['board'],
      connectorAccess: ['cover'],
      powerSource: true,
      electrical: true,
      layer: 0,
      shapes,
      info,
      onMissing: { outcome: 'no-power', symptom: 'No battery' },
      verified: true,
    },
  ],
  spares: [
    { id: 'bat-bad', name: 'Bad Battery', kind: 'battery', compatible: ['kb-phone'], damaged: true },
    { id: 'bat-foreign', name: 'Foreign Battery', kind: 'battery', compatible: ['other'], damaged: false },
    { id: 'bat-good', name: 'Good Battery', kind: 'battery', compatible: ['kb-phone'], damaged: false },
  ],
  cases: [
    {
      id: 'kb-001',
      title: 'Dead battery',
      level: 'beginner',
      brief: 'Replace battery',
      symptoms: ['No power'],
      setup: { battery: 'bat-bad' },
      culprit: 'battery',
      spares: ['bat-good'],
      targetSeconds: 60,
      explanation: 'Swap battery.',
    },
  ],
}

describe('keyboard repair flow and lab panel ARIA labels', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useLab.setState({ key: '', device: null, state: null, selected: null, repair: null, run: null, spark: null })
    useLab.getState().open(testDevice, 'repair', 'kb-001')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('cycles components with [ and ] in outer-first order and clears with Escape', () => {
    const prevent = vi.fn()
    expect(handleLabKey({ key: ']', preventDefault: prevent })).toBe(true)
    expect(useLab.getState().selected).toBe('cover')
    expect(prevent).toHaveBeenCalledTimes(1)

    expect(handleLabKey({ key: ']' })).toBe(true)
    expect(useLab.getState().selected).toBe('board')

    expect(handleLabKey({ key: '[' })).toBe(true)
    expect(useLab.getState().selected).toBe('cover')

    expect(handleLabKey({ key: '[' })).toBe(true)
    expect(useLab.getState().selected).toBe('battery')

    expect(handleLabKey({ key: 'Escape' })).toBe(true)
    expect(useLab.getState().selected).toBeNull()
    expect(handleLabKey({ key: 'Escape' })).toBe(false)
  })

  it('ignores editable targets, modifier keys, defaultPrevented, and post-done modal state', () => {
    expect(handleLabKey({ key: ']', ctrlKey: true })).toBe(false)
    expect(handleLabKey({ key: 'r', metaKey: true })).toBe(false)
    expect(handleLabKey({ key: 't', altKey: true })).toBe(false)
    expect(handleLabKey({ key: ']', defaultPrevented: true })).toBe(false)
    expect(handleLabKey({ key: ']', target: { tagName: 'INPUT' } })).toBe(false)
    expect(handleLabKey({ key: ']', target: { tagName: 'DIV', isContentEditable: true } })).toBe(false)
    expect(useLab.getState().selected).toBeNull()

    useLab.setState((s) => ({
      repair: s.repair ? { ...s.repair, done: { diagnosis: 40, repair: 30, parts: 15, time: 15, total: 100, stars: 3, xp: 50 } } : null,
    }))
    expect(handleLabKey({ key: ']' })).toBe(false)
    expect(handleLabKey({ key: 't' })).toBe(false)
  })

  it('executes remove (R), battery toggle (B), mark faulty (M), install preferred spare (I), and test run (T)', () => {
    useLab.getState().select('cover')
    expect(handleLabKey({ key: 'r' })).toBe(true)
    expect(useLab.getState().state?.slots.cover).toBeNull()

    expect(handleLabKey({ key: 'B' })).toBe(true)
    expect(useLab.getState().state?.powerConnected).toBe(false)

    useLab.getState().select('battery')
    expect(handleLabKey({ key: 'M' })).toBe(true)
    expect(useLab.getState().repair?.flagged).toContain('battery')

    expect(handleLabKey({ key: 'R' })).toBe(true)
    expect(useLab.getState().state?.slots.battery).toBeNull()

    // Put damaged/foreign spares on bench alongside healthy compatible spare: I should pick bat-good
    useLab.setState((s) => ({
      state: s.state ? { ...s.state, bench: ['bat-bad', 'bat-foreign', 'bat-good', 'cover'] } : null,
    }))
    expect(handleLabKey({ key: 'I' })).toBe(true)
    expect(useLab.getState().state?.slots.battery).toBe('bat-good')

    expect(handleLabKey({ key: 'B' })).toBe(true)
    expect(useLab.getState().state?.powerConnected).toBe(true)

    useLab.getState().select('cover')
    expect(handleLabKey({ key: 'I' })).toBe(true)
    expect(useLab.getState().state?.slots.cover).toBe('cover')

    expect(handleLabKey({ key: 'T' })).toBe(true)
    expect(useLab.getState().run?.result.outcome).toBe('boots')
  })

  it('only marks faulty in repair mode (not explore mode)', () => {
    useLab.getState().open(testDevice, 'explore', null)
    useLab.getState().select('cover')
    expect(handleLabKey({ key: 'm' })).toBe(false)
  })

  it('renders keyboard shortcut hint in Inspect panel', () => {
    const emptyInfoHtml = renderToString(React.createElement(InfoPanel))
    expect(emptyInfoHtml).toContain('role="region"')
    expect(emptyInfoHtml).toContain('aria-label="Component details"')
    expect(emptyInfoHtml).toContain('Keyboard:')
  })
})
