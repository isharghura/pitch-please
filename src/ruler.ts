// The note ruler: the target note in the middle with its neighbors either side,
// so you can see which note you are actually on and which way to go.

import { freqToMidi, midiToNote, noteToMidi, splitNote } from './notes'
import { IN_TUNE_CENTS } from './tuner'

/** Semitones shown each side of the target before the marker sticks to the edge. */
export const RULER_SEMIS = 2.5
/** Keep marks off the very edges so the pill never gets cut off. */
const SPAN = 44

export interface RulerMark {
  name: string
  octave: string
  /** Left position in percent. */
  pos: number
  target: boolean
}

/** Spell neighbors the way the target is spelled (flats for Eb tunings, sharps otherwise). */
const usesFlats = (note: string) => /^[A-G]b/.test(note)

export function rulerMarks(target: string): RulerMark[] {
  const midi = noteToMidi(target)!
  const marks: RulerMark[] = []
  for (let k = -2; k <= 2; k++) {
    const note = k === 0 ? target : midiToNote(midi + k, usesFlats(target))
    marks.push({ ...splitNote(note), pos: semitonePos(k), target: k === 0 })
  }
  return marks
}

function semitonePos(semis: number): number {
  return 50 + (semis / RULER_SEMIS) * SPAN
}

export interface Marker {
  pos: number
  /** -1 when off the left end, 1 when off the right end, 0 when on the ruler. */
  beyond: -1 | 0 | 1
  /** What the pill says: the note being played. */
  label: string
}

export function rulerMarker(cents: number, freq: number, target: string, a4 = 440): Marker {
  const semis = cents / 100
  const beyond = semis < -RULER_SEMIS ? -1 : semis > RULER_SEMIS ? 1 : 0
  const clamped = Math.max(-RULER_SEMIS, Math.min(RULER_SEMIS, semis))
  const heardMidi = Math.round(freqToMidi(freq, a4))
  const heard = heardMidi === noteToMidi(target) ? target : midiToNote(heardMidi, usesFlats(target))
  const { name, octave } = splitNote(heard)
  // On the ruler the neighbors give context, so the letter is enough. Off the ends, add the octave.
  return { pos: semitonePos(clamped), beyond, label: beyond ? `${name}${octave}` : name }
}

/** How many arrows to light: 0 in tune, then 1, 2 or 3 the further off you are. */
export function arrowCount(cents: number): 0 | 1 | 2 | 3 {
  const c = Math.abs(cents)
  if (c <= IN_TUNE_CENTS) return 0
  if (c < 15) return 1
  if (c < 35) return 2
  return 3
}
