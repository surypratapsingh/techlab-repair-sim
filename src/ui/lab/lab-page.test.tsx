import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Device } from '../../engine/types'

let mockLoadResult: { data?: Device; error?: string } = {}

const mockLabState = {
  device: null as Device | null,
  mode: 'explore' as 'explore' | 'sandbox' | 'repair',
  caseId: null as string | null,
  state: null as {
    slots: Record<string, string | null>
    bench: string[]
    damaged: string[]
    powerConnected: boolean
    violations: number
  } | null,
  selected: null as string | null,
  exploded: false,
  run: null,
  repair: null as { startedAt: number; flagged: string[]; done: null } | null,
  log: [],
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

const mockProgressState = {
  discovered: {} as Record<string, string[]>,
  courses: {} as Record<string, number>,
  advanceCourse: vi.fn(),
  resetCourse: vi.fn(),
}

vi.mock('../pages', () => ({
  useLoad: () => mockLoadResult,
}))

vi.mock('../../scene/LabScene', () => ({
  default: ({ device }: { device: Device }) => <div data-scene={device.id}>Scene</div>,
}))

vi.mock('../../store/lab', () => {
  const hook = ((sel?: (s: typeof mockLabState) => unknown) => (sel ? sel(mockLabState) : mockLabState)) as {
    (sel?: (s: typeof mockLabState) => unknown): unknown
    getState: () => typeof mockLabState
  }
  hook.getState = () => mockLabState
  return { useLab: hook }
})

vi.mock('../../store/progress', () => ({
  useProgress: (sel?: (s: typeof mockProgressState) => unknown) => (sel ? sel(mockProgressState) : mockProgressState),
}))

import LabPage, { hasWebGL, SafeScene, SceneBoundary, SceneFallback } from './LabPage'

const sampleDevice: Device = {
  id: 'test-phone',
  name: 'Test Phone',
  brand: 'Test',
  category: 'phone',
  released: 2026,
  summary: 'Sample device',
  dimensionsMm: [70, 150, 8],
  specs: {},
  verification: { status: 'draft', sources: [], notes: 'Unverified draft' },
  components: [
    {
      id: 'back-cover',
      name: 'Back Cover',
      kind: 'cover',
      system: 'structure',
      difficulty: 'easy',
      requires: [],
      connectsTo: [],
      layer: 1,
      shapes: [{ type: 'box', size: [10, 10, 1], pos: [0, 0, 0], color: '#333' }],
      info: { what: 'Cover', does: 'Protects', ifFails: 'Exposed' },
      onMissing: { outcome: 'degraded', symptom: 'Open' },
      verified: true,
    },
    {
      id: 'battery',
      name: 'Battery',
      kind: 'battery',
      system: 'power',
      difficulty: 'medium',
      requires: ['back-cover'],
      connectsTo: [],
      powerSource: true,
      electrical: true,
      layer: 0,
      shapes: [{ type: 'box', size: [10, 10, 1], pos: [0, 0, 0], color: '#555' }],
      info: { what: 'Battery', does: 'Powers device', ifFails: 'No power' },
      onMissing: { outcome: 'no-power', symptom: 'No power' },
      verified: true,
    },
  ],
  spares: [],
  cases: [
    {
      id: 'tp-001',
      title: 'Broken Cover',
      level: 'beginner',
      brief: 'Replace cover',
      symptoms: ['Cracked'],
      setup: { 'back-cover': 'back-cover' },
      culprit: 'back-cover',
      spares: [],
      targetSeconds: 60,
      explanation: 'Swap cover',
    },
  ],
}

describe('LabPage, hasWebGL, and SceneBoundary (src/ui/lab/LabPage.tsx)', () => {
  const originalDocument = globalThis.document
  const originalLocation = globalThis.location

  beforeEach(() => {
    mockLoadResult = {}
    mockLabState.device = null
    mockLabState.mode = 'explore'
    mockLabState.caseId = null
    mockLabState.state = null
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: originalDocument,
    })
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    })
  })

  it('hasWebGL detects webgl2/webgl contexts and returns false when missing or throwing', () => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: () => ({
          getContext: (id: string) => (id === 'webgl2' ? {} : null),
        }),
      },
    })
    expect(hasWebGL()).toBe(true)

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: () => ({
          getContext: (id: string) => (id === 'webgl' ? {} : null),
        }),
      },
    })
    expect(hasWebGL()).toBe(true)

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: () => ({
          getContext: () => null,
        }),
      },
    })
    expect(hasWebGL()).toBe(false)

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: () => {
          throw new Error('no dom')
        },
      },
    })
    expect(hasWebGL()).toBe(false)
  })

  it('SceneBoundary renders children normally and SceneFallback after an error', () => {
    expect(SceneBoundary.getDerivedStateFromError()).toEqual({ error: true })

    const okHtml = renderToStaticMarkup(
      <SceneBoundary>
        <span>3D OK</span>
      </SceneBoundary>,
    )
    expect(okHtml).toContain('3D OK')

    const boundary = new SceneBoundary({ children: <span>3D OK</span> })
    boundary.state = SceneBoundary.getDerivedStateFromError()
    const fallbackHtml = renderToStaticMarkup(boundary.render() as React.ReactElement)
    expect(fallbackHtml).toContain('The 3D view encountered an error.')
    expect(fallbackHtml).toContain('role="status"')
    expect(fallbackHtml).toContain('aria-live="polite"')
  })

  it('SafeScene shows WebGL fallback when WebGL is unavailable and LabScene when available', () => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: { createElement: () => ({ getContext: () => null }) },
    })
    const noWebglHtml = renderToStaticMarkup(<SafeScene device={sampleDevice} />)
    expect(noWebglHtml).toContain('WebGL is not available in this browser.')

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: { createElement: () => ({ getContext: () => ({}) }) },
    })
    const sceneHtml = renderToStaticMarkup(<SafeScene device={sampleDevice} />)
    expect(sceneHtml).toContain('data-scene="test-phone"')

    const directFallback = renderToStaticMarkup(<SceneFallback reason="Custom reason" />)
    expect(directFallback).toContain('Custom reason')
  })

  it('LabPage renders loading, error, unknown case, explore+course, and repair states', () => {
    expect(renderToStaticMarkup(<LabPage deviceId="test-phone" mode="explore" caseId={null} />)).toContain('Loading device…')

    mockLoadResult = { error: 'Device not found' }
    expect(renderToStaticMarkup(<LabPage deviceId="test-phone" mode="explore" caseId={null} />)).toContain('Device not found')

    mockLoadResult = { data: sampleDevice }
    expect(renderToStaticMarkup(<LabPage deviceId="test-phone" mode="repair" caseId="missing-case" />)).toContain(
      'Unknown repair case.',
    )

    mockLabState.device = sampleDevice
    mockLabState.state = {
      slots: { 'back-cover': 'back-cover', battery: 'battery' },
      bench: [],
      damaged: [],
      powerConnected: true,
      violations: 0,
    }
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: { hash: '#/lab/test-phone/explore?course=phone-battery-safety' },
    })
    const exploreHtml = renderToStaticMarkup(<LabPage deviceId="test-phone" mode="explore" caseId={null} />)
    expect(exploreHtml).toContain('Test Phone')
    expect(exploreHtml).toContain('Draft data')
    expect(exploreHtml).toContain('Course: Phone battery safety')

    mockLabState.mode = 'repair'
    mockLabState.caseId = 'tp-001'
    mockLabState.repair = { startedAt: Date.now(), flagged: [], done: null }
    const repairHtml = renderToStaticMarkup(<LabPage deviceId="test-phone" mode="repair" caseId="tp-001" />)
    expect(repairHtml).toContain('Repair mode')
    expect(repairHtml).toContain('Broken Cover')
  })
})
