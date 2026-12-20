import { describe, expect, it } from 'vitest'
import { clampA4, detectRange, loadA4, saveA4, INSTRUMENTS, instrumentOf, loadCustom, loadSelected, noteLetters, saveCustom, saveSelected, shiftNote, STANDARD } from '../src/tunings'
import { noteToMidi } from '../src/notes'

function memoryStore() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

describe('tunings', () => {
  it('has valid presets with unique ids', () => {
    const ids = new Set<string>()
    for (const t of INSTRUMENTS.flatMap((i) => i.tunings)) {
      expect(ids.has(t.id)).toBe(false)
      ids.add(t.id)
      expect(t.notes.every((n) => noteToMidi(n) !== null)).toBe(true)
    }
    expect(ids.size).toBeGreaterThan(25)
  })

  it('lists guitar and bass strings lowest first', () => {
    for (const inst of INSTRUMENTS.filter((i) => i.id === 'guitar' || i.id === 'bass')) {
      for (const t of inst.tunings) {
        const m = t.notes.map((n) => noteToMidi(n)!)
        expect(m).toEqual([...m].sort((a, b) => a - b))
      }
    }
  })

  it('finds the instrument of a preset', () => {
    expect(instrumentOf(STANDARD)?.id).toBe('guitar')
    expect(instrumentOf({ id: 'custom-x', name: 'x', notes: ['E2'] })).toBeNull()
  })

  it('sets a detection range that covers each tuning', () => {
    const bass5 = detectRange(['B0', 'E1', 'A1', 'D2', 'G2'])
    expect(bass5.minFreq).toBeLessThan(29)
    expect(bass5.minFreq).toBeGreaterThanOrEqual(24)
    const uke = detectRange(['G4', 'C4', 'E4', 'A4'])
    expect(uke.minFreq).toBeGreaterThan(150)
    expect(uke.maxFreq).toBeGreaterThan(900)
  })

  it('shifts notes by semitones within range', () => {
    expect(shiftNote('E2', -2)).toBe('D2')
    expect(shiftNote('B3', 1)).toBe('C4')
    expect(shiftNote('Eb2', 1)).toBe('E2')
    expect(shiftNote('A0', -5)).toBe('A0')
  })

  it('saves and loads custom tunings and the selection', () => {
    const store = memoryStore()
    expect(loadCustom(store)).toEqual([])
    saveCustom([{ id: 'custom-1', name: 'Mine', notes: ['C2', 'G2'] }], store)
    expect(loadCustom(store)).toEqual([{ id: 'custom-1', name: 'Mine', notes: ['C2', 'G2'], custom: true }])
    saveSelected('custom-1', store)
    expect(loadSelected(store).name).toBe('Mine')
  })

  it('falls back to Standard on bad saved data', () => {
    const store = memoryStore()
    store.setItem('pitchplease.custom.v1', '{not json')
    store.setItem('pitchplease.selected.v1', 'gone')
    expect(loadCustom(store)).toEqual([])
    expect(loadSelected(store)).toBe(STANDARD)
    store.setItem('pitchplease.custom.v1', JSON.stringify([{ id: 'x', name: 'bad', notes: ['Q9'] }]))
    expect(loadCustom(store)).toEqual([])
  })

  it('formats note letters', () => {
    expect(noteLetters(['Eb2', 'Ab2', 'F#3'])).toBe('Eb Ab F#')
  })

  it('stores the A4 reference within a sane range', () => {
    const store = memoryStore()
    expect(loadA4(store)).toBe(440)
    saveA4(432, store)
    expect(loadA4(store)).toBe(432)
    saveA4(1000, store)
    expect(loadA4(store)).toBe(466)
    store.setItem('pitchplease.a4.v1', 'nope')
    expect(loadA4(store)).toBe(440)
    expect(clampA4(440.4)).toBe(440)
  })
})
