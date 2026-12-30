import { t } from './i18n'
// Original themes in the 16-bit style, played by the browser (Web Audio): a lead, a bass and a
// noise hi-hat, looping. Composed for Bagtale: no recording, nothing to license, nothing to
// download. `classic` plays in every story; the others are for PRO authors (backend
// `MUSIC_THEMES` in src/stories/story.ts).

/** The loop is scheduled this far ahead, in seconds, so timers never make it stutter. */
const LOOKAHEAD = 0.25
const TICK_MS = 60

// Notes as semitones from A4 (440 Hz); null is a rest. Each entry: [note, beats].
type Note = [number | null, number]
const n = (name: string): number => {
  const names: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }
  const octave = Number(name.slice(-1))
  return names[name[0]] + (name.includes('#') ? 1 : 0) + (octave - 4) * 12
}

/** Eight bars of a marching, hopeful melody (in C), then the answer that brings it home. */
const CLASSIC_LEAD: Note[] = [
  [n('C5'), 0.5], [n('G4'), 0.5], [n('C5'), 0.5], [n('E5'), 0.5], [n('G5'), 1], [n('E5'), 1],
  [n('F5'), 0.5], [n('E5'), 0.5], [n('D5'), 0.5], [n('C5'), 0.5], [n('D5'), 2],
  [n('A4'), 0.5], [n('C5'), 0.5], [n('F5'), 0.5], [n('A5'), 0.5], [n('G5'), 1], [n('F5'), 0.5], [n('E5'), 0.5],
  [n('D5'), 0.5], [n('E5'), 0.5], [n('F5'), 0.5], [n('D5'), 0.5], [n('G5'), 2],
  [n('C5'), 0.5], [n('G4'), 0.5], [n('C5'), 0.5], [n('E5'), 0.5], [n('G5'), 1], [n('C6'), 1],
  [n('B5'), 0.5], [n('A5'), 0.5], [n('G5'), 0.5], [n('F5'), 0.5], [n('E5'), 1], [null, 1],
  [n('F5'), 0.5], [n('E5'), 0.5], [n('D5'), 0.5], [n('F5'), 0.5], [n('E5'), 0.5], [n('D5'), 0.5], [n('C5'), 0.5], [n('E5'), 0.5],
  [n('D5'), 1], [n('G4'), 1], [n('C5'), 2],
]

/** Root notes, two beats each: C, Am, F, G, C, Em, F, G-C. */
const CLASSIC_BASS: Note[] = [
  [n('C3'), 1], [n('G2'), 1], [n('C3'), 1], [n('G2'), 1],
  [n('F2'), 1], [n('C3'), 1], [n('G2'), 1], [n('D3'), 1],
  [n('F2'), 1], [n('A2'), 1], [n('F2'), 1], [n('A2'), 1],
  [n('G2'), 1], [n('B2'), 1], [n('G2'), 1], [n('D3'), 1],
  [n('C3'), 1], [n('G2'), 1], [n('C3'), 1], [n('E3'), 1],
  [n('E2'), 1], [n('B2'), 1], [n('E2'), 1], [n('G2'), 1],
  [n('F2'), 1], [n('C3'), 1], [n('F2'), 1], [n('A2'), 1],
  [n('G2'), 1], [n('G2'), 1], [n('C3'), 2],
]

/** Praia: a lazy, swaying tune in G on a soft triangle lead, with a gentle hat. */
const BEACH_LEAD: Note[] = [
  [n('B4'), 1], [n('D5'), 0.5], [n('E5'), 0.5], [n('D5'), 1], [n('B4'), 1],
  [n('A4'), 1], [n('B4'), 0.5], [n('A4'), 0.5], [n('G4'), 2],
  [n('E4'), 1], [n('G4'), 0.5], [n('A4'), 0.5], [n('B4'), 1], [n('D5'), 1],
  [n('C5'), 1.5], [n('B4'), 0.5], [n('A4'), 2],
  [n('B4'), 1], [n('D5'), 0.5], [n('E5'), 0.5], [n('G5'), 1], [n('E5'), 1],
  [n('D5'), 1], [n('E5'), 0.5], [n('D5'), 0.5], [n('B4'), 2],
  [n('C5'), 1], [n('B4'), 0.5], [n('A4'), 0.5], [n('G4'), 1], [n('E4'), 1],
  [n('D4'), 1], [n('F#4'), 1], [n('G4'), 2],
]
/** G, Em, C, D, G, Em, C-D, G. */
const BEACH_BASS: Note[] = [
  [n('G2'), 1.5], [n('D3'), 0.5], [n('G2'), 2],
  [n('E2'), 1.5], [n('B2'), 0.5], [n('E2'), 2],
  [n('C3'), 1.5], [n('G2'), 0.5], [n('C3'), 2],
  [n('D3'), 1.5], [n('A2'), 0.5], [n('D3'), 2],
  [n('G2'), 1.5], [n('D3'), 0.5], [n('G2'), 2],
  [n('E2'), 1.5], [n('B2'), 0.5], [n('E2'), 2],
  [n('C3'), 2], [n('D3'), 2],
  [n('G2'), 2], [n('D2'), 1], [n('G2'), 1],
]

