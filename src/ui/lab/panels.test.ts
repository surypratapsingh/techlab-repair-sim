import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import React from 'react'
import { CasePanel, CaseResult } from './CasePanel'
import { Bench, Log, Toolbar } from './Controls'
import { InfoPanel } from './InfoPanel'
import { PartsPanel } from './PartsPanel'
import { RunOverlay } from './RunOverlay'
import { useLab } from '../../store/lab'
import { useProgress } from '../../store/progress'
import type { Device } from '../../engine/types'

vi.mock('../../store/progress', () => {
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
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockProgressState) : mockProgressState)
  hook.getState = () => mockProgressState
  hook.setState = (patch: any) => {
    mockProgressState = { ...mockProgressState, ...patch }
  }
  return { useProgress: hook }
})

vi.mock('../../store/lab', () => {
  let mockLabState: any = {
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
    toggleExplode: vi.fn(),
    cameraCmd: vi.fn(),
    runDevice: vi.fn(),
    reset: vi.fn(),
    select: vi.fn(),
    remove: vi.fn(),
    install: vi.fn(),
    power: vi.fn(),
    flag: vi.fn(),
  }
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockLabState) : mockLabState)
  hook.getState = () => mockLabState
  hook.setState = (patch: any) => {
    mockLabState = { ...mockLabState, ...patch }
  }
  return { useLab: hook, RUN_MS: 4500 }
})

const testDevice: Device = {
  id: 'test-phone',
  name: 'Test Phone X',
  brand: 'TestBrand',
  category: 'phone',
  released: 2024,
  summary: 'Test smartphone for lab panel verification.',
  dimensionsMm: [150, 75, 8],
  specs: { Display: '6.1 inch OLED' },
  verification: { status: 'verified', sources: [], notes: 'Verified test device' },
  components: [
    {
      id: 'back-cover',
      name: 'Back Cover Glass',
      kind: 'back-cover',
      layer: 3,
      system: 'structure',
      difficulty: 'easy',
      verified: true,
      onMissing: { outcome: 'no-boot', symptom: 'Missing back cover exposes battery.' },
      requires: [],
      info: {
        what: 'Protective glass rear panel.',
        does: 'Seals the phone against dust and moisture.',
        ifFails: 'Cracked back exposes internals.',
      },
      shapes: [{ type: 'box', size: [150, 75, 1], pos: [0, 0, 4], color: '#333333' }],
      fasteners: [{ type: 'adhesive', count: 1, tool: 'heat-gun' }],
      connectsTo: ['frame'],
    },
    {
      id: 'battery',
      name: 'Li-Ion Battery',
      kind: 'battery',
      layer: 2,
      system: 'power',
      difficulty: 'medium',
      verified: true,
      powerSource: true,
      onMissing: { outcome: 'no-power', symptom: 'No power source connected.' },
      requires: ['back-cover'],
      specs: { Capacity: '4000 mAh', Voltage: '3.85 V' },
      fastening: 'Pull-tab adhesive',
      info: {
        what: 'Chemical energy reservoir.',
        does: 'Supplies electrical current to the motherboard.',
        ifFails: 'Phone will not power on or reboots under load.',
        advanced: 'Lithium cobalt oxide chemistry with built-in protection circuit module.',
      },
      shapes: [{ type: 'box', size: [100, 60, 4], pos: [0, 0, 0], color: '#222222' }],
      connectsTo: ['motherboard'],
    },
    {
      id: 'motherboard',
      name: 'Main Logic Board',
      kind: 'motherboard',
      layer: 1,
      system: 'compute',
      difficulty: 'hard',
      verified: true,
      onMissing: { outcome: 'no-boot', symptom: 'Missing back cover exposes battery.' },
      requires: ['battery'],
      info: {
        what: 'Primary printed circuit board.',
        does: 'Hosts the SoC, memory, and power management IC.',
        ifFails: 'No boot, random crashing, or failure to charge.',
      },
      shapes: [{ type: 'box', size: [80, 70, 1.5], pos: [0, 0, -2], color: '#115511' }],
      fasteners: [{ type: 'screw', count: 4, tool: 'phillips-00' }],
      connectsTo: ['battery', 'back-cover'],
    },
  ],
  spares: [
    {
      id: 'battery-spare',
      name: 'Replacement Battery 4000mAh',
      kind: 'battery',
      damaged: false,
      compatible: ['test-phone'],
    },
    {
      id: 'battery-damaged',
      name: 'Swollen Battery Pack',
      kind: 'battery',
      damaged: true,
      condition: 'Noticeably swollen pack with puncture risk.',
      compatible: ['test-phone'],
    },
    {
      id: 'foreign-screen',
      name: 'Tablet OLED Panel',
      kind: 'screen',
      damaged: false,
      compatible: ['other-tablet'],
    },
  ],
  cases: [
    {
      id: 'test-case-01',
      title: 'Dead on Arrival',
      brief: 'Customer says the phone shut down and will not turn on even when charged.',
      symptoms: ['Does not turn on', 'No LED response'],
      level: 'beginner',
      targetSeconds: 120,
      setup: { battery: 'battery-damaged' },
      spares: ['battery-spare'],
      culprit: 'battery',
      explanation: 'The original battery suffered cell degradation and could not provide sufficient voltage.',
    },
  ],
}

