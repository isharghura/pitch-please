import { describe, expect, it } from 'vitest'
import { centsOff, midiToNote, nearestNote, noteToFreq, noteToMidi } from '../src/notes'

describe('notes', () => {
  it('parses note names', () => {
    expect(noteToMidi('A4')).toBe(69)
    expect(noteToMidi('E2')).toBe(40)
    expect(noteToMidi('F#3')).toBe(54)
    expect(noteToMidi('Gb3')).toBe(54)
    expect(noteToMidi('B0')).toBe(23)
    expect(noteToMidi('H2')).toBeNull()
  })

  it('round trips MIDI and names', () => {
    for (let m = 20; m < 100; m++) expect(noteToMidi(midiToNote(m))).toBe(m)
  })

  it('computes standard tuning frequencies', () => {
    expect(noteToFreq('E2')).toBeCloseTo(82.407, 2)
    expect(noteToFreq('E4')).toBeCloseTo(329.628, 2)
    expect(noteToFreq('A4', 432)).toBeCloseTo(432, 5)
  })

  it('measures cents', () => {
    expect(centsOff(440, 440)).toBeCloseTo(0, 6)
    expect(centsOff(880, 440)).toBeCloseTo(1200, 6)
    const n = nearestNote(445)
    expect(n.note).toBe('A4')
    expect(n.cents).toBeCloseTo(19.56, 1)
  })
})
