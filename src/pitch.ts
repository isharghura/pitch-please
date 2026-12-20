// Pitch detection with the McLeod Pitch Method (MPM).
// It uses a normalized autocorrelation, so the strong overtones of a plucked string
// do not trick it into reporting the wrong octave the way a plain FFT peak would.

export interface PitchResult {
  freq: number
  /** 0 to 1. How periodic the signal is. Above about 0.9 is a clean note. */
  clarity: number
}

export interface PitchOptions {
  minFreq?: number
  maxFreq?: number
  /** Input quieter than this RMS level is treated as silence. */
  minRms?: number
  /** Peaks within this fraction of the highest peak count as the fundamental. */
  peakThreshold?: number
}

/** Halves the sample rate by averaging sample pairs (a cheap low-pass). Guitar fundamentals sit far below the new limit. */
function decimate(input: Float32Array): Float32Array {
  const out = new Float32Array(input.length >> 1)
  for (let i = 0; i < out.length; i++) out[i] = (input[2 * i] + input[2 * i + 1]) * 0.5
  return out
}

export function detectPitch(input: Float32Array, sampleRate: number, opts: PitchOptions = {}): PitchResult | null {
  const { minFreq = 30, maxFreq = 1500, minRms = 0.01, peakThreshold = 0.9 } = opts

  let rms = 0
  for (let i = 0; i < input.length; i++) rms += input[i] * input[i]
  rms = Math.sqrt(rms / input.length)
  if (rms < minRms) return null

  // Work at half rate unless that would drop the highest note we care about.
  const useHalf = sampleRate / 2 > maxFreq * 4
  const x = useHalf ? decimate(input) : input
  const sr = useHalf ? sampleRate / 2 : sampleRate

  // Remove any DC offset.
  let mean = 0
  for (let i = 0; i < x.length; i++) mean += x[i]
  mean /= x.length

  const minLag = Math.max(2, Math.floor(sr / maxFreq))
  const maxLag = Math.min(Math.ceil(sr / minFreq), Math.floor(x.length / 2))
  const window = x.length - maxLag
  if (window < minLag || maxLag <= minLag) return null

  // Normalized square difference function: 2 * r(t) / m(t), ranges from -1 to 1.
  const nsdf = new Float32Array(maxLag + 1)
  for (let tau = 0; tau <= maxLag; tau++) {
    let acf = 0
    let m = 0
    for (let j = 0; j < window; j++) {
      const a = x[j] - mean
      const b = x[j + tau] - mean
      acf += a * b
      m += a * a + b * b
    }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0
  }

  // Collect the highest point of each positive lobe after the first zero crossing.
  const peaks: number[] = []
  let tau = 1
  while (tau < maxLag && nsdf[tau] > 0) tau++
  while (tau < maxLag) {
    while (tau < maxLag && nsdf[tau] <= 0) tau++
    let best = -1
    while (tau < maxLag && nsdf[tau] > 0) {
      if (best < 0 || nsdf[tau] > nsdf[best]) best = tau
      tau++
    }
    if (best > 0 && best >= minLag) peaks.push(best)
  }
  if (peaks.length === 0) return null

  let highest = 0
  for (const p of peaks) highest = Math.max(highest, nsdf[p])
  const pick = peaks.find((p) => nsdf[p] >= peakThreshold * highest)!

  // Parabolic interpolation for sub-sample accuracy.
  const y0 = nsdf[pick - 1]
  const y1 = nsdf[pick]
  const y2 = nsdf[pick + 1] ?? y1
  const denom = y0 - 2 * y1 + y2
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0
  const period = pick + shift
  const clarity = y1 - 0.25 * (y0 - y2) * shift

  return { freq: sr / period, clarity: Math.min(1, clarity) }
}
