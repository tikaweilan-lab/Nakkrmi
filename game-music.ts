export type MusicHandle = {
  stop: () => void;
};

const TEMPO = 120;
const STEP = 60 / TEMPO / 2;

const MELODY = [
  76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 81, 84, 81, 79, 76, 0, 77, 81, 84,
  81, 79, 76, 74, 76, 74, 77, 81, 79, 76, 74, 72, 0,
];

const BASS = [45, 52, 41, 48, 48, 55, 43, 50];

const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const playNote = (
  ctx: AudioContext,
  master: GainNode,
  freq: number,
  start: number,
  duration: number,
  type: OscillatorType,
  peak: number
) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.05);
};

export function startGameMusic(): MusicHandle {
  const ctx = new AudioContext();
  void ctx.resume();

  const master = ctx.createGain();
  master.gain.value = 0.07;
  master.connect(ctx.destination);

  let stepIndex = 0;
  let nextTime = ctx.currentTime + 0.08;

  const schedule = (time: number) => {
    const note = MELODY[stepIndex % MELODY.length];
    if (note > 0) {
      playNote(ctx, master, midiToFreq(note), time, STEP * 0.9, "triangle", 0.9);
    }
    if (stepIndex % 4 === 0) {
      const bass = BASS[(stepIndex / 4) % BASS.length];
      playNote(ctx, master, midiToFreq(bass), time, STEP * 3.6, "sine", 0.8);
    }
  };

  const tick = () => {
    while (nextTime < ctx.currentTime + 0.35) {
      schedule(nextTime);
      nextTime += STEP;
      stepIndex += 1;
    }
  };

  tick();
  const timer = window.setInterval(tick, 120);

  return {
    stop: () => {
      window.clearInterval(timer);
      void ctx.close();
    },
  };
}

let sfxContext: AudioContext | null = null;

const getSfxContext = () => {
  if (!sfxContext) {
    sfxContext = new AudioContext();
  }
  if (sfxContext.state === "suspended") {
    void sfxContext.resume();
  }
  return sfxContext;
};

const createSfxMaster = (ctx: AudioContext) => {
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return master;
};

export function playCorrectSound() {
  const ctx = getSfxContext();
  const master = createSfxMaster(ctx);
  const start = ctx.currentTime + 0.02;
  playNote(ctx, master, midiToFreq(83), start, 0.09, "triangle", 0.7);
  playNote(ctx, master, midiToFreq(88), start + 0.09, 0.32, "triangle", 0.7);
}

export function playWrongSound() {
  const ctx = getSfxContext();
  const master = createSfxMaster(ctx);
  const start = ctx.currentTime + 0.02;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(170, start);
  osc.frequency.exponentialRampToValueAtTime(70, start + 0.28);
  filter.type = "lowpass";
  filter.frequency.value = 700;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.7, start + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + 0.35);
}

export function playWinSound() {
  const ctx = getSfxContext();
  const master = createSfxMaster(ctx);
  const start = ctx.currentTime + 0.05;
  const run: Array<[number, number, number]> = [
    [72, 0, 0.13],
    [76, 0.13, 0.13],
    [79, 0.26, 0.13],
  ];
  for (const [midi, offset, duration] of run) {
    playNote(
      ctx,
      master,
      midiToFreq(midi),
      start + offset,
      duration,
      "triangle",
      0.6
    );
  }
  playNote(ctx, master, midiToFreq(76), start + 0.39, 0.65, "triangle", 0.3);
  playNote(ctx, master, midiToFreq(79), start + 0.39, 0.65, "triangle", 0.3);
  playNote(ctx, master, midiToFreq(84), start + 0.39, 0.65, "triangle", 0.6);
}
