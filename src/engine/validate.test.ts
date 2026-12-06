import { describe, expect, it } from 'vitest'
import type { Device, RepairCase } from './types'
import { teardownAndRebuild, validateDevice } from './validate'

function makeCase(overrides: Partial<RepairCase> & Pick<RepairCase, 'id'>): RepairCase {
  return {
    title: overrides.id,
    level: 'beginner',
    brief: 'Fix the device.',
    symptoms: ['Does not turn on.'],
    setup: { battery: 'bat-dead' },
    culprit: 'battery',
    spares: ['bat-new'],
    targetSeconds: 60,
    explanation: 'Replace battery.',
    ...overrides,
  }
}

function makeValidDevice(): Device {
  const shapes = [{ type: 'box' as const, size: [10, 10, 2] as [number, number, number], pos: [0, 0, 0] as [number, number, number], color: '#ccc' }]
  const info = { what: 'Part', does: 'Works', ifFails: 'Breaks' }
  return {
    id: 'test-phone',
    name: 'Test Phone',
    brand: 'Test',
    category: 'phone',
    released: 2026,
    summary: 'Fixture',
    dimensionsMm: [70, 150, 8],
    specs: {},
    verification: {
      status: 'draft',
      sources: [{ id: 'src-1', title: 'Teardown', url: 'https://example.com/guide' }],
      notes: '',
    },
    components: [
      {
        id: 'cover',
        name: 'Back cover',
        kind: 'cover',
        system: 'structure',
        difficulty: 'easy',
        requires: [],
        connectsTo: [],
        layer: 2,
        shapes,
        info,
        onMissing: { outcome: 'degraded', symptom: 'No back cover' },
        verified: true,
        sources: ['src-1'],
      },
      {
        id: 'board',
        name: 'Motherboard',
        kind: 'board',
        system: 'compute',
        difficulty: 'medium',
        requires: ['cover'],
        connectsTo: [],
        electrical: true,
        layer: 1,
        shapes,
        info,
        onMissing: { outcome: 'no-power', symptom: 'No board' },
        verified: true,
        sourceId: 'src-1',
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
        verified: false,
      },
    ],
    spares: [
      { id: 'bat-new', name: 'New Battery', kind: 'battery', compatible: ['test-phone'], damaged: false },
      { id: 'bat-dead', name: 'Dead Battery', kind: 'battery', compatible: ['test-phone'], damaged: true },
    ],
    cases: [makeCase({ id: 'case-1' })],
  }
}

