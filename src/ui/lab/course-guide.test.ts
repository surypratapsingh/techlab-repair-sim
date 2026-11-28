import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CourseGuide } from './CourseGuide'
import { useLab } from '../../store/lab'
import { useProgress } from '../../store/progress'
import type { Device } from '../../engine/types'

vi.mock('../../store/lab', () => {
  let mockLabState: any = {
    device: null,
    state: null,
    selected: null,
  }
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockLabState) : mockLabState)
  hook.getState = () => mockLabState
  hook.setState = (patch: any) => {
    mockLabState = { ...mockLabState, ...patch }
  }
  return { useLab: hook }
})

vi.mock('../../store/progress', () => {
  let mockState: any = {
    xp: 0,
    discovered: {},
    cases: {},
    achievements: [],
    outcomes: {},
    lastUnlock: null,
    courses: {},
    daily: {},
    dailyStreak: 0,
    advanceCourse: vi.fn(),
    resetCourse: vi.fn(),
  }
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockState) : mockState)
  hook.getState = () => mockState
  hook.setState = (patch: any) => {
    mockState = { ...mockState, ...patch }
  }
  return { useProgress: hook }
})

describe('CourseGuide UI and accessibility (CourseGuide.tsx)', () => {
  const guidePath = join(__dirname, 'CourseGuide.tsx')
  const guideSource = readFileSync(guidePath, 'utf8')

  const dummyDevice = {
    id: 'galaxy-s23-ultra',
    name: 'Samsung Galaxy S23 Ultra',
    category: 'phone',
    dimensionsMm: [163.4, 78.1, 8.9],
    verification: { status: 'verified', sources: [], notes: '' },
    components: [],
    spares: [],
    cases: [],
  } as unknown as Device

  beforeEach(() => {
    useProgress.setState({
      xp: 0,
      discovered: {},
      cases: {},
      achievements: [],
      outcomes: {},
      lastUnlock: null,
      courses: {},
      daily: {},
      dailyStreak: 0,
    })
    useLab.setState({
      device: dummyDevice,
      state: {
        slots: {},
        bench: [],
        damaged: [],
        powerConnected: true,
        violations: 0,
      },
      selected: null,
    })
  })

  it('renders nothing when an unknown courseId is provided', () => {
    const html = renderToString(React.createElement(CourseGuide, { courseId: 'non-existent-course' }))
    expect(html).toBe('')
  })

  it('renders a switch-device prompt when open device does not match course deviceId', () => {
    useLab.setState({
      device: { ...dummyDevice, id: 'iphone-12', name: 'iPhone 12' },
    })
    const html = renderToString(React.createElement(CourseGuide, { courseId: 'phone-battery-safety' }))
    expect(html).toContain('Wrong device')
    expect(html).toContain('Switch to course device')
    expect(html).toContain('href="#/lab/galaxy-s23-ultra/explore?course=phone-battery-safety"')
    expect(html).not.toContain('Inspect the battery')
  })

  it('renders step 0 with role="progressbar" and accessible value attributes', () => {
    const html = renderToString(React.createElement(CourseGuide, { courseId: 'phone-battery-safety' }))
    expect(html).toContain('Course: Phone battery safety')
    expect(html).toContain('Step 1 of 5')
    expect(html).toContain('Inspect the battery')
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-valuenow="0"')
    expect(html).toContain('aria-valuemin="0"')
    expect(html).toContain('aria-valuemax="5"')
    expect(html).toContain('aria-valuetext="Step 0 of 5"')
    expect(html).toContain('style="width:0%"')
  })

  it('renders intermediate step progress and percentage width correctly', () => {
    useProgress.setState({
      courses: { 'phone-battery-safety': 2 },
    })
    const html = renderToString(React.createElement(CourseGuide, { courseId: 'phone-battery-safety' }))
    expect(html).toContain('Step 3 of 5')
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-valuenow="2"')
    expect(html).toContain('aria-valuetext="Step 2 of 5"')
    expect(html).toContain('style="width:40%"')
  })

  it('renders completed course state with congratulations and accessible actions', () => {
    useProgress.setState({
      courses: { 'phone-battery-safety': 5 },
    })
    const html = renderToString(React.createElement(CourseGuide, { courseId: 'phone-battery-safety' }))
    expect(html).toContain('Completed')
    expect(html).toContain('🎉 Course complete! (+50 XP)')
    expect(html).toContain('Practice this course again')
    expect(html).toContain('Exit course and return to explore mode')
    expect(html).toContain('href="#/lab/galaxy-s23-ultra/explore"')
  })

  it('statically declares progressbar ARIA semantics in source code', () => {
    expect(guideSource).toContain('role="progressbar"')
    expect(guideSource).toContain('aria-valuenow={completedSteps}')
    expect(guideSource).toContain('aria-valuemin={0}')
    expect(guideSource).toContain('aria-valuemax={course.steps.length}')
    expect(guideSource).toContain('aria-valuetext={`Step ${completedSteps} of ${course.steps.length}`}')
  })
})
