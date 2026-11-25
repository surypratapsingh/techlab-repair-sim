import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const renderMock = vi.fn()
const createRootMock = vi.fn(() => ({ render: renderMock }))

vi.mock('react-dom/client', () => ({
  createRoot: createRootMock,
}))

vi.mock('./ui/App', () => ({
  default: function MockApp() {
    return null
  },
}))

vi.mock('./styles.css', () => ({}))

describe('main entry point (src/main.tsx)', () => {
  const originalDocument = globalThis.document

  beforeEach(() => {
    vi.resetModules()
    renderMock.mockClear()
    createRootMock.mockClear()
  })

  afterEach(() => {
    globalThis.document = originalDocument
  })

  it('auto-mounts App inside StrictMode when #root element exists', async () => {
    const rootEl = { id: 'root' } as unknown as Element
    globalThis.document = {
      getElementById: vi.fn((id: string) => (id === 'root' ? rootEl : null)),
    } as unknown as Document

    await import('./main')

    expect(createRootMock).toHaveBeenCalledTimes(1)
    expect(createRootMock).toHaveBeenCalledWith(rootEl)
    expect(renderMock).toHaveBeenCalledTimes(1)
    const rendered = renderMock.mock.calls[0][0]
    expect(rendered.type).toBe(StrictMode)
  })

  it('returns false without throwing when #root is missing or null', async () => {
    globalThis.document = {
      getElementById: vi.fn(() => null),
    } as unknown as Document

    const { mountApp } = await import('./main')
    expect(createRootMock).not.toHaveBeenCalled()
    expect(mountApp(null)).toBe(false)
    expect(createRootMock).not.toHaveBeenCalled()
  })

  it('mounts cleanly when passed an explicit root element', async () => {
    globalThis.document = {
      getElementById: vi.fn(() => null),
    } as unknown as Document

    const { mountApp } = await import('./main')
    const customRoot = { id: 'custom' } as unknown as Element
    expect(mountApp(customRoot)).toBe(true)
    expect(createRootMock).toHaveBeenCalledWith(customRoot)
    expect(renderMock).toHaveBeenCalledTimes(1)
  })
})