describe('validateDevice and teardownAndRebuild (src/engine/validate.ts)', () => {
  it('accepts a valid fixture device with zero errors', () => {
    expect(validateDevice(makeValidDevice())).toEqual([])
  })

  it('catches duplicate component and spare ids', () => {
    const d = makeValidDevice()
    d.spares.push({ id: 'cover', name: 'Dup', kind: 'cover', compatible: ['test-phone'], damaged: false })
    expect(validateDevice(d).join('\n')).toMatch(/duplicate id "cover"/)
  })

  it('requires exactly one powerSource component', () => {
    const zero = makeValidDevice()
    zero.components[2].powerSource = false
    expect(validateDevice(zero).join('\n')).toMatch(/found 0/)

    const two = makeValidDevice()
    two.components[1].powerSource = true
    expect(validateDevice(two).join('\n')).toMatch(/found 2/)
  })

  it('catches bad component refs, self-refs, empty shapes, missing info, and invalid gltf', () => {
    const d = makeValidDevice()
    d.components[0].requires = ['cover']
    d.components[1].connectsTo = ['missing-part']
    d.components[0].shapes = []
    d.components[1].info = { what: '', does: 'd', ifFails: 'f' }
    d.components[2].gltf = '   '
    const errs = validateDevice(d).join('\n')
    expect(errs).toMatch(/cover references bad component "cover"/)
    expect(errs).toMatch(/board references bad component "missing-part"/)
    expect(errs).toMatch(/cover has no shapes/)
    expect(errs).toMatch(/board is missing what\/does\/ifFails/)
    expect(errs).toMatch(/battery has invalid gltf model path/)
  })

  it('validates fasteners (type, positive count, tool) and spare kinds', () => {
    const d = makeValidDevice()
    d.components[0].fasteners = [
      { type: 'magnet' as unknown as 'screw', count: 0, tool: 'hammer' as unknown as 'spudger' },
    ]
    d.spares.push({ id: 'orphan', name: 'Speaker', kind: 'speaker', compatible: ['test-phone'], damaged: false })
    const errs = validateDevice(d).join('\n')
    expect(errs).toMatch(/invalid fastener type "magnet"/)
    expect(errs).toMatch(/non-positive fastener count/)
    expect(errs).toMatch(/invalid fastener tool "hammer"/)
    expect(errs).toMatch(/spare orphan kind "speaker" fits no slot/)
  })

  it('validates verified source citations and unknown source ids', () => {
    const d = makeValidDevice()
    d.verification.status = 'verified'
    d.components[2].verified = true
    expect(validateDevice(d).join('\n')).toMatch(/battery is verified: true but cites no source id/)

    d.components[0].sources = ['unknown-src']
    expect(validateDevice(d).join('\n')).toMatch(/cover cites unknown source "unknown-src"/)
  })

  it('rejects dependency cycles and non-booting stock devices', () => {
    const cyc = makeValidDevice()
    cyc.components[0].requires = ['board']
    expect(validateDevice(cyc).join('\n')).toMatch(/cycle/i)

    const badStock = makeValidDevice()
    badStock.components[2].connectsTo = ['missing-slot']
    expect(validateDevice(badStock).join('\n')).toMatch(/references bad component/)
  })

  it('validates case setup, culprit, spares, already-boots, and fix resolution', () => {
    const d = makeValidDevice()
    d.cases = [
      makeCase({ id: 'bad-setup-slot', setup: { nope: 'bat-dead' } }),
      makeCase({ id: 'wrong-kind', setup: { cover: 'bat-dead' } }),
      makeCase({ id: 'bad-culprit', culprit: 'ghost', spares: ['missing-spare'] }),
      makeCase({ id: 'no-fix', spares: ['bat-dead'] }),
      makeCase({ id: 'already-boots', setup: {} }),
    ]
    const errs = validateDevice(d).join('\n')
    expect(errs).toMatch(/case bad-setup-slot setup references unknown slot nope/)
    expect(errs).toMatch(/case wrong-kind puts bat-dead \(battery\) in cover \(cover\)/)
    expect(errs).toMatch(/case bad-culprit culprit "ghost" is not a component/)
    expect(errs).toMatch(/case bad-culprit unknown spare "missing-spare"/)
    expect(errs).toMatch(/case no-fix has no healthy compatible spare/)
    expect(errs).toMatch(/case already-boots starts in a state that already boots/)
  })

  it('catches case that still fails after swapping in the culprit fix', () => {
    const d = makeValidDevice()
    d.spares.push({ id: 'cover-bad', name: 'Bad Cover', kind: 'cover', compatible: ['test-phone'], damaged: true, effect: { outcome: 'no-boot', symptom: 'Blocked' } })
    d.cases = [
      makeCase({
        id: 'two-faults',
        setup: { battery: 'bat-dead', cover: 'cover-bad' },
        culprit: 'battery',
        spares: ['bat-new'],
      }),
    ]
    expect(validateDevice(d).join('\n')).toMatch(/case two-faults still fails after swapping in bat-new/)
  })

  it('teardownAndRebuild succeeds on valid device and reports failure when battery cannot disconnect cleanly', () => {
    const valid = makeValidDevice()
    const rebuilt = teardownAndRebuild(valid)
    expect(typeof rebuilt).toBe('object')
    if (typeof rebuilt !== 'string') {
      expect(rebuilt.powerConnected).toBe(true)
      expect(Object.values(rebuilt.slots).every((v) => v !== null)).toBe(true)
    }

    const noAccess = makeValidDevice()
    noAccess.components[2].connectorAccess = []
    expect(teardownAndRebuild(noAccess)).toMatch(/teardown at board|disconnect battery|battery never reconnected/)
  })
})
