// V1-04: how the appliance preview moves on the screen. Presentation only:
// everything that is checked, counted or planned reads the bite and the free
// area that were chosen, never one that is passed on the way there.

// The inspector and the picture beside it. styles.css slides the inspector for
// the same time along the same curve.
export const INSPECTOR_MS = 240;
export const BITE_MS = 460; // the whole opening; less for a part of it

// Slow at both ends; cubic-bezier(1/3, 0, 2/3, 1) in CSS.
export const eased = (share: number) => share * share * (3 - 2 * share);
export const between = (from: number, to: number, share: number) => from + (to - from) * share;
export const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// How much of the opening is drawn, 0 the original bite and 1 the whole of it.
export type Swing = {
  at: number;
  from: number;
  to: number;
  share: number; // eased, of this movement
  started: number | null; // null until the frame after it was asked for
};
export const swingAt = (at: number): Swing => ({ at, from: at, to: at, share: 1, started: null });

// One frame of it. A change of mind sets off from what is drawn. The clock
// starts a frame late, so planning the new bite never swallows the movement.
export function swingOn(swing: Swing, to: number, now: number, still: boolean): Swing {
  if (still) return swing.at === to && swing.to === to ? swing : swingAt(to);
  if (swing.to !== to) return { at: swing.at, from: swing.at, to, share: 0, started: null };
  if (swing.share === 1) return swing;
  if (swing.started === null) return { ...swing, started: now };
  const length = BITE_MS * Math.max(0.4, Math.abs(to - swing.from));
  const passed = (now - swing.started) / length;
  if (passed >= 1) return swingAt(to);
  const share = eased(Math.max(0, passed));
  return { ...swing, share, at: between(swing.from, to, share) };
}
