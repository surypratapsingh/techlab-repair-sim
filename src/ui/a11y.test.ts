import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { linkLabel, pageTitle } from './a11y'

const src = (f: string) => readFileSync(join(__dirname, f), 'utf8')

describe('link names and page titles', () => {
  it('linkLabel keeps the visible verb first and names the target', () => {
    expect(linkLabel('Explore', 'Galaxy S23 Ultra')).toBe('Explore Galaxy S23 Ultra')
    expect(linkLabel('Start', 'A')).not.toBe(linkLabel('Start', 'B'))
  })

  it('pageTitle differs for every main screen and mode', () => {
    const paths = ['/', '/devices', '/devices?sandbox', '/repair', '/progress', '/lab/x/explore', '/lab/x/sandbox', '/lab/x/repair/c1?daily=1']
    const titles = paths.map(pageTitle)
    expect(new Set(titles).size).toBe(paths.length)
    expect(titles.every((t) => t.includes('TechLab'))).toBe(true)
    expect(pageTitle('/lab/x/repair/c1?daily=1')).toBe('Repair mode - TechLab')
  })
})

describe('main screens use them', () => {
  const pages = src('pages.tsx')
  it('every repeated card link carries a unique aria-label', () => {
    // course, Explore, Sandbox, daily, case links
    expect(pages.match(/aria-label=\{linkLabel\(/g)?.length).toBe(5)
  })

  it('App sets document.title from the route', () => {
    const app = src('App.tsx')
    expect(app).toMatch(/document\.title = pageTitle\(path\)/)
  })

  it('lab mode switch is a labelled nav with aria-current, not fake tabs', () => {
    const lab = src('lab/LabPage.tsx')
    expect(lab).toContain('<nav className="seg" aria-label="Mode">')
    expect(lab).toContain("aria-current={m === mode ? 'page' : undefined}")
    expect(lab).not.toContain('role="tab"')
    expect(src('../styles.css')).toContain(".seg a[aria-current='page']")
  })

  it('repair timer has role="timer" so its aria-label is exposed', () => {
    expect(src('lab/CasePanel.tsx')).toMatch(/role="timer"/)
  })
})
