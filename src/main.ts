import './style.css'
import { Mic, ScreenAwake } from './audio'
import { detectPitch } from './pitch'
import { NoiseGate, rms } from './gate'
import { noteToFreq, splitNote } from './notes'
import { playChime, playNote, unlockAudio } from './tone'
import { IN_TUNE_CENTS, Tuner, type Reading } from './tuner'
import { DEFAULT_A4, detectRange, loadA4, loadSelected, noteLetters, saveA4, saveSelected, type Tuning } from './tunings'
import { openPicker } from './picker'
import { arrowCount, rulerMarker, rulerMarks } from './ruler'

const GAUGE_DEG = 60 // needle swing for 50 cents
const ARROW = '<svg viewBox="0 0 14 24"><path d="M3 3 L11 12 L3 21"/></svg>'

let tuning: Tuning = loadSelected()
let range = detectRange(tuning.notes)
/** Ignore the mic until this time so the tuner does not hear its own reference note. */
let muteUntil = 0
/** The string whose reference note is playing, if any. */
let playing: number | null = null
let gate = new NoiseGate()
let a4 = loadA4()
const tuner = new Tuner(tuning.notes, a4)
const mic = new Mic()
const awake = new ScreenAwake()

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

function gaugeSvg(): string {
  const cx = 150
  const cy = 160
  const point = (cents: number, r: number) => {
    const a = ((cents / 50) * GAUGE_DEG * Math.PI) / 180
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)].map((v) => v.toFixed(1)).join(' ')
  }
  let ticks = ''
  for (let c = -50; c <= 50; c += 5) {
    const major = c % 25 === 0
    ticks += `<path class="tick${major ? ' major' : ''}" d="M ${point(c, 132)} L ${point(c, major ? 112 : 122)}"/>`
  }
  return `
    <svg class="gauge" viewBox="0 0 300 172" aria-hidden="true">
      <path class="zone" d="M ${point(-IN_TUNE_CENTS, 140)} A 140 140 0 0 1 ${point(IN_TUNE_CENTS, 140)} L ${point(IN_TUNE_CENTS, 104)} A 104 104 0 0 0 ${point(-IN_TUNE_CENTS, 104)} Z"/>
      ${ticks}
      <text class="end" x="${point(-50, 150).split(' ')[0]}" y="${point(-50, 150).split(' ')[1]}" text-anchor="middle">low</text>
      <text class="end" x="${point(50, 150).split(' ')[0]}" y="${point(50, 150).split(' ')[1]}" text-anchor="middle">high</text>
      <g class="needle"><path d="M ${cx} ${cy} L ${cx} ${cy - 126}"/><circle cx="${cx}" cy="${cy}" r="7"/></g>
    </svg>`
}

function render(): void {
  rulerFor = '\u0000'
  $('#app').innerHTML = `
    <main class="app" data-state="idle">
      <header class="top">
        <h1 class="logo">Pitch Please</h1>
        <button class="tuning-btn" id="tuning-btn" aria-label="Change tuning">
          <span class="tuning-name"></span>
          <span class="tuning-notes"></span>
          <span class="tuning-chev" aria-hidden="true">▾</span>
        </button>
      </header>

      <div class="mic-banner" id="mic-banner" hidden>
        <p id="mic-msg"></p>
        <button class="text-btn" id="mic-retry">Try again</button>
      </div>

      <section class="meter">
        ${gaugeSvg()}
        <div class="readout" aria-live="polite">
          <div class="note-row">
            <div class="arrows left" aria-hidden="true">${ARROW.repeat(3)}</div>
            <div class="note"><span id="note-name">&nbsp;</span><span class="octave" id="note-oct"></span></div>
            <div class="arrows right" aria-hidden="true">${ARROW.repeat(3)}</div>
          </div>
          <div class="hint" id="hint">Play a string</div>
        </div>
        <div class="ruler" aria-hidden="true">
          <div class="ruler-track">
            <div class="ruler-zone"></div>
            <div class="ruler-ticks" id="ruler-ticks"></div>
            <div class="ruler-pill" id="ruler-pill"></div>
          </div>
          <div class="ruler-labels" id="ruler-labels"></div>
        </div>
        <div class="detail" id="detail">&nbsp;</div>
      </section>

      <section class="strings" id="strings" aria-label="Strings. Tap one to hear its note."></section>

    </main>`

  $('.tuning-name').textContent = tuning.name
  $('.tuning-notes').textContent = noteLetters(tuning.notes) + (a4 === DEFAULT_A4 ? '' : ` · A${a4}`)
  $('#tuning-btn').addEventListener('click', () => openPicker({ current: tuning, a4, onPick: setTuning, onA4: setA4 }))
  renderStrings()
  $('#mic-retry').addEventListener('click', () => void start())
  renderBanner()
}

