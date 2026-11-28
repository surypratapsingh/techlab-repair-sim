import { Component, type ReactNode, useEffect } from 'react'
import { loadDevice } from '../../data'
import LabScene from '../../scene/LabScene'
import { type Mode, useLab } from '../../store/lab'
import { useLoad } from '../pages'
import { CasePanel, CaseResult } from './CasePanel'
import { CourseGuide } from './CourseGuide'
import { Bench, Log, Toolbar } from './Controls'
import { InfoPanel } from './InfoPanel'
import { handleLabKeyDown } from './keyboard'
import { PartsPanel } from './PartsPanel'
import { RunOverlay } from './RunOverlay'

const MODES: [Mode, string][] = [
  ['explore', 'Explore'],
  ['sandbox', 'Sandbox'],
]

// ─── WebGL error boundary ─────────────────────────────────────────────────────

/** Returns false if WebGL is completely unavailable (old GPU, browser flag, etc.). */
export function hasWebGL(): boolean {
  try {
    if (typeof document === 'undefined') return false
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl'))
  } catch {
    return false
  }
}

export interface BoundaryState { error: boolean }

/** Catches render errors from LabScene / the R3F Canvas and shows a fallback. */
export class SceneBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: false }
  static getDerivedStateFromError(): BoundaryState { return { error: true } }
  render() {
    if (this.state.error) return <SceneFallback reason="The 3D view encountered an error." />
    return this.props.children
  }
}

export function SceneFallback({ reason }: { reason: string }) {
  return (
    <div className="scene-fallback" role="status" aria-live="polite">
      <p>⚠ {reason}</p>
      <p className="muted">All actions are still available in the panels on the left and right.</p>
    </div>
  )
}

/** Wraps LabScene: checks WebGL first, then catches runtime errors. */
export function SafeScene({ device }: { device: import('../../engine/types').Device }) {
  if (!hasWebGL()) return <SceneFallback reason="WebGL is not available in this browser." />
  return (
    <SceneBoundary>
      <LabScene device={device} />
    </SceneBoundary>
  )
}

// ─── Lab page ─────────────────────────────────────────────────────────────────

export default function LabPage({ deviceId, mode, caseId }: { deviceId: string; mode: Mode; caseId: string | null }) {
  const { data: device, error } = useLoad(() => loadDevice(deviceId), [deviceId])
  const ready = useLab((s) => s.device === device && !!device)
  const courseId = typeof location !== 'undefined'
    ? new URLSearchParams(location.hash.split('?')[1] ?? '').get('course')
    : null
  useEffect(() => {
    if (!device) return
    if (mode === 'repair' && !device.cases.some((k) => k.id === caseId)) return
    useLab.getState().open(device, mode, caseId)
  }, [device, mode, caseId])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      handleLabKeyDown(e)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (error) {
    return (
      <main className="page" role="alert">
        <p className="error">{error}</p>
        <p className="cta">
          <a className="btn" href="#/devices">Back to devices</a>
        </p>
      </main>
    )
  }
  if (!device) {
    return (
      <main className="page" role="status" aria-live="polite">
        <p className="loading">Loading device…</p>
      </main>
    )
  }
  if (mode === 'repair' && !device.cases.some((k) => k.id === caseId)) {
    return (
      <main className="page" role="alert">
        <p className="error">Unknown repair case.</p>
        <p className="cta">
          <a className="btn" href="#/repair">Back to cases</a>
        </p>
      </main>
    )
  }
  if (!ready) return null

  return (
    <main className="lab">
      <div className="lab-head">
        <h2>{device.name}</h2>
        {mode === 'repair' ? (
          <span className="tag">Repair mode</span>
        ) : (
          <div className="seg" role="tablist" aria-label="Mode">
            {MODES.map(([m, label]) => (
              <a key={m} role="tab" aria-selected={m === mode} href={`#/lab/${device.id}/${m}`}>
                {label}
              </a>
            ))}
          </div>
        )}
        {device.verification.status === 'draft' && (
          <span className="tag warn" title={device.verification.notes}>
            Draft data
          </span>
        )}
      </div>
      <aside className="left">
        {mode === 'repair' && <CasePanel />}
        {mode === 'explore' && courseId && <CourseGuide courseId={courseId} />}
        <PartsPanel />
      </aside>
      <section className="stage" aria-label="3D device view. Use the parts list for keyboard access.">
        <SafeScene device={device} />
        <Toolbar />
        <RunOverlay />
        <Log />
      </section>
      <aside className="right">
        <InfoPanel />
        <Bench />
      </aside>
      <div className="keyboard-hints" role="region" aria-label="Keyboard repair shortcuts">
        <span>Keyboard shortcuts:</span>
        <span><kbd>[</kbd> / <kbd>]</kbd> Select part</span>
        <span><kbd>R</kbd> Remove</span>
        <span><kbd>I</kbd> Install spare</span>
        <span><kbd>B</kbd> Battery power</span>
        {mode === 'repair' && <span><kbd>M</kbd> Mark faulty</span>}
        <span><kbd>T</kbd> Test run</span>
        <span><kbd>Esc</kbd> Deselect</span>
      </div>
      <CaseResult />
    </main>
  )
}

