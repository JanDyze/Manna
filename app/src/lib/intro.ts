// The logo's entrance when the app opens (App.tsx's Intro): how long it lasts, and how long is left of it, so
// something said on opening (a new badge) waits until it can be seen.

export const INTRO_MS = 2200
/** the fade at its end */
export const INTRO_FADE_MS = 400

/** ms until the intro has gone: 0 once it has, or straight away for reduced motion. */
export function introLeft(): number {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  return Math.max(0, INTRO_MS + INTRO_FADE_MS + 150 - performance.now())
}
