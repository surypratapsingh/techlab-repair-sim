// Small pure helpers for screen-reader text. No React, no DOM.

/** Link name that stays unique in a list of cards: the visible verb first, then what it acts on (WCAG 2.4.4, 2.5.3). */
export const linkLabel = (verb: string, name: string) => `${verb} ${name}`

/** Document title for a hash route (path without the leading "#"), so a screen reader announces each page change. */
export function pageTitle(path: string): string {
  const [route, , mode] = path.split('?')[0].split('/').slice(1)
  const base = 'TechLab'
  if (route === 'devices') return `${path.includes('?sandbox') ? 'Sandbox' : 'Device library'} - ${base}`
  if (route === 'repair') return `Repair cases - ${base}`
  if (route === 'progress') return `Your progress - ${base}`
  if (route === 'lab') return `${mode ? mode[0].toUpperCase() + mode.slice(1) : 'Lab'} mode - ${base}`
  return `${base} - Open, explore, repair, experiment`
}
