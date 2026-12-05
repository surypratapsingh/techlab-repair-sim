import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isSoundEnabled, playSound, setSoundEnabled, subscribeSound, toggleSound } from './sound'

const store: Record<string, string> = {}
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => {
    store[k] = v
  },
  removeItem: (k: string) => {
    delete store[k]
  },
  clear: () => {
    Object.keys(store).forEach((k) => delete store[k])
  },
})

describe('sound synthesizer', () => {
  beforeEach(() => {
    localStorage.clear()
    setSoundEnabled(false)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    // Re-stub localStorage for next tests
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v
      },
      removeItem: (k: string) => {
        delete store[k]
      },
      clear: () => {
        Object.keys(store).forEach((k) => delete store[k])
      },
    })
  })

  it('defaults to muted (opt-in)', () => {
    expect(isSoundEnabled()).toBe(false)
  })

  it('toggles sound and updates subscribers', () => {
    let notified = false
    const unsub = subscribeSound((val) => {
      notified = val
    })

    const newState = toggleSound()
    expect(newState).toBe(true)
    expect(isSoundEnabled()).toBe(true)
    expect(notified).toBe(true)

    toggleSound()
    expect(isSoundEnabled()).toBe(false)
    expect(notified).toBe(false)

    unsub()
  })

  it('persists sound state in localStorage', () => {
    setSoundEnabled(true)
    expect(localStorage.getItem('techlab-sound')).toBe('true')

    setSoundEnabled(false)
    expect(localStorage.getItem('techlab-sound')).toBe('false')
  })

  it('handles playSound safely when muted', () => {
    setSoundEnabled(false)
    // Should not throw
    expect(() => {
      playSound('click')
      playSound('screw')
      playSound('boot')
    }).not.toThrow()
  })

  it('handles playSound safely when AudioContext is unavailable', () => {
    setSoundEnabled(true)
    vi.stubGlobal('window', {})

    expect(() => {
      playSound('click')
      playSound('boot')
    }).not.toThrow()
  })

  it('calls AudioContext nodes when sound is enabled', () => {
    setSoundEnabled(true)

    const mockStart = vi.fn()
    const mockStop = vi.fn()
    const mockConnect = vi.fn()
    const mockSetValue = vi.fn()
    const mockRamp = vi.fn()

    const mockOscillator = {
      type: 'sine',
      frequency: {
        setValueAtTime: mockSetValue,
        exponentialRampToValueAtTime: mockRamp,
      },
      connect: mockConnect,
      start: mockStart,
      stop: mockStop,
    }

    const mockGain = {
      gain: {
        setValueAtTime: mockSetValue,
        exponentialRampToValueAtTime: mockRamp,
        linearRampToValueAtTime: mockRamp,
      },
      connect: mockConnect,
    }

    class MockAudioContext {
      currentTime = 10
      destination = {}
      state = 'running'
      sampleRate = 44100
      createOscillator() {
        return mockOscillator
      }
      createGain() {
        return mockGain
      }
      createBuffer() {
        return {
          getChannelData: () => new Float32Array(100),
        }
      }
      createBufferSource() {
        return {
          buffer: null,
          connect: mockConnect,
          start: mockStart,
          stop: mockStop,
        }
      }
      createBiquadFilter() {
        return {
          type: 'bandpass',
          frequency: { setValueAtTime: mockSetValue },
          Q: { setValueAtTime: mockSetValue },
          connect: mockConnect,
        }
      }
    }

    vi.stubGlobal('window', {
      AudioContext: MockAudioContext,
    })

    playSound('click')
    expect(mockStart).toHaveBeenCalled()
    expect(mockStop).toHaveBeenCalled()

    playSound('screw')
    playSound('install')
    playSound('remove')
    playSound('boot')
    playSound('short-circuit')
    playSound('thermal-shutdown')
    playSound('achievement')
  })

  it('swallows rejected resume() on suspended AudioContext and floors short-circuit bufferSize', async () => {
    vi.resetModules()
    const createBuffer = vi.fn((_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }))
    let resumeCalls = 0
    const resume = () => {
      resumeCalls += 1
      return Promise.reject(new Error('Autoplay blocked'))
    }

    class SuspendedCtx {
      currentTime = 0
      destination = {}
      state = 'suspended'
      sampleRate = 44101
      resume = resume
      createOscillator() {
        return { type: 'sine', frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
      }
      createGain() {
        return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn() }
      }
      createBuffer = createBuffer
      createBufferSource() {
        return { buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
      }
      createBiquadFilter() {
        return { type: 'bandpass', frequency: { setValueAtTime: vi.fn() }, Q: { setValueAtTime: vi.fn() }, connect: vi.fn() }
      }
    }

    vi.stubGlobal('window', { AudioContext: SuspendedCtx })
    const rejections: unknown[] = []
    const onUnhandled = (reason: unknown) => {
      rejections.push(reason)
    }
    process.on('unhandledRejection', onUnhandled)
    try {
      const mod = await import('./sound')
      mod.setSoundEnabled(true)
      mod.playSound('short-circuit')
      await new Promise((resolve) => setTimeout(resolve, 20))

      expect(resumeCalls).toBe(1)
      expect(rejections).toEqual([])
      expect(createBuffer).toHaveBeenCalledWith(1, Math.floor(44101 * 0.22), 44101)
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })
})