describe('Lab UI Panels (src/ui/lab)', () => {
  beforeEach(() => {
    useProgress.setState({
      xp: 0,
      discovered: { 'test-phone': ['back-cover', 'battery'] },
      cases: {},
      achievements: [],
      outcomes: {},
      lastUnlock: null,
      courses: {},
      daily: {},
      dailyStreak: 0,
    })

    useLab.setState({
      device: testDevice,
      mode: 'repair',
      caseId: 'test-case-01',
      selected: null,
      exploded: false,
      state: {
        slots: {
          'back-cover': 'back-cover',
          battery: 'battery-damaged',
          motherboard: 'motherboard',
        },
        bench: [],
        damaged: ['battery-damaged'],
        powerConnected: true,
        violations: 0,
      },
      repair: {
        startedAt: Date.now() - 30000, // 30s elapsed
        flagged: [],
        done: null,
      },
      run: null,
      log: [
        { id: 1, tone: 'info', text: 'Opened lab in repair mode' },
        { id: 2, tone: 'bad', text: 'Battery disconnected' },
      ],
    })
  })

  describe('CasePanel & CaseResult (CasePanel.tsx)', () => {
    it('renders repair case brief, symptoms, objective, and elapsed/target timer', () => {
      const html = renderToString(React.createElement(CasePanel))

      expect(html).toContain('role="region"')
      expect(html).toContain('aria-label="Repair case brief"')
      expect(html).toMatch(/Case\s*(?:<!-- -->)?\s*test-case-01/)
      expect(html).toContain('Dead on Arrival')
      expect(html).toContain('Customer says the phone shut down')
      expect(html).toContain('Does not turn on')
      expect(html).toContain('No LED response')
      expect(html).toContain('Disconnect the battery before working inside.')
      expect(html).toMatch(/target\s*(?:<!-- -->)?\s*2:00/)
      expect(html).toContain('role="timer"')
      expect(html).toContain('Elapsed time')
    })

    it('adds "over" class to timer when elapsed exceeds targetSeconds', () => {
      useLab.setState({
        repair: {
          startedAt: Date.now() - 150000, // 150s elapsed vs 120s target
          flagged: ['battery'],
          done: null,
        },
      })
      const html = renderToString(React.createElement(CasePanel))
      expect(html).toContain('timer over')
      expect(html).toMatch(/Marked faulty:\s*(?:<!-- -->)?\s*Li-Ion Battery/)
    })

    it('returns null for CasePanel when not in repair mode or no case matches', () => {
      useLab.setState({ mode: 'explore', repair: null })
      const html = renderToString(React.createElement(CasePanel))
      expect(html).toBe('')
    })

    it('returns null for CaseResult when repair is not finished', () => {
      const html = renderToString(React.createElement(CaseResult))
      expect(html).toBe('')
    })

    it('renders accessible modal, score card table, XP, and replay options in CaseResult when done', () => {
      useLab.setState({
        repair: {
          startedAt: Date.now() - 60000,
          flagged: ['battery'],
          done: {
            total: 95,
            diagnosis: 25,
            repair: 25,
            parts: 25,
            time: 20,
            xp: 75,
          },
        },
      })

      const html = renderToString(React.createElement(CaseResult))
      expect(html).toContain('role="dialog"')
      expect(html).toContain('aria-modal="true"')
      expect(html).toContain('aria-labelledby="case-done"')
      expect(html).toContain('aria-label="Repair score breakdown"')
      expect(html).toMatch(/Repaired:\s*(?:<!-- -->)?\s*Dead on Arrival/)
      expect(html).toContain('95')
      expect(html).toContain('<small>/100</small>')
      expect(html).toContain('<th scope="row">Diagnosis</th>')
      expect(html).toContain('<th scope="row">Safe repair</th>')
      expect(html).toContain('<th scope="row">Correct parts</th>')
      expect(html).toContain('<th scope="row">Time</th>')
      expect(html).toContain('+75 XP')
      expect(html).toContain('Replay')
      expect(html).toContain('href="#/repair"')
    })

    it('displays "No new XP" message in CaseResult when score improvement yields 0 XP', () => {
      useLab.setState({
        repair: {
          startedAt: Date.now() - 60000,
          flagged: ['battery'],
          done: {
            total: 80,
            diagnosis: 20,
            repair: 20,
            parts: 20,
            time: 20,
            xp: 0,
          },
        },
      })

      const html = renderToString(React.createElement(CaseResult))
      expect(html).toContain('No new XP. Beat your best score to earn more.')
    })
  })

  describe('Controls (Controls.tsx)', () => {
    describe('Toolbar', () => {
      it('renders Explode, Flip, Reset view, Run device, and Reset device buttons with accessible attributes', () => {
        const html = renderToString(React.createElement(Toolbar))
        expect(html).toContain('role="toolbar"')
        expect(html).toContain('aria-label="Lab controls"')
        expect(html).toContain('aria-pressed="false"')
        expect(html).toContain('aria-label="Explode components 3D view"')
        expect(html).toContain('Explode')
        expect(html).toContain('aria-label="Flip device between front and back views"')
        expect(html).toContain('aria-label="Reset 3D camera to default position"')
        expect(html).toContain('aria-label="Run device diagnostic test"')
        expect(html).toContain('aria-label="Reset device to its starting state"')
      })

      it('reflects exploded=true with Collapse text and aria-pressed="true"', () => {
        useLab.setState({ exploded: true })
        const html = renderToString(React.createElement(Toolbar))
        expect(html).toContain('aria-pressed="true"')
        expect(html).toContain('aria-label="Collapse exploded 3D view"')
        expect(html).toContain('Collapse')
      })

      it('disables Run device button when repair is done', () => {
        useLab.setState({
          repair: {
            startedAt: Date.now() - 50000,
            flagged: ['battery'],
            done: { total: 100, diagnosis: 25, repair: 25, parts: 25, time: 25, xp: 100 },
          },
        })
        const html = renderToString(React.createElement(Toolbar))
        expect(html).toContain('disabled=""')
      })
    })

    describe('Bench', () => {
      it('renders empty workbench hint when no parts are on the bench', () => {
        const html = renderToString(React.createElement(Bench))
        expect(html).toContain('role="region"')
        expect(html).toContain('aria-label="Workbench"')
        expect(html).toMatch(/Workbench\s*<small>0(?:<!-- -->)?\s*parts<\/small>/)
        expect(html).toContain('Removed parts land here.')
      })

      it('renders chips for bench parts and disables chip when no slot is available', () => {
        useLab.setState({
          state: {
            slots: { 'back-cover': 'back-cover', battery: 'battery-damaged', motherboard: 'motherboard' },
            bench: ['battery-spare', 'foreign-screen'],
            damaged: ['battery-damaged'],
            powerConnected: true,
            violations: 0,
          },
        })
        const html = renderToString(React.createElement(Bench))
        expect(html).toMatch(/Workbench\s*<small>2(?:<!-- -->)?\s*parts<\/small>/)
        expect(html).toContain('Replacement Battery 4000mAh')
        expect(html).toContain('Tablet OLED Panel')
        expect(html).toContain('disabled=""')
      })

      it('enables chip when matching slot is empty and applies odd class for incompatible/damaged parts in explore mode', () => {
        useLab.setState({
          mode: 'explore',
          state: {
            slots: { 'back-cover': 'back-cover', battery: null, motherboard: 'motherboard' },
            bench: ['battery-damaged'],
            damaged: ['battery-damaged'],
            powerConnected: false,
            violations: 0,
          },
        })
        const html = renderToString(React.createElement(Bench))
        expect(html).toContain('chip odd')
        expect(html).toContain('Select slot to install Swollen Battery Pack')
      })
    })

    describe('Log', () => {
      it('renders polite aria-live ordered log feed with tones', () => {
        const html = renderToString(React.createElement(Log))
        expect(html).toContain('aria-live="polite"')
        expect(html).toContain('<li class="info">Opened lab in repair mode</li>')
        expect(html).toContain('<li class="bad">Battery disconnected</li>')
      })
    })
  })

  describe('InfoPanel (InfoPanel.tsx)', () => {
    it('renders accessible inspection hint when no component is selected', () => {
      const html = renderToString(React.createElement(InfoPanel))
      expect(html).toContain('role="region"')
      expect(html).toContain('aria-label="Component inspection hint"')
      expect(html).toContain('<h3>Inspect</h3>')
      expect(html).toContain('Click a part on the device, or pick one from the list.')
    })

    it('renders component details, tags, specs table with th scope="row", and actions when selected', () => {
      useLab.setState({ selected: 'battery' })
      const html = renderToString(React.createElement(InfoPanel))

      expect(html).toContain('role="region"')
      expect(html).toContain('aria-label="Component inspection and actions"')
      expect(html).toContain('<h3>Li-Ion Battery</h3>')
      expect(html).toMatch(/Removal:\s*(?:<!-- -->)?medium/)
      expect(html).toContain('Source-checked')
      expect(html).toContain('role="toolbar"')
      expect(html).toContain('aria-label="Component actions"')
      expect(html).toContain('Disconnect battery')
      expect(html).toContain('Mark as faulty')
      expect(html).toContain('aria-label="Li-Ion Battery specifications"')
      expect(html).toContain('<th scope="row">Capacity</th>')
      expect(html).toContain('<td>4000 mAh</td>')
      expect(html).toContain('<th scope="row">Voltage</th>')
      expect(html).toContain('<td>3.85 V</td>')
      expect(html).toMatch(/<b>Held by:<\/b>\s*(?:<!-- -->)?\s*Pull-tab adhesive/)
      expect(html).toMatch(/Connected to:(?:<!-- -->)?\s*<button class="link" aria-label="Inspect connected component Main Logic Board">Main Logic Board<\/button>/)
    })

    it('renders screw count tag for fasteners on components that have screws', () => {
      useLab.setState({ selected: 'motherboard' })
      const html = renderToString(React.createElement(InfoPanel))
      expect(html).toMatch(/4(?:<!-- -->)?\s*screws/)
    })

    it('renders condition alert for reachable damaged part and blocks removal with reason when blocked', () => {
      useLab.setState({
        selected: 'battery',
        state: {
          slots: { 'back-cover': 'back-cover', battery: 'battery-damaged', motherboard: 'motherboard' },
          bench: [],
          damaged: ['battery-damaged'],
          powerConnected: true,
          violations: 0,
        },
      })
      const html = renderToString(React.createElement(InfoPanel))
      expect(html).toContain('Remove first: Back Cover Glass.')
      expect(html).toContain('disabled=""')
    })
  })

  describe('PartsPanel (PartsPanel.tsx)', () => {
    it('renders battery power status with aria-live and connect/disconnect button', () => {
      const html = renderToString(React.createElement(PartsPanel))
      expect(html).toContain('role="region"')
      expect(html).toContain('aria-label="Device components list"')
      expect(html).toContain('aria-live="polite"')
      expect(html).toMatch(/Battery\s*(?:<!-- -->)?\s*connected/)
      expect(html).toContain('Disconnect')
    })

    it('renders discovered component count and sorts outerFirst (layer descending)', () => {
      const html = renderToString(React.createElement(PartsPanel))
      expect(html).toMatch(/2(?:<!-- -->)?\/(?:<!-- -->)?3(?:<!-- -->)? discovered/)
      // Back Cover Glass (layer 3) before Li-Ion Battery (layer 2) before Unknown part (layer 1, undiscovered motherboard)
      const backIdx = html.indexOf('Back Cover Glass')
      const batteryIdx = html.indexOf('Li-Ion Battery')
      const unknownIdx = html.indexOf('Unknown part')

      expect(backIdx).toBeGreaterThan(-1)
      expect(batteryIdx).toBeGreaterThan(backIdx)
      expect(unknownIdx).toBeGreaterThan(batteryIdx)
    })

    it('marks selected component with aria-pressed="true"', () => {
      useLab.setState({ selected: 'back-cover' })
      const html = renderToString(React.createElement(PartsPanel))
      expect(html).toContain('aria-pressed="true"')
      expect(html).toContain('currently selected')
    })
  })

  describe('RunOverlay (RunOverlay.tsx)', () => {
    it('returns null when run is null', () => {
      const html = renderToString(React.createElement(RunOverlay))
      expect(html).toBe('')
    })

    it('renders assertive status overlay with temperature and status lines when run is active', () => {
      useLab.setState({
        run: {
          t0: performance.now() - 500,
          result: {
            outcome: 'boots',
            screenOn: true,
            tempC: 38,
            symptoms: [],
          },
        },
      })
      const html = renderToString(React.createElement(RunOverlay))
      expect(html).toContain('role="status"')
      expect(html).toContain('aria-live="assertive"')
      expect(html).toContain('Device test')
      expect(html).toContain('°C')
      expect(html).toContain('Powering on…')
      expect(html).toContain('aria-label="Close test results"')
    })

    it('renders hot indicator when temperature exceeds 45°C and symptoms upon completion', () => {
      useLab.setState({
        run: {
          t0: performance.now() - 10000, // completed (well past RUN_MS)
          result: {
            outcome: 'thermal-shutdown',
            screenOn: false,
            tempC: 68,
            symptoms: [{ slot: 'battery', outcome: 'thermal-shutdown', text: 'Device shuts down unexpectedly from heat.' }],
          },
        },
      })
      const html = renderToString(React.createElement(RunOverlay))
      expect(html).toContain('temp hot')
      expect(html).toMatch(/68(?:<!-- -->)?\s*°C/)
      expect(html).toContain('Device shuts down unexpectedly from heat.')
      expect(html).toContain('Simulated outcome for learning.')
    })
  })
})
