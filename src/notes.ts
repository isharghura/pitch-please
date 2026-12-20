// Note math. Notes are written like "E2", "F#3" or "Bb4". MIDI 69 is A4.

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

const LETTER_STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** Parses "E2", "F#3", "Bb1" into a MIDI note number. Returns null if it is not a note. */
export function noteToMidi(note: string): number | null {
  const m = /^([A-Ga-g])([#b♯♭]?)(-?\d)$/.exec(note.trim())
  if (!m) return null
  let step = LETTER_STEPS[m[1].toUpperCase()]
  if (m[2] === '#' || m[2] === '♯') step += 1
  if (m[2] === 'b' || m[2] === '♭') step -= 1
  return (Number(m[3]) + 1) * 12 + step
}

export function midiToNote(midi: number, flats = false): string {
  const r = Math.round(midi)
  return `${(flats ? FLAT_NAMES : SHARP_NAMES)[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`
}

/** Splits "F#3" into { name: "F#", octave: 3 } for display. */
export function splitNote(note: string): { name: string; octave: string } {
  const m = /^(.*?)(-?\d)$/.exec(note)
  return m ? { name: m[1], octave: m[2] } : { name: note, octave: '' }
}

export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12)
}

export function freqToMidi(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4)
}

export function noteToFreq(note: string, a4 = 440): number {
  const midi = noteToMidi(note)
  if (midi === null) throw new Error(`Not a note: ${note}`)
  return midiToFreq(midi, a4)
}

/** How far `freq` is from `target`, in cents. Negative means too low. */
export function centsOff(freq: number, target: number): number {
  return 1200 * Math.log2(freq / target)
}

/** The nearest equal-tempered note to a frequency and how far off it is. */
export function nearestNote(freq: number, a4 = 440): { note: string; midi: number; cents: number } {
  const exact = freqToMidi(freq, a4)
  const midi = Math.round(exact)
  return { note: midiToNote(midi), midi, cents: (exact - midi) * 100 }
}
