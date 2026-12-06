import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Device } from '../../engine/types'

const mockAdvanceCourse = vi.fn()
const mockResetCourse = vi.fn()

const mockLabState = {
  device: null as Device | null,
  state: null as {
    slots: Record<string, string | null>
    bench: string[]
    damaged: string[]
    powerConnected: boolean
    violations: number
  } | null,
  selected: null as string | null,
}

const mockProgressState = {
  courses: {} as Record<string, number>,
  advanceCourse: mockAdvanceCourse,
  resetCourse: mockResetCourse,
}

vi.mock('../../store/lab', () => ({
  useLab: (sel?: (s: typeof mockLabState) => unknown) => (sel ? sel(mockLabState) : mockLabState),
}))

vi.mock('../../store/progress', () => ({
  useProgress: (sel?: (s: typeof mockProgressState) => unknown) => (sel ? sel(mockProgressState) : mockProgressState),
}))

import { CourseGuide } from './CourseGuide'

const s23Device = {
  id: 'galaxy-s23-ultra',
  name: 'Galaxy S23 Ultra',
} as Device

describe('CourseGuide (src/ui/lab/CourseGuide.tsx)', () => {
  beforeEach(() => {
    mockAdvanceCourse.mockClear()
    mockResetCourse.mockClear()
    mockProgressState.courses = {}
    mockLabState.device = s23Device
    mockLabState.state = {
      slots: { 'back-cover': 'back-cover', 'coil-speaker': 'coil-speaker', battery: 'battery' },
      bench: [],
      damaged: [],
      powerConnected: true,
      violations: 0,
    }
    mockLabState.selected = null
  })

  it('returns empty markup for unknown course ids', () => {
    expect(renderToStaticMarkup(<CourseGuide courseId="unknown-course" />)).toBe('')
  })

  it('renders current step instructions and progress bar percentage', () => {
    const step0Html = renderToStaticMarkup(<CourseGuide courseId="phone-battery-safety" />)
    expect(step0Html).toContain('role="region"')
    expect(step0Html).toContain('aria-label="Course: Phone battery safety"')
    expect(step0Html).toContain('Step 1 of 5')
    expect(step0Html).toContain('Inspect the battery')
    expect(step0Html).toContain('style="width:0%"')

    mockProgressState.courses = { 'phone-battery-safety': 2 }
    const step2Html = renderToStaticMarkup(<CourseGuide courseId="phone-battery-safety" />)
    expect(step2Html).toContain('Step 3 of 5')
    expect(step2Html).toContain('Remove the wireless coil assembly')
    expect(step2Html).toContain('style="width:40%"')
  })

  it('renders completed state with +50 XP message, Practice again, and Exit course link', () => {
    mockProgressState.courses = { 'phone-battery-safety': 5 }
    const doneHtml = renderToStaticMarkup(<CourseGuide courseId="phone-battery-safety" />)
    expect(doneHtml).toContain('Completed')
    expect(doneHtml).toContain('Course complete! (+50 XP)')
    expect(doneHtml).toContain('Practice again')
    expect(doneHtml).toContain('href="#/lab/galaxy-s23-ultra/explore"')
  })

  it('falls back to galaxy-s23-ultra exit href when device is null', () => {
    mockLabState.device = null
    mockProgressState.courses = { 'phone-battery-safety': 5 }
    const doneHtml = renderToStaticMarkup(<CourseGuide courseId="phone-battery-safety" />)
    expect(doneHtml).toContain('href="#/lab/galaxy-s23-ultra/explore"')
  })
})
