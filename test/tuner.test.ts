import { describe, expect, it } from 'vitest'
import { Tuner } from '../src/tuner'
import { noteToFreq } from '../src/notes'

const STD = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']
const at = (note: string, cents = 0) => ({ freq: noteToFreq(note) * Math.pow(2, cents / 1200), clarity: 0.98 })

describe('Tuner', () => {
  it('picks the nearest string automatically', () => {
    const t = new Tuner(STD)
    const r = t.update(at('A2', -20), 0)!
    expect(r.string).toBe(1)
    expect(r.cents).toBeCloseTo(-20, 0)
    expect(r.heard).toBe('A2')
  })

  it('marks a string tuned after holding in tune', () => {
    const t = new Tuner(STD)
    let tunedEvents = 0
    for (let ms = 0; ms <= 700; ms += 50) if (t.update(at('D3', 2), ms)?.justTuned) tunedEvents++
    expect(tunedEvents).toBe(1)
    expect(t.tuned.has(2)).toBe(true)
  })

  it('does not flicker to another string on one stray reading', () => {
    const t = new Tuner(STD)
    t.update(at('G3'), 0)
    t.update(at('G3'), 20)
    expect(t.update(at('B3'), 40)!.string).toBe(3)
    expect(t.update(at('G3'), 60)!.string).toBe(3)
  })

  it('switches strings when a new one is played', () => {
    const t = new Tuner(STD)
    t.update(at('G3'), 0)
    let r = t.update(at('B3'), 20)!
    for (let ms = 40; ms < 140; ms += 20) r = t.update(at('B3'), ms)!
    expect(r.string).toBe(4)
  })

  it('respects a locked string even when far away', () => {
    const t = new Tuner(['D2', 'A2', 'D3', 'G3', 'B3', 'E4'])
    t.lock(0)
    const r = t.update(at('E2'), 0)!
    expect(r.string).toBe(0)
    expect(r.cents).toBeCloseTo(200, 0)
  })

  it('holds the last reading briefly, then goes quiet', () => {
    const t = new Tuner(STD)
    t.update(at('E2'), 0)
    expect(t.update(null, 1000)).not.toBeNull()
    expect(t.update(null, 2000)).toBeNull()
  })

  it('spells the heard note like the tuning does', () => {
    const t = new Tuner(['Eb2', 'Ab2'])
    expect(t.update(at('Eb2', 10), 0)!.heard).toBe('Eb2')
  })

  it('uses the A4 reference', () => {
    const t = new Tuner(['A4'], 432)
    expect(t.update({ freq: 432, clarity: 1 }, 0)!.cents).toBeCloseTo(0, 3)
  })
})
