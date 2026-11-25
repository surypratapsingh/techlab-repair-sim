// Engine rules the content-based tests do not reach: refusals, power rules, run() branches, teardown order.
import { describe, expect, it } from 'vitest'
import { AMBIENT_C, canRemove, createState, getPart, install, isCompatible, LOAD_C, remove, run, setPower, slotsFor, teardownOrder } from './engine'
import type { Device, LabState } from './types'

const info = { what: 'w', does: 'd', ifFails: 'f' }
const shapes = [{ type: 'box' as const, size: [1, 1, 1] as [number, number, number], pos: [0, 0, 0] as [number, number, number], color: '#fff' }]
const base = { system: 'structure' as const, difficulty: 'easy' as const, connectsTo: [], layer: 0, shapes, info, verified: true }
const toy: Device = {
  id: 'toy', name: 'Toy', brand: 'T', category: 'phone', released: 2026, summary: '', dimensionsMm: [1, 1, 1], specs: {},
  verification: { status: 'draft', sources: [], notes: '' },
  components: [
    { ...base, id: 'cover', name: 'Cover', kind: 'cover', requires: [], onMissing: { outcome: 'degraded', symptom: 'open' } },
    { ...base, id: 'board', name: 'Board', kind: 'board', requires: ['cover'], electrical: true, onMissing: { outcome: 'no-power', symptom: 'no board' }, onDamaged: { outcome: 'short-circuit', symptom: 'short' } },
    { ...base, id: 'cam', name: 'Cam', kind: 'cam', requires: ['cover'], electrical: true, onMissing: { outcome: 'degraded', symptom: 'no cam' } },
    { ...base, id: 'scr', name: 'Screen', kind: 'scr', system: 'display', requires: ['cover'], onMissing: { outcome: 'degraded', symptom: 'dark screen' } },
    { ...base, id: 'bat', name: 'Bat', kind: 'bat', requires: ['cover'], connectsTo: ['board'], powerSource: true, electrical: true, connectorAccess: ['cover'], onMissing: { outcome: 'no-power', symptom: 'no bat' } },
  ],
  spares: [
    { id: 'foreign-cam', name: 'Foreign cam', kind: 'cam', compatible: [] },
    { id: 'cracked-cam', name: 'Cracked cam', kind: 'cam', compatible: ['toy'], damaged: true },
    { id: 'good-cam', name: 'Good cam', kind: 'cam', compatible: ['toy'] },
    { id: 'hot-cam', name: 'Hot cam', kind: 'cam', compatible: ['toy'], damaged: true, effect: { outcome: 'degraded', symptom: 'hot', tempC: 16 } },
    { id: 'cracked-scr', name: 'Cracked screen', kind: 'scr', compatible: ['toy'], damaged: true, effect: { outcome: 'degraded', symptom: 'cracked' } },
  ],
  cases: [],
}

const must = (r: { ok: boolean } & Record<string, any>): LabState => {
  if (!r.ok) throw new Error(r.reason)
  return r.state
}
const reason = (r: { ok: boolean } & Record<string, any>) => (r.ok ? 'OK' : (r.reason as string))
/** Battery disconnected, cover and camera off: the safe starting point for swaps. */
const open = (): LabState => must(remove(toy, must(setPower(toy, must(remove(toy, createState(toy), 'cover')), false)), 'cam'))

describe('engine refusals', () => {
  it('install explains every refusal', () => {
    const s = open()
    expect(reason(install(toy, s, 'nope', 'cam'))).toBe('Unknown part or slot.')
    expect(reason(install(toy, s, 'good-cam', 'nope'))).toBe('Unknown part or slot.')
    expect(reason(install(toy, s, 'good-cam', 'cam'))).toBe('Good cam is not on the workbench.')
    const benched = { ...s, bench: [...s.bench, 'good-cam'] }
    expect(reason(install(toy, benched, 'good-cam', 'board'))).toBe('Board slot is occupied.')
    expect(reason(install(toy, { ...benched, slots: { ...benched.slots, scr: null } }, 'good-cam', 'scr'))).toBe('Good cam does not fit the Screen slot.')
    const covered = { ...benched, slots: { ...benched.slots, cover: 'cover' } }
    expect(reason(install(toy, covered, 'good-cam', 'cam'))).toBe("Can't reach the slot. Remove first: Cover.")
  })

  it('remove refuses unknown, empty, blocked and live-battery cases', () => {
    const s = createState(toy)
    expect(reason(remove(toy, s, 'nope'))).toBe('Unknown component "nope".')
    expect(reason(remove(toy, s, 'cam'))).toBe('Remove first: Cover.')
    expect(reason(remove(toy, open(), 'cam'))).toBe('Cam is not installed.')
    const uncovered = must(remove(toy, s, 'cover'))
    expect(reason(remove(toy, uncovered, 'bat'))).toBe('Disconnect the battery connector first.')
  })

  it('canRemove returns the reason or null', () => {
    expect(canRemove(toy, createState(toy), 'cam')).toBe('Remove first: Cover.')
    expect(canRemove(toy, createState(toy), 'cover')).toBeNull()
  })

  it('setPower refuses no-op, unreachable, empty and unplugged cases', () => {
    const s = createState(toy)
    expect(reason(setPower(toy, s, true))).toBe('Battery is already connected.')
    expect(reason(setPower(toy, s, false))).toBe("Can't reach the battery connector. Remove first: Cover.")
    const off = must(setPower(toy, must(remove(toy, s, 'cover')), false))
    expect(reason(setPower(toy, off, false))).toBe('Battery is already disconnected.')
    expect(reason(setPower(toy, { ...off, slots: { ...off.slots, bat: null } }, true))).toBe('No battery installed.')
    const noBoard = must(remove(toy, must(remove(toy, off, 'cam')), 'board'))
    expect(reason(setPower(toy, noBoard, true))).toBe('Nothing to plug the battery into. Install first: Board.')
    expect(must(setPower(toy, off, true)).powerConnected).toBe(true)
  })
})

