import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RUN_MS, useLab } from '../store/lab'
import { RunOverlay } from '../ui/lab/RunOverlay'
import {
  SPARK_MS,
  createSmokeGeometry,
  isEffectActive,
  reducedMotion,
  resetReducedMotionCache,
  rigShakeAmp,
  slotVisualSignature,
} from './LabScene'

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand')
  const make = (fn: any) => {
    const store = actual.create(fn)
    const hook = (selector = (s: any) => s) => selector(store.getState())
    return Object.assign(hook, store)
  }
  return {
    ...actual,
    create: ((fn?: any) => (fn ? make(fn) : make)) as typeof actual.create,
  }
})

describe('LabScene and RunOverlay performance (R43-4)', () => {
  afterEach(() => {
    resetReducedMotionCache()
    vi.unstubAllGlobals()
    useLab.setState({ run: null })
  })

  it('caches window.matchMedia in reducedMotion across calls', () => {
    const mql = { matches: true }
    const matchMedia = vi.fn(() => mql)
    vi.stubGlobal('window', { matchMedia })

    expect(reducedMotion()).toBe(true)
    expect(reducedMotion()).toBe(true)
    expect(reducedMotion()).toBe(true)
    expect(matchMedia).toHaveBeenCalledTimes(1)

    mql.matches = false
    expect(reducedMotion()).toBe(false)
    expect(matchMedia).toHaveBeenCalledTimes(1)
  })

  it('slotVisualSignature stays stable when idle and changes on visual state transitions', () => {
    const idleA = slotVisualSignature('battery', false, false, false, 0, 0, true, '#333')
    const idleB = slotVisualSignature('battery', false, false, false, 0, 0, true, '#333')
    expect(idleA).toBe(idleB)

    expect(slotVisualSignature('battery', false, true, false, 0, 0, true, '#333')).not.toBe(idleA)
    expect(slotVisualSignature('battery', false, false, true, 0, 0, true, '#333')).not.toBe(idleA)
    expect(slotVisualSignature('battery', false, false, false, 0.5, 0, true, '#333')).not.toBe(idleA)
    expect(slotVisualSignature('battery', false, false, false, 0, 0.4, true, '#333')).not.toBe(idleA)
    expect(slotVisualSignature('battery', false, false, false, 0, 0, false, '#333')).not.toBe(idleA)
  })

  it('rigShakeAmp skips idle frames and shakes only during severe faults within active window', () => {
    expect(rigShakeAmp('boots', 0.5, false)).toBe(0)
    expect(rigShakeAmp('short-circuit', 0.2, false)).toBe(0)
    expect(rigShakeAmp('short-circuit', 0.9, false)).toBe(0)
    expect(rigShakeAmp('short-circuit', 0.5, true)).toBe(0)
    expect(rigShakeAmp('short-circuit', 0.5, false)).toBe(0.04)
    expect(rigShakeAmp('thermal-shutdown', 0.6, false)).toBe(0.04)
  })

  it('createSmokeGeometry creates a disposable SphereGeometry for shared puff meshes', () => {
    const geom = createSmokeGeometry()
    expect(geom.type).toBe('SphereGeometry')
    expect(geom.attributes.position.count).toBeGreaterThan(0)
    geom.dispose()
  })

  it('isEffectActive stops Effects interval after RUN_MS and SPARK_MS expire', () => {
    expect(isEffectActive(null, null, 5000)).toBe(false)
    expect(isEffectActive({ t0: 1000 }, null, 1000 + RUN_MS - 1)).toBe(true)
    expect(isEffectActive({ t0: 1000 }, null, 1000 + RUN_MS)).toBe(false)
    expect(isEffectActive(null, { t0: 2000 }, 2000 + SPARK_MS - 1)).toBe(true)
    expect(isEffectActive(null, { t0: 2000 }, 2000 + SPARK_MS)).toBe(false)
  })

  it('RunOverlay uses bounded interval cleanup instead of rAF loop and renders finished symptoms', () => {
    const src = readFileSync(join(__dirname, '../ui/lab/RunOverlay.tsx'), 'utf8')
    expect(src).not.toContain('requestAnimationFrame')
    expect(src).toContain('clearInterval')

    useLab.setState({
      run: {
        t0: performance.now() - RUN_MS - 10,
        result: {
          outcome: 'short-circuit',
          tempC: 60,
          screenOn: false,
          symptoms: [{ slot: 'battery', outcome: 'short-circuit', text: 'Shorted rail.' }],
        },
      },
    })
    const html = renderToStaticMarkup(<RunOverlay />)
    expect(html).toContain('60 °C')
    expect(html).toContain('Shorted rail.')
  })
})
