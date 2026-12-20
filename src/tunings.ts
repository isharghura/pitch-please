export interface Tuning {
  id: string
  name: string
  /** Lowest string first. */
  notes: string[]
}

export const STANDARD: Tuning = { id: 'guitar-standard', name: 'Standard', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] }
