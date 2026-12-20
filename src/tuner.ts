import type { PitchResult } from './pitch'
import { centsOff, nearestNote, noteToFreq, noteToMidi } from './notes'

export interface Reading {
  /** Index of the string being tuned. */
  string: number
  /** Smoothed distance from that string's note. Negative means too low. */
  cents: number
  freq: number
  /** The closest note to what was heard, like "A2". */
  heard: string
  inTune: boolean
  /** True only on the update where this string first counts as tuned. */
  justTuned: boolean
}

export const IN_TUNE_CENTS = 5
const MIN_CLARITY = 0.85
const HOLD_MS = 1500
const RESET_GAP_MS = 250
const TUNED_AFTER_MS = 500
const SWITCH_FRAMES = 3

/** Turns raw pitch detections into a steady, readable tuner reading. */
export class Tuner {
  private freqs: number[] = []
  private notes: string[] = []
  private current = -1
  private pending = -1
  private pendingCount = 0
  private smooth: number | null = null
  private lastHeard = -Infinity
  private inTuneSince: number | null = null
  private last: Reading | null = null
  locked: number | null = null
  readonly tuned = new Set<number>()
  private history: number[] = []

  constructor(notes: string[], private a4 = 440) {
    this.setNotes(notes)
  }

  setNotes(notes: string[], a4 = this.a4): void {
    this.notes = notes
    this.a4 = a4
    this.freqs = notes.map((n) => noteToFreq(n, a4))
    this.locked = null
    this.tuned.clear()
    this.resetReading()
  }

  lock(index: number | null): void {
    this.locked = index
    this.resetReading()
  }

  private resetReading(): void {
    this.history = []
    this.smooth = null
    this.current = -1
    this.pending = -1
    this.pendingCount = 0
    this.inTuneSince = null
    this.last = null
  }

  private nearestString(freq: number): number {
    let best = 0
    for (let i = 1; i < this.freqs.length; i++) {
      if (Math.abs(centsOff(freq, this.freqs[i])) < Math.abs(centsOff(freq, this.freqs[best]))) best = i
    }
    return best
  }

  /** Feed one detection (or null for silence). Returns null once it has been quiet for a while. */
  update(result: PitchResult | null, now: number): Reading | null {
    if (!result || result.clarity < MIN_CLARITY) {
      if (now - this.lastHeard > HOLD_MS) this.last = null
      if (this.last) this.last = { ...this.last, justTuned: false }
      return this.last
    }

    if (now - this.lastHeard > RESET_GAP_MS) {
      // A fresh pluck: forget the old note so it does not drag the reading.
      this.history = []
      this.smooth = null
      this.inTuneSince = null
    }
    this.lastHeard = now

    this.history.push(result.freq)
    if (this.history.length > 5) this.history.shift()
    const freq = [...this.history].sort((a, b) => a - b)[this.history.length >> 1]

    let target: number
    if (this.locked !== null) {
      target = this.locked
    } else {
      const nearest = this.nearestString(freq)
      if (this.current < 0 || nearest === this.current) {
        this.current = nearest
        this.pendingCount = 0
      } else if (nearest === this.pending) {
        if (++this.pendingCount >= SWITCH_FRAMES) {
          this.current = nearest
          this.pendingCount = 0
          this.smooth = null
          this.inTuneSince = null
        }
      } else {
        this.pending = nearest
        this.pendingCount = 1
      }
      target = this.current
    }

    const raw = centsOff(freq, this.freqs[target])
    this.smooth = this.smooth === null || Math.abs(raw - this.smooth) > 30 ? raw : this.smooth + 0.35 * (raw - this.smooth)
    const cents = this.smooth
    const inTune = Math.abs(cents) <= IN_TUNE_CENTS

    let justTuned = false
    if (inTune) {
      this.inTuneSince ??= now
      if (now - this.inTuneSince >= TUNED_AFTER_MS && !this.tuned.has(target)) {
        this.tuned.add(target)
        justTuned = true
      }
    } else {
      this.inTuneSince = null
      if (Math.abs(cents) > 15) this.tuned.delete(target)
    }

    // Spell the heard note the way the tuning does (Eb rather than D#) when they match.
    const near = nearestNote(freq, this.a4)
    const heard = near.midi === noteToMidi(this.notes[target]) ? this.notes[target] : near.note

    this.last = { string: target, cents, freq, heard, inTune, justTuned }
    return this.last
  }
}
