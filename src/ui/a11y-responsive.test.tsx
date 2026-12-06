import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Device, DeviceSummary } from '../engine/types'
import { useLab } from '../store/lab'
import { useProgress } from '../store/progress'
import App from './App'
import * as pages from './pages'
import LabPage from './lab/LabPage'
import { CasePanel, CaseResult } from './lab/CasePanel'
import { CourseGuide } from './lab/CourseGuide'
import { InfoPanel } from './lab/InfoPanel'
import { PartsPanel } from './lab/PartsPanel'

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

const device: Device = JSON.parse(
  readFileSync(join(__dirname, '../../public/data/devices/galaxy-s23-ultra.json'), 'utf8')
)
const indexData: DeviceSummary[] = JSON.parse(
  readFileSync(join(__dirname, '../../public/data/devices/index.json'), 'utf8')
)

describe('Accessibility & responsive layout (R43-3)', () => {
  beforeEach(() => {
    useProgress.getState().reset()
    useLab.setState({
      device: null,
      mode: 'explore',
      caseId: null,
      state: null,
      selected: null,
      exploded: false,
      run: null,
      repair: null,
      log: [],
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('App renders Primary nav, accessible level label, and polite UnlockToast', () => {
    useProgress.setState({ xp: 120, lastUnlock: 'first-open' })
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('<nav aria-label="Primary">')
    expect(html).toContain('aria-label="Level 2, 120 XP"')
    expect(html).toContain('role="status" aria-live="polite"')
    expect(html).toContain('Achievement unlocked:')
  })

  it('LibraryView, CasesView, and ProgressPage render unique card ARIA labels and progressbar semantics', () => {
    useProgress.setState({ xp: 150, courses: { 'phone-battery-safety': 5 } })

    const libHtml = renderToStaticMarkup(<pages.LibraryView data={indexData} mode="explore" />)
    expect(libHtml).toContain(`aria-label="Explore ${device.name}"`)
    expect(libHtml).toContain(`aria-label="Sandbox ${device.name}"`)
    expect(libHtml).toContain('aria-label="Review course: Phone battery safety"')

    const casesHtml = renderToStaticMarkup(<pages.CasesView data={[device]} />)
    expect(casesHtml).toContain(`aria-label="Start ${device.cases[0].title}"`)

    const progHtml = renderToStaticMarkup(<pages.ProgressView error="Offline" />)
    expect(progHtml).toContain('role="progressbar"')
    expect(progHtml).toContain('aria-label="Experience progress"')
    expect(progHtml).toContain('aria-valuetext="150 XP')
    expect(progHtml).toContain('Completed (5/5 steps)')
    expect(progHtml).toContain('role="alert">Offline</p>')
  })

  it('LabPage renders mode nav with aria-current instead of tablist and wraps Toolbar + RunOverlay in stage-top', () => {
    useLab.getState().open(device, 'explore', null)
    vi.spyOn(pages, 'useLoad').mockReturnValue({ data: device })
    const html = renderToStaticMarkup(<LabPage deviceId={device.id} mode="explore" caseId={null} />)
    expect(html).toContain('<nav class="seg" aria-label="Mode">')
    expect(html).toContain('aria-current="page"')
    expect(html).not.toContain('role="tablist"')
    expect(html).toContain('<div class="stage-top"><div class="toolbar"')
  })

  it('Lab panels render region landmarks, table scope="row", timer role, and connected-part labels', () => {
    const k = device.cases[0]
    useLab.getState().open(device, 'repair', k.id)
    const firstComp = device.components.find((c) => c.connectsTo.length > 0 && c.specs && !c.name.includes('&'))!
    useLab.getState().select(firstComp.id)

    const partsHtml = renderToStaticMarkup(<PartsPanel />)
    expect(partsHtml).toContain('role="region" aria-label="Components"')

    const infoHtml = renderToStaticMarkup(<InfoPanel />)
    expect(infoHtml).toContain(`role="region" aria-label="Component details: ${firstComp.name}"`)
    expect(infoHtml).toContain(`aria-label="${firstComp.name} specifications"`)
    expect(infoHtml).toContain('<th scope="row">')
    expect(infoHtml).toContain('aria-label="Inspect connected component ')

    const caseHtml = renderToStaticMarkup(<CasePanel />)
    expect(caseHtml).toContain(`role="region" aria-label="Repair case: ${k.title}"`)
    expect(caseHtml).toContain('role="timer" aria-label="Elapsed repair time"')

    useLab.setState((s) => ({
      repair: s.repair
        ? { ...s.repair, done: { total: 95, diagnosis: 30, repair: 25, parts: 20, time: 20, xp: 100 } }
        : null,
    }))
    const resultHtml = renderToStaticMarkup(<CaseResult />)
    expect(resultHtml).toContain('aria-label="Score breakdown"')
    expect(resultHtml).toContain('<th scope="row">Diagnosis</th>')
  })

  it('CourseGuide renders progressbar ARIA semantics', () => {
    useLab.getState().open(device, 'explore', null)
    useProgress.setState({ courses: { 'phone-battery-safety': 2 } })
    const html = renderToStaticMarkup(<CourseGuide courseId="phone-battery-safety" />)
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-valuenow="2"')
    expect(html).toContain('aria-valuemax="5"')
  })

  it('styles.css prevents 375px clipping/overlap/overflow and enforces 44px touch targets', () => {
    const css = readFileSync(join(__dirname, '../styles.css'), 'utf8').replace(/\r\n/g, '\n')
    expect(css).toContain('.stage-top')
    expect(css).toContain('table-layout: fixed')
    expect(css).toContain('overflow-wrap: anywhere')
    expect(css).toContain(".seg a[aria-current='page']")
    expect(css).toMatch(/@media \(max-width: 600px\)[\s\S]*\.topbar nav[\s\S]*flex-wrap: wrap/)
    expect(css).toMatch(/@media \(pointer: coarse\), \(max-width: 600px\)[\s\S]*min-height: 44px;\s*min-width: 44px;/)
    expect(css).toContain('.card.soon {\n  opacity: 0.8;')
  })
})
