// A damped spring for small interface motions (a card's lean, lift and press; a plate being picked up).
//
// Each value in `cur` is pulled toward its target in `to` and slowed by friction, for `dt` seconds of real time, in
// steps of at most 8 ms. The same motion therefore plays out on a 30 Hz phone, a 60 Hz laptop and a 144 Hz monitor,
// where easing a fixed share of the way each frame ran 2.4 times faster at 144 Hz than at 60. `feel[k]` sets a key's
// stiffness `w` (radians a second) and damping `z`: 1 arrives without overshoot, lower values overshoot a little and
// settle back, which reads as give. A value that has arrived is snapped to its target. Returns true while anything is
// still moving.
export function spring(cur, vel, to, dt, feel) {
  let n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  while (n--) {
    for (const k in to) {
      const { w, z } = feel[k];
      vel[k] += (w * w * (to[k] - cur[k]) - 2 * z * w * vel[k]) * h;
      cur[k] += vel[k] * h;
    }
  }
  let moving = false;
  for (const k in to) {
    if (Math.abs(to[k] - cur[k]) < 0.002 && Math.abs(vel[k]) < 0.02) { cur[k] = to[k]; vel[k] = 0; } else moving = true;
  }
  return moving;
}

/** Seconds since the previous frame of a loop (`last` is 0 when the loop has just started), capped at 64 ms. */
export const frameDt = (now, last) => (last ? Math.min(0.064, Math.max(0, now - last) / 1000) : 1 / 60);
