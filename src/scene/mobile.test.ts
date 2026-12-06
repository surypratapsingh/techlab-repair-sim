import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ShapeMesh } from './LabScene'
import { cylinderSegments, isMobileDevice, sceneDpr, sparkleCount } from './mobile'

describe('mobile 3D performance scaling (src/scene/mobile.ts)', () => {
  it('detects phones and small tablets while keeping >=1024px touch laptops on desktop tier', () => {
    expect(isMobileDevice(undefined, undefined)).toBe(false)
    expect(isMobileDevice({ innerWidth: 390 }, { maxTouchPoints: 5 })).toBe(true)
    expect(isMobileDevice({ innerWidth: 767 }, { maxTouchPoints: 0 })).toBe(true)
    expect(isMobileDevice({ innerWidth: 900 }, { maxTouchPoints: 5 })).toBe(true)
    expect(isMobileDevice({ innerWidth: 1024 }, { maxTouchPoints: 10 })).toBe(false)
    expect(isMobileDevice({ innerWidth: 1280 }, { maxTouchPoints: 0 })).toBe(false)
  })

  it('caps DPR, reduces cylinder segments, and scales particle counts on mobile', () => {
    expect(sceneDpr(true)).toEqual([1, 1.5])
    expect(sceneDpr(false)).toEqual([1, 2])
    expect(cylinderSegments(true)).toBe(18)
    expect(cylinderSegments(false)).toBe(32)
    expect(sparkleCount(60, true)).toBe(27)
    expect(sparkleCount(60, false)).toBe(60)
    expect(sparkleCount(1, true)).toBe(1)
  })

  it('uses mobile cylinder segments in ShapeMesh when window is mobile', () => {
    const prevWin = (globalThis as { window?: unknown }).window
    try {
      ;(globalThis as { window?: unknown }).window = { innerWidth: 390, maxTouchPoints: 5 }
      const html = renderToString(
        React.createElement(ShapeMesh, {
          s: { type: 'cylinder', size: [4, 2, 0], pos: [0, 0, 0], color: '#fff' },
          color: '#fff',
        }),
      )
      expect(html).toContain('args="4,4,2,18"')
    } finally {
      ;(globalThis as { window?: unknown }).window = prevWin
    }
  })

  it('sets touch-action: none on .stage canvas in styles.css', () => {
    const css = readFileSync(join(__dirname, '../styles.css'), 'utf8')
    expect(css).toMatch(/\.stage\s+canvas\s*\{[^}]*touch-action:\s*none/)
  })
})
