import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import type { Device } from '../engine/types'
import { RUN_MS } from '../store/lab'
import { isEffectActive, Lights, reducedMotion, SCENE_VIEWS, slotPos, SPARK_MS } from './LabScene'

const mockDevice: Device = {
  id: 'test-device',
  name: 'Test Device',
  category: 'phone',
  brand: 'TestBrand',
  released: 2023,
  summary: 'Test phone device',
  specs: {},
  dimensionsMm: [100, 50, 8],
  verification: {
    status: 'verified',
    sources: [],
    notes: 'Verified for unit tests',
  },
  components: [
    {
      id: 'back-cover',
      name: 'Back Cover',
      kind: 'glass',
      system: 'structure',
      difficulty: 'easy',
      layer: 4,
      requires: [],
      connectsTo: ['frame'],
      shapes: [
        {
          type: 'box',
          size: [100, 50, 1],
          pos: [0, 0, 4],
          color: '#333333',
        },
      ],
      info: { what: 'Back', does: 'Protects', ifFails: 'Cracks' },
      onMissing: { outcome: 'boots', symptom: 'Open back' },
      verified: true,
    },
    {
      id: 'battery',
      name: 'Battery',
      kind: 'battery',
      system: 'power',
      difficulty: 'medium',
      layer: 2,
      powerSource: true,
      requires: ['back-cover'],
      connectsTo: ['motherboard'],
      shapes: [
        {
          type: 'box',
          size: [80, 40, 4],
          pos: [0, 0, 0],
          color: '#222222',
        },
      ],
      info: { what: 'Battery', does: 'Powers', ifFails: 'Dead' },
      onMissing: { outcome: 'no-power', symptom: 'No power' },
      verified: true,
    },
  ],
  spares: [],
  cases: [],
}

describe('LabScene scene calculations and lighting (src/scene/LabScene.tsx)', () => {
  describe('slotPos 3D world positioning', () => {
    it('returns [0, 0, 0] when slot is null, undefined, or not found on device', () => {
      expect(slotPos(mockDevice, null, false)).toEqual([0, 0, 0])
      expect(slotPos(mockDevice, undefined, false)).toEqual([0, 0, 0])
      expect(slotPos(mockDevice, 'non-existent-slot', false)).toEqual([0, 0, 0])
      expect(slotPos(mockDevice, null, true)).toEqual([0, 0, 0])
    })

    it('computes component shape position with standard +6 Z elevation when not exploded', () => {
      // back-cover: pos is [0, 0, 4]; z becomes 4 + 6 = 10
      const pos = slotPos(mockDevice, 'back-cover', false)
      expect(pos).toEqual([0, 0, 10])

      // battery: pos is [0, 0, 0]; z becomes 0 + 6 = 6
      const batPos = slotPos(mockDevice, 'battery', false)
      expect(batPos).toEqual([0, 0, 6])
    })

    it('adds layer * EXPLODE_MM (9mm per layer) to Z offset when exploded', () => {
      // back-cover has layer 4: z offset adds 4 * 9 = 36; total z = 4 + 36 + 6 = 46
      const posExploded = slotPos(mockDevice, 'back-cover', true)
      expect(posExploded).toEqual([0, 0, 46])

      // battery has layer 2: z offset adds 2 * 9 = 18; total z = 0 + 18 + 6 = 24
      const batExploded = slotPos(mockDevice, 'battery', true)
      expect(batExploded).toEqual([0, 0, 24])
    })
  })

  describe('SCENE_VIEWS camera presets', () => {
    it('defines reset, front, and angle camera presets with 6 coordinates (eye + target)', () => {
      const presets = ['reset', 'front', 'angle']
      for (const preset of presets) {
        expect(SCENE_VIEWS[preset]).toBeDefined()
        expect(SCENE_VIEWS[preset]).toHaveLength(6)
      }
    })

    it('positions reset camera at default perspective view', () => {
      expect(SCENE_VIEWS.reset).toEqual([3, -2, 17, 0, 0, 0])
    })

    it('positions front camera directly facing front screen (-Z)', () => {
      expect(SCENE_VIEWS.front).toEqual([0, 0, -17, 0, 0, 0])
    })

    it('positions angle camera at side inspection perspective', () => {
      expect(SCENE_VIEWS.angle).toEqual([15, 3, 7, 0, 0, 2])
    })

    it('verifies camera eye positions maintain appropriate standoff distance from origin', () => {
      for (const [name, coords] of Object.entries(SCENE_VIEWS)) {
        const [eyeX, eyeY, eyeZ, targetX, targetY, targetZ] = coords
        const dx = eyeX - targetX
        const dy = eyeY - targetY
        const dz = eyeZ - targetZ
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
        expect(dist, `preset ${name} distance`).toBeGreaterThanOrEqual(10)
        expect(dist, `preset ${name} distance`).toBeLessThanOrEqual(25)
      }
    })
  })

  describe('Lights lighting rig', () => {
    it('renders ambient, directional, and hemisphere light tags with correct intensities', () => {
      const html = renderToString(React.createElement(Lights))
      expect(html).toContain('intensity="0.7"')
      expect(html).toContain('intensity="1.8"')
      expect(html).toContain('intensity="0.9"')
      expect(html).toContain('position="4,6,10"')
      expect(html).toContain('position="-5,-3,-10"')
    })
  })

  describe('isEffectActive effect interval guard', () => {
    it('returns false when both run and spark are null', () => {
      expect(isEffectActive(null, null, 1000)).toBe(false)
    })

    it('returns true while run is within RUN_MS and false once expired', () => {
      const run = { t0: 1000 }
      expect(isEffectActive(run, null, 1000 + RUN_MS - 1)).toBe(true)
      expect(isEffectActive(run, null, 1000 + RUN_MS)).toBe(false)
    })

    it('returns true while spark is within SPARK_MS and false once expired', () => {
      const spark = { t0: 2000 }
      expect(isEffectActive(null, spark, 2000 + SPARK_MS - 1)).toBe(true)
      expect(isEffectActive(null, spark, 2000 + SPARK_MS)).toBe(false)
    })
  })

  describe('reducedMotion matchMedia cache', () => {
    it('returns false safely when window or matchMedia is unavailable and caches per matchMedia factory', () => {
      const origWindow = globalThis.window
      try {
        // @ts-ignore
        delete globalThis.window
        expect(reducedMotion()).toBe(false)

        const mql = { matches: true }
        const matchMedia = vi.fn(() => mql)
        // @ts-ignore
        globalThis.window = { matchMedia }
        expect(reducedMotion()).toBe(true)
        expect(reducedMotion()).toBe(true)
        // Cached: matchMedia called only once for repeated frame checks
        expect(matchMedia).toHaveBeenCalledTimes(1)

        // Switching matchMedia implementation invalidates cache cleanly
        const matchMedia2 = vi.fn(() => ({ matches: false }))
        // @ts-ignore
        globalThis.window = { matchMedia: matchMedia2 }
        expect(reducedMotion()).toBe(false)
        expect(matchMedia2).toHaveBeenCalledTimes(1)
      } finally {
        globalThis.window = origWindow
      }
    })
  })
})
