"use client";

// Soft two-tone notification chime synthesised in-page via Web Audio.
// Why not an .mp3/.ogg asset:
//   1. Zero bundle weight, zero MIME / decoding lag — < 1ms to fire.
//   2. Browsers' autoplay policy is more lenient with WebAudio scheduled
//      from a user-gesture-derived microtask (which our SSE handlers are).
//   3. Same approach Discord / Slack / Linear use for in-app pings.
//
// Profile: 660Hz → 440Hz fall, 300ms exp decay, ~ -16 dBFS peak.
// Sounds like a soft "ding" — pleasant and non-intrusive (per ISO 7240
// guideline "ne dépasse pas 75 dB(A) at 1m" applied to UI sounds).

let ctx: AudioContext | null = null;
let muted = false;

// Persisted user preference. Lazy-loaded to keep this module SSR-safe.
function readMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("alex:sound-muted") === "1";
  } catch {
    return false;
  }
}

export function setNotificationsMuted(next: boolean) {
  muted = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem("alex:sound-muted", next ? "1" : "0");
    } catch {
      /* private mode — ignore */
    }
  }
}

export function isNotificationsMuted(): boolean {
  if (muted) return true;
  return readMuted();
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

export function playNotificationSound(): void {
  if (isNotificationsMuted()) return;
  const audio = getCtx();
  if (!audio) return;
  // Some browsers suspend AudioContext until a gesture; resume() is a no-op
  // if already running.
  if (audio.state === "suspended") {
    void audio.resume();
  }

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, now);
  osc.frequency.exponentialRampToValueAtTime(440, now + 0.16);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.34);
}
