import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

const mockLocation = { hash: '#/' }

let mockProgressState = {
  xp: 0,
  lastUnlock: null as string | null,
}

vi.mock('../store/progress', () => {
  const hook = ((selector?: (s: typeof mockProgressState) => unknown) =>
    selector ? selector(mockProgressState) : mockProgressState) as {
    (selector?: (s: typeof mockProgressState) => unknown): unknown
    getState: () => typeof mockProgressState
    setState: (patch: Partial<typeof mockProgressState>) => void
  }
  hook.getState = () => mockProgressState
  hook.setState = (patch) => {
    mockProgressState = { ...mockProgressState, ...patch }
  }
  return { useProgress: hook }
})

vi.mock('./pages', () => ({
  Landing: () => <div data-route="landing">Landing</div>,
  Library: ({ mode }: { mode: string }) => <div data-route="library">{mode}</div>,
  Cases: () => <div data-route="cases">Cases</div>,
  ProgressPage: () => <div data-route="progress">Progress</div>,
}))

vi.mock('./lab/LabPage', () => ({
  default: ({ deviceId, mode, caseId }: { deviceId: string; mode: string; caseId: string | null }) => (
    <div data-route="lab">{`${deviceId}:${mode}:${caseId ?? 'none'}`}</div>
  ),
}))

vi.mock('../match/RenderView', () => ({
  default: ({ deviceId }: { deviceId: string }) => <div data-route="render">{deviceId}</div>,
}))

vi.mock('../audio/sound', () => {
  let enabled = false
  return {
    isSoundEnabled: () => enabled,
    playSound: vi.fn(),
    toggleSound: () => {
      enabled = !enabled
    },
    subscribeSound: () => () => {},
  }
})

import App, { go, SoundToggle } from './App'

describe('App routing, SSR snapshot, and UnlockToast (src/ui/App.tsx)', () => {
  const originalLocation = globalThis.location

  beforeEach(() => {
    mockProgressState = { xp: 150, lastUnlock: null }
    mockLocation.hash = '#/'
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: mockLocation,
    })
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    })
  })

  it('renders cleanly in SSR when global location is undefined', () => {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: undefined,
    })
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('data-route="landing"')
    expect(html).toContain('TECH<span>LAB</span>')
  })

  it('routes hash paths to Landing, Library, Cases, Progress, LabPage, and RenderView', async () => {
    expect(renderToStaticMarkup(<App />)).toContain('data-route="landing"')

    mockLocation.hash = '#/devices'
    const devicesHtml = renderToStaticMarkup(<App />)
    expect(devicesHtml).toContain('<div data-route="library">explore</div>')
    expect(devicesHtml).toContain('href="#/devices" aria-current="page"')

    mockLocation.hash = '#/devices?sandbox'
    const sandboxHtml = renderToStaticMarkup(<App />)
    expect(sandboxHtml).toContain('<div data-route="library">sandbox</div>')
    expect(sandboxHtml).toContain('href="#/devices?sandbox" aria-current="page"')

    mockLocation.hash = '#/repair'
    expect(renderToStaticMarkup(<App />)).toContain('data-route="cases"')

    mockLocation.hash = '#/progress'
    expect(renderToStaticMarkup(<App />)).toContain('data-route="progress"')

    mockLocation.hash = '#/lab/galaxy-s23-ultra/repair/s23u-001'
    renderToStaticMarkup(<App />)
    await import('./lab/LabPage')
    await new Promise((r) => setTimeout(r, 0))
    expect(renderToStaticMarkup(<App />)).toContain('<div data-route="lab">galaxy-s23-ultra:repair:s23u-001</div>')

    mockLocation.hash = '#/render/galaxy-s23-ultra'
    renderToStaticMarkup(<App />)
    await import('../match/RenderView')
    await new Promise((r) => setTimeout(r, 0))
    expect(renderToStaticMarkup(<App />)).toContain('<div data-route="render">galaxy-s23-ultra</div>')
  })

  it('updates location.hash via go() and renders SoundToggle ARIA state', () => {
    go('#/repair')
    expect(mockLocation.hash).toBe('#/repair')

    const toggleHtml = renderToStaticMarkup(<SoundToggle />)
    expect(toggleHtml).toContain('aria-pressed="false"')
    expect(toggleHtml).toContain('Enable sound effects (opt-in)')
  })

  it('renders UnlockToast with role="status" and aria-live="polite" only when unlocked', () => {
    expect(renderToStaticMarkup(<App />)).not.toContain('Achievement unlocked:')

    mockProgressState.lastUnlock = 'first-open'
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('class="unlock"')
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('Achievement unlocked:')
    expect(html).toContain('Cracking It Open')
  })
})