type MicStatus = 'asking' | 'ready' | 'blocked'
let micStatus: MicStatus = 'asking'
let micError = ''

function renderBanner(): void {
  $('#mic-banner').hidden = micStatus !== 'blocked'
  $('#mic-msg').textContent = micError
}

/** True when the screen will turn off unless the page gets its first tap. */
function screenNeedsTap(): boolean {
  return awake.refused && navigator.userActivation?.hasBeenActive === false
}

function idleHint(target: string | null): string {
  if (micStatus === 'asking') return 'Allow the mic so it can hear you'
  if (micStatus === 'blocked') return 'The mic is off'
  if (mic.suspended) return 'Tap anywhere to start listening'
  if (screenNeedsTap()) return 'Tap anywhere to keep the screen on'
  return target ? `Listen, then play your ${target} string` : 'Play a string, or tap one to hear it'
}

function renderStrings(): void {
  const wrap = $('#strings')
  // More than 7 strings wrap into two rows so the buttons stay thumb-sized.
  const n = tuning.notes.length
  wrap.style.setProperty('--count', String(n > 7 ? Math.ceil(n / 2) : n))
  wrap.innerHTML = tuning.notes
    .map((n, i) => {
      const { name, octave } = splitNote(n)
      return `<button class="string" data-i="${i}" aria-label="Hear ${name}${octave}"><span class="s-name">${name}</span><span class="s-oct">${octave}</span><span class="s-check" aria-hidden="true">✓</span></button>`
    })
    .join('')
  wrap.querySelectorAll<HTMLButtonElement>('.string').forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.i)
      // Tap to hear the note. The tuner finds the string by itself when you play.
      const ends = playNote(noteToFreq(tuning.notes[i], a4))
      muteUntil = ends + 150
      playing = i
      setTimeout(() => {
        if (playing === i && performance.now() >= muteUntil - 200) {
          playing = null
          lastKey = ''
        }
      }, ends - performance.now() + 200)
      update(null)
    }),
  )
  update(null)
}

function hintFor(r: Reading): string {
  const c = r.cents
  if (r.inTune) return 'In tune'
  if (c < -100) return 'Way too low, keep tightening'
  if (c > 100) return 'Way too high, keep loosening'
  if (c < 0) return c > -15 ? 'A little low, tighten' : 'Too low, tighten'
  return c < 15 ? 'A little high, loosen' : 'Too high, loosen'
}

let rulerFor = ''
function renderRuler(target: string | null): void {
  if (target === rulerFor) return
  rulerFor = target ?? ''
  const marks = target ? rulerMarks(target) : []
  $('#ruler-labels').innerHTML = marks
    .map(
      (m) =>
        `<span class="ruler-label${m.target ? ' target' : ''}" style="left:${m.pos}%">${m.name}<small>${m.octave}</small></span>`,
    )
    .join('')
  // A tick at every note and a smaller one halfway between.
  let ticks = ''
  for (let k = -5; k <= 5; k++) {
    if (!marks.length) break
    const pos = 50 + (k / 2 / 2.5) * 44
    ticks += `<i class="${k % 2 === 0 ? 'major' : ''}" style="left:${pos}%"></i>`
  }
  $('#ruler-ticks').innerHTML = ticks
}

function update(r: Reading | null): void {
  const app = $('.app')
  const target = r ? r.string : playing
  const { name, octave } = target !== null ? splitNote(tuning.notes[target]) : { name: '', octave: '' }

  $('#note-name').innerHTML = name || '&nbsp;'
  $('#note-oct').textContent = octave

  if (r) {
    const abs = Math.abs(r.cents)
    app.dataset.state = r.inTune ? 'good' : abs <= 15 ? 'close' : 'far'
    const clamped = Math.max(-50, Math.min(50, r.cents))
    app.style.setProperty('--needle', `${(clamped / 50) * GAUGE_DEG}deg`)
    $('#hint').textContent = hintFor(r)
    renderRuler(tuning.notes[r.string])
    const marker = rulerMarker(r.cents, r.freq, tuning.notes[r.string], a4)
    const pill = $('#ruler-pill')
    pill.style.left = `${marker.pos}%`
    pill.textContent = marker.beyond < 0 ? `◀ ${marker.label}` : marker.beyond > 0 ? `${marker.label} ▶` : marker.label
    pill.hidden = false
    setArrows(r.cents)
    const off = Math.round(abs)
    $('#detail').textContent = `Hearing ${r.heard} · ${off === 0 ? 'spot on' : `${off} cents ${r.cents < 0 ? 'low' : 'high'}`}`
  } else {
    app.dataset.state = 'idle'
    app.style.setProperty('--needle', '0deg')
    $('#hint').textContent = idleHint(target !== null ? name : null)
    renderRuler(target !== null ? tuning.notes[target] : null)
    $('#ruler-pill').hidden = true
    setArrows(0)
    $('#detail').innerHTML = '&nbsp;'
  }

  document.querySelectorAll<HTMLButtonElement>('.string').forEach((b) => {
    const i = Number(b.dataset.i)
    b.classList.toggle('active', i === target)
    b.classList.toggle('tuned', tuner.tuned.has(i))
  })

}

