import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import React from 'react'
import type { Device, DeviceSummary } from '../engine/types'

let hookStates: unknown[] = []

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react')
  return {
    ...actual,
    useState: (init: unknown) => {
      const val = hookStates.length ? hookStates.shift() : typeof init === 'function' ? (init as () => unknown)() : init
      return [val, vi.fn()]
    },
    useEffect: vi.fn(),
  }
})

const mockProgress = {
  xp: 0,
  discovered: {} as Record<string, string[]>,
  cases: {} as Record<string, number>,
  achievements: [] as string[],
  outcomes: {} as Record<string, string[]>,
  lastUnlock: null as string | null,
  daily: {} as Record<string, number>,
  dailyStreak: 0,
  courses: {} as Record<string, number>,
  reset: vi.fn(),
}

vi.mock('../store/progress', () => ({
  useProgress: (sel?: (s: typeof mockProgress) => unknown) => (sel ? sel(mockProgress) : mockProgress),
}))

import { Cases, Landing, Library, ProgressPage } from './pages'

const indexFixture: DeviceSummary[] = [
  { id: 'galaxy-s23-ultra', name: 'Samsung Galaxy S23 Ultra', brand: 'Samsung', category: 'phone', available: true, summary: 'Flagship phone' },
  { id: 'thinkpad-t14', name: 'ThinkPad T14', brand: 'Lenovo', category: 'laptop', available: false, summary: 'Business laptop' },
]

const deviceFixture: Device = {
  id: 'galaxy-s23-ultra',
  name: 'Samsung Galaxy S23 Ultra',
  brand: 'Samsung',
  category: 'phone',
  released: 2023,
  summary: 'Flagship phone',
  dimensionsMm: [78, 163, 9],
  specs: {},
  verification: { status: 'draft', sources: [], notes: '' },
  components: [
    {
      id: 'battery',
      name: 'Battery',
      kind: 'battery',
      system: 'power',
      difficulty: 'medium',
      requires: [],
      connectsTo: [],
      powerSource: true,
      electrical: true,
      layer: 0,
      shapes: [{ type: 'box', size: [10, 10, 2], pos: [0, 0, 0], color: '#333' }],
      info: { what: 'Cell', does: 'Powers phone', ifFails: 'No power' },
      onMissing: { outcome: 'no-power', symptom: 'No power' },
      verified: true,
    },
  ],
  spares: [],
  cases: [
    {
      id: 's23u-001',
      title: 'Dead Battery',
      level: 'beginner',
      brief: 'Won’t turn on.',
      symptoms: ['No power'],
      setup: { battery: 'battery' },
      culprit: 'battery',
      spares: [],
      targetSeconds: 120,
      explanation: 'Swap battery.',
    },
    {
      id: 's23u-002',
      title: 'Thermal Fault',
      level: 'advanced',
      brief: 'Overheats fast.',
      symptoms: ['Hot'],
      setup: { battery: 'battery' },
      culprit: 'battery',
      spares: [],
      targetSeconds: 150,
      explanation: 'Fix cooling.',
    },
  ],
}

describe('pages components (src/ui/pages.tsx)', () => {
  beforeEach(() => {
    hookStates = []
    mockProgress.xp = 150
    mockProgress.discovered = { 'galaxy-s23-ultra': ['battery'] }
    mockProgress.cases = { 's23u-001': 92 }
    mockProgress.achievements = ['first-open']
    mockProgress.daily = {}
    mockProgress.dailyStreak = 3
    mockProgress.courses = { 'phone-battery-safety': 5 }
  })

  it('Landing renders title, three mode CTAs, and mode descriptions', () => {
    const html = renderToStaticMarkup(React.createElement(Landing))
    expect(html).toContain('TECH<span>LAB</span>')
    expect(html).toContain('href="#/devices"')
    expect(html).toContain('href="#/repair"')
    expect(html).toContain('href="#/devices?sandbox"')
    expect(html).toContain('Explore')
    expect(html).toContain('Repair')
    expect(html).toContain('Sandbox')
  })

  it('Library renders loading/error Status, dynamic course device name, explore/sandbox CTAs, and Coming soon', () => {
    hookStates = [{}]
    expect(renderToStaticMarkup(React.createElement(Library, { mode: 'explore' }))).toContain('role="status"')

    hookStates = [{ error: 'Index fetch failed' }]
    const errHtml = renderToStaticMarkup(React.createElement(Library, { mode: 'explore' }))
    expect(errHtml).toContain('role="alert"')
    expect(errHtml).toContain('Index fetch failed')

    hookStates = [{ data: indexFixture }]
    const exploreHtml = renderToStaticMarkup(React.createElement(Library, { mode: 'explore' }))
    expect(exploreHtml).toContain('Device library')
    expect(exploreHtml).toContain('Device: Samsung Galaxy S23 Ultra')
    expect(exploreHtml).toContain('Review course')
    expect(exploreHtml).toContain('+50 XP earned')
    expect(exploreHtml).toContain('Coming soon')

    hookStates = [{ data: indexFixture }]
    const sandboxHtml = renderToStaticMarkup(React.createElement(Library, { mode: 'sandbox' }))
    expect(sandboxHtml).toContain('Sandbox: pick a device to experiment on')
    expect(sandboxHtml).not.toContain('Interactive courses')
  })

  it('Cases renders loading/error Status, daily challenge card, levels, and best score tags', () => {
    hookStates = [{}]
    expect(renderToStaticMarkup(React.createElement(Cases))).toContain('Loading…')

    hookStates = [{ error: 'Cases unavailable' }]
    expect(renderToStaticMarkup(React.createElement(Cases))).toContain('Cases unavailable')

    hookStates = [{ data: [deviceFixture] }]
    const casesHtml = renderToStaticMarkup(React.createElement(Cases))
    expect(casesHtml).toContain('Daily challenge')
    expect(casesHtml).toContain('Play daily')
    expect(casesHtml).toContain('Best 92/100')
    expect(casesHtml).toContain('Replay')
    expect(casesHtml).toContain('Start')
    expect(casesHtml).toContain('beginner')
    expect(casesHtml).toContain('advanced')
  })

  it('ProgressPage renders XP bar, dynamic course completion, device progress, and load error alert', () => {
    hookStates = [{ data: [deviceFixture] }]
    const okHtml = renderToStaticMarkup(React.createElement(ProgressPage))
    expect(okHtml).toContain('Level 2')
    expect(okHtml).toContain('3 day streak')
    expect(okHtml).toContain('Unlocked')
    expect(okHtml).toContain('Completed (5/5 steps) ✓')
    expect(okHtml).toContain('Samsung Galaxy S23 Ultra: 1/1 components discovered · 1/2 cases solved')

    hookStates = [{ error: 'Network error' }]
    const errHtml = renderToStaticMarkup(React.createElement(ProgressPage))
    expect(errHtml).toContain('role="alert"')
    expect(errHtml).toContain('Could not load devices: Network error')

    hookStates = [{}]
    const loadingHtml = renderToStaticMarkup(React.createElement(ProgressPage))
    expect(loadingHtml).toContain('Loading devices…')
  })
})
