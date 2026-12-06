import { describe, expect, it } from 'vitest'
import { errorMessage, loadState } from './pages'

describe('useLoad error resilience (R43-7)', () => {
  it('extracts messages from Error, string, and non-Error rejections', () => {
    expect(errorMessage(new Error('network timeout'))).toBe('network timeout')
    expect(errorMessage('server unavailable')).toBe('server unavailable')
    expect(errorMessage({ code: 503 })).toBe('Failed to load data.')
    expect(errorMessage(null)).toBe('Failed to load data.')
  })

  it('loadState resolves data on success and error string on any rejection', async () => {
    await expect(loadState(Promise.resolve([1, 2]))).resolves.toEqual({ data: [1, 2] })
    await expect(loadState(Promise.reject('offline'))).resolves.toEqual({ error: 'offline' })
    await expect(loadState(Promise.reject(42))).resolves.toEqual({ error: 'Failed to load data.' })
  })
})
