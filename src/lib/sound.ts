/** Tiny synthesized sound effects (WebAudio). Created only after a user gesture. */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new (
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    )();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = "square", gain = 0.06, delay = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  start: () => [330, 440, 660].forEach((f, i) => tone(f, 0.12, "square", 0.05, i * 0.08)),
  tick: () => tone(880 + Math.random() * 220, 0.03, "triangle", 0.025),
  stop: () => tone(180, 0.25, "sawtooth", 0.06),
  reveal: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, "triangle", 0.07, i * 0.09)),
  confirm: () => [392, 523].forEach((f, i) => tone(f, 0.18, "square", 0.05, i * 0.1)),
  complete: () =>
    [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, "triangle", 0.07, i * 0.12)),
};
