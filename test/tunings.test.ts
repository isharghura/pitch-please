import { describe, expect, it } from 'vitest'
import { GUITAR_TUNINGS, loadCustom, loadSelected, noteLetters, saveCustom, saveSelected, shiftNote, STANDARD } from '../src/tunings'
import { noteToMidi } from '../src/notes'

function memoryStore() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

describe('tunings', () => {
  it('has valid presets, lowest string first', () => {
    const ids = new Set<string>()
    for (const t of GUITAR_TUNINGS) {
      expect(ids.has(t.id)).toBe(false)
      ids.add(t.id)
      const midis = t.notes.map((n) => noteToMidi(n))
      expect(midis.every((m) => m !== null)).toBe(true)
      expect(midis[0]).toBe(Math.min(...(midis as number[])))
    }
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
})
