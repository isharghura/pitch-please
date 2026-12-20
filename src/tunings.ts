import { midiToNote, noteToMidi } from './notes'

export interface Tuning {
  id: string
  name: string
  /** In string order, thickest string first. Usually lowest first, except re-entrant tunings like ukulele. */
  notes: string[]
  custom?: boolean
}

export interface Instrument {
  id: string
  name: string
  tunings: Tuning[]
}

const t = (id: string, name: string, notes: string): Tuning => ({ id, name, notes: notes.split(' ') })

export const STANDARD = t('guitar-standard', 'Standard', 'E2 A2 D3 G3 B3 E4')

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'guitar',
    name: 'Guitar',
    tunings: [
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
      t('guitar7-standard', '7-string', 'B1 E2 A2 D3 G3 B3 E4'),
      t('guitar7-drop-a', '7-string Drop A', 'A1 E2 A2 D3 G3 B3 E4'),
      t('guitar8-standard', '8-string', 'F#1 B1 E2 A2 D3 G3 B3 E4'),
    ],
  },
  {
    id: 'bass',
    name: 'Bass',
    tunings: [
      t('bass-standard', 'Standard', 'E1 A1 D2 G2'),
      t('bass-drop-d', 'Drop D', 'D1 A1 D2 G2'),
      t('bass-half-down', 'Half step down', 'Eb1 Ab1 Db2 Gb2'),
      t('bass5-standard', '5-string', 'B0 E1 A1 D2 G2'),
      t('bass6-standard', '6-string', 'B0 E1 A1 D2 G2 C3'),
    ],
  },
  {
    id: 'ukulele',
    name: 'Ukulele',
    tunings: [
      t('uke-standard', 'Standard', 'G4 C4 E4 A4'),
      t('uke-low-g', 'Low G', 'G3 C4 E4 A4'),
      t('uke-d', 'D tuning', 'A4 D4 F#4 B4'),
      t('uke-baritone', 'Baritone', 'D3 G3 B3 E4'),
    ],
  },
  {
    id: 'banjo',
    name: 'Banjo',
    tunings: [
      t('banjo-open-g', 'Open G', 'G4 D3 G3 B3 D4'),
      t('banjo-double-c', 'Double C', 'G4 C3 G3 C4 D4'),
      t('banjo-tenor', 'Tenor (4-string)', 'C3 G3 D4 A4'),
    ],
  },
  {
    id: 'mandolin',
    name: 'Mandolin',
    tunings: [t('mandolin-standard', 'Standard', 'G3 D4 A4 E5')],
  },
  {
    id: 'bowed',
    name: 'Violin & cello',
    tunings: [
      t('violin', 'Violin', 'G3 D4 A4 E5'),
      t('viola', 'Viola', 'C3 G3 D4 A4'),
      t('cello', 'Cello', 'C2 G2 D3 A3'),
    ],
  },
]

export const GUITAR_TUNINGS = INSTRUMENTS[0].tunings

/** The instrument a preset belongs to, or null for custom tunings. */
export function instrumentOf(tuning: Tuning): Instrument | null {
  return INSTRUMENTS.find((i) => i.tunings.some((x) => x.id === tuning.id)) ?? null
}

/** Pitch range worth listening for with this tuning, with room for strings that are way off. */
export function detectRange(notes: string[]): { minFreq: number; maxFreq: number } {
  const freqs = notes.map((n) => 440 * Math.pow(2, ((noteToMidi(n) ?? 69) - 69) / 12))
  return {
    minFreq: Math.max(24, Math.min(...freqs) * 0.7),
    maxFreq: Math.min(2000, Math.max(...freqs) * 2.2),
  }
}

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
const A4_KEY = 'pitchplease.a4.v1'

export const DEFAULT_A4 = 440
export const MIN_A4 = 415
export const MAX_A4 = 466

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
  return [...INSTRUMENTS.flatMap((i) => i.tunings), ...loadCustom(store)]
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

/** The reference pitch for A4 in Hz. Most music uses 440. */
export function loadA4(store = defaultStore()): number {
  const v = Number(store?.getItem(A4_KEY))
  return Number.isFinite(v) && v >= MIN_A4 && v <= MAX_A4 ? v : DEFAULT_A4
}

export function saveA4(a4: number, store = defaultStore()): void {
  store?.setItem(A4_KEY, String(clampA4(a4)))
}

export function clampA4(a4: number): number {
  return Math.max(MIN_A4, Math.min(MAX_A4, Math.round(a4)))
}
