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

/** Keeps the phone screen on while tuning, where supported. */
export class ScreenAwake {
  private lock: WakeLockSentinel | null = null

  async on(): Promise<void> {
    try {
      this.lock = (await navigator.wakeLock?.request('screen')) ?? null
    } catch {
      // Not supported or not allowed. The tuner still works.
    }
  }

  async off(): Promise<void> {
    await this.lock?.release().catch(() => {})
    this.lock = null
  }
}
