// Sons do Despertador, criados aqui mesmo, sem arquivos de áudio.
// Cada som é um trecho curto que se repete, começa quase mudo e sobe até o volume do alarme.

interface Note {
  /** Segundos desde o começo do trecho. */
  at: number;
  frequency: number;
  length: number;
  wave: OscillatorType;
  level: number;
  /** Segundos até a nota chegar ao volume dela. */
  attack: number;
}

const RATE = 44_100;
/** Segundos até o volume escolhido. */
const RISE = 15;

/** Nota de sino: os harmônicos somem antes da nota principal. */
const bell = (at: number, frequency: number, length: number): Note[] =>
  [[1, 0.5, 1], [2.76, 0.18, 0.6], [5.4, 0.07, 0.3]].map(([ratio, level, share]) =>
    ({ at, frequency: frequency * ratio, length: length * share, wave: 'sine', level, attack: 0.005 }));

const SOUNDS = {
  suave: {
    label: 'Suave',
    seconds: 8,
    notes: [261.63, 329.63, 392, 493.88, 392, 329.63].flatMap((frequency, i): Note[] => [
      { at: i * 1.1, frequency, length: 2.4, wave: 'sine', level: 0.4, attack: 0.25 },
      { at: i * 1.1, frequency: frequency * 2, length: 1.8, wave: 'sine', level: 0.1, attack: 0.35 }
    ])
  },
  padrao: {
    label: 'Padrão',
    seconds: 3,
    notes: [659.25, 783.99, 987.77, 783.99].map((frequency, i): Note =>
      ({ at: i * 0.28, frequency, length: 0.55, wave: 'triangle', level: 0.6, attack: 0.02 }))
  },
  sino: {
    label: 'Sino',
    seconds: 5,
    notes: [...bell(0, 523.25, 3.4), ...bell(1.2, 659.25, 3.2), ...bell(2.4, 392, 2.5)]
  },
  digital: {
    label: 'Digital',
    seconds: 1.4,
    notes: [0, 0.16, 0.32, 0.48].map((at): Note => ({ at, frequency: 1760, length: 0.1, wave: 'square', level: 0.25, attack: 0.004 }))
  }
} satisfies Record<string, { label: string; seconds: number; notes: Note[] }>;

export type SoundName = keyof typeof SOUNDS;

export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];
export const soundLabel = (name: SoundName) => SOUNDS[name].label;

async function render(name: SoundName): Promise<AudioBuffer> {
  const { seconds, notes } = SOUNDS[name];
  const context = new OfflineAudioContext(1, seconds * RATE, RATE);
  for (const { at, frequency, length, wave, level, attack } of notes) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const oscillator = new OscillatorNode(context, { type: wave, frequency });
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  }
  return context.startRendering();
}

/** Toca em repetição até a função devolvida ser chamada. `rise` é quanto o volume leva para subir. */
export function playSound(name: SoundName, volume: number, rise = RISE): () => void {
  const context = new AudioContext();
  // O ouvido percebe o volume em curva, não em linha reta
  const target = (volume / 100) ** 2;
  const gain = new GainNode(context, { gain: 0 });
  gain.connect(context.destination);
  let stopped = false;
  void render(name).then(buffer => {
    if (stopped) return;
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    source.connect(gain);
    const now = context.currentTime;
    gain.gain.setValueAtTime(target * 0.02, now);
    gain.gain.exponentialRampToValueAtTime(target, now + rise);
    source.start();
  }).catch(console.error);
  return () => {
    if (stopped) return;
    stopped = true;
    // Um corte seco daria um estalo
    gain.gain.cancelAndHoldAtTime(context.currentTime);
    gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.15);
    setTimeout(() => void context.close(), 250);
  };
}
