import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import React from 'react'
import LabPage, { hasWebGL, SafeScene, SceneBoundary, SceneFallback } from './LabPage'
import { useLab } from '../../store/lab'
import { useProgress } from '../../store/progress'
import type { Device } from '../../engine/types'

let mockLoadResult = { data: undefined as any, error: null as string | null }

vi.mock('../pages', () => ({
  useLoad: () => mockLoadResult,
}))

vi.mock('../../scene/LabScene', () => ({
  default: () => React.createElement('div', { 'data-testid': 'mock-lab-scene' }, 'Mock LabScene'),
}))

vi.mock('./keyboard', () => ({
  handleLabKeyDown: vi.fn(),
}))

vi.mock('../../store/progress', () => {
  let mockProgressState: any = {
    xp: 0,
    discovered: {},
    cases: {},
    achievements: [],
    outcomes: {},
    lastUnlock: null,
    courses: {},
    daily: {},
    dailyStreak: 0,
  }
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockProgressState) : mockProgressState)
  hook.getState = () => mockProgressState
  hook.setState = (patch: any) => {
    mockProgressState = { ...mockProgressState, ...patch }
  }
  return { useProgress: hook }
})

vi.mock('../../store/lab', () => {
  let mockLabState: any = {
    device: null,
    key: '',
    mode: 'explore',
    caseId: null,
    state: null,
    selected: null,
    exploded: false,
    camera: { cmd: 'reset', n: 0 },
    run: null,
    spark: null,
    log: [],
    repair: null,
    open: vi.fn(),
    toggleExplode: vi.fn(),
    cameraCmd: vi.fn(),
    runDevice: vi.fn(),
    reset: vi.fn(),
    select: vi.fn(),
    remove: vi.fn(),
    install: vi.fn(),
    power: vi.fn(),
    flag: vi.fn(),
  }
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockLabState) : mockLabState)
  hook.getState = () => mockLabState
  hook.setState = (patch: any) => {
    mockLabState = { ...mockLabState, ...patch }
  }
  return { useLab: hook }
})

const testDevice: Device = {
  id: 'test-phone',
  name: 'Test Phone X',
  brand: 'TestBrand',
  category: 'phone',
  released: 2024,
  summary: 'Test phone for lab simulation',
  dimensionsMm: [75, 160, 8],
  specs: { Screen: '6.5 inch OLED', Weight: '190g' },
  verification: {
    status: 'draft',
    sources: [],
    notes: 'Draft data awaiting lab verification',
  },
  components: [
    {
      id: 'back-cover',
      name: 'Back Cover Glass',
      kind: 'exterior',
      system: 'structure',
      difficulty: 'easy',
      layer: 3,
      requires: [],
      connectsTo: [],
      shapes: [{ type: 'box', size: [75, 160, 1], pos: [0, 0, 4], color: '#222' }],
      info: { what: 'Rear glass panel', does: 'Seals device', ifFails: 'Ingress' },
      onMissing: { outcome: 'degraded', symptom: 'No back cover' },
      verified: true,
    },
    {
      id: 'battery',
      name: 'Li-Ion Battery',
      kind: 'electrical',
      system: 'power',
      difficulty: 'medium',
      layer: 2,
      powerSource: true,
      requires: ['back-cover'],
      connectsTo: ['motherboard'],
      shapes: [{ type: 'box', size: [40, 80, 5], pos: [0, 0, 0], color: '#111' }],
      info: { what: 'Battery', does: 'Powers phone', ifFails: 'Dead phone' },
      onMissing: { outcome: 'no-power', symptom: 'No power' },
      verified: true,
    },
    {
      id: 'motherboard',
      name: 'Main Logic Board',
      kind: 'board',
      system: 'compute',
      difficulty: 'hard',
      layer: 1,
      requires: ['back-cover', 'battery'],
      connectsTo: ['battery'],
      shapes: [{ type: 'box', size: [70, 70, 2], pos: [0, 30, 0], color: '#005500' }],
      info: { what: 'Motherboard', does: 'Computes', ifFails: 'No boot' },
      onMissing: { outcome: 'no-boot', symptom: 'No boot' },
      verified: true,
    },
  ],
  spares: [
    { id: 'battery-orig', name: 'Stock Battery', kind: 'electrical', compatible: ['test-phone'], color: '#111' },
    { id: 'motherboard', name: 'Stock Motherboard', kind: 'board', compatible: ['test-phone'], color: '#005500' },
  ],
  cases: [
    {
      id: 'case-001',
      title: 'Dying Battery',
      level: 'beginner',
      brief: 'Phone shuts down quickly.',
      symptoms: ['Does not hold charge', 'Turns off under load'],
      targetSeconds: 120,
      setup: { 'back-cover': 'back-cover', battery: 'battery-orig', motherboard: 'motherboard' },
      culprit: 'battery',
      spares: ['battery-orig'],
      explanation: 'Battery capacity degraded.',
    },
  ],
}

