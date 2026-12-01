export const loudness = ['standard', 'enhanced', 'high'] as const;
export type Loudness = typeof loudness[number];
export const outputGain = { standard: 1, enhanced: 10 ** (6 / 20), high: 10 ** (12 / 20) };

export const limiterScale = 4;
export function softLimit(sample: number) {
  const amplitude = Math.abs(sample);
  return amplitude <= 0.6 ? sample : Math.sign(sample) * (0.6 + 0.35 * Math.tanh((amplitude - 0.6) / 0.35));
}

export function limiterCurve(scale = limiterScale) {
  return Float32Array.from({ length: 8193 }, (_, i) => softLimit((i / 4096 - 1) * scale));
}
