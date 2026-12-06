import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { act, createRoot, extend } from '@react-three/fiber'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Component, Device } from '../engine/types'
import { useLab } from '../store/lab'

let onUseStateHook: (() => void) | null = null
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  const useState: typeof actual.useState = ((...args: Parameters<typeof actual.useState>) => {
    onUseStateHook?.()
    return actual.useState(...args)
  }) as typeof actual.useState
  return { ...actual, default: { ...actual, useState }, useState }
})

import { ComponentVisual, Slot } from './LabScene'
import { resolveGltfUrl, resolveVisualMode } from './gltf'

// Provide minimal ProgressEvent for Node environment testing if needed
if (typeof globalThis.ProgressEvent === 'undefined') {
  class NodeProgressEvent extends Event {
    lengthComputable: boolean
    loaded: number
    total: number
    constructor(type: string, init?: { lengthComputable?: boolean; loaded?: number; total?: number }) {
      super(type)
      this.lengthComputable = init?.lengthComputable ?? false
      this.loaded = init?.loaded ?? 0
      this.total = init?.total ?? 0
    }
  }
  ;(globalThis as any).ProgressEvent = NodeProgressEvent
}

describe('glTF option and procedural fallback', () => {
  const dummyComponent: Component = {
    id: 'test-part',
    name: 'Test Part',
    kind: 'structure',
    system: 'structure',
    difficulty: 'easy',
    requires: [],
    connectsTo: [],
    layer: 0,
    shapes: [
      {
        type: 'box',
        size: [10, 10, 10],
        pos: [0, 0, 0],
        color: '#ff0000',
      },
    ],
    info: { what: 'Test', does: 'Test', ifFails: 'Test' },
    onMissing: { outcome: 'degraded', symptom: 'Missing test part' },
    verified: true,
  }

  describe('resolveVisualMode fallback resolution', () => {
    it('falls back to procedural shapes when gltf is undefined', () => {
      const mode = resolveVisualMode(dummyComponent, false, false)
      expect(mode).toBe('procedural')
    })

    it('falls back to procedural shapes when loading has not yet settled (modelReady=false)', () => {
      const withGltf: Component = { ...dummyComponent, gltf: 'models/test-cube.gltf' }
      const mode = resolveVisualMode(withGltf, false, false)
      expect(mode).toBe('procedural')
    })

    it('falls back to procedural shapes when gltf load fails (loadFailed=true)', () => {
      const withGltf: Component = { ...dummyComponent, gltf: 'models/non-existent.gltf' }
      const mode = resolveVisualMode(withGltf, false, true)
      expect(mode).toBe('procedural')
    })

    it('falls back to procedural shapes even if model was ready but loadFailed is true', () => {
      const withGltf: Component = { ...dummyComponent, gltf: 'models/corrupt.gltf' }
      const mode = resolveVisualMode(withGltf, true, true)
      expect(mode).toBe('procedural')
    })

    it('selects gltf mode only when gltf is set, model is ready, and loadFailed is false', () => {
      const withGltf: Component = { ...dummyComponent, gltf: 'models/test-cube.gltf' }
      const mode = resolveVisualMode(withGltf, true, false)
      expect(mode).toBe('gltf')
    })
  })

  describe('resolveGltfUrl', () => {
    it('preserves data: URLs without prefixing base URL', () => {
      const dataUri = 'data:application/octet-stream;base64,AAAA'
      expect(resolveGltfUrl(dataUri, 'https://cdn.example.com/')).toBe(dataUri)
    })

    it('preserves external http(s) URLs without prefixing base URL', () => {
      const httpUrl = 'https://example.com/models/part.gltf'
      expect(resolveGltfUrl(httpUrl, './')).toBe(httpUrl)
    })

    it('prepends base URL to relative asset paths', () => {
      expect(resolveGltfUrl('models/test-cube.gltf', './')).toBe('./models/test-cube.gltf')
      expect(resolveGltfUrl('/models/test-cube.gltf', 'https://example.com/sub/')).toBe('https://example.com/sub/models/test-cube.gltf')
      expect(resolveGltfUrl('models/test-cube.gltf', '')).toBe('models/test-cube.gltf')
    })
  })

  describe('handcrafted test model (public/models/test-cube.gltf)', () => {
    const modelPath = join(__dirname, '../../public/models/test-cube.gltf')

    it('exists and is valid glTF 2.0 JSON', () => {
      const raw = readFileSync(modelPath, 'utf8')
      const json = JSON.parse(raw)
      expect(json.asset).toBeDefined()
      expect(json.asset.version).toBe('2.0')
      expect(json.meshes?.length).toBeGreaterThan(0)
    })

    it('is parsed successfully by Three.js GLTFLoader into mesh geometry', async () => {
      const raw = readFileSync(modelPath, 'utf8')
      const loader = new GLTFLoader()

      const gltf = await new Promise<any>((resolve, reject) => {
        loader.parse(raw, '', resolve, reject)
      })

      expect(gltf).toBeDefined()
      expect(gltf.scene).toBeDefined()
      const mesh = gltf.scene.children[0]
      expect(mesh).toBeDefined()
      expect(mesh.name).toBe('TechLabCalibrationCube')
      expect(mesh.geometry).toBeDefined()
      expect(mesh.geometry.attributes.position.count).toBe(8)
      expect(mesh.geometry.index.count).toBe(36)
    })
  })

  describe('ComponentVisual and Slot glTF integration (LabScene.tsx)', () => {
    function guardRecursion(maxHookCalls: number) {
      let calls = 0
      onUseStateHook = () => {
        if (++calls > maxHookCalls) throw new Error('ComponentVisual infinite recursion detected')
      }
      return () => calls
    }

    it('renders procedural ShapeMesh fallback without infinite recursion when gltf is omitted', () => {
      const getCalls = guardRecursion(10)
      try {
        const html = renderToString(React.createElement(ComponentVisual, { c: dummyComponent, tint: '#00ff00' }))
        expect(getCalls()).toBeGreaterThan(0)
        expect(getCalls()).toBeLessThanOrEqual(4)
        expect(html).toContain('color="#00ff00"')
        expect(html).toContain('boxGeometry')
      } finally {
        onUseStateHook = null
      }
    })

    it('wires ComponentVisual inside Slot, falls back on glTF failure, and loads glTF when valid', async () => {
      guardRecursion(100)
      const prevAct = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
      const prevLab = useLab.getState()
      const loadSpy = vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation((url, onLoad, _onProg, onError) => {
        if (url.includes('good.gltf')) {
          const g = new THREE.Group()
          g.name = 'LoadedGltfGroup'
          onLoad({ scene: g } as any)
        } else {
          onError?.(new Error('404'))
        }
      })
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
        const goodComp: Component = { ...dummyComponent, id: 'c1', gltf: 'models/good.gltf' }
        const badComp: Component = { ...dummyComponent, id: 'c1', gltf: 'models/missing.gltf' }
        const dev: Device = {
          id: 'test-dev',
          name: 'Test',
          brand: 'B',
          category: 'phone',
          released: 2026,
          summary: '',
          dimensionsMm: [10, 10, 2],
          verification: { status: 'draft', sources: [], notes: '' },
          specs: {},
          components: [goodComp],
          spares: [],
          cases: [],
        }
        useLab.setState({
          device: dev,
          state: { slots: { c1: 'c1' }, bench: [], powerConnected: true, damaged: [], violations: 0 },
          selected: null,
          exploded: false,
        })
        extend(THREE as unknown as Parameters<typeof extend>[0])
        const canvas = {
          width: 100,
          height: 100,
          style: {},
          clientWidth: 100,
          clientHeight: 100,
          addEventListener: () => {},
          removeEventListener: () => {},
        } as unknown as HTMLCanvasElement
        const gl = {
          render: () => {},
          setSize: () => {},
          setPixelRatio: () => {},
          dispose: () => {},
          domElement: canvas,
          shadowMap: {},
        } as unknown as THREE.WebGLRenderer
        const root = createRoot(canvas)
        await root.configure({ gl, frameloop: 'never', size: { width: 100, height: 100, top: 0, left: 0 } })

        const store = await act(async () => root.render(React.createElement(Slot, { d: dev, c: goodComp })))
        expect(loadSpy).toHaveBeenCalledTimes(1)
        const slotGroup = store.getState().scene.children[0]
        expect(slotGroup.children.some((ch) => ch.name === 'LoadedGltfGroup')).toBe(true)

        // Switching to a failing gltf resets model and falls back to procedural mesh
        await act(async () => {
          root.render(React.createElement(Slot, { d: dev, c: badComp }))
        })
        expect(loadSpy).toHaveBeenCalledTimes(2)
        expect(slotGroup.children.some((ch) => ch.name === 'LoadedGltfGroup')).toBe(false)
        expect(slotGroup.children.length).toBeGreaterThan(0)

        await act(async () => {
          root.unmount()
        })
      } finally {
        onUseStateHook = null
        loadSpy.mockRestore()
        warnSpy.mockRestore()
        ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = prevAct
        useLab.setState({
          device: prevLab.device,
          state: prevLab.state,
          selected: prevLab.selected,
          exploded: prevLab.exploded,
        })
      }
    })
  })
})