/** Cidade: a busy, syncopated groove in A minor. */
const CITY_LEAD: Note[] = [
  [n('A4'), 0.5], [null, 0.5], [n('C5'), 0.5], [n('E5'), 0.5], [null, 0.5], [n('D5'), 0.5], [n('C5'), 1],
  [n('G4'), 0.5], [null, 0.5], [n('B4'), 0.5], [n('D5'), 0.5], [null, 0.5], [n('C5'), 0.5], [n('B4'), 1],
  [n('F4'), 0.5], [null, 0.5], [n('A4'), 0.5], [n('C5'), 0.5], [n('E5'), 1], [n('D5'), 1],
  [n('E5'), 0.5], [n('D5'), 0.5], [n('C5'), 0.5], [n('B4'), 0.5], [n('G#4'), 2],
  [n('A4'), 0.5], [null, 0.5], [n('C5'), 0.5], [n('E5'), 0.5], [null, 0.5], [n('G5'), 0.5], [n('E5'), 1],
  [n('D5'), 0.5], [null, 0.5], [n('F5'), 0.5], [n('E5'), 0.5], [null, 0.5], [n('D5'), 0.5], [n('C5'), 1],
  [n('B4'), 0.5], [n('C5'), 0.5], [n('D5'), 0.5], [n('E5'), 0.5], [n('C5'), 1], [n('B4'), 1],
  [n('A4'), 2], [null, 2],
]
/** Am, G, F, E, Am, Dm, E, Am: an eighth-note pulse. */
const CITY_BASS: Note[] = [
  ...[n('A2'), n('A2'), n('A3'), n('A2')].map((note): Note => [note, 1]),
  ...[n('G2'), n('G2'), n('G3'), n('G2')].map((note): Note => [note, 1]),
  ...[n('F2'), n('F2'), n('F3'), n('F2')].map((note): Note => [note, 1]),
  ...[n('E2'), n('E2'), n('E3'), n('E2')].map((note): Note => [note, 1]),
  ...[n('A2'), n('A2'), n('A3'), n('A2')].map((note): Note => [note, 1]),
  ...[n('D2'), n('D2'), n('D3'), n('D2')].map((note): Note => [note, 1]),
  ...[n('E2'), n('E2'), n('E3'), n('E2')].map((note): Note => [note, 1]),
  [n('A2'), 2], [n('E2'), 1], [n('A2'), 1],
]

/** Aventura: a fast, heroic charge in D. */
const ADVENTURE_LEAD: Note[] = [
  [n('D5'), 0.5], [n('D5'), 0.5], [n('A5'), 1], [n('F#5'), 1], [n('D5'), 1],
  [n('E5'), 0.5], [n('F#5'), 0.5], [n('G5'), 1], [n('F#5'), 1], [n('E5'), 1],
  [n('B4'), 0.5], [n('D5'), 0.5], [n('G5'), 1], [n('F#5'), 0.5], [n('E5'), 0.5], [n('D5'), 1],
  [n('C#5'), 1], [n('E5'), 1], [n('A5'), 2],
  [n('D5'), 0.5], [n('D5'), 0.5], [n('A5'), 1], [n('B5'), 1], [n('A5'), 1],
  [n('G5'), 0.5], [n('F#5'), 0.5], [n('E5'), 1], [n('G5'), 1], [n('B5'), 1],
  [n('A5'), 1], [n('F#5'), 0.5], [n('D5'), 0.5], [n('E5'), 1], [n('C#5'), 1],
  [n('D5'), 2], [n('A4'), 1], [n('D5'), 1],
]
/** D, Em, G, A, D, Em, A, D. */
const ADVENTURE_BASS: Note[] = [
  [n('D3'), 1], [n('A2'), 1], [n('D3'), 1], [n('A2'), 1],
  [n('E3'), 1], [n('B2'), 1], [n('E3'), 1], [n('B2'), 1],
  [n('G2'), 1], [n('D3'), 1], [n('G2'), 1], [n('D3'), 1],
  [n('A2'), 1], [n('E3'), 1], [n('A2'), 1], [n('C#3'), 1],
  [n('D3'), 1], [n('A2'), 1], [n('D3'), 1], [n('F#3'), 1],
  [n('E3'), 1], [n('B2'), 1], [n('G2'), 1], [n('B2'), 1],
  [n('A2'), 1], [n('E3'), 1], [n('A2'), 1], [n('C#3'), 1],
  [n('D3'), 2], [n('A2'), 1], [n('D3'), 1],
]

type Song = { bpm: number; lead: Note[]; bass: Note[]; leadWave: OscillatorType; leadLevel: number; hat: number }

