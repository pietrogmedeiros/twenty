import { isDefined } from 'twenty-shared/utils';

const SOUND_NOTES = [
  { frequencyInHz: 880, startInSeconds: 0 },
  { frequencyInHz: 1318.5, startInSeconds: 0.12 },
];
const SOUND_PEAK_VOLUME = 0.2;
const SOUND_NOTE_LENGTH_IN_SECONDS = 0.35;

let audioContext: AudioContext | null = null;

// O Chrome só deixa a página tocar som depois de um clique ou tecla nela:
// chamado no primeiro clique/tecla e ao ligar o som no sino
export const unlockPrecaturNotificationSound = async () => {
  if (typeof window === 'undefined' || !isDefined(window.AudioContext)) {
    return;
  }

  try {
    // "closed" não volta mais: cria outro
    if (!isDefined(audioContext) || audioContext.state === 'closed') {
      audioContext = new window.AudioContext();
    }

    // "suspended" no Chrome; "interrupted" no Safari (ligação, segundo plano)
    if (audioContext.state !== 'running') {
      await audioContext.resume();
    }
  } catch {
    audioContext = null;
  }
};

// "Plim" de duas notas gerado na hora, sem arquivo de áudio. Devolve false
// quando o navegador ainda não liberou o som.
export const playPrecaturNotificationSound = (): boolean => {
  const context = audioContext;

  if (!isDefined(context) || context.state !== 'running') {
    return false;
  }

  try {
    const now = context.currentTime;

    SOUND_NOTES.forEach(({ frequencyInHz, startInSeconds }) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const noteStart = now + startInSeconds;

      oscillator.type = 'sine';
      oscillator.frequency.value = frequencyInHz;
      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(
        SOUND_PEAK_VOLUME,
        noteStart + 0.015,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        noteStart + SOUND_NOTE_LENGTH_IN_SECONDS,
      );
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(noteStart);
      oscillator.stop(noteStart + SOUND_NOTE_LENGTH_IN_SECONDS + 0.05);
    });

    return true;
  } catch {
    return false;
  }
};
