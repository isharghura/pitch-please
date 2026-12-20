import { describe, expect, it } from 'vitest'
import { NoiseGate } from '../src/gate'

describe('NoiseGate', () => {
  it('stays shut for steady background and opens for a pluck', () => {
    const g = new NoiseGate()
    for (let i = 0; i < 60; i++) expect(g.update(0.003)).toBe(false)
    expect(g.update(0.02)).toBe(true)
  })

  it('keeps listening while a note fades, then closes', () => {
    const g = new NoiseGate()
    for (let i = 0; i < 30; i++) g.update(0.002)
    let level = 0.05
    let openFrames = 0
    while (level > 0.001) {
      if (g.update(level)) openFrames++
      level *= 0.97
    }
    // Stays open through a 12x drop in level, far below where it opened.
    expect(openFrames).toBeGreaterThan(75)
    expect(g.update(0.002)).toBe(false)
  })

  it('learns a new steady noise, like a fan turning on, within about 7 seconds', () => {
    const g = new NoiseGate()
    for (let i = 0; i < 30; i++) g.update(0.002)
    let openAfter = 0
    for (let i = 0; i < 600; i++) if (g.update(0.012) && i > 420) openAfter++
    expect(openAfter).toBe(0)
  })

  it('does not open on near silence', () => {
    const g = new NoiseGate()
    for (let i = 0; i < 30; i++) g.update(0.00001)
    expect(g.update(0.0008)).toBe(false)
  })

  it('ignores the silent frames before the mic delivers audio', () => {
    const g = new NoiseGate()
    for (let i = 0; i < 30; i++) expect(g.update(0)).toBe(false)
    // Then the room turns out to be noisy: that is learned, not mistaken for a note.
    for (let i = 0; i < 30; i++) expect(g.update(0.004)).toBe(false)
    expect(g.update(0.03)).toBe(true)
  })
})
