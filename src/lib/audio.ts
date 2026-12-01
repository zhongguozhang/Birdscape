import { createSyrinx, loadSyrinx } from './syrinx';
import { birds, type Bird } from './catalog';
import { Soundscape, phraseFor, type Entry, type Scene } from './natural';
import { limiterCurve, limiterScale, outputGain, type Loudness } from './output';

export { birds };
type Note = { when: number; syllable: Bird['syllables'][number]; gain: number; pan: number };
type Voice = { bird: Bird; start: number; end: number };

export class BirdscapeAudio {
  private readonly context = new AudioContext({ latencyHint: 'interactive' });
  private readonly gain = this.context.createGain();
  private readonly scale = this.context.createGain();
  private readonly limiter = this.context.createWaveShaper();
  readonly analyser = this.context.createAnalyser();
  private synth?: ReturnType<typeof createSyrinx>;
  private timer?: ReturnType<typeof setInterval>;
  private voices: Voice[] = [];
  private pending: Note[] = [];
  private previous?: Bird;
  private closing?: Promise<void>;
  private volume = 0.18;
  private muted = false;
  private output: Loudness | 'original' = 'original';

  static async create() {
    const audio = new BirdscapeAudio();
    try {
      await loadSyrinx(audio.context);
      audio.synth = createSyrinx(audio.context, audio.gain);
      audio.gain.gain.value = 0;
      audio.scale.gain.value = 1 / limiterScale;
      audio.limiter.curve = limiterCurve();
      audio.limiter.oversample = '2x';
      audio.scale.connect(audio.limiter).connect(audio.analyser);
      audio.gain.connect(audio.analyser).connect(audio.context.destination);
      audio.setVolume(audio.volume);
      audio.timer = setInterval(() => audio.flush(), 35);
      return audio;
    } catch (error) {
      await audio.close();
      throw error;
    }
  }

  setOutput(output: Loudness | 'original') {
    if (this.output === output || this.closing) return;
    const wasOriginal = this.output === 'original';
    this.output = output;
    if (wasOriginal !== (output === 'original')) {
      this.gain.disconnect();
      this.gain.connect(output === 'original' ? this.analyser : this.scale);
    }
    this.setVolume(this.volume, this.muted);
  }

  setVolume(volume: number, muted = false) {
    this.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.18;
    this.muted = muted;
    if (this.closing) return;
    const time = this.context.currentTime;
    this.gain.gain.cancelAndHoldAtTime(time);
    const boost = this.output === 'original' ? 1 : outputGain[this.output];
    this.gain.gain.linearRampToValueAtTime(muted ? 0 : this.volume * boost, time + 0.12);
  }

  get activeBirdIds() {
    const now = this.context.currentTime;
    this.voices = this.voices.filter(({ end }) => end > now);
    return this.voices.filter(({ start }) => start <= now).map(({ bird }) => bird.id);
  }

  get activeBirds() {
    return this.activeBirdIds.map((id) => birds.find((bird) => bird.id === id)!.common);
  }

  private enqueue({ bird, phrase, gain, pan, start }: Entry) {
    const correction = this.output === 'original' ? 1 : bird.gainCorrection;
    this.pending.push(...phrase.notes.map(({ syllable, offset }) => ({
      when: start + offset, syllable, gain: 0.65 * gain * correction, pan
    })));
    this.voices.push({ bird, start, end: start + phrase.duration });
  }

  private flush() {
    const now = this.context.currentTime;
    void this.activeBirdIds;
    this.pending = this.pending.filter((note) => {
      if (note.when > now + 0.2) return true;
      if (note.when >= now - 0.05) this.synth?.note({ type: 'note', ...note });
      return false;
    });
  }

  playBird(id: string, maxVoices = 2, comparison = false) {
    void this.activeBirdIds;
    const bird = birds.find((item) => item.id === id);
    if (!bird || !this.synth || this.closing || this.voices.length >= maxVoices) return;
    const song = bird.songs[comparison ? 0 : Math.floor(Math.random() * bird.songs.length)];
    this.enqueue({ bird, phrase: phraseFor(bird, song), gain: 1,
      pan: comparison ? 0 : (Math.random() - 0.5) * 1.3,
      start: this.context.currentTime + 0.045, boutStart: true });
    this.flush();
    this.previous = bird;
    return bird.id;
  }

  playRandom(maxVoices = 2) {
    void this.activeBirdIds;
    const available = birds.filter((bird) => bird !== this.previous &&
      !this.voices.some((voice) => voice.bird === bird));
    if (available.length) return this.playBird(available[Math.floor(Math.random() * available.length)].id, maxVoices);
  }

  startNatural(selected: Bird[], config: Scene, complete: () => void = () => {}) {
    clearInterval(this.timer);
    const soundtrack = new Soundscape(selected, config, this.context.currentTime);
    const tick = () => {
      if (soundtrack.finished(this.context.currentTime)) {
        void this.close().then(complete);
        return;
      }
      soundtrack.tick(this.context.currentTime, (entry) => this.enqueue(entry));
      this.flush();
    };
    this.timer = setInterval(tick, 35);
    tick();
  }

  close() {
    this.closing ??= this.release();
    return this.closing;
  }

  private async release() {
    clearInterval(this.timer);
    this.pending = [];
    if (this.synth && this.context.state === 'running') {
      const now = this.context.currentTime;
      this.gain.gain.cancelAndHoldAtTime(now);
      this.gain.gain.linearRampToValueAtTime(0, now + 0.12);
      await new Promise((resolve) => setTimeout(resolve, 145));
    }
    this.synth?.close();
    await this.context.close();
    this.voices = [];
  }
}
