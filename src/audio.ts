// Microphone input. Processing that phones apply for calls (echo cancel, noise
// suppression, auto gain) distorts a guitar note, so it is all turned off.

export class Mic {
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  // Held on purpose: some browsers garbage-collect an unreferenced source and the mic goes silent.
  private source: MediaStreamAudioSourceNode | null = null
  private stream: MediaStream | null = null
  private buffer = new Float32Array(4096)

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000
  }

  get running(): boolean {
    return this.ctx !== null
  }

  /** True when the browser is holding audio until the page is tapped. */
  get suspended(): boolean {
    return this.ctx !== null && this.ctx.state !== 'running'
  }

  async start(): Promise<void> {
    if (this.ctx) return
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    this.ctx = new AudioContext()
    this.source = this.ctx.createMediaStreamSource(this.stream)
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = this.buffer.length
    this.source.connect(this.analyser)
    // Without a tap first, some browsers keep audio suspended and resume() waits
    // for one, so do not block on it. The app asks for a tap instead.
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  /** The latest chunk of audio from the mic. */
  read(): Float32Array {
    this.analyser?.getFloatTimeDomainData(this.buffer)
    return this.buffer
  }

  async pause(): Promise<void> {
    await this.ctx?.suspend()
  }

  async resume(): Promise<void> {
    await this.ctx?.resume()
  }
}

/**
 * Keeps the phone screen on while tuning, where supported. iPhones refuse until
 * the page has been tapped, so on() is safe to call again on every tap.
 */
export class ScreenAwake {
  private lock: WakeLockSentinel | null = null
  private wanted = false

  /** True when the browser refused the last request, so the screen can still turn off. */
  refused = false

  async on(): Promise<void> {
    this.wanted = true
    if (this.lock || !navigator.wakeLock) return
    // A request already waiting may be about to be refused, so do not let it block this one.
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (!this.wanted || this.lock) {
        // Turned off, or another request got there first.
        await lock.release().catch(() => {})
        return
      }
      this.lock = lock
      this.refused = false
      // The phone can take the lock back. Forget it so the next on() asks again.
      lock.addEventListener('release', () => {
        if (this.lock === lock) this.lock = null
      })
    } catch {
      // The tuner still works without it.
      this.refused = !this.lock
    }
  }

  async off(): Promise<void> {
    this.wanted = false
    const lock = this.lock
    this.lock = null
    await lock?.release().catch(() => {})
  }
}
