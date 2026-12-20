// Realistic test signals: a Karplus-Strong plucked string, played through a
// simulated mic that loses bass (phones lose a lot) and adds a noise floor.

export const SR = 48000

let seed = 1
export function rand(): number {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
export function reseed(s: number): void {
  seed = s
}

/** A plucked string. Returns the samples and the pitch it really plays at. */
export function pluck(freq: number, seconds: number, sr = SR): { samples: Float32Array; actual: number } {
  const n = Math.round(sr / freq - 0.5)
  const actual = sr / (n + 0.5)
  const line = new Float32Array(n + 1)
  // A slightly soft noise burst, like a pick.
  let prev = 0
  for (let i = 0; i < line.length; i++) {
    prev = 0.6 * prev + 0.4 * (rand() * 2 - 1)
    line[i] = prev
  }
  const out = new Float32Array(Math.round(seconds * sr))
  let idx = 0
  for (let i = 0; i < out.length; i++) {
    const a = line[idx]
    const b = line[(idx + 1) % line.length]
    const y = 0.4985 * (a + b)
    out[i] = a
    line[idx] = y
    idx = (idx + 1) % line.length
  }
  return { samples: out, actual }
}

/** Second-order high-pass, to mimic a small mic losing bass. */
function highpass(x: Float32Array, fc: number, sr = SR): Float32Array {
  const w = (2 * Math.PI * fc) / sr
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / Math.SQRT2
  const a0 = 1 + alpha
  const b0 = (1 + cos) / 2 / a0
  const b1 = -(1 + cos) / a0
  const b2 = b0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v
    y[i] = v
  }
  return y
}

export interface MicModel {
  name: string
  /** Bass roll-off corner in Hz. */
  lowCut: number
  /** Noise floor RMS. */
  noise: number
}

export const PHONE: MicModel = { name: 'phone', lowCut: 180, noise: 0.0015 }
export const LAPTOP: MicModel = { name: 'laptop', lowCut: 90, noise: 0.003 }

/** Runs a pluck through a mic, scaled so its loudest moment peaks at `peak`. */
export function throughMic(samples: Float32Array, mic: MicModel, peak: number): Float32Array {
  const y = highpass(highpass(samples, mic.lowCut), mic.lowCut * 0.8)
  let max = 0
  for (const v of y) max = Math.max(max, Math.abs(v))
  const g = peak / (max || 1)
  for (let i = 0; i < y.length; i++) {
    // Rough gaussian noise from 4 uniforms.
    const n = (rand() + rand() + rand() + rand() - 2) * 0.866
    y[i] = y[i] * g + n * mic.noise
  }
  return y
}
