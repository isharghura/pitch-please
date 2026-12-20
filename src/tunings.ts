import { midiToNote, noteToMidi } from './notes'

export interface Tuning {
  id: string
  name: string
  /** Lowest string first. */
  notes: string[]
  custom?: boolean
}

const t = (id: string, name: string, notes: string): Tuning => ({ id, name, notes: notes.split(' ') })

export const STANDARD = t('guitar-standard', 'Standard', 'E2 A2 D3 G3 B3 E4')

export const GUITAR_TUNINGS: Tuning[] = [
  STANDARD,
  t('guitar-drop-d', 'Drop D', 'D2 A2 D3 G3 B3 E4'),
  t('guitar-half-down', 'Half step down', 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4'),
  t('guitar-whole-down', 'Whole step down', 'D2 G2 C3 F3 A3 D4'),
  t('guitar-drop-c', 'Drop C', 'C2 G2 C3 F3 A3 D4'),
  t('guitar-drop-b', 'Drop B', 'B1 F#2 B2 E3 G#3 C#4'),
  t('guitar-dadgad', 'DADGAD', 'D2 A2 D3 G3 A3 D4'),
  t('guitar-open-g', 'Open G', 'D2 G2 D3 G3 B3 D4'),
  t('guitar-open-d', 'Open D', 'D2 A2 D3 F#3 A3 D4'),
  t('guitar-open-e', 'Open E', 'E2 B2 E3 G#3 B3 E4'),
  t('guitar-open-c', 'Open C', 'C2 G2 C3 G3 C4 E4'),
]

export const MIN_STRINGS = 1
export const MAX_STRINGS = 12
const LOWEST = noteToMidi('A0')!
const HIGHEST = noteToMidi('C7')!

/** Moves a note up or down by semitones, staying within a sensible range. */
export function shiftNote(note: string, semitones: number): string {
  const midi = noteToMidi(note) ?? noteToMidi('E2')!
  return midiToNote(Math.max(LOWEST, Math.min(HIGHEST, midi + semitones)))
}

function isTuning(x: unknown): x is Tuning {
  const v = x as Tuning
  return (
    typeof v?.id === 'string' &&
    typeof v.name === 'string' &&
    Array.isArray(v.notes) &&
    v.notes.length >= MIN_STRINGS &&
    v.notes.length <= MAX_STRINGS &&
    v.notes.every((n) => typeof n === 'string' && noteToMidi(n) !== null)
  )
}

// Saved in the browser only. Keys are versioned so the format can change later.
const CUSTOM_KEY = 'pitchplease.custom.v1'
const SELECTED_KEY = 'pitchplease.selected.v1'

type Store = Pick<Storage, 'getItem' | 'setItem'>
const defaultStore = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage)

export function loadCustom(store = defaultStore()): Tuning[] {
  try {
    const list: unknown = JSON.parse(store?.getItem(CUSTOM_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter(isTuning).map((x) => ({ ...x, custom: true })) : []
  } catch {
    return []
  }
}

export function saveCustom(list: Tuning[], store = defaultStore()): void {
  store?.setItem(CUSTOM_KEY, JSON.stringify(list.map(({ id, name, notes }) => ({ id, name, notes }))))
}

export function allTunings(store = defaultStore()): Tuning[] {
  return [...GUITAR_TUNINGS, ...loadCustom(store)]
}

export function loadSelected(store = defaultStore()): Tuning {
  const id = store?.getItem(SELECTED_KEY)
  return allTunings(store).find((x) => x.id === id) ?? STANDARD
}

export function saveSelected(id: string, store = defaultStore()): void {
  store?.setItem(SELECTED_KEY, id)
}

/** Short label for a tuning's notes, like "D A D G B E". */
export function noteLetters(notes: string[]): string {
  return notes.map((n) => n.replace(/-?\d$/, '')).join(' ')
}

export function newId(): string {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}
