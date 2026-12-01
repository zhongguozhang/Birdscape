class PilotMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.stats = { frames: 0, active: 0, peak: 0, squares: 0, activeSquares: 0, clipped: 0, invalid: 0 };
  }
  process(inputs, outputs) {
    const input = inputs[0], output = outputs[0];
    if (!input.length) return true;
    let energy = 0;
    for (let channel = 0; channel < output.length; channel++) {
      const samples = input[channel] ?? input[0];
      output[channel].set(samples);
      for (const sample of samples) {
        if (!Number.isFinite(sample)) { this.stats.invalid++; continue; }
        if (Math.abs(sample) >= 1) this.stats.clipped++;
        this.stats.peak = Math.max(this.stats.peak, Math.abs(sample));
        energy += sample * sample;
      }
    }
    const frames = output[0].length;
    this.stats.frames += frames;
    this.stats.squares += energy / output.length;
    if (energy / output.length / frames > 0.0000001) {
      this.stats.active += frames;
      this.stats.activeSquares += energy / output.length;
    }
    if (currentFrame % (128 * 375) === 0) this.port.postMessage(this.stats);
    return true;
  }
}
registerProcessor('pilot-meter', PilotMeter);
