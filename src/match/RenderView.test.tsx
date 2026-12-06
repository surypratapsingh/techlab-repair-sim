import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import RenderView, { VIEWS, clearRefCache, loadRef } from './RenderView'

describe('RenderView error handling and ref cache (R43-7)', () => {
  afterEach(() => {
    clearRefCache()
    vi.unstubAllGlobals()
  })

  it('exposes all six orthogonal views', () => {
    expect(Object.keys(VIEWS)).toEqual(['back', 'front', 'left', 'right', 'top', 'bottom'])
  })

  it('evicts failed reference image fetches so retries can succeed', async () => {
    const fakeImg = { width: 2, height: 2, data: new Uint8ClampedArray(16) }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, blob: async () => ({}) })

    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('createImageBitmap', async () => ({ width: 2, height: 2 }))
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 2,
        height: 2,
        getContext: () => ({
          drawImage: () => {},
          getImageData: () => fakeImg,
        }),
      }),
    })

    await expect(loadRef('/refs/test.png')).rejects.toThrow('HTTP 503')
    await expect(loadRef('/refs/test.png')).resolves.toEqual(fakeImg)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('renders RenderView heading and includes loadError alert handling', () => {
    const html = renderToStaticMarkup(<RenderView deviceId="galaxy-s23-ultra" />)
    expect(html).toContain('Match render (dev only): galaxy-s23-ultra')
    const src = readFileSync(join(__dirname, 'RenderView.tsx'), 'utf8')
    expect(src).toContain('role="alert"')
    expect(src).toContain('setLoadError')
  })
})
