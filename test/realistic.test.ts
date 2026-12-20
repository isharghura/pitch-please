// How often does the tuner give a correct reading for a real-ish pluck?
// Simulates the app loop: a 4096-sample window every ~16 ms for 3 seconds.

import { describe, expect, it } from 'vitest'
import { detectPitch } from '../src/pitch'
import { NoiseGate, rms } from '../src/gate'
import { Tuner } from '../src/tuner'
import { centsOff, noteToFreq } from '../src/notes'
import { detectRange } from '../src/tunings'
import { LAPTOP, PHONE, pluck, reseed, SR, throughMic, type MicModel } from './sim'

const STD = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']
const WINDOW = 4096
const HOP = 800

export function score(note: string, mic: MicModel, peak: number, detune = 0) {
  reseed(7 + STD.indexOf(note))
  const { samples, actual } = pluck(noteToFreq(note) * Math.pow(2, detune / 1200), 3.2)
  const audio = throughMic(samples, mic, peak)
  const tuner = new Tuner(STD)
  const gate = new NoiseGate()
  const range = detectRange(STD)
  // A quiet moment before the pluck, like pressing Start then playing.
  const lead = throughMic(new Float32Array(Math.round(SR * 0.5)), mic, 0)
  for (let end = WINDOW; end <= lead.length; end += HOP) frame(gate, lead.subarray(end - WINDOW, end), range)
  const expected = centsOff(actual, noteToFreq(note))
  let good = 0
  let total = 0
  let wrong = 0
  for (let end = WINDOW; end <= audio.length; end += HOP) {
    const t = (end / SR) * 1000
    const r = tuner.update(frame(gate, audio.subarray(end - WINDOW, end), range), t)
    if (t < 150) continue // let the first frames settle, like a real pluck
    total++
    if (r && r.string === STD.indexOf(note) && Math.abs(r.cents - expected) < 5) good++
    else if (r) wrong++
  }
  return { good: good / total, wrong: wrong / total }
}

/** One frame of the app loop: gate first, then detect. */
function frame(gate: NoiseGate, buf: Float32Array, range: { minFreq: number; maxFreq: number }) {
  return gate.update(rms(buf)) ? detectPitch(buf, SR, { ...range, minRms: 0 }) : null
}

const pct = (x: number) => `${Math.round(x * 100)}%`

describe('realistic plucks', () => {
  // Run with REPORT=1 to print the full table.
  it('reads normal and loud plucks most of the time on phone and laptop mics', () => {
    const rows: Record<string, string>[] = []
    for (const mic of [PHONE, LAPTOP]) {
      for (const peak of [0.3, 0.05, 0.015]) {
        const row: Record<string, string> = { mic: mic.name, peak: String(peak) }
        for (const note of STD) {
          const s = score(note, mic, peak, -12)
          row[note] = pct(s.good)
          if (peak >= 0.3) expect(s.good, `${mic.name} ${peak} ${note}`).toBeGreaterThan(0.95)
          else if (peak >= 0.05) expect(s.good, `${mic.name} ${peak} ${note}`).toBeGreaterThan(0.8)
          else expect(s.good, `${mic.name} ${peak} ${note}`).toBeGreaterThan(0.45)
          expect(s.wrong, `${mic.name} ${peak} ${note} wrong`).toBeLessThan(0.05)
        }
        rows.push(row)
      }
    }
    if (process.env.REPORT) console.table(rows)
  })

  it('shows nothing for background noise or mains hum', () => {
    expect(falseReadings(LAPTOP, 60, 0)).toBe(0)
    expect(falseReadings(LAPTOP, 60, 0.004)).toBe(0)
    expect(falseReadings(PHONE, 50, 0.01)).toBe(0)
  })
})

export function falseReadings(mic: MicModel, humHz: number, humLevel: number) {
  reseed(99)
  const audio = throughMic(new Float32Array(SR * 3), mic, 0)
  for (let i = 0; i < audio.length; i++) {
    // Mains hum with a couple of harmonics, like a fridge or an amp.
    const t = i / SR
    audio[i] += humLevel * (Math.sin(2 * Math.PI * humHz * t) + 0.5 * Math.sin(2 * Math.PI * 2 * humHz * t) + 0.3 * Math.sin(2 * Math.PI * 3 * humHz * t))
  }
  const tuner = new Tuner(STD)
  const gate = new NoiseGate()
  const range = detectRange(STD)
  let shown = 0, total = 0
  for (let end = WINDOW; end <= audio.length; end += HOP) {
    total++
    if (tuner.update(frame(gate, audio.subarray(end - WINDOW, end), range), (end / SR) * 1000)) shown++
  }
  return shown / total
}
