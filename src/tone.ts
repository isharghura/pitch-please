// Sounds the app makes: the reference note when you tap a string, and a soft
// chime when a string lands in tune.

let ctx: AudioContext | null = null
let wave: PeriodicWave | null = null
let current: { stop: () => void } | null = null

const HARMONICS = [0, 1, 0.7, 0.45, 0.3, 0.2, 0.12, 0.08]

function audio(): AudioContext {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  return ctx
}

/** Call from a tap so later sounds are allowed to play. */
export function unlockAudio(): void {
  audio()
}

/**
 * Plays a plucked-string-like reference note. Extra harmonics make low notes
 * audible on small phone speakers that cannot reproduce the fundamental.
 * Returns when, in performance.now() time, it ends.
 */
export function playNote(freq: number, seconds = 1.6): number {
  const ac = audio()
  wave ??= ac.createPeriodicWave(new Float32Array(HARMONICS.length), Float32Array.from(HARMONICS))
  current?.stop()

  const t = ac.currentTime
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.setPeriodicWave(wave)
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(0.32, t + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
  osc.connect(gain).connect(ac.destination)
  osc.start(t)
  osc.stop(t + seconds + 0.05)

  const stop = () => {
    const now = ac.currentTime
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

// A soft bell: a sine with a faint, slightly inharmonic overtone, quick to fade.
function bell(ac: AudioContext, freq: number, at: number, level: number): void {
  const out = ac.createGain()
  out.gain.setValueAtTime(0, at)
  out.gain.linearRampToValueAtTime(level, at + 0.008)
  out.gain.exponentialRampToValueAtTime(0.0005, at + 0.9)
  out.connect(ac.destination)
  for (const [mult, amp] of [
    [1, 1],
    [2.76, 0.12],
  ]) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq * mult
    g.gain.value = amp
    osc.connect(g).connect(out)
    osc.start(at)
    osc.stop(at + 1)
  }
}

/**
 * The "you got it" chime: two quiet rising notes (a perfect fifth), or three
 * when every string is tuned. Pitched far above any string so it stays out of
 * the way. Returns when, in performance.now() time, it is quiet again.
 */
export function playChime(allDone = false): number {
  const ac = audio()
  const t = ac.currentTime + 0.01
  const notes = allDone ? [1318.5, 1661.2, 1975.5] : [1318.5, 1975.5] // E6 G#6 B6
  notes.forEach((f, i) => bell(ac, f, t + i * 0.09, allDone ? 0.09 : 0.08))
  return performance.now() + (notes.length - 1) * 90 + 450
}
