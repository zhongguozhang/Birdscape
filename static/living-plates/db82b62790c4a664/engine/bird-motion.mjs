const phrases = {
  hero: [
    [7.6, .42, 2.1, .82, 1, .74, .67],
    [8.9, 1.08, 1.65, -.62, -.75, .38, -.83],
    [6.9, .71, 2.35, .65, .76, .48, .88]
  ],
  companion: [
    [9.1, 1.35, 2.1, -.72, .57, .45, -.64],
    [7.9, .52, 1.6, .82, -.68, .68, .23],
    [8.6, .92, 2.2, -.47, .51, .27, .55]
  ]
};

const clamp = value => Math.max(0, Math.min(1, value));
function ease(value) {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
}

function gesture(time, begin, length, engage, settle) {
  const offset = time - begin;
  return ease(offset / engage) * ease((length - offset) / settle);
}

export function robinPose(elapsed, individual) {
  const pattern = phrases[individual];
  const total = pattern.reduce((sum, part) => sum + part[0], 0);
  let time = elapsed % total;
  const [, begin, length, tilt, swivel, lift, flick] = pattern.find(part => {
    if (time < part[0]) return true;
    time -= part[0];
    return false;
  });
  const looking = gesture(time, begin, length, .36, .60);
  const shifting = gesture(time, begin + .15, length - .25, .46, .53);
  const tailSettle = gesture(time, begin + length - .18, .64, .14, .36);
  const blink = Math.max(gesture(time, begin + .22, .20, .07, .095),
    gesture(time, begin + length + 1.85, .19, .08, .085));
  const breath = Math.sin(elapsed * 2.4 + (individual === 'hero' ? 0 : 1.45)) * .83 + Math.sin(elapsed * 1.45) * .17;
  return { breath, head: tilt * looking, swivel: swivel * looking, lift: lift * shifting,
    tail: flick * tailSettle, blink };
}

export class PerchedBird {
  #event = { state: 'Resting', start: 0, length: 1.6, bias: 1 };
  #blinkAt = 2.6;
  #phase = Math.random() * Math.PI;
  #wait(min, max) { return min + (max - min) * Math.random(); }
  constructor(profile = [1,1,1,1,1], companion = false) {
    this.profile = profile;
    if (companion) { this.#blinkAt += 1.6; this.#event.length += 1.15; }
  }
  sample(time, voice) {
    const [head, breast, tail, pace, throat] = this.profile;
    let state = this.#event;
    if (time >= state.start + state.length) {
      const next = state.state === 'Resting' ? (Math.random() < .64 ? 'Looking' : 'Adjusting') : 'Resting';
      state = this.#event = { state: next, start: time,
        length: (next === 'Resting' ? this.#wait(3.2, 12) : this.#wait(1.7, 2.8)) / pace,
        bias: this.#wait(.52, .92) * (Math.random() < .44 ? -1 : 1) };
    }
    if (time > this.#blinkAt + .18) this.#blinkAt = time + this.#wait(4.7, 16) / pace;
    const look = state.state === 'Looking' ? gesture(time, state.start, state.length, .44, .64) * state.bias : 0;
    const shift = state.state === 'Adjusting' ? gesture(time, state.start, state.length, .72, .82) * state.bias : 0;
    const breath = (Math.sin(time * 2.2 * pace + .20 * Math.sin(time * .28) + this.#phase) * .42 + .15) * breast;
    const calling = voice?.mouth > .04;
    return { state: calling ? 'Calling' : state.state === 'Resting' && Math.abs(breath) > .17 ? 'Breathing' : state.state,
      head: look * head * .69, swivel: look * head * .6, lift: Math.abs(shift) * .58 + (calling ? voice.throat * .18 : 0),
      breath: breath + (voice?.throat ?? 0) * .4 * throat, blink: gesture(time, this.#blinkAt, .18, .065, .095),
      tail: shift * tail * .76, beak: voice?.mouth ?? 0 };
  }
}
