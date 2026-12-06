import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Device } from '../engine/types'
import { getLocalDateString } from '../game/daily'
import { XP } from '../game/game'
import { useLab } from './lab'
import { useProgress } from './progress'

;(function stubStorage() {
  const store: Record<string, string> = {}
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v
    },
    removeItem: (k: string) => {
      delete store[k]
    },
    clear: () => Object.keys(store).forEach((k) => delete store[k]),
    length: 0,
    key: () => null,
  })
})()

const DATA = join(__dirname, '../../public/data/devices')
const s23u: Device = JSON.parse(readFileSync(join(DATA, 'galaxy-s23-ultra.json'), 'utf8'))

const shapes = [{ type: 'box' as const, size: [10, 10, 1] as [number, number, number], pos: [0, 0, 0] as [number, number, number], color: '#333' }]
const info = { what: 'Part', does: 'Works', ifFails: 'Fails' }

const tinyDevice: Device = {
  id: 'tiny-phone',
  name: 'Tiny Phone',
  brand: 'Test',
  category: 'phone',
  released: 2026,
  summary: 'Tiny test fixture',
  dimensionsMm: [70, 140, 8],
  specs: {},
  verification: { status: 'draft', sources: [], notes: '' },
  components: [
    {
      id: 'cover',
      name: 'Back Cover',
      kind: 'cover',
      system: 'structure',
      difficulty: 'easy',
      requires: [],
      connectsTo: [],
      layer: 2,
      shapes,
      info,
      onMissing: { outcome: 'degraded', symptom: 'No cover', tempC: 20 },
      verified: true,
    },
    {
      id: 'board',
      name: 'Mainboard',
      kind: 'board',
      system: 'compute',
      difficulty: 'medium',
      requires: ['cover'],
      connectsTo: [],
      electrical: true,
      layer: 1,
      shapes,
      info,
      onMissing: { outcome: 'no-boot', symptom: 'No board' },
      verified: true,
    },
    {
      id: 'battery',
      name: 'Battery',
      kind: 'battery',
      system: 'power',
      difficulty: 'medium',
      requires: ['cover'],
      connectsTo: ['board'],
      connectorAccess: ['cover'],
      powerSource: true,
      electrical: true,
      layer: 0,
      shapes,
      info,
      onMissing: { outcome: 'no-power', symptom: 'No battery' },
      verified: true,
    },
  ],
  spares: [
    { id: 'foreign-cover', name: 'Other Phone Cover', kind: 'cover', compatible: ['other-device'] },
    {
      id: 'short-board',
      name: 'Shorted Board',
      kind: 'board',
      compatible: ['tiny-phone'],
      damaged: true,
      effect: { outcome: 'short-circuit', symptom: 'Board shorted', tempC: 30 },
    },
    { id: 'healthy-battery', name: 'New Battery', kind: 'battery', compatible: ['tiny-phone'] },
    { id: 'bad-battery', name: 'Dead Battery', kind: 'battery', compatible: ['tiny-phone'], damaged: true },
  ],
  cases: [
    {
      id: 'tp-001',
      title: 'Battery Swap',
      level: 'beginner',
      brief: 'Replace battery',
      symptoms: ['No power'],
      setup: { battery: 'bad-battery' },
      culprit: 'battery',
      spares: ['healthy-battery'],
      targetSeconds: 120,
      explanation: 'Swapped battery.',
    },
  ],
}

function resetStores() {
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
  useProgress.getState().reset()
}

const lab = () => useLab.getState()
const progress = () => useProgress.getState()

