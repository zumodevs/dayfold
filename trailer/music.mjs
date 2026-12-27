// Original score, synthesized from scratch. 100 beats per minute, 17 bars of four beats.
const RATE = 48000,
  BEAT = 0.6,
  BAR = 4 * BEAT,
  LENGTH = 17 * BAR;
export function music() {
  const n = Math.ceil(LENGTH * RATE),
    left = new Float64Array(n),
    right = new Float64Array(n),
    sendL = new Float64Array(n),
    sendR = new Float64Array(n);
  let seed = 7;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  function voice(at, length, fn, { pan = 0, wet = 0 } = {}) {
    const a = Math.round(at * RATE),
      l = Math.sqrt((1 - pan) / 2),
      r = Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < length * RATE && a + i < n; i++) {
      const v = fn(i / RATE);
      left[a + i] += v * l;
      right[a + i] += v * r;
      sendL[a + i] += v * l * wet;
      sendR[a + i] += v * r * wet;
    }
  }
  // Am9, Fmaj9, C, G: one chord per bar.
  const chords = [
    [45, 60, 64, 67, 71],
    [41, 57, 60, 64, 67],
    [48, 60, 64, 67, 74],
    [43, 59, 62, 67, 69],
  ];
  const strong = (b) => b >= 3 && b < 14;
  for (let b = 0; b < 17; b++) {
    const chord = chords[b % 4],
      at = b * BAR,
      last = b === 16;
    // Warm pad from soft harmonics.
    chord.forEach((m, k) => {
      for (const d of [-0.06, 0.06]) {
        const f = hz(m + d);
        voice(
          at,
          BAR + 1,
          (t) => {
            const env =
              Math.min(1, t / 0.5) *
              Math.min(1, Math.max(0, (BAR + 1 - t) / 1));
            let v = 0;
            for (let h = 1; h < 6; h++)
              v += Math.sin(2 * Math.PI * f * h * t + k + h) / h ** 2.1;
            return v * env * 0.019;
          },
          { pan: d * 9, wet: 0.5 },
        );
      }
    });
    // Plucks: sparse at first, then a running figure.
    if (b > 0 && !last)
      for (let s = 0; s < 16; s++) {
        if (!strong(b) && s % 4) continue;
        const m = chord[1 + ((s * 3 + b) % 4)] + (s % 8 > 4 ? 12 : 0),
          f = hz(m),
          loud = (s % 4 ? 0.035 : 0.06) * (b === 13 ? 0.7 : 1);
        voice(
          at + (s * BEAT) / 4,
          0.7,
          (t) =>
            (Math.sin(2 * Math.PI * f * t) +
              0.35 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 14)) *
            Math.exp(-t * 7) *
            Math.min(1, t * 400) *
            loud,
          { pan: Math.sin(s * 1.7) * 0.6, wet: 0.7 },
        );
      }
    if (strong(b)) {
      for (let s = 0; s < 8; s++) {
        const f = hz(chord[0] - 12);
        voice(
          at + (s * BEAT) / 2,
          0.3,
          (t) =>
            Math.tanh(1.6 * Math.sin(2 * Math.PI * f * t)) *
            Math.min(1, t * 200) *
            Math.exp(-t * 5) *
            (s % 2 ? 0.13 : 0.06),
        );
        voice(
          at + (s + 0.5) * (BEAT / 2) * 1,
          0.06,
          (t) => noise() * Math.exp(-t * 90) * 0.035,
          { pan: 0.3 },
        );
      }
      for (let s = 0; s < 4; s++) {
        voice(
          at + s * BEAT,
          0.35,
          (t) =>
            Math.sin(2 * Math.PI * (48 * t + 7 * (1 - Math.exp(-t * 28)))) *
            Math.exp(-t * 9) *
            0.34,
        );
        if (s % 2)
          voice(at + s * BEAT, 0.2, (t) => noise() * Math.exp(-t * 26) * 0.07, {
            pan: -0.1,
            wet: 0.5,
          });
      }
    }
  }
  // A swell leads into the logo, and a soft impact marks each new scene.
  let low = 0;
  voice(
    3.2,
    1.5,
    (t) => (
      (low += (noise() - low) * (0.02 + 0.25 * (t / 1.5) ** 2)),
      low * (t / 1.5) ** 3 * 0.32
    ),
    { wet: 0.6 },
  );
  for (const at of [4.7, 7.2, 14.4, 19.2, 24, 31.2, 36])
    voice(
      at,
      2.2,
      (t) =>
        Math.sin(2 * Math.PI * (38 * t + 5 * (1 - Math.exp(-t * 16)))) *
          Math.exp(-t * 2.6) *
          0.26 +
        noise() * Math.exp(-t * 9) * 0.03,
      { wet: 0.5 },
    );
  [69, 76, 81, 88].forEach((m, i) =>
    [4.75, 36.1].forEach((at) =>
      voice(
        at + i * 0.09,
        2.5,
        (t) =>
          Math.sin(2 * Math.PI * hz(m) * t) *
          Math.exp(-t * 2.2) *
          Math.min(1, t * 200) *
          0.05,
        { pan: i / 3 - 0.5, wet: 0.9 },
      ),
    ),
  );
  // Typing in the search scene.
  for (let i = 0; i < 6; i++)
    voice(
      19.2 + 1.35 + i * 0.11,
      0.03,
      (t) => noise() * Math.exp(-t * 220) * 0.12,
    );
  // Small room: four feedback delays per side.
  for (const [send, dry, taps] of [
    [sendL, left, [1557, 1867, 2251, 2879]],
    [sendR, right, [1617, 1949, 2333, 2803]],
  ])
    for (const d of taps) {
      const line = new Float64Array(d * 2);
      let damp = 0;
      for (let i = 0, p = 0; i < n; i++, p = (p + 1) % line.length) {
        damp += (line[p] - damp) * 0.35;
        dry[i] += damp * 0.22;
        line[p] = send[i] + damp * 0.84;
      }
    }
  const wav = Buffer.alloc(44 + n * 4);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + n * 4, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const t = i / RATE,
      fade = Math.min(1, t / 0.3, (LENGTH - t) / 1.4);
    wav.writeInt16LE(
      Math.round(Math.tanh(left[i] * 1.5 * fade) * 31000),
      44 + i * 4,
    );
    wav.writeInt16LE(
      Math.round(Math.tanh(right[i] * 1.5 * fade) * 31000),
      46 + i * 4,
    );
  }
  return wav;
}