describe('LabPage and WebGL fallback (LabPage.tsx)', () => {
  const originalDocument = globalThis.document

  beforeEach(() => {
    vi.restoreAllMocks()
    mockLoadResult = { data: undefined, error: null }
    useLab.setState({
      device: null,
      key: '',
      mode: 'explore',
      caseId: null,
      state: null,
      selected: null,
      exploded: false,
      camera: { cmd: 'reset', n: 0 },
      run: null,
      spark: null,
      log: [],
      repair: null,
    })
    useProgress.setState({
      xp: 0,
      discovered: { 'test-phone': ['back-cover', 'battery'] },
      cases: {},
      achievements: [],
      outcomes: {},
      lastUnlock: null,
      courses: {},
      daily: {},
      dailyStreak: 0,
    })
  })

  afterEach(() => {
    globalThis.document = originalDocument
  })

  describe('hasWebGL() probe', () => {
    it('returns true when canvas supports webgl2', () => {
      const getContext = vi.fn((type: string) => (type === 'webgl2' ? ({} as any) : null))
      globalThis.document = {
        createElement: (tag: string) => (tag === 'canvas' ? { getContext } : {}),
      } as any
      expect(hasWebGL()).toBe(true)
    })

    it('returns true when canvas supports experimental-webgl', () => {
      const getContext = vi.fn((type: string) => (type === 'experimental-webgl' ? ({} as any) : null))
      globalThis.document = {
        createElement: (tag: string) => (tag === 'canvas' ? { getContext } : {}),
      } as any
      expect(hasWebGL()).toBe(true)
    })

    it('returns false when getContext returns null for all contexts', () => {
      const getContext = vi.fn(() => null)
      globalThis.document = {
        createElement: (tag: string) => (tag === 'canvas' ? { getContext } : {}),
      } as any
      expect(hasWebGL()).toBe(false)
    })

    it('returns false gracefully when getContext throws an error', () => {
      const getContext = vi.fn(() => {
        throw new Error('GPU process crashed')
      })
      globalThis.document = {
        createElement: (tag: string) => (tag === 'canvas' ? { getContext } : {}),
      } as any
      expect(hasWebGL()).toBe(false)
    })

    it('returns false when document is undefined', () => {
      // @ts-ignore
      delete globalThis.document
      expect(hasWebGL()).toBe(false)
      globalThis.document = originalDocument
    })
  })

  describe('SceneFallback component', () => {
    it('renders with role="status", aria-live="polite", and reason message', () => {
      const html = renderToString(React.createElement(SceneFallback, { reason: 'WebGL is not available in this browser.' }))
      expect(html).toContain('class="scene-fallback"')
      expect(html).toContain('role="status"')
      expect(html).toContain('aria-live="polite"')
      expect(html).toMatch(/⚠\s*(?:<!-- -->)?\s*WebGL is not available in this browser\./)
      expect(html).toContain('All actions are still available in the panels on the left and right.')
    })
  })

  describe('SceneBoundary component', () => {
    it('renders child element cleanly when no error occurs', () => {
      const child = React.createElement('span', null, '3D Scene Ready')
      const html = renderToString(React.createElement(SceneBoundary, null, child))
      expect(html).toContain('3D Scene Ready')
    })

    it('renders SceneFallback with explanation when error is caught in boundary', () => {
      const boundary = new SceneBoundary({ children: null })
      const errorState = SceneBoundary.getDerivedStateFromError()
      expect(errorState).toEqual({ error: true })
      boundary.state = errorState
      const rendered = boundary.render() as React.ReactElement
      const html = renderToString(rendered)
      expect(html).toContain('The 3D view encountered an error.')
      expect(html).toContain('scene-fallback')
    })
  })

  describe('SafeScene component', () => {
    it('renders SceneFallback when hasWebGL() returns false', () => {
      globalThis.document = {
        createElement: () => ({ getContext: () => null }),
      } as any
      const html = renderToString(React.createElement(SafeScene, { device: testDevice }))
      expect(html).toContain('WebGL is not available in this browser.')
      expect(html).toContain('scene-fallback')
    })

    it('renders 3D scene wrapped in boundary when hasWebGL() returns true', () => {
      globalThis.document = {
        createElement: () => ({ getContext: (type: string) => (type === 'webgl2' ? {} : null) }),
      } as any
      const html = renderToString(React.createElement(SafeScene, { device: testDevice }))
      expect(html).toContain('data-testid="mock-lab-scene"')
      expect(html).toContain('Mock LabScene')
    })
  })

  describe('LabPage component', () => {
    it('renders loading state while device data is fetching', () => {
      mockLoadResult = { data: undefined, error: null }
      const html = renderToString(React.createElement(LabPage, { deviceId: 'test-phone', mode: 'explore', caseId: null }))
      expect(html).toContain('<main class="page" role="status"')
      expect(html).toContain('<p class="loading">Loading device…</p>')
    })

    it('renders error state when device loading encounters an error', () => {
      mockLoadResult = { data: undefined, error: 'Device not found on server' }
      const html = renderToString(React.createElement(LabPage, { deviceId: 'missing', mode: 'explore', caseId: null }))
      expect(html).toContain('<main class="page" role="alert"')
      expect(html).toContain('<p class="error">Device not found on server</p>')
      expect(html).toContain('href="#/devices"')
    })

    it('renders error state when repair mode has unknown caseId', () => {
      mockLoadResult = { data: testDevice, error: null }
      const html = renderToString(React.createElement(LabPage, { deviceId: 'test-phone', mode: 'repair', caseId: 'non-existent-case' }))
      expect(html).toContain('<main class="page" role="alert"')
      expect(html).toContain('<p class="error">Unknown repair case.</p>')
      expect(html).toContain('href="#/repair"')
    })

    it('returns empty string/null when device is loaded but store is not yet ready', () => {
      mockLoadResult = { data: testDevice, error: null }
      useLab.setState({ device: null })
      const html = renderToString(React.createElement(LabPage, { deviceId: 'test-phone', mode: 'explore', caseId: null }))
      expect(html).toBe('')
    })

    it('renders full lab interface with header, mode tabs, stage, panels, and keyboard shortcuts in explore mode', () => {
      mockLoadResult = { data: testDevice, error: null }
      useLab.setState({
        device: testDevice,
        mode: 'explore',
        caseId: null,
        state: {
          slots: { 'back-cover': 'back-cover', battery: 'battery-orig', motherboard: 'motherboard' },
          bench: [],
          damaged: [],
          powerConnected: true,
          violations: 0,
        },
      })

      const html = renderToString(React.createElement(LabPage, { deviceId: 'test-phone', mode: 'explore', caseId: null }))
      expect(html).toContain('<main class="lab">')
      expect(html).toContain('<h2>Test Phone X</h2>')
      expect(html).toContain('<nav class="seg" aria-label="Mode">')
      expect(html).toContain('aria-current="page"')
      expect(html).not.toContain('role="tablist"')
      expect(html).toContain('Draft data')
      expect(html).toContain('title="Draft data awaiting lab verification"')
      expect(html).toContain('aria-label="3D device view. Use the parts list for keyboard access."')
      expect(html).toContain('role="region"')
      expect(html).toContain('aria-label="Keyboard repair shortcuts"')
      expect(html).toContain('<kbd>[</kbd> / <kbd>]</kbd> Select part')
      expect(html).toContain('<kbd>R</kbd> Remove')
      expect(html).toContain('<kbd>I</kbd> Install spare')
      expect(html).toContain('<kbd>B</kbd> Battery power')
      expect(html).toContain('<kbd>T</kbd> Test run')
      expect(html).toContain('<kbd>Esc</kbd> Deselect')
    })

    it('renders repair mode badge and reported symptoms in repair mode', () => {
      mockLoadResult = { data: testDevice, error: null }
      useLab.setState({
        device: testDevice,
        mode: 'repair',
        caseId: 'case-001',
        repair: {
          startedAt: 0,
          flagged: [],
          done: null,
        },
        state: {
          slots: { 'back-cover': 'back-cover', battery: 'battery-orig', motherboard: 'motherboard' },
          bench: [],
          damaged: ['battery-orig'],
          powerConnected: true,
          violations: 0,
        },
      })

      const html = renderToString(React.createElement(LabPage, { deviceId: 'test-phone', mode: 'repair', caseId: 'case-001' }))
      expect(html).toContain('<span class="tag">Repair mode</span>')
      expect(html).toContain('<kbd>M</kbd> Mark faulty')
      expect(html).toContain('Dying Battery')
      expect(html).toContain('Phone shuts down quickly.')
      expect(html).toContain('Does not hold charge')
      expect(html).toContain('Turns off under load')
    })
  })
})