describe('useLab & useProgress lifecycle and achievements', () => {
  const originalLocation = globalThis.location

  beforeEach(() => {
    resetStores()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    })
  })

  it('updates camera commands and toggles exploded view with matching camera transitions', () => {
    lab().open(tinyDevice, 'explore', null)
    const n0 = lab().camera.n

    lab().cameraCmd('flip')
    expect(lab().camera).toEqual({ cmd: 'flip', n: n0 + 1 })

    lab().toggleExplode()
    expect(lab().exploded).toBe(true)
    expect(lab().camera).toEqual({ cmd: 'angle', n: n0 + 2 })

    lab().toggleExplode()
    expect(lab().exploded).toBe(false)
    expect(lab().camera).toEqual({ cmd: 'reset', n: n0 + 3 })
  })

  it('awards first-open, safety-first, know-it-all, meltdown, total-teardown, and frankenphone achievements', () => {
    lab().open(tinyDevice, 'sandbox', null)

    // Discovering all components unlocks know-it-all
    for (const c of tinyDevice.components) lab().select(c.id)
    expect(progress().achievements).toContain('know-it-all')

    // Removing outer structure cover unlocks first-open
    lab().remove('cover')
    expect(progress().achievements).toContain('first-open')

    // Disconnecting battery cleanly (0 violations) unlocks safety-first
    lab().power(false)
    expect(progress().achievements).toContain('safety-first')

    // Missing cover adds +20 C (36 + 20 = 56 >= 52) -> thermal-shutdown -> meltdown
    lab().power(true)
    lab().runDevice()
    expect(lab().run?.result.outcome).toBe('thermal-shutdown')
    expect(progress().achievements).toContain('meltdown')

    // Installing incompatible cover and running unlocks frankenphone
    lab().install('foreign-cover', 'cover')
    lab().runDevice()
    expect(progress().achievements).toContain('frankenphone')

    // Removing every part unlocks total-teardown
    lab().remove('cover')
    lab().power(false)
    lab().remove('board')
    lab().remove('battery')
    expect(lab().state?.slots).toEqual({ cover: null, board: null, battery: null })
    expect(progress().achievements).toContain('total-teardown')
  })

  it('awards sparky on sandbox short-circuit, dedupes repair flags, and resumes matching sessions', () => {
    lab().open(tinyDevice, 'sandbox', null)
    lab().remove('cover')
    lab().power(false)
    lab().remove('board')
    lab().install('short-board', 'board')
    lab().power(true)
    lab().runDevice()
    expect(lab().run?.result.outcome).toBe('short-circuit')
    expect(progress().achievements).toContain('sparky')

    // Session resume keeps state when opening same key
    lab().open(tinyDevice, 'repair', 'tp-001')
    lab().flag('battery')
    lab().flag('battery') // duplicate ignored
    expect(lab().repair?.flagged).toEqual(['battery'])
    const logCount = lab().log.length
    expect(logCount).toBeGreaterThan(0)

    lab().remove('cover')
    lab().open(tinyDevice, 'repair', 'tp-001')
    expect(lab().state?.slots['cover']).toBeNull()
    expect(lab().repair?.flagged).toEqual(['battery'])
    expect(lab().log.some((e) => e.text.includes('Resumed your last session'))).toBe(true)
  })

  it('records daily challenge score/streak on ?daily=1 repair completion and tests progress actions', () => {
    const today = getLocalDateString()
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      writable: true,
      value: { hash: `#/lab/galaxy-s23-ultra/repair/s23u-001?daily=1` },
    })

    lab().open(s23u, 'repair', 's23u-001')
    lab().flag('battery')
    lab().remove('back-cover')
    lab().remove('coil-speaker')
    lab().power(false)
    lab().remove('interconnect')
    lab().remove('screen-cable')
    lab().remove('battery')
    lab().install('battery-new', 'battery')
    lab().install('screen-cable', 'screen-cable')
    lab().install('interconnect', 'interconnect')
    lab().power(true)
    lab().install('coil-speaker', 'coil-speaker')
    lab().install('back-cover', 'back-cover')
    lab().runDevice()

    expect(progress().daily[today]).toBe(100)
    expect(progress().dailyStreak).toBeGreaterThanOrEqual(1)

    // seeOutcome pays XP once per outcome per device
    const xpBefore = progress().xp
    progress().seeOutcome('extra-dev', 'short-circuit')
    progress().seeOutcome('extra-dev', 'short-circuit')
    expect(progress().xp).toBe(xpBefore + XP.newOutcome)

    // recordDaily retains higher score and resetCourse clears only that course
    progress().advanceCourse('phone-battery-safety', 3)
    progress().resetCourse('phone-battery-safety')
    expect(progress().courses['phone-battery-safety']).toBeUndefined()
    progress().recordDaily('2026-12-01', 90)
    progress().recordDaily('2026-12-01', 60)
    expect(progress().daily['2026-12-01']).toBe(90)
  })
})
