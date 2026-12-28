const SAMPLE_RATE = 32000;
const FROZEN_AFTER_MS = 1000;

export const MAX_SCRATCH_SECONDS = 600;

// The playhead chases the hand, and short overlapping grains are read there at nearly the clip's own speed,
// so the pitch only leans a little with the hand. Each grain is shifted to line up with the one before it
const PROCESSOR = `
const FOLLOW_SECONDS = 0.05;
const FADE_SECONDS = 0.004;
const FULL_VOLUME_SPEED = 0.2;
const TURN_BACK_SPEED = 0.05;
const PITCH_SENSITIVITY = 0.17;
const LOWEST_PITCH = 0.8;
const HIGHEST_PITCH = 1.25;
const PITCH_EASE = 0.4;
const GRAIN_LENGTH = 2 * Math.round(0.025 * sampleRate);
const HOP = GRAIN_LENGTH / 2;
const SEARCH_SECONDS = 0.008;
const COMPARE_STRIDE = 4;
const DISTANCE_PENALTY = 0.05;
const WINDOW = Float32Array.from(
  { length: GRAIN_LENGTH },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / GRAIN_LENGTH)
);

class ScratchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = null;
    this.sampleRate = sampleRate;
    this.position = 0;
    this.target = 0;
    this.speed = 0;
    this.gain = 0;
    this.held = false;
    this.direction = 1;
    this.pitch = 1;
    this.fading = null;
    this.rising = null;
    this.port.onmessage = ({ data }) => this.receive(data);
  }

  receive({ type, samples, rate, time }) {
    if (type === "load") {
      const scale = rate / this.sampleRate;
      this.position *= scale;
      this.target *= scale;
      this.speed *= scale;
      this.samples = samples;
      this.sampleRate = rate;
    } else if (type === "unload") {
      this.samples = null;
      this.held = false;
    } else if (type === "grab") {
      this.position = this.target = time * this.sampleRate;
      this.speed = 0;
      this.held = true;
      this.pitch = 1;
      this.fading = this.rising = null;
    } else if (type === "move") {
      this.target = time * this.sampleRate;
    } else if (type === "release") {
      this.held = false;
    }
  }

  likeness(start, expected, direction, length) {
    let match = 0;
    let energy = 0;
    for (let k = 0; k < length; k += COMPARE_STRIDE) {
      const a = this.samples[expected + direction * k] ?? 0;
      const b = this.samples[start + direction * k] ?? 0;
      match += a * b;
      energy += b * b;
    }
    return energy > 0 ? match / Math.sqrt(energy) : 0;
  }

  findStart(step) {
    const wanted = Math.round(this.position);
    const last = this.rising;
    if (!last || last.direction !== this.direction) return wanted;
    const expected = Math.round(last.start + last.direction * HOP * last.step);
    const length = Math.round(HOP * step);
    const reach = Math.round(SEARCH_SECONDS * this.sampleRate);
    let best = wanted;
    let bestScore = -Infinity;
    const consider = (start) => {
      const distance = Math.abs(start - wanted);
      if (distance > reach) return;
      const score =
        this.likeness(start, expected, this.direction, length) *
        (1 - (DISTANCE_PENALTY * distance) / reach);
      if (score > bestScore) {
        bestScore = score;
        best = start;
      }
    };
    consider(wanted);
    consider(expected);
    for (let shift = -reach; shift <= reach; shift += COMPARE_STRIDE) consider(wanted + shift);
    const coarse = best;
    for (let shift = 1 - COMPARE_STRIDE; shift < COMPARE_STRIDE; shift++) consider(coarse + shift);
    return best;
  }

  nextGrain(step) {
    if (this.speed * this.direction < -TURN_BACK_SPEED * step) this.direction = -this.direction;
    const leaning = Math.pow(Math.abs(this.speed) / step, PITCH_SENSITIVITY);
    const pitch = Math.max(LOWEST_PITCH, Math.min(HIGHEST_PITCH, leaning));
    this.pitch += (pitch - this.pitch) * PITCH_EASE;
    const grainStep = step * this.pitch;
    const start = this.findStart(grainStep);
    this.fading = this.rising;
    this.rising = { start, direction: this.direction, step: grainStep, age: 0 };
  }

  readGrain(grain) {
    if (!grain || grain.age >= GRAIN_LENGTH) return 0;
    const at = grain.start + grain.direction * grain.age * grain.step;
    const index = Math.floor(at);
    const from = this.samples[index] ?? 0;
    const to = this.samples[index + 1] ?? 0;
    return (from + (to - from) * (at - index)) * WINDOW[grain.age++];
  }

  process(_, [[output]]) {
    if (!this.samples || (!this.held && this.gain < 0.0001)) {
      this.gain = 0;
      return true;
    }
    const step = this.sampleRate / sampleRate;
    const follow = FOLLOW_SECONDS * sampleRate;
    const fade = 1 / (FADE_SECONDS * sampleRate);
    for (let i = 0; i < output.length; i++) {
      const wanted = (this.target - this.position) / follow;
      this.speed += ((wanted - this.speed) * 4) / follow;
      this.position += this.speed;
      const loudness = this.held ? Math.min(1, Math.abs(this.speed) / (step * FULL_VOLUME_SPEED)) : 0;
      this.gain += (loudness - this.gain) * fade;
      if (!this.rising || this.rising.age >= HOP) this.nextGrain(step);
      output[i] = (this.readGrain(this.fading) + this.readGrain(this.rising)) * this.gain;
    }
    return true;
  }
}

registerProcessor("scratch", ScratchProcessor);
`;

