// Plays a plucked-string-like reference note. Extra harmonics make low notes
// audible on small phone speakers that cannot reproduce the fundamental.

let ctx: AudioContext | null = null
let wave: PeriodicWave | null = null
let current: { stop: () => void } | null = null

const HARMONICS = [0, 1, 0.7, 0.45, 0.3, 0.2, 0.12, 0.08]

/** Plays `freq` for about `seconds`. Returns when, in performance.now() time, it ends. */
export function playNote(freq: number, seconds = 2.2): number {
  ctx ??= new AudioContext()
  void ctx.resume()
  wave ??= ctx.createPeriodicWave(new Float32Array(HARMONICS.length), Float32Array.from(HARMONICS))
  current?.stop()

  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.setPeriodicWave(wave)
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(0.32, t + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + seconds + 0.05)

  const stop = () => {
    const now = ctx!.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, 0.02)
    osc.stop(now + 0.1)
  }
  current = { stop }
  osc.onended = () => {
    if (current?.stop === stop) current = null
  }
  return performance.now() + seconds * 1000
}

export function stopNote(): void {
  current?.stop()
  current = null
}