/** Light the arrows on the side you need to move toward: left when low, right when high. */
function setArrows(cents: number): void {
  const n = arrowCount(cents)
  const side = cents < 0 ? '.arrows.left' : '.arrows.right'
  document.querySelectorAll<HTMLElement>('.arrows svg').forEach((el) => el.classList.remove('lit'))
  if (!n) return
  // Light from the note outward, so the arrow closest to the note comes on first.
  const arrows = [...document.querySelectorAll<SVGElement>(`${side} svg`)]
  const inner = cents < 0 ? arrows.reverse() : arrows
  inner.slice(0, n).forEach((el) => el.classList.add('lit'))
}

let lastKey = ''
let lastReading: Reading | null = null
function loop(): void {
  if (mic.suspended) {
    // Audio is on hold until a tap. Start measuring the room fresh once it runs.
    gate = new NoiseGate()
  }
  if (mic.running && document.visibilityState === 'visible') {
    let result = null
    if (!mic.suspended && performance.now() >= muteUntil) {
      const buf = mic.read()
      // Only analyze sound clearly louder than the room, so hum and fans are ignored.
      if (gate.update(rms(buf))) result = detectPitch(buf, mic.sampleRate, { ...range, minRms: 0 })
    }
    const r = tuner.update(result, performance.now())
    lastReading = r
    if (r?.justTuned) {
      navigator.vibrate?.(40)
      const allDone = tuner.tuned.size === tuning.notes.length
      // Do not let the tuner hear its own chime.
      muteUntil = Math.max(muteUntil, playChime(allDone) + 100)
    }
  }
  const r = mic.running ? lastReading : null
  const key = r ? `${r.string}:${r.cents.toFixed(1)}:${r.heard}:${[...tuner.tuned].join()}` : `idle:${playing}:${micStatus}:${mic.suspended}:${screenNeedsTap()}`
  if (key !== lastKey) {
    lastKey = key
    update(r)
  }
  requestAnimationFrame(loop)
}

async function start(): Promise<void> {
  micStatus = 'asking'
  renderBanner()
  lastKey = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    micStatus = 'blocked'
    micError = 'This browser cannot use the mic here. Open the page over HTTPS in a recent browser.'
    renderBanner()
    return
  }
  try {
    await mic.start()
  } catch (e) {
    const name = (e as DOMException).name
    micStatus = 'blocked'
    micError =
      name === 'NotAllowedError'
        ? 'Mic access is blocked. Allow the microphone for this site in your browser settings, then try again.'
        : name === 'NotFoundError'
          ? 'No microphone found. Plug one in or try another device.'
          : 'Could not start the mic. Try reloading the page.'
    renderBanner()
    lastKey = ''
    return
  }
  micStatus = 'ready'
  gate = new NoiseGate()
  renderBanner()
  lastKey = ''
  void awake.on()
}

// Browsers hold audio, and iPhones the screen lock, until the first tap. Any tap
// anywhere starts them.
function unlock(): void {
  unlockAudio()
  if (mic.suspended) void mic.resume()
  void awake.on()
}
// By the spec a touch only counts as a tap once the finger lifts, so pointerdown
// alone can be too early.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  document.addEventListener(type, unlock, { capture: true })
}

document.addEventListener('visibilitychange', () => {
  if (!mic.running) return
  if (document.visibilityState === 'visible') {
    void mic.resume()
    void awake.on()
  } else {
    void mic.pause()
    void awake.off()
  }
})

function setTuning(next: Tuning): void {
  tuning = next
  range = detectRange(next.notes)
  saveSelected(next.id)
  tuner.setNotes(next.notes, a4)
  lastKey = ''
  render()
}

function setA4(next: number): void {
  a4 = next
  saveA4(next)
  tuner.setNotes(tuning.notes, a4)
  lastKey = ''
  $('.tuning-notes').textContent = noteLetters(tuning.notes) + (a4 === DEFAULT_A4 ? '' : ` · A${a4}`)
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
}

render()
requestAnimationFrame(loop)
void start()