export interface ScratchDeck {
  load: (src: string, signal: AbortSignal) => Promise<void>;
  unload: () => void;
  setVolume: (volume: number) => void;
  wake: () => void;
  grab: (time: number) => void;
  move: (time: number) => void;
  release: () => void;
  close: () => void;
}

function mixToMono(audio: AudioBuffer): Float32Array<ArrayBuffer> {
  const mono = new Float32Array(audio.length);
  audio.copyFromChannel(mono, 0);
  for (let c = 1; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i];
  }
  if (audio.numberOfChannels > 1) {
    for (let i = 0; i < mono.length; i++) mono[i] /= audio.numberOfChannels;
  }
  return mono;
}

export function createScratchDeck(onFrozen: () => void): ScratchDeck | null {
  if (typeof AudioWorkletNode === "undefined") return null;

  const ctx = new AudioContext();
  const volume = ctx.createGain();
  volume.connect(ctx.destination);
  let port: MessagePort | null = null;
  let closed = false;
  let lastSeen = { clock: -1, at: 0 };

  function warnIfOpen(message: string) {
    return (err: unknown) => {
      if (!closed) console.warn(message, err);
    };
  }

  // A blob, because subdomains redirect other paths to www and the service worker can serve old files
  const moduleUrl = URL.createObjectURL(new Blob([PROCESSOR], { type: "text/javascript" }));
  const ready = ctx.audioWorklet
    .addModule(moduleUrl)
    .then(() => {
      if (closed) return;
      const node = new AudioWorkletNode(ctx, "scratch", {
        numberOfInputs: 0,
        outputChannelCount: [1],
      });
      node.connect(volume);
      port = node.port;
    })
    .catch(warnIfOpen("Scratch sound unavailable"))
    .finally(() => URL.revokeObjectURL(moduleUrl));

  function wake() {
    if (closed) return;
    if (ctx.state !== "running") {
      ctx.resume().catch(warnIfOpen("Scratch sound could not start"));
      return;
    }
    const now = performance.now();
    if (ctx.currentTime === lastSeen.clock) {
      if (now - lastSeen.at > FROZEN_AFTER_MS) onFrozen();
      return;
    }
    lastSeen = { clock: ctx.currentTime, at: now };
  }

  // iPhones only allow sound that was first started by the tap that opened the viewer. It then stays on:
  // stopping and starting it for every touch made the clip itself stall there
  wake();

  return {
    async load(src, signal) {
      const res = await fetch(src, { signal });
      if (!res.ok) throw new Error(`Audio fetch failed: ${res.status}`);
      const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
      const audio = await decoder.decodeAudioData(await res.arrayBuffer());
      await ready;
      if (signal.aborted) return;
      const samples = mixToMono(audio);
      port?.postMessage({ type: "load", samples, rate: audio.sampleRate }, [samples.buffer]);
    },
    unload: () => port?.postMessage({ type: "unload" }),
    setVolume: (level) => {
      volume.gain.value = level;
    },
    wake,
    grab: (time) => port?.postMessage({ type: "grab", time }),
    move: (time) => port?.postMessage({ type: "move", time }),
    release: () => {
      port?.postMessage({ type: "release" });
      wake();
    },
    close: () => {
      closed = true;
      ctx.close().catch((err) => console.warn("Scratch sound could not close", err));
    },
  };
}
