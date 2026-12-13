let sharedAudioCtx: AudioContext | null = null;
let audioUnlockAttached = false;
const unlockCallbacks = new Set<() => void>();
let pendingSpeechTimer: number | null = null;
let pendingThankYouTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function initOrderAlertAudioUnlock(onUnlock?: () => void): () => void {
  if (onUnlock) {
    unlockCallbacks.add(onUnlock);
  }
  if (typeof window !== 'undefined' && !audioUnlockAttached) {
    audioUnlockAttached = true;

    const unlock = () => {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            unlockCallbacks.forEach((cb) => cb());
          })
          .catch(() => {
            // ignore browser autoplay errors prior to gesture
          });
      } else {
        unlockCallbacks.forEach((cb) => cb());
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  return () => {
    if (onUnlock) {
      unlockCallbacks.delete(onUnlock);
    }
  };
}

export async function playNewOrderChime(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const now = ctx.currentTime;
    // Crisp 4-note partner POS chime (C5 -> E5 -> G5 -> C6)
    const notes = [
      { freq: 523.25, start: 0, duration: 0.16, gain: 0.16 },
      { freq: 659.25, start: 0.12, duration: 0.16, gain: 0.16 },
      { freq: 783.99, start: 0.24, duration: 0.18, gain: 0.18 },
      { freq: 1046.5, start: 0.36, duration: 0.3, gain: 0.2 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}

function getPreferredEnglishVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | undefined {
  const voices = synth.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  );
}

export function speakNewOrderVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking) return;

    const utterance = new SpeechSynthesisUtterance('New order, please accept.');
    const preferredVoice = getPreferredEnglishVoice(synth);
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }
    utterance.lang = preferredVoice?.lang || 'en-IN';
    utterance.rate = 0.96;
    utterance.pitch = 1.05;
    utterance.volume = 1;

    synth.speak(utterance);
  } catch {
    // ignore speech synthesis restrictions
  }
}

export async function playNewOrderVoiceAlert(): Promise<boolean> {
  if (typeof window !== 'undefined' && pendingSpeechTimer !== null) {
    window.clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }
  const chimePlayed = await playNewOrderChime();
  if (typeof window !== 'undefined') {
    pendingSpeechTimer = window.setTimeout(() => {
      pendingSpeechTimer = null;
      speakNewOrderVoice();
    }, chimePlayed ? 420 : 0);
  }
  return chimePlayed;
}

export function stopNewOrderVoiceAlert(): void {
  if (typeof window === 'undefined') return;
  if (pendingSpeechTimer !== null) {
    window.clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }
  if (pendingThankYouTimer !== null) {
    window.clearTimeout(pendingThankYouTimer);
    pendingThankYouTimer = null;
  }
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakThankYouResponse(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  stopNewOrderVoiceAlert();
  pendingThankYouTimer = window.setTimeout(() => {
    pendingThankYouTimer = null;
    try {
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance('Thank you for your response.');
      const preferredVoice = getPreferredEnglishVoice(synth);
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      utterance.lang = preferredVoice?.lang || 'en-IN';
      utterance.rate = 0.98;
      utterance.pitch = 1.05;
      utterance.volume = 1;

      synth.speak(utterance);
    } catch {
      // ignore speech synthesis restrictions
    }
  }, 70);
}
