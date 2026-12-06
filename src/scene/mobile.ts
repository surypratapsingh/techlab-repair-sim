export interface ViewportEnv {
  innerWidth: number
  maxTouchPoints?: number
}

/**
 * Mobile / tablet touch tier: viewport < 768 px, or touch device below 1024 px.
 * Touch laptops >= 1024 px stay on the desktop rendering tier.
 */
export function isMobileDevice(
  win: ViewportEnv | undefined = typeof window !== 'undefined' ? window : undefined,
  nav: { maxTouchPoints?: number } | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
): boolean {
  if (!win) return false
  const width = win.innerWidth
  const touch = win.maxTouchPoints ?? nav?.maxTouchPoints ?? 0
  return width < 768 || (touch > 0 && width < 1024)
}

/** Cap DPR on mobile devices to avoid 3x-4x fillrate overhead while keeping desktop crisp. */
export function sceneDpr(mobile: boolean): [number, number] {
  return mobile ? [1, 1.5] : [1, 2]
}

/** Reduce cylinder radial segments on mobile from 32 to 18. */
export function cylinderSegments(mobile: boolean): number {
  return mobile ? 18 : 32
}

/** Scale particle counts down on mobile GPUs while keeping at least 1 particle. */
export function sparkleCount(desktopCount: number, mobile: boolean): number {
  return mobile ? Math.max(1, Math.round(desktopCount * 0.45)) : desktopCount
}
