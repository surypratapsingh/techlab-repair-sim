import { afterEach, describe, expect, it, vi } from 'vitest'

const renderSpy = vi.fn()
const createRootSpy = vi.fn(() => ({ render: renderSpy }))

vi.mock('react-dom/client', () => ({
  createRoot: createRootSpy,
}))

vi.mock('./styles.css', () => ({}))

describe('main entry mountApp (R43-7)', () => {
  afterEach(() => {
    renderSpy.mockClear()
    createRootSpy.mockClear()
  })

  it('returns false and skips mounting when #root element is null', async () => {
    const { mountApp } = await import('./main')
    expect(mountApp(null)).toBe(false)
    expect(createRootSpy).not.toHaveBeenCalled()
  })

  it('mounts App when given a valid root element', async () => {
    const { mountApp } = await import('./main')
    const el = {} as HTMLElement
    expect(mountApp(el)).toBe(true)
    expect(createRootSpy).toHaveBeenCalledWith(el)
    expect(renderSpy).toHaveBeenCalledTimes(1)
  })
})