describe('engine lookups', () => {
  it('getPart finds originals and spares; isCompatible reads the part', () => {
    expect(getPart(toy, 'cam')).toMatchObject({ id: 'cam', kind: 'cam', compatible: ['toy'] })
    expect(getPart(toy, 'good-cam')?.name).toBe('Good cam')
    expect(getPart(toy, 'nope')).toBeUndefined()
    expect(isCompatible(toy, 'cam')).toBe(true)
    expect(isCompatible(toy, 'foreign-cam')).toBe(false)
    expect(isCompatible(toy, 'nope')).toBe(false)
  })

  it('slotsFor lists only empty slots of the same kind', () => {
    const s = open()
    expect(slotsFor(toy, s, 'good-cam')).toEqual(['cam'])
    expect(slotsFor(toy, s, 'foreign-cam')).toEqual(['cam'])
    expect(slotsFor(toy, createState(toy), 'good-cam')).toEqual([])
    expect(slotsFor(toy, s, 'nope')).toEqual([])
  })

  it('createState applies setup and bench without sharing the bench array', () => {
    const bench = ['good-cam']
    const s = createState(toy, { cam: 'cracked-cam' }, bench)
    expect(s.slots.cam).toBe('cracked-cam')
    expect(s.slots.board).toBe('board')
    s.bench.push('x')
    expect(bench).toEqual(['good-cam'])
  })
})

describe('run()', () => {
  const swap = (part: string): LabState => {
    const s = open()
    const withCam = must(install(toy, { ...s, bench: [...s.bench, part] }, part, 'cam'))
    // Reconnect the battery while the cover is still off, then close the device.
    return must(install(toy, must(setPower(toy, withCam, true)), 'cover', 'cover'))
  }

  it('a foreign part is recognised as degraded with a default symptom', () => {
    const r = run(toy, swap('foreign-cam'))
    expect(r.outcome).toBe('degraded')
    expect(r.symptoms.some((x) => x.text === 'Cam: part not recognised by this device.')).toBe(true)
  })

  it('a damaged part falls back to the slot onMissing when it has no effect', () => {
    const r = run(toy, swap('cracked-cam'))
    expect(r.symptoms.map((x) => x.text)).toContain('no cam')
  })

  it('part effect heat can trigger thermal shutdown and is reported once', () => {
    const r = run(toy, swap('hot-cam'))
    expect(r.tempC).toBe(LOAD_C + 16)
    expect(r.outcome).toBe('thermal-shutdown')
    expect(r.symptoms.filter((x) => x.outcome === 'thermal-shutdown')).toHaveLength(1)
    expect(r.symptoms[0].outcome).toBe('thermal-shutdown')
  })

  it('a healthy swap boots at load temperature with the screen on', () => {
    const r = run(toy, swap('good-cam'))
    expect(r).toMatchObject({ outcome: 'boots', tempC: LOAD_C, screenOn: true, symptoms: [] })
  })

  it('an unseated battery explains a dead device and hides other symptoms', () => {
    const s = must(setPower(toy, must(remove(toy, createState(toy), 'cover')), false))
    const r = run(toy, { ...s, slots: { ...s.slots, bat: 'bat', cam: null } })
    expect(r.outcome).toBe('no-power')
    expect(r.tempC).toBe(AMBIENT_C)
    expect(r.screenOn).toBe(false)
    expect(r.symptoms.map((x) => x.outcome)).toEqual(['no-power'])
  })

  it('a display fault turns the screen off even though the device still boots', () => {
    const s = swap('good-cam')
    const r = run(toy, { ...s, slots: { ...s.slots, scr: 'cracked-scr' } })
    expect(r.outcome).toBe('degraded')
    expect(r.screenOn).toBe(false)
    expect(run(toy, s).screenOn).toBe(true)
  })

  it('symptoms are sorted worst first', () => {
    const s = swap('hot-cam')
    const r = run(toy, { ...s, slots: { ...s.slots, scr: 'cracked-scr' } })
    expect(r.symptoms.map((x) => x.outcome)).toEqual(['thermal-shutdown', 'degraded', 'degraded'])
  })

  it('a short circuit hides every lesser symptom', () => {
    const s = swap('foreign-cam')
    const r = run(toy, { ...s, damaged: ['board'] })
    expect(r.outcome).toBe('short-circuit')
    expect(r.symptoms.map((x) => x.outcome)).toEqual(['short-circuit'])
  })
})

describe('teardownOrder', () => {
  it('lists every component once, after everything it requires', () => {
    const order = teardownOrder(toy)
    expect([...order].sort()).toEqual(toy.components.map((c) => c.id).sort())
    for (const c of toy.components) for (const r of c.requires) expect(order.indexOf(r)).toBeLessThan(order.indexOf(c.id))
  })

  it('throws on a removal cycle', () => {
    const cyc: Device = { ...toy, components: toy.components.map((c) => (c.id === 'cover' ? { ...c, requires: ['cam'] } : c)) }
    expect(() => teardownOrder(cyc)).toThrow(/Removal cycle at/)
  })
})
