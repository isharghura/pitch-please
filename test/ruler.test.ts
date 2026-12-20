import { describe, expect, it } from 'vitest'
import { arrowCount, rulerMarker, rulerMarks } from '../src/ruler'
import { noteToFreq } from '../src/notes'

describe('ruler', () => {
  it('shows two neighbors each side of the target', () => {
    const marks = rulerMarks('E2')
    expect(marks.map((m) => m.name)).toEqual(['D', 'D#', 'E', 'F', 'F#'])
    expect(marks[2]).toMatchObject({ target: true, pos: 50, octave: '2' })
    expect(marks[0].pos).toBeLessThan(marks[1].pos)
  })

  it('spells neighbors with flats for flat tunings', () => {
    expect(rulerMarks('Eb2').map((m) => m.name)).toEqual(['Db', 'D', 'Eb', 'E', 'F'])
  })

  it('crosses octaves correctly', () => {
    expect(rulerMarks('B3').map((m) => m.name + m.octave)).toEqual(['A3', 'A#3', 'B3', 'C4', 'C#4'])
  })

  it('puts the marker on the note being played', () => {
    // Playing D#2 while aiming for E2: one semitone low, between D and E.
    const f = noteToFreq('D#2')
    const m = rulerMarker(-100, f, 'E2')
    expect(m.label).toBe('D#')
    expect(m.beyond).toBe(0)
    expect(m.pos).toBeCloseTo(rulerMarks('E2')[1].pos, 5)
  })

  it('sticks to the edge with the full note when way off', () => {
    const m = rulerMarker(-500, noteToFreq('B1'), 'E2')
    expect(m.beyond).toBe(-1)
    expect(m.label).toBe('B1')
    expect(m.pos).toBe(rulerMarker(-250, noteToFreq('C#2'), 'E2').pos)
  })

  it('lights more arrows the further off you are', () => {
    expect([2, -8, 20, -40, 300].map(arrowCount)).toEqual([0, 1, 2, 3, 3])
  })
})
