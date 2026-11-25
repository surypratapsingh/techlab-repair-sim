// Progress store rules not covered by progress.test.ts: outcomes XP, daily streak, course reset, save migration, persistence.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getLocalDateString } from '../game/daily'
import { XP } from '../game/game'
import { useProgress } from './progress'

// Hoisted so window.localStorage exists when the store is created; zustand reads it through `window` and
// silently skips persist (no save, no migrate) when it is missing, as in plain Node.
vi.hoisted(() => {
  const store: Record<string, string> = {}
  const localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v },
    removeItem: (k: string) => { delete store[k] },
  }
  vi.stubGlobal('window', { localStorage })
  vi.stubGlobal('localStorage', localStorage)
})

beforeEach(() => useProgress.getState().reset())
const st = () => useProgress.getState()

describe('seeOutcome', () => {
  it('pays once per outcome per device', () => {
    st().seeOutcome('d1', 'boots')
    st().seeOutcome('d1', 'boots')
    expect(st().xp).toBe(XP.newOutcome)
    st().seeOutcome('d1', 'no-power')
    st().seeOutcome('d2', 'boots')
    expect(st().xp).toBe(XP.newOutcome * 3)
    expect(st().outcomes).toEqual({ d1: ['boots', 'no-power'], d2: ['boots'] })
  })
})

describe('recordDaily', () => {
  it('keeps the best score per day and counts consecutive days', () => {
    st().recordDaily('2026-03-01', 40)
    st().recordDaily('2026-03-01', 25)
    expect(st().daily['2026-03-01']).toBe(40)
    st().recordDaily('2026-03-01', 90)
    expect(st().daily['2026-03-01']).toBe(90)
    expect(st().dailyStreak).toBe(1)
    st().recordDaily('2026-03-02', 10)
    st().recordDaily('2026-03-03', 10)
    expect(st().dailyStreak).toBe(3)
  })

  it('a missed day restarts the streak', () => {
    st().recordDaily('2026-03-01', 10)
    st().recordDaily('2026-03-02', 10)
    st().recordDaily('2026-03-05', 10)
    expect(st().dailyStreak).toBe(1)
  })
})

describe('courses', () => {
  it('never moves progress backwards and pays the bonus once', () => {
    st().advanceCourse('k', 5)
    st().advanceCourse('k', 3)
    expect(st().courses.k).toBe(5)
    st().advanceCourse('k', 6)
    expect(st().xp).toBe(50)
    expect(st().courses.k).toBe(6)
  })

  it('a first jump straight past 5 steps still pays the bonus', () => {
    st().advanceCourse('k', 7)
    expect(st().xp).toBe(50)
  })

  it('resetCourse clears one course and keeps the others and XP', () => {
    st().advanceCourse('a', 5)
    st().advanceCourse('b', 2)
    st().resetCourse('a')
    expect(st().courses).toEqual({ b: 2 })
    expect(st().xp).toBe(50)
    st().resetCourse('missing')
    expect(st().courses).toEqual({ b: 2 })
  })
})

describe('reset and persistence', () => {
  it('reset wipes everything including the toast', () => {
    st().discover('d', 'c')
    st().unlock('first-open')
    st().recordDaily('2026-03-01', 5)
    st().reset()
    expect(st()).toMatchObject({ xp: 0, discovered: {}, achievements: [], lastUnlock: null, daily: {}, dailyStreak: 0, courses: {}, cases: {}, outcomes: {} })
  })

  it('does not persist the one-off unlock toast', () => {
    const { partialize } = useProgress.persist.getOptions()
    st().unlock('first-open')
    const saved = partialize!(st()) as Record<string, unknown>
    expect('lastUnlock' in saved).toBe(false)
    expect(saved.achievements).toEqual(['first-open'])
    // and the real save in localStorage matches
    const raw = JSON.parse(localStorage.getItem('techlab-progress')!)
    expect(raw.version).toBe(3)
    expect(raw.state.achievements).toEqual(['first-open'])
    expect('lastUnlock' in raw.state).toBe(false)
  })

  it('migrates old saves: adds daily, a computed streak, and courses', () => {
    const { migrate, version } = useProgress.persist.getOptions()
    expect(version).toBe(3)
    const v1 = migrate!({ xp: 120, discovered: {} }, 1) as Record<string, unknown>
    expect(v1).toMatchObject({ xp: 120, daily: {}, dailyStreak: 0, courses: {} })
    const today = getLocalDateString()
    const withDaily = migrate!({ xp: 1, daily: { [today]: 20 } }, 1) as Record<string, unknown>
    expect(withDaily.dailyStreak).toBe(1) // streak computed from the old daily history
    const v2 = migrate!({ xp: 5, daily: { '2000-01-01': 10 }, dailyStreak: 4 }, 2) as Record<string, unknown>
    expect(v2.courses).toEqual({})
    expect(v2.dailyStreak).toBe(4)
    const v3 = migrate!({ xp: 5, courses: { k: 2 } }, 3) as Record<string, unknown>
    expect(v3.courses).toEqual({ k: 2 })
  })
})
