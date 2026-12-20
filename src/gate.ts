// An adaptive noise gate. Raw mic input (with the phone's auto gain turned off)
// is quiet, so a fixed loudness cutoff either misses real plucks or lets room
// hum through. Instead, learn the room's background level and open only for
// sound clearly above it. Once open, stay open further down so a fading note
// keeps reading.

export function rms(x: Float32Array): number {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / x.length)
}

const OPEN_RATIO = 2.5 // open when this many times louder than the background
const CLOSE_RATIO = 1.4 // once open, close when it falls back to this
const MIN_OPEN = 0.0012 // never open on near silence
const MIN_FLOOR = 0.0002
/** How fast the background estimate creeps up during a held note (per frame). */
const SLOW_RISE = 1.004
/** Frames used to measure the room when listening starts, about a quarter second. */
const WARMUP_FRAMES = 15

export class NoiseGate {
  private floor = MIN_FLOOR
  private frames = 0
  open = false

  /** Feed the level of one frame. Returns whether to listen to it. */
  update(level: number): boolean {
    // Exact silence means the mic has not delivered audio yet: ignore it.
    if (level <= 0) return false
    if (++this.frames <= WARMUP_FRAMES) {
      // Measure the room first. If a note is ringing now, the estimate falls back
      // quickly once it fades (see below).
      this.floor = Math.max(MIN_FLOOR, level)
      this.open = false
      return false
    }
    if (level < this.floor * 1.5) {
      // Steady background (or quieter): follow it closely.
      this.floor = Math.max(MIN_FLOOR, this.floor + 0.15 * (level - this.floor))
    } else {
      // Something louder, probably a note: only creep up, so a held note is
      // not mistaken for background, but a new steady noise is learned in a few seconds.
      this.floor = Math.min(level, this.floor * SLOW_RISE)
    }

    const openAt = Math.max(MIN_OPEN, this.floor * OPEN_RATIO)
    const closeAt = Math.max(MIN_OPEN * 0.6, this.floor * CLOSE_RATIO)
    this.open = this.open ? level >= closeAt : level >= openAt
    return this.open
  }
}
