import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import type { Device } from '../../engine/types'

const mockState = vi.hoisted(() => {
  const shapes = [{ type: 'box' as const, size: [10, 10, 2] as [number, number, number], pos: [0, 0, 0] as [number, number, number], color: '#ccc' }]
  const info = { what: 'Part', does: 'Works', ifFails: 'Breaks' }
  const device: Device = {
    id: 'panel-phone',
    name: 'Panel Phone',
    brand: 'Test',
    category: 'phone',
    released: 2026,
    summary: 'Panel fixture',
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
        connectsTo: ['battery'],
        layer: 1,
        shapes,
        info,
        specs: { Material: 'Glass' },
        onMissing: { outcome: 'degraded', symptom: 'Open' },
        verified: true,
      },
      {
        id: 'battery',
        name: 'Battery',
        kind: 'battery',
        system: 'power',
        difficulty: 'medium',
        requires: ['cover'],
        connectsTo: [],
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
    spares: [],
    cases: [
      {
        id: 'p-001',
        title: 'Case 1',
        level: 'beginner',
        brief: 'Brief',
        symptoms: ['No power'],
        setup: { battery: 'battery' },
        culprit: 'battery',
        spares: [],
        targetSeconds: 60,
        explanation: 'Fix',
      },
    ],
  }
  return {
    lab: {
      device,
      mode: 'repair' as const,
      caseId: 'p-001',
      state: { slots: { cover: 'cover', battery: 'battery' }, bench: [], powerConnected: true, damaged: [], violations: 0 },
      selected: 'cover' as string | null,
      repair: { startedAt: Date.now(), flagged: [], done: null },
      select: vi.fn(),
      remove: vi.fn(),
      install: vi.fn(),
      power: vi.fn(),
      flag: vi.fn(),
      toggleExplode: vi.fn(),
      cameraCmd: vi.fn(),
      runDevice: vi.fn(),
      reset: vi.fn(),
    },
    progress: { discovered: { 'panel-phone': ['cover'] } },
  }
})

vi.mock('../../store/lab', () => {
  const hook = ((sel?: (s: typeof mockState.lab) => unknown) => (sel ? sel(mockState.lab) : mockState.lab)) as {
    (sel?: (s: typeof mockState.lab) => unknown): unknown
    getState: () => typeof mockState.lab
  }
  hook.getState = () => mockState.lab
  return { useLab: hook }
})

vi.mock('../../store/progress', () => ({
  useProgress: (sel?: (s: typeof mockState.progress) => unknown) => (sel ? sel(mockState.progress) : mockState.progress),
}))

import { CasePanel } from './CasePanel'
import { Bench } from './Controls'
import { InfoPanel } from './InfoPanel'
import { PartsPanel } from './PartsPanel'

describe('lab panels ARIA labels and accessibility', () => {
  it('renders region labels, specs table aria-label/scope, and connected component labels', () => {
    const infoHtml = renderToString(React.createElement(InfoPanel))
    expect(infoHtml).toContain('role="region"')
    expect(infoHtml).toContain('aria-label="Component details"')
    expect(infoHtml).toContain('aria-label="Back Cover specifications"')
    expect(infoHtml).toContain('scope="row"')
    expect(infoHtml).toContain('aria-label="Select connected component Battery"')

    const partsHtml = renderToString(React.createElement(PartsPanel))
    expect(partsHtml).toContain('role="region"')
    expect(partsHtml).toContain('aria-label="Device components"')

    const caseHtml = renderToString(React.createElement(CasePanel))
    expect(caseHtml).toContain('role="region"')
    expect(caseHtml).toContain('aria-label="Repair case brief"')

    const benchHtml = renderToString(React.createElement(Bench))
    expect(benchHtml).toContain('role="region"')
    expect(benchHtml).toContain('aria-label="Workbench"')
  })
})
