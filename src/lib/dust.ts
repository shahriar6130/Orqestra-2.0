// The maths behind the interview's dust ring. Pure functions so the look can be tested without a canvas.
export type DustState = "idle" | "speaking" | "listening" | "thinking";

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Pastel stops the dust drifts through: pink, lavender, sky, peach. */
export const DUST_STOPS: readonly (readonly [number, number, number])[] = [[255, 183, 211], [185, 164, 255], [143, 194, 255], [255, 210, 168]];

/** A colour for a position around the ring; `turn` runs 0..1 and wraps, so 0 and 1 are the same colour. */
export function dustColor(turn: number): [number, number, number] {
  const x = (((turn % 1) + 1) % 1) * DUST_STOPS.length;
  const i = Math.floor(x);
  const a = DUST_STOPS[i % DUST_STOPS.length];
  const b = DUST_STOPS[(i + 1) % DUST_STOPS.length];
  const f = x - i;
  return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
}

/** A stand-in loudness (0..1) for a voice we cannot measure, such as the browser's own: syllable pulses inside phrases with pauses. */
export function speechEnvelope(t: number): number {
  const syllable = Math.abs(Math.sin(t * 5.1)) * (0.55 + 0.45 * Math.sin(t * 1.7 + 1.3));
  const phrase = 0.55 + 0.45 * Math.sin(t * 0.8);
  const pause = Math.sin(t * 0.37 + 2) > 0.82 ? 0.15 : 1;
  return clamp01(syllable * phrase * pause * 1.25);
}

/** How far the ring should be deformed (`amp`) and how fast it turns (`spin`, radians per second) for a state. `level` is a real 0..1 loudness, or null when unknown. */
export function dustTarget(state: DustState, level: number | null, t: number): { amp: number; spin: number } {
  switch (state) {
    case "speaking": return { amp: 0.03 + 0.2 * (level === null ? speechEnvelope(t) : clamp01(level)), spin: 0.14 };
    case "listening": return { amp: 0.03 + 0.28 * clamp01(level ?? 0), spin: 0.09 };
    case "thinking": return { amp: 0.04 + 0.015 * Math.sin(t * 2.2), spin: 0.6 };
    default: return { amp: 0.014, spin: 0.04 };
  }
}

/**
 * Radius of one dust grain, as a multiple of the resting ring radius. `rho` is the grain's own offset from the ring,
 * `loose` (0..1) how easily it is thrown outward, and `phase` keeps neighbours from moving in step.
 * A few low waves bend the whole ring; loose grains also scatter outward as the ring gets louder.
 */
export function dustRadius(angle: number, t: number, amp: number, phase: number, loose: number, rho: number): number {
  const wave = 0.55 * Math.sin(3 * angle + t * 1.7 + 0.4) + 0.3 * Math.sin(5 * angle - t * 2.3 + 1.9) + 0.25 * Math.sin(2 * angle + t * 0.9 + 3.1);
  const scatter = loose * amp * 1.8 * (0.5 + 0.5 * Math.sin(phase + t * 3.1));
  return 1 + rho + amp * wave + scatter;
}
