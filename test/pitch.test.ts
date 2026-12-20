import { describe, expect, it } from 'vitest'
import { detectPitch } from '../src/pitch'
import { centsOff, noteToFreq } from '../src/notes'

const SR = 48000
const N = 4096

/** A plucked-string-like tone: many harmonics, a weak fundamental, a little noise. */
function pluck(freq: number, { weakFundamental = false, noise = 0.01, phase = 0.3 } = {}): Float32Array {
  const buf = new Float32Array(N)
  const harmonics = [weakFundamental ? 0.15 : 1, 0.9, 0.7, 0.5, 0.35, 0.25, 0.15, 0.1]
  let seed = 1234
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (let i = 0; i < N; i++) {
    let s = 0
    harmonics.forEach((amp, h) => {
      s += amp * Math.sin(2 * Math.PI * freq * (h + 1) * (i / SR) + phase * h)
    })
    buf[i] = 0.2 * s + noise * rand()
  }
  return buf
}

const notes = ['B0', 'E1', 'A1', 'D2', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4', 'A4', 'E5']

describe('detectPitch', () => {
  for (const note of notes) {
    it(`finds ${note} within 1 cent`, () => {
      const f = noteToFreq(note)
      const r = detectPitch(pluck(f), SR)
      expect(r).not.toBeNull()
      expect(Math.abs(centsOff(r!.freq, f))).toBeLessThan(1)
      expect(r!.clarity).toBeGreaterThan(0.9)
    })
  }

  for (const note of ['E2', 'A2', 'D3', 'G3']) {
    it(`does not jump an octave on ${note} with a weak fundamental`, () => {
      const f = noteToFreq(note)
      const r = detectPitch(pluck(f, { weakFundamental: true }), SR)
      expect(Math.abs(centsOff(r!.freq, f))).toBeLessThan(2)
    })
  }

  it('reads slightly detuned strings accurately', () => {
    for (const cents of [-30, -7, 3, 12, 45]) {
      const f = noteToFreq('A2') * Math.pow(2, cents / 1200)
      const r = detectPitch(pluck(f), SR)
      expect(centsOff(r!.freq, noteToFreq('A2'))).toBeCloseTo(cents, 0)
    }
  })

  it('finds a flat low B on a 5-string bass with the bass range', () => {
    const f = noteToFreq('B0') * Math.pow(2, -40 / 1200)
    const r = detectPitch(pluck(f), SR, { minFreq: 24, maxFreq: 430 })
    expect(Math.abs(centsOff(r!.freq, f))).toBeLessThan(1)
    const r44 = detectPitch(pluck(f), 44100, { minFreq: 24, maxFreq: 430 })
    expect(r44).not.toBeNull()
  })

  it('finds ukulele and violin notes', () => {
    for (const note of ['G4', 'C4', 'A4', 'E5']) {
      const f = noteToFreq(note)
      const r = detectPitch(pluck(f), SR, { minFreq: 180, maxFreq: 1450 })
      expect(Math.abs(centsOff(r!.freq, f))).toBeLessThan(1)
    }
  })

  it('works at 44.1 kHz too', () => {
    const f = noteToFreq('E2')
    const buf = new Float32Array(N)
    for (let i = 0; i < N; i++) buf[i] = 0.3 * Math.sin((2 * Math.PI * f * i) / 44100)
    const r = detectPitch(buf, 44100)
    expect(Math.abs(centsOff(r!.freq, f))).toBeLessThan(1)
  })

  it('ignores silence', () => {
    expect(detectPitch(new Float32Array(N), SR)).toBeNull()
  })

  it('gives low clarity for noise', () => {
    let seed = 99
    const buf = new Float32Array(N).map(() => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 0.4 - 0.2)
    const r = detectPitch(buf, SR)
    expect(r === null || r.clarity < 0.8).toBe(true)
  })
})
