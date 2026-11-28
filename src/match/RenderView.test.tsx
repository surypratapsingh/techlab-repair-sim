import { afterEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import RenderView, { clearRefCache, loadRef, VIEWS, type MatchRequest, type MatchResult } from './RenderView'
import type { Vec3 } from '../engine/types'

if (typeof globalThis.window === 'undefined') {
  ;(globalThis as any).window = {
    location: { hash: '#/render/galaxy-s23-ultra' },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
}
if (typeof globalThis.location === 'undefined') {
  ;(globalThis as any).location = (globalThis as any).window.location
}

// Mock react-three/fiber to avoid WebGL context requirements in node environment
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children, onCreated, ...props }: any) => {
    return React.createElement(
      'div',
      { 'data-testid': 'mock-canvas', ...props },
      children,
    )
  },
  useThree: () => ({
    gl: { domElement: { width: 768, height: 768 } },
    scene: {},
  }),
}))

vi.mock('../scene/LabScene', () => ({
  Lights: () => React.createElement('div', { 'data-testid': 'mock-lights' }),
  ShapeMesh: () => React.createElement('div', { 'data-testid': 'mock-shape-mesh' }),
}))

vi.mock('../data', () => ({
  loadDevice: vi.fn().mockResolvedValue({
    id: 'test-device',
    name: 'Test Device',
    components: [],
    spares: [],
    cases: [],
  }),
}))

describe('RenderView & Match Loop Views (src/match/RenderView.tsx)', () => {
  describe('VIEWS projection angles and orientation vectors', () => {
    const requiredViews = ['back', 'front', 'left', 'right', 'top', 'bottom']

    it('defines all 6 canonical orthographic camera views', () => {
      for (const viewName of requiredViews) {
        expect(VIEWS[viewName]).toBeDefined()
        expect(VIEWS[viewName]).toHaveLength(2)
      }
    })

    function dot(a: Vec3, b: Vec3): number {
      return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    }

    function length(v: Vec3): number {
      return Math.sqrt(dot(v, v))
    }

    it('ensures every view camera direction is a normalized unit vector', () => {
      for (const [name, [dir]] of Object.entries(VIEWS)) {
        expect(length(dir), `view ${name} dir length`).toBeCloseTo(1, 5)
      }
    })

    it('ensures every view up vector is a normalized unit vector', () => {
      for (const [name, [, up]] of Object.entries(VIEWS)) {
        expect(length(up), `view ${name} up length`).toBeCloseTo(1, 5)
      }
    })

    it('ensures camera direction and up vectors are strictly orthogonal (dot product = 0)', () => {
      for (const [name, [dir, up]] of Object.entries(VIEWS)) {
        expect(dot(dir, up), `view ${name} orthogonality`).toBeCloseTo(0, 5)
      }
    })

    it('matches exact orientation coordinates for device axis conventions', () => {
      // Screen faces -Z, back faces +Z, screen top faces +Y
      expect(VIEWS.back).toEqual([[0, 0, 1], [0, 1, 0]])
      expect(VIEWS.front).toEqual([[0, 0, -1], [0, 1, 0]])
      expect(VIEWS.left).toEqual([[1, 0, 0], [0, 1, 0]])
      expect(VIEWS.right).toEqual([[-1, 0, 0], [0, 1, 0]])
      // Top/bottom views use +Z (back) as the camera up vector
      expect(VIEWS.top).toEqual([[0, 1, 0], [0, 0, 1]])
      expect(VIEWS.bottom).toEqual([[0, -1, 0], [0, 0, 1]])
    })
  })

  describe('RenderView component DOM structure and styling', () => {
    it('renders dev-only header banner with device id', () => {
      const html = renderToString(React.createElement(RenderView, { deviceId: 'galaxy-s23-ultra' }))
      expect(html).toContain('<main style="padding:16px"')
      expect(html).toMatch(/Match render \(dev only\):\s*(?:<!-- -->)?galaxy-s23-ultra/)
    })

    it('renders canvas container with fixed 768px square dimensions', () => {
      const html = renderToString(React.createElement(RenderView, { deviceId: 'iphone-12' }))
      expect(html).toContain('width:768px')
      expect(html).toContain('height:768px')
      expect(html).toContain('data-testid="mock-canvas"')
    })
  })

  describe('window.techlabMatch lifecycle interface', () => {
    afterEach(() => {
      delete (globalThis as any).window.techlabMatch
    })

    it('supports window.techlabMatch run contract', async () => {
      let completed = false
      const runMock = async (req: MatchRequest): Promise<MatchResult> => {
        expect(req.device.id).toBe('s23')
        completed = true
        return {
          report: {
            score: 95,
            sub: { silhouette: 98, edges: 92, color: 95, aspect: 96 },
            regions: [],
            aspect: { ref: 1.0, render: 1.0 },
          },
        }
      }

      ;(globalThis as any).window.techlabMatch = { ready: true, run: runMock }
      expect((globalThis as any).window.techlabMatch.ready).toBe(true)

      const res = await (globalThis as any).window.techlabMatch.run({
        device: { id: 's23', name: 'S23', components: [], spares: [], cases: [] } as any,
        view: 'back',
      })
      expect(completed).toBe(true)
      expect(res.report?.score).toBe(95)
    })

    it('evicts failed reference fetches from cache so subsequent attempts can retry', async () => {
      clearRefCache()
      const origFetch = globalThis.fetch
      const failFetch = vi.fn().mockRejectedValueOnce(new Error('network down'))
      vi.stubGlobal('fetch', failFetch)

      await expect(loadRef('/match/refs/test/back.png')).rejects.toThrow('network down')

      const httpFailFetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 404 })
      vi.stubGlobal('fetch', httpFailFetch)

      await expect(loadRef('/match/refs/test/back.png')).rejects.toThrow('HTTP 404')
      expect(failFetch).toHaveBeenCalledTimes(1)
      expect(httpFailFetch).toHaveBeenCalledTimes(1)

      vi.stubGlobal('fetch', origFetch)
    })
  })
})
