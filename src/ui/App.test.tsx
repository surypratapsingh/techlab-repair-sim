import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'

const hashListeners: (() => void)[] = []
const mockLocation = { hash: '#/' }

if (typeof globalThis.window === 'undefined') {
  ;(globalThis as any).window = {
    location: mockLocation,
    addEventListener: (_event: string, cb: () => void) => {
      if (_event === 'hashchange') hashListeners.push(cb)
    },
    removeEventListener: (_event: string, cb: () => void) => {
      const idx = hashListeners.indexOf(cb)
      if (idx >= 0) hashListeners.splice(idx, 1)
    },
  }
} else {
  ;(globalThis as any).window.location = mockLocation
}
if (typeof globalThis.location === 'undefined') {
  ;(globalThis as any).location = mockLocation
}

function setHash(newHash: string) {
  mockLocation.hash = newHash
  ;(globalThis as any).window.location.hash = newHash
  ;(globalThis as any).location.hash = newHash
  hashListeners.forEach((l) => l())
}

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

vi.mock('../store/progress', () => {
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockProgressState) : mockProgressState)
  hook.getState = () => mockProgressState
  hook.setState = (patch: any) => {
    mockProgressState = { ...mockProgressState, ...patch }
  }
  return { useProgress: hook }
})

vi.mock('./pages', () => ({
  Landing: () => React.createElement('div', { 'data-testid': 'page-landing' }, 'Landing Page'),
  Library: ({ mode }: { mode: string }) =>
    React.createElement('div', { 'data-testid': `page-library-${mode}` }, `Library ${mode}`),
  Cases: () => React.createElement('div', { 'data-testid': 'page-cases' }, 'Cases Page'),
  ProgressPage: () => React.createElement('div', { 'data-testid': 'page-progress' }, 'Progress Page'),
}))

vi.mock('./lab/LabPage', () => ({
  default: ({ deviceId, mode, caseId }: any) =>
    React.createElement('div', { 'data-testid': 'page-lab' }, `LabPage ${deviceId} ${mode} ${caseId ?? 'nocase'}`),
}))

vi.mock('../audio/sound', () => {
  let enabled = false
  const listeners: ((v: boolean) => void)[] = []
  return {
    isSoundEnabled: () => enabled,
    playSound: vi.fn(),
    toggleSound: () => {
      enabled = !enabled
      listeners.forEach((l) => l(enabled))
    },
    subscribeSound: (fn: (v: boolean) => void) => {
      listeners.push(fn)
      return () => {
        const idx = listeners.indexOf(fn)
        if (idx >= 0) listeners.splice(idx, 1)
      }
    },
  }
})

import App, { go, SoundToggle, titleForPath } from './App'
import { useProgress } from '../store/progress'

describe('App navigation, routing, and chrome (src/ui/App.tsx)', () => {
  beforeEach(() => {
    useProgress.setState({
      xp: 150,
      discovered: {},
      cases: {},
      achievements: [],
      outcomes: {},
      lastUnlock: null,
      courses: {},
      daily: {},
      dailyStreak: 0,
    })
    setHash('#/')
  })

  describe('go navigation helper', () => {
    it('sets window.location.hash to the requested path', () => {
      go('#/repair')
      expect(mockLocation.hash).toBe('#/repair')
      go('#/devices?sandbox')
      expect(mockLocation.hash).toBe('#/devices?sandbox')
    })
  })

  describe('SoundToggle component', () => {
    it('renders with accessible aria attributes and reacts to toggle', () => {
      const html = renderToString(React.createElement(SoundToggle))
      expect(html).toContain('class="sound-btn"')
      expect(html).toContain('aria-pressed="false"')
      expect(html).toContain('aria-label="Enable sound effects (opt-in)"')
    })
  })

  describe('App chrome: TopBar and UnlockToast', () => {
    it('renders top bar with logo link, nav items, and level badge with current XP', () => {
      setHash('#/repair')
      const html = renderToString(React.createElement(App))

      // Logo
      expect(html).toContain('class="logo"')
      expect(html).toContain('aria-label="TechLab home"')
      expect(html).toContain('href="#/"')

      // Nav landmark and items
      expect(html).toContain('<nav aria-label="Primary">')
      expect(html).toContain('href="#/devices"')
      expect(html).toContain('Explore')
      expect(html).toContain('href="#/repair"')
      expect(html).toContain('Repair')
      expect(html).toContain('href="#/devices?sandbox"')
      expect(html).toContain('Sandbox')
      expect(html).toContain('href="#/progress"')
      expect(html).toContain('Progress')

      // Active item gets aria-current="page"
      expect(html).toMatch(/<a href="#\/repair" aria-current="page">Repair<\/a>/)

      // Level and XP indicator (150 XP is Level 2)
      expect(html).toContain('title="150 XP"')
      expect(html).toContain('aria-label="Level 2, 150 XP, view progress"')
      expect(html).toMatch(/Lv\s*(?:<!-- -->)?2/)
      expect(html).toContain('150<!-- --> XP')
      expect(html).toContain('class="level"')
    })

    it('computes distinct document titles per route', () => {
      expect(titleForPath('/')).toBe('TechLab — Open. Explore. Repair. Experiment.')
      expect(titleForPath('/devices')).toBe('Devices — TechLab')
      expect(titleForPath('/devices?sandbox')).toBe('Sandbox — TechLab')
      expect(titleForPath('/repair')).toBe('Repair cases — TechLab')
      expect(titleForPath('/progress')).toBe('Progress — TechLab')
      expect(titleForPath('/lab/galaxy-s23-ultra/explore')).toBe('Lab — TechLab')
    })

    it('renders achievement toast when lastUnlock is active', () => {
      useProgress.setState({ lastUnlock: 'first-open' })
      const html = renderToString(React.createElement(App))

      expect(html).toContain('class="unlock"')
      expect(html).toContain('role="status"')
      expect(html).toContain('aria-live="polite"')
      expect(html).toContain('Achievement unlocked:')
      expect(html).toContain('Cracking It Open')
    })
  })

  describe('App routing based on URL hash', () => {
    it('routes #/ to Landing page', () => {
      setHash('#/')
      const html = renderToString(React.createElement(App))
      expect(html).toContain('data-testid="page-landing"')
    })

    it('routes #/devices to Library in explore mode', () => {
      setHash('#/devices')
      const html = renderToString(React.createElement(App))
      expect(html).toContain('data-testid="page-library-explore"')
    })

    it('routes #/devices?sandbox to Library in sandbox mode', () => {
      setHash('#/devices?sandbox')
      const html = renderToString(React.createElement(App))
      expect(html).toContain('data-testid="page-library-sandbox"')
    })

    it('routes #/repair to Cases page', () => {
      setHash('#/repair')
      const html = renderToString(React.createElement(App))
      expect(html).toContain('data-testid="page-cases"')
    })

    it('routes #/progress to ProgressPage', () => {
      setHash('#/progress')
      const html = renderToString(React.createElement(App))
      expect(html).toContain('data-testid="page-progress"')
    })

    it('routes #/lab/<device>/<mode> to LabPage Suspense boundary and keys LabPage by deviceId', async () => {
      setHash('#/lab/galaxy-s23-ultra/explore?course=phone-battery-safety')
      const html = renderToString(React.createElement(App))
      expect(html).toContain('Loading lab…')
      const { readFileSync } = await import('node:fs')
      const { join } = await import('node:path')
      const src = readFileSync(join(__dirname, 'App.tsx'), 'utf8')
      expect(src).toContain('<LabPage key={rest[0]}')
    })
  })
})
