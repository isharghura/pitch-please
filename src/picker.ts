// The "choose a tuning" sheet and the custom tuning editor.
// Built for thumbs: big rows, -/+ steppers instead of typing notes.

import { splitNote } from './notes'
import {
  allTunings,
  clampA4,
  DEFAULT_A4,
  GUITAR_TUNINGS,
  INSTRUMENTS,
  instrumentOf,
  loadCustom,
  MAX_STRINGS,
  MIN_STRINGS,
  newId,
  noteLetters,
  saveCustom,
  shiftNote,
  type Tuning,
} from './tunings'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function noteHtml(note: string): string {
  const { name, octave } = splitNote(note)
  return `${esc(name)}<span class="oct">${esc(octave)}</span>`
}

export interface PickerOptions {
  current: Tuning
  a4: number
  onPick: (t: Tuning) => void
  onA4: (a4: number) => void
}

export function openPicker({ current, a4, onPick, onA4 }: PickerOptions): void {
  const dialog = document.createElement('dialog')
  dialog.className = 'sheet'
  document.body.append(dialog)
  dialog.addEventListener('close', () => dialog.remove())
  // Tap outside the sheet to close it.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close()
  })

  const pick = (t: Tuning) => {
    onPick(t)
    dialog.close()
  }

  function row(t: Tuning): string {
    const selected = t.id === current.id
    return `
      <div class="row${selected ? ' selected' : ''}">
        <button class="row-main" data-pick="${esc(t.id)}">
          <span class="row-name">${esc(t.name)}</span>
          <span class="row-notes">${esc(noteLetters(t.notes))}</span>
          ${selected ? '<span class="row-check" aria-label="Selected">✓</span>' : ''}
        </button>
        ${t.custom ? `<button class="row-edit" data-edit="${esc(t.id)}" aria-label="Edit ${esc(t.name)}">Edit</button>` : ''}
      </div>`
  }

  // Which chip is open: an instrument id, or "yours" for saved tunings.
  let tab = current.custom ? 'yours' : (instrumentOf(current)?.id ?? 'guitar')

  function showList(): void {
    const custom = loadCustom()
    if (tab === 'yours' && !custom.length) tab = 'guitar'
    const chips = [...(custom.length ? [{ id: 'yours', name: 'Yours' }] : []), ...INSTRUMENTS]
    const list = tab === 'yours' ? custom : INSTRUMENTS.find((i) => i.id === tab)!.tunings
    dialog.innerHTML = `
      <div class="sheet-head">
        <h2>Choose a tuning</h2>
        <button class="icon-btn" data-close aria-label="Close">✕</button>
      </div>
      <div class="chips" role="tablist">
        ${chips
          .map(
            (c) =>
              `<button class="chip${c.id === tab ? ' on' : ''}" role="tab" aria-selected="${c.id === tab}" data-tab="${c.id}">${esc(c.name)}</button>`,
          )
          .join('')}
      </div>
      <div class="sheet-body">
        <div class="rows">${list.map(row).join('')}</div>
        <button class="make-btn" data-new>+ Make your own</button>
        <div class="ref">
          <div class="ref-top">
            <span class="ref-title">Reference pitch</span>
            <button class="text-btn ref-reset" data-a4-reset ${a4 === DEFAULT_A4 ? 'hidden' : ''}>Reset</button>
          </div>
          <div class="ref-row">
            <button class="step" data-a4="-1" aria-label="Lower reference pitch">−</button>
            <span class="ref-value" aria-live="polite">A = <b id="a4-value">${a4}</b> Hz</span>
            <button class="step" data-a4="1" aria-label="Raise reference pitch">+</button>
          </div>
          <p class="help">Almost everything uses 440. Only change this if your band, piano or recording is tuned differently.</p>
        </div>
      </div>`
    wire()
    const setA4 = (next: number) => {
      a4 = clampA4(next)
      dialog.querySelector('#a4-value')!.textContent = String(a4)
      dialog.querySelector<HTMLButtonElement>('[data-a4-reset]')!.hidden = a4 === DEFAULT_A4
      onA4(a4)
    }
    dialog.querySelectorAll<HTMLButtonElement>('[data-a4]').forEach((b) =>
      b.addEventListener('click', () => setA4(a4 + Number(b.dataset.a4))),
    )
    dialog.querySelector('[data-a4-reset]')!.addEventListener('click', () => setA4(DEFAULT_A4))
    dialog.querySelector('.chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }

  function showEditor(base: Tuning, existing: Tuning | null): void {
    let notes = [...base.notes]
    let name = existing ? existing.name : ''

    const draw = () => {
      // Keep the scroll position when the list changes length.
      const scroll = dialog.querySelector('.sheet-body')?.scrollTop ?? 0
      dialog.innerHTML = `
        <div class="sheet-head">
          <button class="text-btn" data-back>Back</button>
          <h2>${existing ? 'Edit tuning' : 'Make your own'}</h2>
          <span class="head-spacer"></span>
        </div>
        <div class="sheet-body">
          <label class="field">
            <span>Name</span>
            <input id="tuning-name" type="text" maxlength="40" placeholder="${esc(noteLetters(notes))}" value="${esc(name)}" autocomplete="off" enterkeyhint="done" />
          </label>
          <p class="help">Tap − or + to move each string down or up a half step. Low string is at the top.</p>
          <div class="editor">
            ${notes
              .map(
                (n, i) => `
              <div class="edit-row">
                <span class="edit-label">String ${notes.length - i}</span>
                <button class="step" data-step="-1" data-i="${i}" aria-label="Lower string ${notes.length - i}">−</button>
                <span class="edit-note" aria-live="polite">${noteHtml(n)}</span>
                <button class="step" data-step="1" data-i="${i}" aria-label="Raise string ${notes.length - i}">+</button>
                <button class="remove" data-remove="${i}" aria-label="Remove string ${notes.length - i}" ${notes.length <= MIN_STRINGS ? 'disabled' : ''}>✕</button>
              </div>`,
              )
              .join('')}
          </div>
          <button class="text-btn add-string" data-add ${notes.length >= MAX_STRINGS ? 'disabled' : ''}>+ Add a string</button>
          <button class="big-btn" data-save>Save and use</button>
          ${existing ? '<button class="danger-btn" data-delete>Delete this tuning</button>' : ''}
        </div>`

      dialog.querySelector('.sheet-body')!.scrollTop = scroll
      const input = dialog.querySelector<HTMLInputElement>('#tuning-name')!
      input.addEventListener('input', () => (name = input.value))
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') input.blur()
      })

      dialog.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) =>
        b.addEventListener('click', () => {
          const i = Number(b.dataset.i)
          notes[i] = shiftNote(notes[i], Number(b.dataset.step))
          // Update just this note so nothing jumps under your thumb.
          b.parentElement!.querySelector('.edit-note')!.innerHTML = noteHtml(notes[i])
          input.placeholder = noteLetters(notes)
        }),
      )
      dialog.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((b) =>
        b.addEventListener('click', () => {
          notes.splice(Number(b.dataset.remove), 1)
          draw()
        }),
      )
      dialog.querySelector('[data-add]')?.addEventListener('click', () => {
        // New strings go on the high side, a fourth above the current top string.
        notes = [...notes, shiftNote(notes[notes.length - 1], 5)]
        draw()
      })
      dialog.querySelector('[data-back]')!.addEventListener('click', showList)
      dialog.querySelector('[data-save]')!.addEventListener('click', () => {
        const saved: Tuning = {
          id: existing?.id ?? newId(),
          name: name.trim() || noteLetters(notes),
          notes,
          custom: true,
        }
        const list = loadCustom()
        const at = list.findIndex((x) => x.id === saved.id)
        if (at >= 0) list[at] = saved
        else list.push(saved)
        saveCustom(list)
        pick(saved)
      })
      const del = dialog.querySelector<HTMLButtonElement>('[data-delete]')
      del?.addEventListener('click', () => {
        // Two taps so a stray thumb does not lose a tuning.
        if (!del.dataset.armed) {
          del.dataset.armed = '1'
          del.textContent = 'Tap again to delete'
          return
        }
        saveCustom(loadCustom().filter((x) => x.id !== existing!.id))
        if (current.id === existing!.id) {
          pick(GUITAR_TUNINGS[0])
        } else {
          showList()
        }
      })
    }
    draw()
  }

  function wire(): void {
    dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close())
    dialog.querySelector('[data-new]')?.addEventListener('click', () => showEditor(current, null))
    dialog.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        tab = b.dataset.tab!
        showList()
      }),
    )
    dialog.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => {
        const t = allTunings().find((x) => x.id === b.dataset.pick)
        if (t) pick(t)
      }),
    )
    dialog.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((b) =>
      b.addEventListener('click', () => {
        const t = loadCustom().find((x) => x.id === b.dataset.edit)
        if (t) showEditor(t, t)
      }),
    )
  }

  showList()
  dialog.showModal()
  // Do not pop the keyboard or jump focus on open.
  ;(document.activeElement as HTMLElement | null)?.blur()
}