/** `none`: the story plays silent (the player hides its music button). */
export const MUSIC_THEMES = ['none', 'classic', 'beach', 'city', 'adventure'] as const
export type MusicTheme = (typeof MUSIC_THEMES)[number]
export const MUSIC_LABELS: Record<MusicTheme, string> = {
  none: t('Sem música', 'No music'),
  classic: t('Clássico', 'Classic'),
  beach: t('Praia', 'Beach'),
  city: t('Cidade', 'City'),
  adventure: t('Aventura', 'Adventure'),
}

const SONGS: Record<Exclude<MusicTheme, 'none'>, Song> = {
  classic: { bpm: 132, lead: CLASSIC_LEAD, bass: CLASSIC_BASS, leadWave: 'square', leadLevel: 0.32, hat: 1 },
  beach: { bpm: 104, lead: BEACH_LEAD, bass: BEACH_BASS, leadWave: 'triangle', leadLevel: 0.6, hat: 0.5 },
  city: { bpm: 118, lead: CITY_LEAD, bass: CITY_BASS, leadWave: 'square', leadLevel: 0.26, hat: 1.2 },
  adventure: { bpm: 152, lead: ADVENTURE_LEAD, bass: ADVENTURE_BASS, leadWave: 'sawtooth', leadLevel: 0.18, hat: 1 },
}

/** How long a list of notes lasts, in beats (each song's lead and bass both last 32). */
const beatsOf = (notes: Note[]) => notes.reduce((sum, [, beats]) => sum + beats, 0)

const frequency = (semitones: number) => 440 * 2 ** (semitones / 12)

/** Plays a theme until stopped; one instance at a time is enough. */
export class AdventureTheme {
  private readonly song: Song
  private readonly beat: number
  private readonly loopBeats: number

  constructor(theme: MusicTheme = 'classic') {
    this.song = theme === 'none' ? SONGS.classic : SONGS[theme]
    this.beat = 60 / this.song.bpm
    this.loopBeats = beatsOf(this.song.lead)
  }

  private context: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private loopStart = 0
  private scheduledUntil = 0

  /** Starts it (call from a click: browsers only allow sound after one). */
  async start(volume = 0.12) {
    if (this.context) return
    const context = new AudioContext()
    this.context = context
    this.master = context.createGain()
    this.master.gain.value = volume
    this.master.connect(context.destination)
    this.noise = context.createBuffer(1, context.sampleRate * 0.1, context.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    await context.resume()
    this.loopStart = context.currentTime + 0.1
    this.scheduledUntil = this.loopStart
    this.timer = setInterval(() => this.schedule(), TICK_MS)
    this.schedule()
  }

  stop() {
    clearInterval(this.timer)
    const context = this.context
    this.context = null
    if (!context || !this.master) return
    // A short fade instead of a click.
    this.master.gain.setTargetAtTime(0, context.currentTime, 0.05)
    setTimeout(() => void context.close(), 300)
  }

  /** Queues every loop that starts before the lookahead ends. */
  private schedule() {
    const context = this.context
    if (!context) return
    while (this.scheduledUntil < context.currentTime + LOOKAHEAD) {
      this.scheduleLoop(this.scheduledUntil)
      this.scheduledUntil += this.loopBeats * this.beat
    }
  }

  private scheduleLoop(at: number) {
    const { lead, bass, leadWave, leadLevel, hat } = this.song
    this.voice(lead, at, leadWave, leadLevel)
    this.voice(bass, at, 'triangle', 0.55)
    for (let beat = 0; beat < this.loopBeats; beat += 0.5) this.hat(at + beat * this.beat, (beat % 1 === 0 ? 0.12 : 0.06) * hat)
  }

  private voice(notes: Note[], at: number, type: OscillatorType, level: number) {
    const context = this.context!
    let time = at
    for (const [note, beats] of notes) {
      const length = beats * this.beat
      if (note !== null) {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = type
        oscillator.frequency.value = frequency(note)
        // A plucked envelope: quick attack, then down to a soft sustain, released before the next note.
        gain.gain.setValueAtTime(0, time)
        gain.gain.linearRampToValueAtTime(level, time + 0.01)
        gain.gain.exponentialRampToValueAtTime(level * 0.45, time + Math.min(0.15, length * 0.5))
        gain.gain.linearRampToValueAtTime(0, time + length * 0.92)
        oscillator.connect(gain).connect(this.master!)
        oscillator.start(time)
        oscillator.stop(time + length)
      }
      time += length
    }
  }

  private hat(at: number, level: number) {
    const context = this.context!
    const source = context.createBufferSource()
    source.buffer = this.noise
    const filter = context.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 7000
    const gain = context.createGain()
    gain.gain.setValueAtTime(level, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05)
    source.connect(filter).connect(gain).connect(this.master!)
    source.start(at)
    source.stop(at + 0.06)
  }
}
