"use client";

/**
 * Small game sounds made on the fly with the Web Audio API: no audio files, nothing plays before the learner's first
 * tap (browsers require a gesture anyway), and a mute switch that is remembered on this device.
 */

export type Cue = "tap" | "right" | "wrong" | "combo" | "win" | "unlock";

const KEY = "oneforall-sound";
let ctx: AudioContext | null = null;

/** The mute switch was removed from the game (sound stays on): an "off" saved by the old switch is ignored, otherwise
 *  those players would stay muted with no way to turn sound back on. */
export function soundEnabled(): boolean {
  return true;
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // private mode: the switch just isn't remembered
  }
  window.dispatchEvent(new Event(KEY));
}

/** For useSyncExternalStore: the switch, read on the device; the server always renders "on". */
export function subscribeSound(onChange: () => void) {
  window.addEventListener(KEY, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(KEY, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") {
      // Sound can be interrupted when WebKit leaves a level.
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  } catch {
    return null;
  }
}

/** One soft note: frequency in Hz, start offset and length in seconds. */
function note(ac: AudioContext, freq: number, at: number, length: number, type: OscillatorType, volume: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const t = ac.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export function play(cue: Cue) {
  if (!soundEnabled()) return;
  const ac = context();
  if (!ac) return;
  switch (cue) {
    case "tap":
      note(ac, 660, 0, 0.05, "triangle", 0.04);
      break;
    case "right":
      note(ac, 659.25, 0, 0.12, "triangle", 0.16);
      note(ac, 987.77, 0.09, 0.2, "triangle", 0.14);
      break;
    case "wrong":
      note(ac, 220, 0, 0.16, "sine", 0.18);
      note(ac, 174.61, 0.11, 0.22, "sine", 0.16);
      break;
    case "combo":
      [784, 987.77, 1174.66].forEach((f, i) => note(ac, f, i * 0.07, 0.14, "triangle", 0.12));
      break;
    case "win":
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => note(ac, f, i * 0.11, i === 4 ? 0.5 : 0.18, "triangle", 0.14));
      break;
    case "unlock":
      [1318.51, 1567.98, 2093].forEach((f, i) => note(ac, f, i * 0.06, 0.16, "sine", 0.08));
      break;
  }
}

/** A short buzz on phones that support it (Android); silently nothing elsewhere. */
export function buzz(pattern: number | number[]) {
  try {
    if (soundEnabled()) navigator.vibrate?.(pattern);
  } catch {
    // not supported
  }
}
